import crypto from "crypto";
import { NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth";
import { ensureStoreReady, flushStoreToSupabase, persistLocalStore, recordAuditLog, Role } from "@/lib/db";
import { getClientIp, sanitizePlainText, verifyCsrfOrigin } from "@/lib/security";
import { isSupabaseAdminConfigured } from "@/lib/supabase";

export async function GET(req: Request) {
  const user = await getAuthenticatedUser(req);
  if (!user || user.role !== "ADMIN") {
    return NextResponse.json({ error: "Admin role required" }, { status: 403 });
  }

  const store = await ensureStoreReady();
  const capturedPayments = store.payments.filter((p) => p.status === "CAPTURED");
  const totalRevenueInr = capturedPayments.reduce((acc, p) => acc + p.amountInr, 0) / 100;

  return NextResponse.json({
    supabaseConnected: isSupabaseAdminConfigured(),
    metrics: {
      totalUsers: store.users.length,
      activeEnrollments: store.enrollments.filter((e) => e.status === "ACTIVE").length,
      totalRevenueInr,
      pendingRefunds: store.refunds.filter((r) => r.status === "REQUESTED").length,
      pendingUpiProofs: store.upiProofs.filter((p) => p.status === "PENDING").length,
      totalAttendance: store.attendance.length,
      totalVideos: store.videos.length,
      totalLiveSessions: store.liveSessions.length,
    },
    courses: store.courses,
    videos: store.videos,
    materials: store.materials,
    users: store.users.map((u) => ({
      id: u.id,
      email: u.email,
      username: u.username ?? null,
      name: u.name,
      role: u.role,
      emailVerified: u.emailVerified,
      totpEnabled: u.totpEnabled,
      createdAt: u.createdAt,
    })),
    enrollments: store.enrollments,
    payments: store.payments,
    refunds: store.refunds,
    upiProofs: store.upiProofs,
    coupons: store.coupons,
    liveSessions: store.liveSessions,
    auditLogs: store.auditLogs.slice(0, 60),
  });
}

export async function POST(req: Request) {
  if (!verifyCsrfOrigin(req.headers)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }
  const user = await getAuthenticatedUser(req);
  if (!user || user.role !== "ADMIN") {
    return NextResponse.json({ error: "Admin role required" }, { status: 403 });
  }

  const body = await req.json();
  const action = String(body?.action || "");
  const store = await ensureStoreReady();
  const ip = getClientIp(req.headers);

  if (action === "create-coupon") {
    const code = sanitizePlainText(String(body?.code || ""), 24).toUpperCase();
    const discountPct = Math.min(90, Math.max(5, Number(body?.discountPct || 15)));
    if (!code) return NextResponse.json({ error: "Coupon code required" }, { status: 400 });

    const coupon = {
      id: `coupon-${crypto.randomUUID()}`,
      code,
      discountPct,
      maxDiscountInr: Number(body?.maxDiscountInr || 5000),
      usageLimit: Number(body?.usageLimit || 200),
      usedCount: 0,
      active: true,
    };
    store.coupons.unshift(coupon);
    persistLocalStore(store);

    await recordAuditLog({
      actorId: user.id,
      actorEmail: user.email,
      action: "ADMIN_COUPON_CREATED",
      resource: "Coupon",
      resourceId: coupon.id,
      ipAddress: ip,
      details: `Created coupon ${code} (${discountPct}% off)`,
    });
    return NextResponse.json({ coupon });
  }

  if (action === "toggle-coupon") {
    const coupon = store.coupons.find((c) => c.id === String(body?.couponId || ""));
    if (!coupon) return NextResponse.json({ error: "Coupon not found" }, { status: 404 });
    coupon.active = !coupon.active;
    persistLocalStore(store);
    return NextResponse.json({ coupon });
  }

  if (action === "process-refund") {
    const refundId = String(body?.refundId || "");
    const decision = body?.decision === "REJECT" ? "FAILED" : "PROCESSED";
    const refund = store.refunds.find((r) => r.id === refundId);
    if (!refund) return NextResponse.json({ error: "Refund not found" }, { status: 404 });

    refund.status = decision;
    refund.processedBy = user.email;

    if (decision === "PROCESSED") {
      refund.gatewayRefundId = `rfnd_clx_${crypto.randomBytes(5).toString("hex")}`;
      const pay = store.payments.find((p) => p.id === refund.paymentId);
      if (pay) {
        pay.status = "REFUNDED";
        pay.updatedAt = new Date().toISOString();
      }
      const enr = store.enrollments.find((e) => e.paymentId === refund.paymentId);
      if (enr) enr.status = "REFUNDED";
    }
    persistLocalStore(store);

    await recordAuditLog({
      actorId: user.id,
      actorEmail: user.email,
      action: `ADMIN_REFUND_${decision}`,
      resource: "Refund",
      resourceId: refund.id,
      ipAddress: ip,
      details: `Admin ${decision} refund ${refund.id}`,
    });
    return NextResponse.json({ refund });
  }

  if (action === "create-live-session") {
    const courseSlug = String(body?.courseSlug || "ethical-hacking");
    const course = store.courses.find((c) => c.slug === courseSlug);
    const platform = (body?.platform === "GOOGLE_MEET" ? "GOOGLE_MEET" : "ZOOM") as
      | "ZOOM"
      | "GOOGLE_MEET";
    const meetingLink = String(body?.meetingLink || "").trim();

    if (meetingLink) {
      try {
        const u = new URL(meetingLink);
        if (u.protocol !== "https:" && u.protocol !== "http:") {
          return NextResponse.json({ error: "Invalid meeting URL protocol" }, { status: 400 });
        }
      } catch {
        return NextResponse.json({ error: "Please enter a valid Zoom or Google Meet URL" }, { status: 400 });
      }
    }

    const session = {
      id: `live-${crypto.randomUUID().slice(0, 8)}`,
      courseSlug,
      courseTitle: course?.title || "Ethical Hacking",
      title: sanitizePlainText(String(body?.title || "Live Cyber Defense Lab"), 120),
      description: sanitizePlainText(
        String(body?.description || "Instructor-led live attack and defense session"),
        300
      ),
      startsAt: String(body?.startsAt || new Date(Date.now() + 86400000).toISOString()),
      durationMin: Math.max(15, Number(body?.durationMin || 90)),
      platform,
      hostName: sanitizePlainText(String(body?.hostName || "CyberLynx Faculty"), 80),
      zoomMeetingId:
        platform === "ZOOM"
          ? sanitizePlainText(String(body?.zoomMeetingId || ""), 20) ||
            String(crypto.randomInt(80000000000, 89999999999))
          : undefined,
      zoomPasscode:
        platform === "ZOOM" && body?.zoomPasscode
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
      action: "ADMIN_LIVE_SESSION_CREATED",
      resource: "LiveSession",
      resourceId: session.id,
      ipAddress: ip,
      details: `Shared ${session.platform} live class: ${session.title}`,
    });
    return NextResponse.json({ session });
  }

  if (action === "delete-live-session") {
    const id = String(body?.sessionId || "");
    store.liveSessions = store.liveSessions.filter((s) => s.id !== id);
    persistLocalStore(store);
    await recordAuditLog({
      actorId: user.id,
      actorEmail: user.email,
      action: "ADMIN_LIVE_SESSION_DELETED",
      resource: "LiveSession",
      resourceId: id,
      ipAddress: ip,
      details: `Removed live session ${id}`,
    });
    return NextResponse.json({ ok: true });
  }

  if (action === "delete-video") {
    const videoId = String(body?.videoId || "");
    store.videos = store.videos.filter((v) => v.id !== videoId);
    persistLocalStore(store);
    await recordAuditLog({
      actorId: user.id,
      actorEmail: user.email,
      action: "ADMIN_VIDEO_DELETED",
      resource: "VideoLecture",
      resourceId: videoId,
      ipAddress: ip,
      details: `Deleted lecture ${videoId}`,
    });
    return NextResponse.json({ ok: true });
  }

  if (action === "toggle-video-preview") {
    const video = store.videos.find((v) => v.id === String(body?.videoId || ""));
    if (!video) return NextResponse.json({ error: "Video not found" }, { status: 404 });
    video.isFreePreview = !video.isFreePreview;
    persistLocalStore(store);
    return NextResponse.json({ video });
  }

  if (action === "create-material") {
    const courseSlug = String(body?.courseSlug || "ethical-hacking");
    const title = sanitizePlainText(String(body?.title || ""), 120);
    const kind = (["PDF", "SLIDES", "CHEATSHEET", "LAB_GUIDE"].includes(String(body?.kind))
      ? String(body?.kind)
      : "PDF") as "PDF" | "SLIDES" | "CHEATSHEET" | "LAB_GUIDE";
    const externalUrl = String(body?.externalUrl || "").trim() || null;
    if (!title) return NextResponse.json({ error: "Material title required" }, { status: 400 });

    const mat = {
      id: `mat-${crypto.randomUUID().slice(0, 8)}`,
      courseSlug,
      title,
      kind,
      fileSizeKb: Math.max(50, Number(body?.fileSizeKb || 512)),
      storageKey: `materials/${courseSlug}-${Date.now()}.pdf`,
      externalUrl,
    };
    store.materials.unshift(mat);
    persistLocalStore(store);
    return NextResponse.json({ material: mat });
  }

  if (action === "delete-material") {
    const materialId = String(body?.materialId || "");
    store.materials = store.materials.filter((m) => m.id !== materialId);
    persistLocalStore(store);
    return NextResponse.json({ ok: true });
  }

  if (action === "update-course") {
    const courseSlug = String(body?.courseSlug || "");
    const course = store.courses.find((c) => c.slug === courseSlug);
    if (!course) return NextResponse.json({ error: "Course not found" }, { status: 404 });

    if (body?.title) course.title = sanitizePlainText(String(body.title), 100);
    if (body?.subtitle) course.subtitle = sanitizePlainText(String(body.subtitle), 200);
    if (body?.batchName) course.batchName = sanitizePlainText(String(body.batchName), 60);
    if (body?.scheduleText) course.scheduleText = sanitizePlainText(String(body.scheduleText), 100);
    if (body?.priceInr !== undefined) course.priceInr = Math.max(10, Number(body.priceInr));
    if (body?.seatsLeft !== undefined) course.seatsLeft = Math.max(0, Number(body.seatsLeft));
    if (body?.published !== undefined) course.published = Boolean(body.published);

    persistLocalStore(store);
    await recordAuditLog({
      actorId: user.id,
      actorEmail: user.email,
      action: "ADMIN_COURSE_UPDATED",
      resource: "Course",
      resourceId: course.id,
      ipAddress: ip,
      details: `Updated ${course.slug} (₹${course.priceInr}, batch ${course.batchName})`,
    });
    return NextResponse.json({ course });
  }

  if (action === "update-user-role") {
    const target = store.users.find((u) => u.id === String(body?.userId || ""));
    const newRole = String(body?.role || "STUDENT") as Role;
    if (!target || !["STUDENT", "INSTRUCTOR", "ADMIN"].includes(newRole)) {
      return NextResponse.json({ error: "Invalid user or role" }, { status: 400 });
    }
    target.role = newRole;
    persistLocalStore(store);
    await recordAuditLog({
      actorId: user.id,
      actorEmail: user.email,
      action: "ADMIN_ROLE_UPDATED",
      resource: "User",
      resourceId: target.id,
      ipAddress: ip,
      details: `Changed ${target.email} role to ${newRole}`,
    });
    return NextResponse.json({ ok: true });
  }

  if (action === "grant-enrollment") {
    const email = String(body?.email || "").trim().toLowerCase();
    const courseSlug = String(body?.courseSlug || "ethical-hacking");
    const planType = (["ONE_TIME", "MONTHLY", "YEARLY", "LIVE_24H"].includes(String(body?.planType))
      ? String(body?.planType)
      : "ONE_TIME") as "ONE_TIME" | "MONTHLY" | "YEARLY" | "LIVE_24H";

    const target = store.users.find((u) => u.email.toLowerCase() === email);
    if (!target) {
      return NextResponse.json({ error: "No user found with that email" }, { status: 404 });
    }

    const now = Date.now();
    const expiresAt =
      planType === "LIVE_24H"
        ? new Date(now + 24 * 60 * 60 * 1000).toISOString()
        : planType === "MONTHLY"
        ? new Date(now + 30 * 24 * 60 * 60 * 1000).toISOString()
        : planType === "YEARLY"
        ? new Date(now + 365 * 24 * 60 * 60 * 1000).toISOString()
        : null;

    const course = store.courses.find((c) => c.slug === courseSlug);
    const enrollment = {
      id: `enr-${crypto.randomUUID()}`,
      userId: target.id,
      courseId: course?.id || courseSlug,
      courseSlug,
      batchName: course?.batchName || "Admin Granted",
      paymentId: null,
      status: "ACTIVE" as const,
      planType,
      progressPct: 0,
      enrolledAt: new Date(now).toISOString(),
      expiresAt,
    };
    store.enrollments.unshift(enrollment);
    persistLocalStore(store);

    await recordAuditLog({
      actorId: user.id,
      actorEmail: user.email,
      action: "ADMIN_ENROLLMENT_GRANTED",
      resource: "Enrollment",
      resourceId: enrollment.id,
      ipAddress: ip,
      details: `Granted ${planType} access for ${courseSlug} to ${email}`,
    });
    return NextResponse.json({ enrollment });
  }

  if (action === "revoke-enrollment") {
    const enr = store.enrollments.find((e) => e.id === String(body?.enrollmentId || ""));
    if (!enr) return NextResponse.json({ error: "Enrollment not found" }, { status: 404 });
    enr.status = "REVOKED";
    persistLocalStore(store);
    await recordAuditLog({
      actorId: user.id,
      actorEmail: user.email,
      action: "ADMIN_ENROLLMENT_REVOKED",
      resource: "Enrollment",
      resourceId: enr.id,
      ipAddress: ip,
      details: `Revoked enrollment ${enr.id} (${enr.courseSlug})`,
    });
    return NextResponse.json({ ok: true });
  }

  if (action === "review-upi-proof") {
    const proofId = String(body?.proofId || "");
    const decision = body?.decision === "REJECT" ? "REJECTED" : "APPROVED";
    const proof = store.upiProofs.find((p) => p.id === proofId);
    if (!proof) return NextResponse.json({ error: "UPI proof not found" }, { status: 404 });

    proof.status = decision;
    proof.reviewedBy = user.email;

    if (decision === "APPROVED") {
      const targetUser = store.users.find(
        (u) => u.email.toLowerCase() === proof.studentEmail.toLowerCase()
      );
      if (targetUser) {
        const now = Date.now();
        const planType =
          proof.courseSlug === "live-24h"
            ? ("LIVE_24H" as const)
            : proof.courseSlug === "all-access-monthly"
            ? ("MONTHLY" as const)
            : proof.courseSlug === "annual-pro-pass"
            ? ("YEARLY" as const)
            : ("ONE_TIME" as const);
        const expiresAt =
          planType === "LIVE_24H"
            ? new Date(now + 24 * 60 * 60 * 1000).toISOString()
            : planType === "MONTHLY"
            ? new Date(now + 30 * 24 * 60 * 60 * 1000).toISOString()
            : planType === "YEARLY"
            ? new Date(now + 365 * 24 * 60 * 60 * 1000).toISOString()
            : null;

        const existingEnr = store.enrollments.find((e) =>
          planType === "LIVE_24H"
            ? e.userId === targetUser.id && e.planType === "LIVE_24H"
            : e.userId === targetUser.id && e.courseSlug === proof.courseSlug
        );
        if (existingEnr) {
          existingEnr.status = "ACTIVE";
          existingEnr.expiresAt = expiresAt;
        } else {
          const course = store.courses.find((c) => c.slug === proof.courseSlug);
          store.enrollments.unshift({
            id: `enr-${crypto.randomUUID()}`,
            userId: targetUser.id,
            courseId: course?.id || proof.courseSlug,
            courseSlug: proof.courseSlug,
            batchName:
              course?.batchName ||
              (planType === "LIVE_24H" ? "24h Live Pass" : "All-Access Pass"),
            paymentId: null,
            status: "ACTIVE",
            planType,
            progressPct: 0,
            enrolledAt: new Date(now).toISOString(),
            expiresAt,
          });
        }
      }
    }

    await flushStoreToSupabase(store);
    await recordAuditLog({
      actorId: user.id,
      actorEmail: user.email,
      action: `ADMIN_UPI_PROOF_${decision}`,
      resource: "UpiProof",
      resourceId: proof.id,
      ipAddress: ip,
      details: `Admin ${decision} QR proof for ${proof.studentEmail} (${proof.courseSlug})`,
    });
    return NextResponse.json({ proof });
  }

  return NextResponse.json({ error: "Unsupported admin action" }, { status: 400 });
}
