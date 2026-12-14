import { NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth";
import {
  ensureStoreReady,
  getActiveLivePassExpiry,
  hasVerifiedActiveEnrollment,
  persistLocalStore,
  recordAuditLog,
} from "@/lib/db";
import {
  generateZoomMeetingSignature,
  getGoogleMeetSessionLink,
} from "@/lib/media-live";
import { getClientIp, verifyCsrfOrigin } from "@/lib/security";

export async function GET(req: Request) {
  const user = await getAuthenticatedUser(req);
  const store = await ensureStoreReady();

  const sessions = await Promise.all(
    store.liveSessions.map(async (session) => {
      const unlocked = user
        ? await hasVerifiedActiveEnrollment(user.id, session.courseSlug, user.role, "LIVE")
        : false;
      return {
        id: session.id,
        courseSlug: session.courseSlug,
        courseTitle: "CyberLynx Live Class",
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
  if (!verifyCsrfOrigin(req.headers)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }

  const user = await getAuthenticatedUser(req);
  if (!user) {
    return NextResponse.json({ error: "Sign in required to join live classes" }, { status: 401 });
  }

  const body = await req.json();
  const sessionId = String(body?.sessionId || "");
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
    persistLocalStore(store);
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
