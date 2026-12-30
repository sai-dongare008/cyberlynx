import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth";
import {
  ensureStoreReady,
  flushStoreToSupabase,
  getActiveLivePassExpiry,
  hasVerifiedActiveEnrollment,
  recordAuditLog,
} from "@/lib/db";
import {
  generateZoomMeetingSignature,
  getGoogleMeetSessionLink,
} from "@/lib/media-live";
import {
  checkRateLimit,
  CSRF_NONCE_COOKIE,
  getClientIp,
  verifyCsrfDoubleSubmit,
} from "@/lib/security";

export async function GET(req: Request) {
  const user = await getAuthenticatedUser(req);
  if (!user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }
  const store = await ensureStoreReady();

  const sessions = await Promise.all(
    store.liveSessions.map(async (session) => {
      const unlocked = user
        ? await hasVerifiedActiveEnrollment(user.id, session.courseSlug, user.role, "LIVE")
        : false;
      return {
        id: session.id,
        courseSlug: session.courseSlug,
        courseTitle: "Learnkot Live Class",
        title: session.title,
        description: session.description,
        startsAt: session.startsAt,
        durationMin: session.durationMin,
        platform: session.platform,
        hostName: session.hostName,
        unlocked,
      };
    })
  );

  const livePassExpiresAt = user ? await getActiveLivePassExpiry(user.id) : null;

  return NextResponse.json({ sessions, livePassExpiresAt });
}

/**
 * POST /api/live — Issues a server-signed Zoom Meeting SDK JWT or Google Meet URL
 * ONLY if the requesting user holds a verified active enrollment on the backend.
 */
export async function POST(req: Request) {
  const cookieStore = await cookies();
  if (!verifyCsrfDoubleSubmit(req, cookieStore.get(CSRF_NONCE_COOKIE)?.value)) {
    return NextResponse.json({ error: "Invalid security origin or CSRF token" }, { status: 403 });
  }

  const user = await getAuthenticatedUser(req);
  if (!user) {
    return NextResponse.json({ error: "Sign in required to join live classes" }, { status: 401 });
  }

  const ip = getClientIp(req.headers);
  const rl = checkRateLimit(`live-join:${user.id}:${ip}`, 30, 15 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many live join requests" }, { status: 429 });
  }

  const body = await req.json().catch(() => null);
  const sessionId = typeof body?.sessionId === "string" ? body.sessionId.trim() : "";
  const store = await ensureStoreReady();
  const session = store.liveSessions.find((s) => s.id === sessionId);

  if (!session) {
    return NextResponse.json({ error: "Live session not found" }, { status: 404 });
  }

  const allowed = await hasVerifiedActiveEnrollment(
    user.id,
    session.courseSlug,
    user.role,
    "LIVE"
  );
  if (!allowed) {
    await recordAuditLog({
      actorId: user.id,
      actorEmail: user.email,
      action: "LIVE_JOIN_BLOCKED",
      resource: "LiveSession",
      resourceId: session.id,
      ipAddress: getClientIp(req.headers),
      details: `Blocked un-enrolled join attempt for ${session.courseSlug}`,
    });
    return NextResponse.json(
      { error: "Verified paid enrollment required to join this live class." },
      { status: 403 }
    );
  }

  // Record attendance
  if (!store.attendance.some((a) => a.sessionId === session.id && a.userId === user.id)) {
    store.attendance.push({
      sessionId: session.id,
      userId: user.id,
      joinedAt: new Date().toISOString(),
      provider: session.platform,
    });
    await flushStoreToSupabase(store);
  }

  await recordAuditLog({
    actorId: user.id,
    actorEmail: user.email,
    action: "LIVE_CLASS_JOIN_ISSUED",
    resource: "LiveSession",
    resourceId: session.id,
    ipAddress: getClientIp(req.headers),
    details: `Issued ${session.platform} access for ${session.courseSlug}`,
  });

  if (session.platform === "ZOOM") {
    const zoom = generateZoomMeetingSignature({
      meetingNumber: session.zoomMeetingId || "84291047712",
      role: user.role === "ADMIN" || user.role === "INSTRUCTOR" ? 1 : 0,
    });
    return NextResponse.json({
      platform: "ZOOM",
      zoom,
      passcode: session.zoomPasscode || null,
      joinUrl: session.zoomJoinUrl || `https://zoom.us/wc/join/${zoom.meetingNumber}`,
    });
  }

  const meet = getGoogleMeetSessionLink({
    sessionId: session.id,
    meetCode: session.meetCode,
    studentEmail: user.email,
  });
  return NextResponse.json({
    platform: "GOOGLE_MEET",
    meet,
    joinUrl: session.meetUrl || meet.joinUrl,
  });
}
