import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedUser } from "@/lib/auth";
import { COURSES_CATALOG } from "@/lib/cyberlynx-data";
import {
  ensureStoreReady,
  flushStoreToDatabase,
  hasVerifiedActiveEnrollment,
} from "@/lib/db";
import { createSignedMediaUrl } from "@/lib/media-live";
import { CSRF_NONCE_COOKIE, verifyCsrfDoubleSubmit } from "@/lib/security";
import { createFirebaseStorageDownloadUrl } from "@/lib/firebase-server";

const ProgressSchema = z.object({
  videoId: z.string().trim().min(1).max(120),
  positionSec: z.number().finite().min(0).max(86400).default(0),
  completed: z.boolean().default(false),
});

export async function GET(
  req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const user = await getAuthenticatedUser(req);
  if (!user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const { slug } = await context.params;
  const store = await ensureStoreReady();
  const isUnifiedMaterial = slug === "live-class" || slug === "material";
  const dbCourse = store.courses.find((c) => c.slug === slug);
  const seedCourse = COURSES_CATALOG.find((c) => c.slug === slug);

  if (!isUnifiedMaterial && !dbCourse && !seedCourse) {
    return NextResponse.json({ error: "Material library not found" }, { status: 404 });
  }

  const unlocked = await hasVerifiedActiveEnrollment(user.id, slug, user.role);

  const courseVideos = isUnifiedMaterial
    ? store.videos
    : store.videos.filter((v) => v.courseSlug === slug);
  const videos = await Promise.all(
    courseVideos.map(async (v) => {
      const canWatch = unlocked || Boolean(v.isFreePreview);
      const prog = user
        ? store.videoProgress.find((p) => p.userId === user.id && p.videoId === v.id)
        : undefined;

      let remoteSignedUrl: string | null = null;
      if (canWatch && v.storageKey.startsWith("firebase-videos:")) {
        const raw = v.storageKey.replace("firebase-videos:", "");
        const [objectPath, downloadToken] = raw.split("|");
        remoteSignedUrl = await createFirebaseStorageDownloadUrl({
          objectPath,
          downloadToken: downloadToken || null,
        });
      }

      const signed =
        canWatch && !remoteSignedUrl && user
          ? createSignedMediaUrl({
              resourcePath: v.storageKey,
              userId: user.id,
              ttlSeconds: 300,
            })
          : canWatch && !remoteSignedUrl
          ? createSignedMediaUrl({
              resourcePath: v.storageKey,
              userId: "guest-preview",
              ttlSeconds: 180,
            })
          : null;

      return {
        id: v.id,
        courseSlug: v.courseSlug,
        moduleIndex: v.moduleIndex,
        lessonIndex: v.lessonIndex,
        title: v.title,
        description: v.description,
        durationSec: v.durationSec,
        chapters: v.chapters,
        isFreePreview: v.isFreePreview,
        createdAt: v.createdAt,
        locked: !canWatch,
        hasPlayableVideo: Boolean(v.uploadedFileName || v.externalUrl || remoteSignedUrl),
        playableUrl: canWatch ? v.externalUrl || remoteSignedUrl || signed?.url || null : null,
        signedUrl: canWatch ? remoteSignedUrl || signed?.url || null : null,
        expiresAt:
          canWatch
            ? signed?.expiresAt ?? (remoteSignedUrl ? Math.floor(Date.now() / 1000) + 300 : null)
            : null,
        positionSec: prog?.positionSec ?? 0,
        completed: prog?.completed ?? false,
      };
    })
  );

  const courseMaterials = isUnifiedMaterial
    ? store.materials
    : store.materials.filter((m) => m.courseSlug === slug);
  const materials = courseMaterials.map((m) => {
    const signed =
      unlocked && user
        ? createSignedMediaUrl({
            resourcePath: m.storageKey,
            userId: user.id,
            ttlSeconds: 300,
          })
        : null;
    return {
      id: m.id,
      courseSlug: m.courseSlug,
      title: m.title,
      kind: m.kind,
      fileSizeKb: m.fileSizeKb,
      locked: !unlocked,
      signedUrl: unlocked ? m.externalUrl || signed?.url || null : null,
    };
  });

  const cert = user
    ? store.certificates.find((c) => c.userId === user.id && c.courseSlug === slug) ?? null
    : null;

  return NextResponse.json({
    course: isUnifiedMaterial
      ? {
          id: "live-class-material",
          slug: "live-class",
          title: "Study Material & Recorded Lectures",
          subtitle: "HD Live Class Replays, PDF Playbooks, Slides & Lab Guides",
          instructorName: "Learnkot Faculty",
          instructorCerts: ["OSCP", "OSEP", "CEH"],
          syllabus: [],
        }
      : {
          id: dbCourse?.id || seedCourse!.id,
          slug,
          title: dbCourse?.title || seedCourse!.title,
          subtitle: dbCourse?.subtitle || seedCourse!.subtitle,
          instructorName: dbCourse?.instructorName || seedCourse!.instructorName,
          instructorCerts: dbCourse?.instructorCerts || seedCourse!.instructorCerts,
          syllabus: seedCourse?.syllabus || [],
        },
    unlocked,
    watermarkEmail: user?.email || "preview@learnkot.com",
    videos,
    materials,
    quiz: null,
    certificate: cert,
  });
}

/**
 * POST /api/learn/[slug] — Save video playback resume position & mark-complete
 */
export async function POST(
  req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const cookieStore = await cookies();
  if (!verifyCsrfDoubleSubmit(req, cookieStore.get(CSRF_NONCE_COOKIE)?.value)) {
    return NextResponse.json({ error: "Invalid security origin or CSRF token" }, { status: 403 });
  }
  const user = await getAuthenticatedUser(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { slug } = await context.params;
  const store = await ensureStoreReady();
  const isUnifiedMaterial = slug === "live-class" || slug === "material";
  const course = store.courses.find((c) => c.slug === slug);
  if (!isUnifiedMaterial && !course) {
    return NextResponse.json({ error: "Course not found" }, { status: 404 });
  }

  const allowed = await hasVerifiedActiveEnrollment(user.id, slug, user.role);
  if (!allowed) {
    return NextResponse.json({ error: "Enrollment required" }, { status: 403 });
  }

  const rawBody = await req.json().catch(() => null);
  const parsed = ProgressSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid progress payload" }, { status: 400 });
  }
  const { videoId, completed } = parsed.data;
  const positionSec = Math.floor(parsed.data.positionSec);

  const videoExists = store.videos.some(
    (v) => v.id === videoId && (isUnifiedMaterial || v.courseSlug === slug)
  );
  if (!videoExists) {
    return NextResponse.json({ error: "Video lecture not found" }, { status: 404 });
  }

  let prog = store.videoProgress.find(
    (p) => p.userId === user.id && p.videoId === videoId
  );
  if (prog) {
    prog.positionSec = positionSec;
    if (completed) prog.completed = true;
    prog.updatedAt = new Date().toISOString();
  } else {
    prog = {
      userId: user.id,
      videoId,
      courseSlug: slug,
      positionSec,
      completed,
      updatedAt: new Date().toISOString(),
    };
    store.videoProgress.push(prog);
  }

  const totalVids = Math.max(
    1,
    store.videos.filter((v) => v.courseSlug === slug).length
  );
  const completedVids = store.videoProgress.filter(
    (p) => p.userId === user.id && p.courseSlug === slug && p.completed
  ).length;
  const enr = store.enrollments.find(
    (e) => e.userId === user.id && e.courseSlug === slug
  );
  if (enr) {
    enr.progressPct = Math.min(100, Math.round((completedVids / totalVids) * 100));
  }

  await flushStoreToDatabase(store);
  return NextResponse.json({ progress: prog, progressPct: enr?.progressPct ?? 0 });
}
