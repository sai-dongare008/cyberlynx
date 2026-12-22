import crypto from "crypto";
import { NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth";
import {
  flushStoreToSupabase,
  recordAuditLog,
  refreshUsersFromStore,
} from "@/lib/db";
import { checkRateLimit, getClientIp, sanitizePlainText, verifyCsrfOrigin } from "@/lib/security";

function isStaffRole(role: string): boolean {
  return role === "INSTRUCTOR" || role === "ADMIN";
}

export async function GET(req: Request) {
  const user = await getAuthenticatedUser(req);
  if (!user || !isStaffRole(user.role)) {
    return NextResponse.json({ error: "Staff access required" }, { status: 403 });
  }

  const store = await refreshUsersFromStore();
  const students = store.users
    .filter((u) => u.role === "STUDENT")
    .map((s) => ({
      id: s.id,
      name: s.name,
      email: s.email,
      mobileNumber: s.mobileNumber ?? null,
      emailVerified: s.emailVerified,
      activeEnrollments: store.enrollments.filter(
        (e) =>
          e.userId === s.id &&
          e.status === "ACTIVE" &&
          (!e.expiresAt || new Date(e.expiresAt).getTime() > Date.now())
      ).length,
    }));

  return NextResponse.json({
    staffUser: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
    },
    metrics: {
      totalStudents: students.length,
      activeEnrollments: store.enrollments.filter(
        (e) =>
          e.status === "ACTIVE" &&
          (!e.expiresAt || new Date(e.expiresAt).getTime() > Date.now())
      ).length,
      totalVideos: store.videos.length,
      totalLiveSessions: store.liveSessions.length,
      totalMaterials: store.materials.length,
      totalAttendance: store.attendance.length,
    },
    videos: store.videos,
    materials: store.materials,
    liveSessions: store.liveSessions,
    students,
    attendance: store.attendance.slice(0, 60).map((a) => {
      const stu = store.users.find((u) => u.id === a.userId);
      const sess = store.liveSessions.find((s) => s.id === a.sessionId);
      return {
        ...a,
        studentName: stu?.name || "Student",
        studentEmail: stu?.email || a.userId,
        sessionTitle: sess?.title || a.sessionId,
      };
    }),
  });
}

export async function POST(req: Request) {
  if (!verifyCsrfOrigin(req.headers)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }
  const user = await getAuthenticatedUser(req);
  if (!user || !isStaffRole(user.role)) {
    return NextResponse.json({ error: "Staff access required" }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const action = String(body.action || "");
  const store = await refreshUsersFromStore();
  const ip = getClientIp(req.headers);
  const rl = checkRateLimit(`staff-action:${user.id}:${ip}`, 60, 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many staff requests. Please slow down." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  if (action === "create-live-session") {
    const courseSlug = String(body.courseSlug || "live-class");
    const platform = (body.platform === "GOOGLE_MEET" ? "GOOGLE_MEET" : "ZOOM") as
      | "ZOOM"
      | "GOOGLE_MEET";
    const meetingLink = String(body.meetingLink || "").trim();

    if (meetingLink) {
      try {
        const u = new URL(meetingLink);
        if (u.protocol !== "https:" && u.protocol !== "http:") {
          return NextResponse.json({ error: "Invalid meeting URL protocol" }, { status: 400 });
        }
      } catch {
        return NextResponse.json({ error: "Enter a valid Zoom or Google Meet URL" }, { status: 400 });
      }
    }

    const durationRaw = Number(body.durationMin ?? 90);
    const durationMin = Number.isFinite(durationRaw)
      ? Math.min(600, Math.max(15, Math.round(durationRaw)))
      : 90;
    const rawStartsAt = String(body.startsAt || "").trim();
    const startsAtMs = rawStartsAt ? Date.parse(rawStartsAt) : NaN;
    const startsAt = Number.isFinite(startsAtMs)
      ? new Date(startsAtMs).toISOString()
      : new Date(Date.now() + 86400000).toISOString();

    const session = {
      id: `live-${crypto.randomUUID().slice(0, 8)}`,
      courseSlug,
      courseTitle: "Learnkot Live Class",
      title: sanitizePlainText(String(body.title || "Live Cyber Defense Lab"), 120),
      description: sanitizePlainText(
        String(body.description || "Staff-led live attack and defense session"),
        300
      ),
      startsAt,
      durationMin,
      platform,
      hostName: sanitizePlainText(String(body.hostName || user.name || "Learnkot Staff"), 80),
      zoomMeetingId:
        platform === "ZOOM"
          ? sanitizePlainText(String(body.zoomMeetingId || ""), 20) ||
            String(crypto.randomInt(80000000000, 89999999999))
          : undefined,
      zoomPasscode:
        platform === "ZOOM" && body.zoomPasscode
          ? sanitizePlainText(String(body.zoomPasscode), 24)
          : undefined,
      zoomJoinUrl: platform === "ZOOM" && meetingLink ? meetingLink : undefined,
      meetCode:
        platform === "GOOGLE_MEET" ? `clx-${crypto.randomBytes(3).toString("hex")}` : undefined,
      meetUrl: platform === "GOOGLE_MEET" && meetingLink ? meetingLink : undefined,
    };

    store.liveSessions.unshift(session);
    await flushStoreToSupabase(store);

    await recordAuditLog({
      actorId: user.id,
      actorEmail: user.email,
      action: "STAFF_LIVE_SESSION_CREATED",
      resource: "LiveSession",
      resourceId: session.id,
      ipAddress: ip,
      details: `Staff published ${session.platform} live class: ${session.title}`,
    });
    return NextResponse.json({ session });
  }

  if (action === "delete-live-session") {
    const id = String(body.sessionId || "");
    store.liveSessions = store.liveSessions.filter((s) => s.id !== id);
    await flushStoreToSupabase(store);
    await recordAuditLog({
      actorId: user.id,
      actorEmail: user.email,
      action: "STAFF_LIVE_SESSION_DELETED",
      resource: "LiveSession",
      resourceId: id,
      ipAddress: ip,
      details: `Staff removed live session ${id}`,
    });
    return NextResponse.json({ ok: true });
  }

  if (action === "delete-video") {
    const videoId = String(body.videoId || "");
    store.videos = store.videos.filter((v) => v.id !== videoId);
    await flushStoreToSupabase(store);
    await recordAuditLog({
      actorId: user.id,
      actorEmail: user.email,
      action: "STAFF_VIDEO_DELETED",
      resource: "VideoLecture",
      resourceId: videoId,
      ipAddress: ip,
      details: `Staff deleted lecture ${videoId}`,
    });
    return NextResponse.json({ ok: true });
  }

  if (action === "toggle-video-preview") {
    const video = store.videos.find((v) => v.id === String(body.videoId || ""));
    if (!video) return NextResponse.json({ error: "Video not found" }, { status: 404 });
    video.isFreePreview = !video.isFreePreview;
    await flushStoreToSupabase(store);
    return NextResponse.json({ video });
  }

  if (action === "create-material") {
    const courseSlug = String(body.courseSlug || "live-class");
    const title = sanitizePlainText(String(body.title || ""), 120);
    const kind = (["PDF", "SLIDES", "CHEATSHEET", "LAB_GUIDE"].includes(String(body.kind))
      ? String(body.kind)
      : "PDF") as "PDF" | "SLIDES" | "CHEATSHEET" | "LAB_GUIDE";
    const externalUrlRaw = String(body.externalUrl || "").trim();
    let externalUrl: string | null = null;
    if (externalUrlRaw) {
      try {
        const u = new URL(externalUrlRaw);
        if (u.protocol !== "https:" && u.protocol !== "http:") {
          return NextResponse.json({ error: "Material URL must be http or https" }, { status: 400 });
        }
        externalUrl = u.toString();
      } catch {
        return NextResponse.json({ error: "Invalid external material URL" }, { status: 400 });
      }
    }
    if (!title) return NextResponse.json({ error: "Material title required" }, { status: 400 });

    const sizeRaw = Number(body.fileSizeKb ?? 512);
    const fileSizeKb = Number.isFinite(sizeRaw) ? Math.max(50, Math.round(sizeRaw)) : 512;

    const mat = {
      id: `mat-${crypto.randomUUID().slice(0, 8)}`,
      courseSlug,
      title,
      kind,
      fileSizeKb,
      storageKey: `materials/${courseSlug}-${Date.now()}.pdf`,
      externalUrl,
    };
    store.materials.unshift(mat);
    await flushStoreToSupabase(store);
    return NextResponse.json({ material: mat });
  }

  if (action === "delete-material") {
    const materialId = String(body.materialId || "");
    store.materials = store.materials.filter((m) => m.id !== materialId);
    await flushStoreToSupabase(store);
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Unsupported staff action" }, { status: 400 });
}
