import { NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth";
import { COURSES_CATALOG } from "@/lib/cyberlynx-data";
import {
  ensureStoreReady,
  hasVerifiedActiveEnrollment,
  persistLocalStore,
} from "@/lib/db";
import { createSignedMediaUrl } from "@/lib/media-live";
import { verifyCsrfOrigin } from "@/lib/security";
import {
  createSupabaseStorageSignedUrl,
  SUPABASE_BUCKETS,
} from "@/lib/supabase";

export async function GET(
  req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const store = await ensureStoreReady();
  const isUnifiedMaterial = slug === "live-class" || slug === "material";
  const dbCourse = store.courses.find((c) => c.slug === slug);
  const seedCourse = COURSES_CATALOG.find((c) => c.slug === slug);

  if (!isUnifiedMaterial && !dbCourse && !seedCourse) {
    return NextResponse.json({ error: "Material library not found" }, { status: 404 });
  }

  const user = await getAuthenticatedUser(req);
  const unlocked = user
    ? await hasVerifiedActiveEnrollment(user.id, slug, user.role)
    : false;

  const courseVideos = isUnifiedMaterial
    ? store.videos
    : store.videos.filter((v) => v.courseSlug === slug);
  const videos = await Promise.all(
    courseVideos.map(async (v) => {
      const canWatch = unlocked || Boolean(v.isFreePreview);
      const prog = user
        ? store.videoProgress.find((p) => p.userId === user.id && p.videoId === v.id)
        : undefined;

      let supaSignedUrl: string | null = null;
      if (canWatch && v.storageKey.startsWith("supabase-videos:")) {
        supaSignedUrl = await createSupabaseStorageSignedUrl({
          bucket: SUPABASE_BUCKETS.videos,
          objectPath: v.storageKey.replace("supabase-videos:", ""),
          ttlSeconds: 300,
        });
      }

      const signed =
        canWatch && !supaSignedUrl && user
          ? createSignedMediaUrl({
              resourcePath: v.storageKey,
              userId: user.id,
              ttlSeconds: 300,
            })
          : canWatch && !supaSignedUrl
          ? createSignedMediaUrl({
              resourcePath: v.storageKey,
              userId: "guest-preview",
              ttlSeconds: 180,
            })
          : null;

      return {
        ...v,
        locked: !canWatch,
        hasPlayableVideo: Boolean(v.uploadedFileName || v.externalUrl || supaSignedUrl),
        playableUrl: canWatch ? v.externalUrl || supaSignedUrl || signed?.url || null : null,
        signedUrl: supaSignedUrl || signed?.url || null,
        expiresAt: signed?.expiresAt ?? (supaSignedUrl ? Math.floor(Date.now() / 1000) + 300 : null),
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
      ...m,
      locked: !unlocked,
      signedUrl: unlocked ? m.externalUrl || signed?.url || null : null,
    };
  });

  const cert = user
    ? store.certificates.find((c) => c.userId === user.id && c.courseSlug === slug) ?? null
    : null;

  const fallbackQuiz = seedCourse?.quiz ?? COURSES_CATALOG[0]?.quiz ?? null;

  return NextResponse.json({
    course: isUnifiedMaterial
      ? {
          id: "live-class-material",
          slug: "live-class",
          title: "Study Material & Recorded Lectures",
          subtitle: "HD Live Class Replays, PDF Playbooks, Slides & Lab Guides",
          instructorName: "CyberLynx Faculty",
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
    watermarkEmail: user?.email || "preview@cyberlynx.com",
    videos,
    materials,
    quiz:
      unlocked && fallbackQuiz
        ? {
            id: fallbackQuiz.id,
            title: fallbackQuiz.title,
            passingScore: fallbackQuiz.passingScore,
            questions: fallbackQuiz.questions.map((q) => ({
              id: q.id,
              prompt: q.prompt,
              options: q.options,
            })),
          }
        : null,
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
  if (!verifyCsrfOrigin(req.headers)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }
  const user = await getAuthenticatedUser(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { slug } = await context.params;
  const store = await ensureStoreReady();
  const course = store.courses.find((c) => c.slug === slug);
  if (!course) {
    return NextResponse.json({ error: "Course not found" }, { status: 404 });
  }

  const allowed = await hasVerifiedActiveEnrollment(user.id, slug, user.role);
  if (!allowed) {
    return NextResponse.json({ error: "Enrollment required" }, { status: 403 });
  }

  const body = await req.json();
  const videoId = String(body?.videoId || "");
  const positionSec = Math.max(0, Math.floor(Number(body?.positionSec || 0)));
  const completed = Boolean(body?.completed);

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

  persistLocalStore(store);
  return NextResponse.json({ progress: prog, progressPct: enr?.progressPct ?? 0 });
}
