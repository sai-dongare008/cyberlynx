import crypto from "crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedUser } from "@/lib/auth";
import { COURSES_CATALOG } from "@/lib/cyberlynx-data";
import {
  ensureStoreReady,
  flushStoreToSupabase,
  hasVerifiedActiveEnrollment,
  recordAuditLog,
} from "@/lib/db";
import {
  checkRateLimit,
  CSRF_NONCE_COOKIE,
  getClientIp,
  verifyCsrfDoubleSubmit,
} from "@/lib/security";

const QuizSubmitSchema = z.object({
  courseSlug: z.string().trim().min(2).max(100),
  answers: z.array(z.number().int().min(0).max(10)).max(50),
});

export async function POST(req: Request) {
  const cookieStore = await cookies();
  if (!verifyCsrfDoubleSubmit(req, cookieStore.get(CSRF_NONCE_COOKIE)?.value)) {
    return NextResponse.json({ error: "Invalid security origin or CSRF token" }, { status: 403 });
  }
  const user = await getAuthenticatedUser(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const ip = getClientIp(req.headers);
  const rl = checkRateLimit(`quiz:${user.id}:${ip}`, 20, 15 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many quiz submissions" }, { status: 429 });
  }

  const rawBody = await req.json().catch(() => null);
  const parsed = QuizSubmitSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid quiz submission payload" }, { status: 400 });
  }
  const { courseSlug, answers } = parsed.data;

  const course = COURSES_CATALOG.find((c) => c.slug === courseSlug);
  if (!course) {
    return NextResponse.json({ error: "Course not found" }, { status: 404 });
  }

  const allowed = await hasVerifiedActiveEnrollment(user.id, courseSlug, user.role);
  if (!allowed) {
    return NextResponse.json({ error: "Verified enrollment required" }, { status: 403 });
  }

  const total = course.quiz.questions.length;
  let correct = 0;
  const feedback = course.quiz.questions.map((q, idx) => {
    const picked = answers[idx];
    const isCorrect = picked === q.correctIndex;
    if (isCorrect) correct++;
    return {
      questionId: q.id,
      isCorrect,
      correctIndex: q.correctIndex,
      explanation: q.explanation,
    };
  });

  const score = Math.round((correct / Math.max(1, total)) * 100);
  const passed = score >= course.quiz.passingScore;

  const store = await ensureStoreReady();
  const attempt = {
    id: `qa-${crypto.randomUUID()}`,
    quizId: course.quiz.id,
    courseSlug,
    userId: user.id,
    score,
    passed,
    attemptedAt: new Date().toISOString(),
  };
  store.quizAttempts.unshift(attempt);

  let certificate = store.certificates.find(
    (c) => c.userId === user.id && c.courseSlug === courseSlug
  );
  if (passed && !certificate) {
    const shortTag = courseSlug.slice(0, 3).toUpperCase();
    const randHex = crypto.randomBytes(6).toString("hex").toUpperCase();
    certificate = {
      id: `cert-${crypto.randomUUID()}`,
      userId: user.id,
      userName: user.name,
      courseId: course.id,
      courseSlug,
      courseTitle: course.title,
      code: `CLX-${new Date().getFullYear()}-${shortTag}-${randHex}`,
      issuedAt: new Date().toISOString(),
    };
    store.certificates.unshift(certificate);

    const enr = store.enrollments.find(
      (e) => e.userId === user.id && e.courseSlug === courseSlug
    );
    if (enr) enr.progressPct = 100;
  }

  await flushStoreToSupabase(store);

  await recordAuditLog({
    actorId: user.id,
    actorEmail: user.email,
    action: passed ? "QUIZ_PASSED_CERT_ISSUED" : "QUIZ_ATTEMPTED",
    resource: "Quiz",
    resourceId: course.quiz.id,
    ipAddress: getClientIp(req.headers),
    details: `Score ${score}% (${passed ? "PASSED" : "FAILED"}) for ${courseSlug}`,
  });

  return NextResponse.json({
    score,
    passed,
    passingScore: course.quiz.passingScore,
    feedback,
    certificate: certificate ?? null,
  });
}
