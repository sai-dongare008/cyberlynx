import { NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth";
import { COURSES_CATALOG } from "@/lib/cyberlynx-data";
import { ensureStoreReady } from "@/lib/db";

export async function GET(req: Request) {
  const user = await getAuthenticatedUser(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const store = await ensureStoreReady();

  const enrollments = store.enrollments
    .filter((e) => e.userId === user.id)
    .map((e) => {
      const course =
        store.courses.find((c) => c.slug === e.courseSlug) ??
        COURSES_CATALOG.find((c) => c.slug === e.courseSlug);
      const passTitle =
        e.planType === "LIVE_24H"
          ? "Live Class 24h Pass"
          : e.planType === "MONTHLY"
          ? "Live Class Monthly Pass"
          : e.planType === "YEARLY"
          ? "Live Class Annual Pro"
          : "Learnkot Live Class & Material";
      return {
        ...e,
        courseTitle: passTitle,
        courseLevel: course?.level || "Live Batch",
        instructorName: course?.instructorName || "Learnkot Faculty",
        scheduleText: course?.scheduleText || "Live Zoom & Google Meet + Material",
      };
    });

  const now = Date.now();
  const activeEnrollments = enrollments.filter(
    (e) =>
      e.status === "ACTIVE" &&
      (!e.expiresAt || new Date(e.expiresAt).getTime() > now)
  );
  const activeSlugs = new Set(
    activeEnrollments
      .filter((e) => e.planType !== "LIVE_24H")
      .map((e) => e.courseSlug)
  );
  const hasFree24hLivePass =
    Boolean(user.freeLivePassExpiresAt) &&
    new Date(user.freeLivePassExpiresAt!).getTime() > now;
  const hasAllAccessOrLivePass =
    hasFree24hLivePass ||
    activeEnrollments.some(
      (e) =>
        e.planType === "MONTHLY" ||
        e.planType === "YEARLY" ||
        e.planType === "LIVE_24H"
    );

  // Security: Strip private join URLs, meeting IDs, and passcodes; issue them only via POST /api/live
  const upcomingSessions = store.liveSessions.map((s) => ({
    id: s.id,
    courseSlug: s.courseSlug,
    courseTitle: "Learnkot Live Class",
    title: s.title,
    description: s.description,
    startsAt: s.startsAt,
    durationMin: s.durationMin,
    platform: s.platform,
    hostName: s.hostName,
    unlocked:
      user.role === "ADMIN" ||
      user.role === "INSTRUCTOR" ||
      hasAllAccessOrLivePass ||
      activeSlugs.has(s.courseSlug),
  }));

  const payments = store.payments.filter((p) => p.userId === user.id);
  const certificates = store.certificates.filter((c) => c.userId === user.id);
  const quizAttempts = store.quizAttempts.filter((a) => a.userId === user.id);

  return NextResponse.json({
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      emailVerified: user.emailVerified,
    },
    enrollments,
    upcomingSessions,
    payments,
    certificates,
    quizAttempts,
  });
}
