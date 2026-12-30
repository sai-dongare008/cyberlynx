import crypto from "crypto";
import fs from "fs";
import path from "path";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth";
import {
  ensureStoreReady,
  flushStoreToDatabase,
  recordAuditLog,
} from "@/lib/db";
import {
  checkRateLimit,
  CSRF_NONCE_COOKIE,
  getClientIp,
  sanitizePlainText,
  verifyCsrfDoubleSubmit,
} from "@/lib/security";
import {
  isFirebaseDbConfigured,
  uploadBufferToFirebaseStorage,
} from "@/lib/firebase-server";
import { validatePublicHttpsUrl } from "@/lib/safe-url";

const isServerlessRuntime = Boolean(process.env.VERCEL || process.env.K_SERVICE);
const VIDEO_UPLOAD_DIR = isServerlessRuntime
  ? "/tmp/.cyberlynx-uploads/videos"
  : path.join(process.cwd(), ".cyberlynx-uploads", "videos");
const MAX_VIDEO_BYTES = 250 * 1024 * 1024; // 250 MB

export async function POST(req: Request) {
  const cookieStore = await cookies();
  if (!verifyCsrfDoubleSubmit(req, cookieStore.get(CSRF_NONCE_COOKIE)?.value)) {
    return NextResponse.json({ error: "Invalid security origin or CSRF token" }, { status: 403 });
  }

  const user = await getAuthenticatedUser(req);
  if (!user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }
  if (user.role !== "ADMIN" && user.role !== "INSTRUCTOR") {
    return NextResponse.json({ error: "Staff or Admin privileges required" }, { status: 403 });
  }

  const ip = getClientIp(req.headers);
  const rl = checkRateLimit(`upload-video:${user.id}:${ip}`, 30, 15 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many video uploads. Please slow down." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  try {
    const formData = await req.formData();
    const courseSlug = String(formData.get("courseSlug") || "").trim();
    const title = sanitizePlainText(String(formData.get("title") || ""), 120);
    const description = sanitizePlainText(String(formData.get("description") || ""), 400);
    const rawDuration = Number(formData.get("durationMin") ?? 20);
    const durationMin = Number.isFinite(rawDuration)
      ? Math.min(600, Math.max(1, Math.round(rawDuration)))
      : 20;
    const isFreePreview = String(formData.get("isFreePreview") || "false") === "true";
    const externalUrlRaw = String(formData.get("externalUrl") || "").trim();
    const file = formData.get("videoFile") as File | null;

    const store = await ensureStoreReady();
    const courseSlugNormalized = courseSlug || "live-class";
    const course =
      store.courses.find((c) => c.slug === courseSlugNormalized) ??
      (courseSlugNormalized === "live-class"
        ? { id: "course-live-class", slug: "live-class", title: "Learnkot Live Class" }
        : null);
    if (!course) {
      return NextResponse.json({ error: "Invalid lecture target" }, { status: 400 });
    }
    if (!title) {
      return NextResponse.json({ error: "Lecture title is required" }, { status: 400 });
    }

    let externalUrl: string | null = null;
    if (externalUrlRaw) {
      const check = validatePublicHttpsUrl(externalUrlRaw);
      if (!check.ok) {
        return NextResponse.json({ error: check.error }, { status: 400 });
      }
      externalUrl = check.url;
    }

    let uploadedFileName: string | null = null;
    let storageKey = `courses/${course.slug}/lecture-${Date.now()}.mp4`;
    let storedInFirebase = false;

    if (file && file.size > 0) {
      if (file.size > MAX_VIDEO_BYTES) {
        return NextResponse.json({ error: "Video exceeds 250 MB limit" }, { status: 400 });
      }
      const ext = path.extname(file.name).toLowerCase();
      if (![".mp4", ".webm", ".mov", ".m4v"].includes(ext)) {
        return NextResponse.json(
          { error: "Only MP4, WebM, or MOV video files are supported" },
          { status: 400 }
        );
      }
      const buffer = Buffer.from(await file.arrayBuffer());
      const isIsoBmff =
        buffer.length >= 12 && buffer.slice(4, 8).toString("ascii") === "ftyp";
      const isWebm =
        buffer.length >= 4 &&
        buffer[0] === 0x1a &&
        buffer[1] === 0x45 &&
        buffer[2] === 0xdf &&
        buffer[3] === 0xa3;
      if ((ext === ".webm" && !isWebm) || (ext !== ".webm" && !isIsoBmff)) {
        return NextResponse.json(
          { error: "Uploaded file contents do not match a valid video container" },
          { status: 400 }
        );
      }
      uploadedFileName = `lec_${Date.now()}_${crypto.randomBytes(5).toString("hex")}${ext}`;
      const mime =
        ext === ".webm" ? "video/webm" : ext === ".mov" ? "video/quicktime" : "video/mp4";

      if (isFirebaseDbConfigured()) {
        const objectPath = `videos/${course.slug}/${uploadedFileName}`;
        const up = await uploadBufferToFirebaseStorage({
          objectPath,
          buffer,
          contentType: mime,
        });
        if (up.ok) {
          storageKey = `firebase-videos:${objectPath}${up.downloadToken ? `|${up.downloadToken}` : ""}`;
          storedInFirebase = true;
        } else if (!process.env.VERCEL) {
          fs.mkdirSync(VIDEO_UPLOAD_DIR, { recursive: true });
          fs.writeFileSync(path.join(VIDEO_UPLOAD_DIR, uploadedFileName), buffer);
          storageKey = `videos/${uploadedFileName}`;
        } else {
          return NextResponse.json(
            { error: `Firebase Storage upload failed: ${up.error}` },
            { status: 500 }
          );
        }
      } else {
        fs.mkdirSync(VIDEO_UPLOAD_DIR, { recursive: true });
        fs.writeFileSync(path.join(VIDEO_UPLOAD_DIR, uploadedFileName), buffer);
        storageKey = `videos/${uploadedFileName}`;
      }
    }

    if (!uploadedFileName && !externalUrl) {
      return NextResponse.json(
        { error: "Upload a recorded video file (MP4/WebM) or provide a stream URL." },
        { status: 400 }
      );
    }

    const existingCount = store.videos.filter((v) => v.courseSlug === course.slug).length;
    const video = {
      id: `vid-${crypto.randomUUID().slice(0, 8)}`,
      courseSlug: course.slug,
      moduleIndex: 1,
      lessonIndex: existingCount + 1,
      title,
      description: description || "Recorded Learnkot instructor deep-dive.",
      durationSec: Math.round(durationMin * 60),
      storageKey,
      uploadedFileName,
      externalUrl,
      chapters: [
        { timeSec: 0, label: "Introduction & Lab Scope" },
        { timeSec: Math.round(durationMin * 20), label: "Live Walkthrough" },
      ],
      isFreePreview,
      createdAt: new Date().toISOString(),
    };

    store.videos.push(video);
    await flushStoreToDatabase(store);

    await recordAuditLog({
      actorId: user.id,
      actorEmail: user.email,
      action: "ADMIN_VIDEO_UPLOADED",
      resource: "VideoLecture",
      resourceId: video.id,
      ipAddress: getClientIp(req.headers),
      details: `Uploaded recorded lecture "${title}" to ${course.slug} (${storedInFirebase ? "Firebase Storage" : "Local"})`,
    });

    return NextResponse.json({ video, storedInFirebase }, { status: 201 });
  } catch (err) {
    console.error("Video upload error:", err);
    return NextResponse.json({ error: "Failed to upload recorded lecture" }, { status: 500 });
  }
}
