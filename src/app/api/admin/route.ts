import crypto from "crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth";
import {
  doesMobileMatch,
  flushStoreToSupabase,
  LEGACY_SEED_COURSE_IDS,
  normalizeMobileNumber,
  recordAuditLog,
  refreshUsersFromStore,
  Role,
} from "@/lib/db";
import {
  checkRateLimit,
  CSRF_NONCE_COOKIE,
  getClientIp,
  hashPassword,
  sanitizePlainText,
  verifyCsrfDoubleSubmit,
} from "@/lib/security";
import { isFirebaseDbConfigured } from "@/lib/firebase-server";
import { finalizeCapturedPayment, sendGstInvoiceForPayment } from "@/lib/payments";
import { validatePublicHttpsUrl } from "@/lib/safe-url";

export async function GET(req: Request) {
  const user = await getAuthenticatedUser(req);
  if (!user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }
  if (user.role !== "ADMIN") {
    return NextResponse.json({ error: "Admin role required" }, { status: 403 });
  }

  const store = await refreshUsersFromStore();
  const capturedPayments = store.payments.filter((p) => p.status === "CAPTURED");
  const totalRevenueInr = capturedPayments.reduce((acc, p) => acc + p.amountInr, 0) / 100;

  return NextResponse.json({
    firebaseConnected: isFirebaseDbConfigured(),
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
    courses: store.courses.filter((c) => !LEGACY_SEED_COURSE_IDS.has(c.id)),
    videos: store.videos,
    materials: store.materials,
    users: store.users.map((u) => ({
      id: u.id,
      email: u.email,
      username: u.username ?? null,
      mobileNumber: u.mobileNumber ?? null,
      name: u.name,
      role: u.role,
      emailVerified: u.emailVerified,
      accountApproved: u.accountApproved !== false,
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
  const cookieStore = await cookies();
  if (!verifyCsrfDoubleSubmit(req, cookieStore.get(CSRF_NONCE_COOKIE)?.value)) {
    return NextResponse.json({ error: "Invalid security origin or CSRF token" }, { status: 403 });
  }
  const user = await getAuthenticatedUser(req);
  if (!user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }
  if (user.role !== "ADMIN") {
    return NextResponse.json({ error: "Admin role required" }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  const action = String(body?.action || "");
  const store = await refreshUsersFromStore();
  const ip = getClientIp(req.headers);
  const rl = checkRateLimit(`admin-action:${user.id}:${ip}`, 60, 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many admin actions. Please slow down." }, { status: 429 });
  }

  if (action === "create-coupon") {
    const code = sanitizePlainText(String(body?.code || ""), 24).toUpperCase();
    const rawPct = Number(body?.discountPct ?? 15);
    const rawMax = Number(body?.maxDiscountInr ?? 5000);
    const rawLimit = Number(body?.usageLimit ?? 200);
    if (!Number.isFinite(rawPct) || !Number.isFinite(rawMax) || !Number.isFinite(rawLimit)) {
      return NextResponse.json({ error: "Invalid numeric coupon fields" }, { status: 400 });
    }
    const discountPct = Math.min(90, Math.max(5, Math.round(rawPct)));
    if (!code) return NextResponse.json({ error: "Coupon code required" }, { status: 400 });
    if (store.coupons.some((c) => c.code.toUpperCase() === code)) {
      return NextResponse.json({ error: "Coupon code already exists" }, { status: 409 });
    }

    const coupon = {
      id: `coupon-${crypto.randomUUID()}`,
      code,
      discountPct,
      maxDiscountInr: Math.max(0, Math.round(rawMax)),
      usageLimit: Math.max(1, Math.round(rawLimit)),
      usedCount: 0,
      active: true,
    };
    store.coupons.unshift(coupon);
    await flushStoreToSupabase(store);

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
    await flushStoreToSupabase(store);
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
    await flushStoreToSupabase(store);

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
    const courseSlug = String(body?.courseSlug || "live-class");
    const platform = (body?.platform === "GOOGLE_MEET" ? "GOOGLE_MEET" : "ZOOM") as
      | "ZOOM"
      | "GOOGLE_MEET";
    const meetingLink = String(body?.meetingLink || "").trim();

    let safeMeetingLink: string | undefined;
    if (meetingLink) {
      const check = validatePublicHttpsUrl(meetingLink);
      if (!check.ok) {
        return NextResponse.json({ error: check.error }, { status: 400 });
      }
      safeMeetingLink = check.url;
    }

    const rawDuration = Number(body?.durationMin ?? 90);
    const durationMin = Number.isFinite(rawDuration)
      ? Math.min(600, Math.max(15, Math.round(rawDuration)))
      : 90;
    const rawStartsAt = String(body?.startsAt || "").trim();
    const startsAtMs = rawStartsAt ? Date.parse(rawStartsAt) : NaN;
    const startsAt = Number.isFinite(startsAtMs)
      ? new Date(startsAtMs).toISOString()
      : new Date(Date.now() + 86400000).toISOString();

    const session = {
      id: `live-${crypto.randomUUID().slice(0, 8)}`,
      courseSlug,
      courseTitle: "Learnkot Live Class",
      title: sanitizePlainText(String(body?.title || "Live Cyber Defense Lab"), 120),
      description: sanitizePlainText(
        String(body?.description || "Instructor-led live attack and defense session"),
        300
      ),
      startsAt,
      durationMin,
      platform,
      hostName: sanitizePlainText(String(body?.hostName || "Learnkot Faculty"), 80),
      zoomMeetingId:
        platform === "ZOOM"
          ? sanitizePlainText(String(body?.zoomMeetingId || ""), 20).replace(/[^\d]/g, "").slice(0, 15) ||
            String(crypto.randomInt(80000000000, 89999999999))
          : undefined,
      zoomPasscode:
        platform === "ZOOM" && body?.zoomPasscode
          ? sanitizePlainText(String(body.zoomPasscode), 24)
          : undefined,
      zoomJoinUrl: platform === "ZOOM" ? safeMeetingLink : undefined,
      meetCode:
        platform === "GOOGLE_MEET" ? `clx-${crypto.randomBytes(3).toString("hex")}` : undefined,
      meetUrl: platform === "GOOGLE_MEET" ? safeMeetingLink : undefined,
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
    await flushStoreToSupabase(store);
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
    await flushStoreToSupabase(store);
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
    await flushStoreToSupabase(store);
    return NextResponse.json({ video });
  }

  if (action === "create-material") {
    const courseSlug = String(body?.courseSlug || "live-class");
    const title = sanitizePlainText(String(body?.title || ""), 120);
    const kind = (["PDF", "SLIDES", "CHEATSHEET", "LAB_GUIDE"].includes(String(body?.kind))
      ? String(body?.kind)
      : "PDF") as "PDF" | "SLIDES" | "CHEATSHEET" | "LAB_GUIDE";
    const externalUrlRaw = String(body?.externalUrl || "").trim();
    let externalUrl: string | null = null;
    if (externalUrlRaw) {
      const check = validatePublicHttpsUrl(externalUrlRaw);
      if (!check.ok) {
        return NextResponse.json({ error: check.error }, { status: 400 });
      }
      externalUrl = check.url;
    }
    if (!title) return NextResponse.json({ error: "Material title required" }, { status: 400 });

    const rawSizeKb = Number(body?.fileSizeKb ?? 512);
    const fileSizeKb = Number.isFinite(rawSizeKb)
      ? Math.max(50, Math.round(rawSizeKb))
      : 512;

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
    const materialId = String(body?.materialId || "");
    store.materials = store.materials.filter((m) => m.id !== materialId);
    await flushStoreToSupabase(store);
    return NextResponse.json({ ok: true });
  }

  if (action === "create-course") {
    const title = sanitizePlainText(String(body?.title || ""), 100);
    const subtitle = sanitizePlainText(
      String(body?.subtitle || "Instructor-led cybersecurity program"),
      200
    );
    const description = sanitizePlainText(
      String(body?.description || subtitle || "Hands-on cybersecurity training track."),
      500
    );
    const rawLevel = String(body?.level || "Intermediate");
    const level = (
      ["Foundation", "Intermediate", "Advanced"].includes(rawLevel)
        ? rawLevel
        : "Intermediate"
    ) as "Foundation" | "Intermediate" | "Advanced";
    const rawPrice = Number(body?.priceInr ?? 999);
    const rawDuration = Number(body?.durationWeeks ?? 8);
    if (!Number.isFinite(rawPrice) || rawPrice < 10 || !Number.isFinite(rawDuration) || rawDuration < 1) {
      return NextResponse.json({ error: "Enter a valid course price and duration" }, { status: 400 });
    }
    if (!title) {
      return NextResponse.json({ error: "Course title is required" }, { status: 400 });
    }
    const priceInr = Math.round(rawPrice);
    const durationWeeks = Math.min(104, Math.max(1, Math.round(rawDuration)));
    const slugBase =
      title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 48) || "course";
    const slug = `${slugBase}-${crypto.randomBytes(2).toString("hex")}`;
    const course = {
      id: `course-${crypto.randomUUID().slice(0, 8)}`,
      slug,
      title,
      subtitle,
      description,
      level,
      durationWeeks,
      priceInr,
      priceUsd: Math.max(1, Math.round(priceInr / 83)),
      category: sanitizePlainText(String(body?.category || "Cybersecurity"), 60),
      accent: "#6D4AFF",
      instructorName: sanitizePlainText(String(body?.instructorName || "Learnkot Faculty"), 80),
      instructorCerts: ["OSCP", "CEH"],
      batchName: sanitizePlainText(String(body?.batchName || "Live Cohort"), 60),
      batchStart: new Date().toISOString().slice(0, 10),
      scheduleText: sanitizePlainText(String(body?.scheduleText || "Live & Recorded"), 100),
      seatsLeft: 25,
      published: true,
    };
    store.courses.unshift(course);
    await flushStoreToSupabase(store);
    await recordAuditLog({
      actorId: user.id,
      actorEmail: user.email,
      action: "ADMIN_COURSE_CREATED",
      resource: "Course",
      resourceId: course.id,
      ipAddress: ip,
      details: `Published course "${course.title}" (₹${course.priceInr})`,
    });
    return NextResponse.json({ course }, { status: 201 });
  }

  if (action === "delete-course") {
    const courseId = String(body?.courseId || "");
    store.courses = store.courses.filter((c) => c.id !== courseId);
    await flushStoreToSupabase(store);
    await recordAuditLog({
      actorId: user.id,
      actorEmail: user.email,
      action: "ADMIN_COURSE_DELETED",
      resource: "Course",
      resourceId: courseId,
      ipAddress: ip,
      details: `Deleted course ${courseId}`,
    });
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
    if (body?.priceInr !== undefined) {
      const p = Number(body.priceInr);
      if (!Number.isFinite(p) || p < 10) {
        return NextResponse.json({ error: "Invalid priceInr" }, { status: 400 });
      }
      course.priceInr = Math.round(p);
    }
    if (body?.seatsLeft !== undefined) {
      const s = Number(body.seatsLeft);
      if (!Number.isFinite(s) || s < 0) {
        return NextResponse.json({ error: "Invalid seatsLeft" }, { status: 400 });
      }
      course.seatsLeft = Math.round(s);
    }
    if (body?.published !== undefined) course.published = Boolean(body.published);

    await flushStoreToSupabase(store);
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

  if (action === "create-student" || action === "create-user") {
    const rawLoginId = sanitizePlainText(
      String(body?.loginId || body?.username || body?.email || body?.mobileNumber || ""),
      60
    );
    const rawName = sanitizePlainText(String(body?.name || ""), 80);
    const rawEmail = String(body?.email || "").trim().toLowerCase();
    const rawMobile = String(body?.mobileNumber || "").trim();
    const password = String(body?.password || "");

    const loginIdClean = rawLoginId.trim();
    if (!loginIdClean || !/^[a-zA-Z0-9._@+-]{3,60}$/.test(loginIdClean)) {
      return NextResponse.json(
        { error: "Login ID must be 3–60 characters (letters, digits, ., _, -, @, +)." },
        { status: 400 }
      );
    }
    if (password.length < 6 || password.length > 128) {
      return NextResponse.json(
        { error: "Password must be between 6 and 128 characters." },
        { status: 400 }
      );
    }

    const normalizedMobile =
      rawMobile
        ? normalizeMobileNumber(rawMobile)
        : /^\d{10,15}$/.test(loginIdClean.replace(/\D/g, "")) && !loginIdClean.includes("@")
        ? normalizeMobileNumber(loginIdClean)
        : null;
    if (rawMobile && !normalizedMobile) {
      return NextResponse.json(
        { error: "Enter a valid 10-15 digit mobile number" },
        { status: 400 }
      );
    }

    const loginIdIsEmail = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(loginIdClean);
    if (rawEmail && (!/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(rawEmail) || rawEmail.length > 160)) {
      return NextResponse.json({ error: "Enter a valid email address" }, { status: 400 });
    }

    const slugPart =
      loginIdClean
        .toLowerCase()
        .replace(/[^a-z0-9._-]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 32) || "user";
    const effectiveEmail =
      rawEmail ||
      (loginIdIsEmail
        ? loginIdClean.toLowerCase()
        : `${slugPart}-${crypto.randomBytes(2).toString("hex")}@login.learnkot.local`);

    if (
      store.users.some(
        (u) =>
          (u.username && u.username.toLowerCase() === loginIdClean.toLowerCase()) ||
          u.email.toLowerCase() === loginIdClean.toLowerCase() ||
          u.email.toLowerCase() === effectiveEmail
      )
    ) {
      return NextResponse.json({ error: "This Login ID already exists" }, { status: 409 });
    }
    if (normalizedMobile && store.users.some((u) => doesMobileMatch(u.mobileNumber, normalizedMobile))) {
      return NextResponse.json({ error: "Account with this mobile number already exists" }, { status: 409 });
    }

    const createdAtMs = Date.now();
    const nowIso = new Date(createdAtMs).toISOString();
    const freeLivePassExpiresAt = new Date(createdAtMs + 24 * 60 * 60 * 1000).toISOString();

    const studentUser = {
      id: `usr-${crypto.randomUUID()}`,
      email: effectiveEmail,
      username: loginIdClean,
      mobileNumber: normalizedMobile,
      name: rawName || loginIdClean,
      passwordHash: await hashPassword(password),
      role: "STUDENT" as const,
      emailVerified: true,
      accountApproved: true,
      freeLivePassExpiresAt,
      googleId: null,
      totpSecret: null,
      totpEnabled: false,
      certifications: [],
      createdAt: nowIso,
    };
    store.users.push(studentUser);

    // Grant 24-hour free Live Class access automatically to admin-created accounts
    store.enrollments.unshift({
      id: `enr-${crypto.randomUUID()}`,
      userId: studentUser.id,
      courseId: "live-class",
      courseSlug: "live-class",
      batchName: "Admin 24h Free Live Pass",
      paymentId: null,
      status: "ACTIVE" as const,
      planType: "LIVE_24H" as const,
      progressPct: 0,
      enrolledAt: nowIso,
      expiresAt: freeLivePassExpiresAt,
    });

    await flushStoreToSupabase(store);
    await recordAuditLog({
      actorId: user.id,
      actorEmail: user.email,
      action: "ADMIN_STUDENT_CREATED",
      resource: "User",
      resourceId: studentUser.id,
      ipAddress: ip,
      details: `Created Login ID ${loginIdClean} with free 24h live class access until ${freeLivePassExpiresAt}`,
    });
    return NextResponse.json(
      {
        studentUser: {
          id: studentUser.id,
          name: studentUser.name,
          loginId: studentUser.username,
          email: studentUser.email,
          mobileNumber: studentUser.mobileNumber,
          role: studentUser.role,
          freeLivePassExpiresAt,
        },
      },
      { status: 201 }
    );
  }

  if (action === "reset-user-password") {
    const target = store.users.find((u) => u.id === String(body?.userId || ""));
    const newPassword = String(body?.password || "");
    if (!target || target.role === "ADMIN") {
      return NextResponse.json({ error: "Cannot reset admin password here" }, { status: 400 });
    }
    if (newPassword.length < 6 || newPassword.length > 128) {
      return NextResponse.json(
        { error: "New password must be 6–128 characters" },
        { status: 400 }
      );
    }
    target.passwordHash = await hashPassword(newPassword);
    const nowIso = new Date().toISOString();
    for (const rt of store.refreshTokens) {
      if (rt.userId === target.id && !rt.revokedAt) rt.revokedAt = nowIso;
    }
    await flushStoreToSupabase(store);
    await recordAuditLog({
      actorId: user.id,
      actorEmail: user.email,
      action: "ADMIN_USER_PASSWORD_UPDATED",
      resource: "User",
      resourceId: target.id,
      ipAddress: ip,
      details: `Updated password for ${target.username || target.email}`,
    });
    return NextResponse.json({ ok: true });
  }

  if (action === "delete-user") {
    const target = store.users.find((u) => u.id === String(body?.userId || ""));
    if (!target || target.role === "ADMIN") {
      return NextResponse.json({ error: "Cannot delete admin account" }, { status: 400 });
    }
    store.users = store.users.filter((u) => u.id !== target.id);
    store.refreshTokens = store.refreshTokens.filter((rt) => rt.userId !== target.id);
    await flushStoreToSupabase(store);
    await recordAuditLog({
      actorId: user.id,
      actorEmail: user.email,
      action: "ADMIN_USER_DELETED",
      resource: "User",
      resourceId: target.id,
      ipAddress: ip,
      details: `Deleted user ${target.username || target.email}`,
    });
    return NextResponse.json({ ok: true });
  }

  if (action === "create-staff") {
    const name = sanitizePlainText(String(body?.name || ""), 80);
    const email = String(body?.email || "").trim().toLowerCase();
    const username = sanitizePlainText(String(body?.username || ""), 40) || null;
    const password = String(body?.password || "");
    if (
      !name ||
      !/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(email) ||
      email.length > 160 ||
      password.length < 8 ||
      password.length > 128
    ) {
      return NextResponse.json(
        { error: "Name, valid email, and an 8–128 char password are required" },
        { status: 400 }
      );
    }
    if (username && !/^[a-zA-Z0-9._-]{3,40}$/.test(username)) {
      return NextResponse.json(
        { error: "Username may only contain letters, digits, dots, underscores, or hyphens (3–40 chars)" },
        { status: 400 }
      );
    }
    if (store.users.some((u) => u.email.toLowerCase() === email)) {
      return NextResponse.json({ error: "Account with this email already exists" }, { status: 409 });
    }
    if (username && store.users.some((u) => u.username?.toLowerCase() === username.toLowerCase())) {
      return NextResponse.json({ error: "Username is already taken" }, { status: 409 });
    }
    const staffUser = {
      id: `usr-${crypto.randomUUID()}`,
      email,
      username,
      mobileNumber: null,
      name,
      passwordHash: await hashPassword(password),
      role: "INSTRUCTOR" as const,
      emailVerified: true,
      accountApproved: true,
      googleId: null,
      totpSecret: null,
      totpEnabled: false,
      certifications: ["OSCP"],
      createdAt: new Date().toISOString(),
    };
    store.users.push(staffUser);
    await flushStoreToSupabase(store);
    await recordAuditLog({
      actorId: user.id,
      actorEmail: user.email,
      action: "ADMIN_STAFF_CREATED",
      resource: "User",
      resourceId: staffUser.id,
      ipAddress: ip,
      details: `Created staff member ${staffUser.email}`,
    });
    return NextResponse.json({ staffUser: { id: staffUser.id, email: staffUser.email, name: staffUser.name, role: staffUser.role } }, { status: 201 });
  }

  if (action === "update-user-role") {
    const target = store.users.find((u) => u.id === String(body?.userId || ""));
    const newRole = String(body?.role || "STUDENT") as Role;
    if (!target || !["STUDENT", "INSTRUCTOR", "ADMIN"].includes(newRole)) {
      return NextResponse.json({ error: "Invalid user or role" }, { status: 400 });
    }
    if (target.id === user.id && newRole !== "ADMIN") {
      return NextResponse.json({ error: "Cannot demote your own active admin account" }, { status: 400 });
    }
    target.role = newRole;
    const nowIso = new Date().toISOString();
    for (const rt of store.refreshTokens) {
      if (rt.userId === target.id && !rt.revokedAt) rt.revokedAt = nowIso;
    }
    await flushStoreToSupabase(store);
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

  if (action === "toggle-user-approval") {
    const target = store.users.find((u) => u.id === String(body?.userId || ""));
    if (!target || target.role === "ADMIN") {
      return NextResponse.json({ error: "Cannot modify admin approval status" }, { status: 400 });
    }
    target.accountApproved = target.accountApproved === false;
    if (!target.accountApproved) {
      const nowIso = new Date().toISOString();
      for (const rt of store.refreshTokens) {
        if (rt.userId === target.id && !rt.revokedAt) rt.revokedAt = nowIso;
      }
    }
    await flushStoreToSupabase(store);
    await recordAuditLog({
      actorId: user.id,
      actorEmail: user.email,
      action: target.accountApproved ? "ADMIN_USER_APPROVED" : "ADMIN_USER_SUSPENDED",
      resource: "User",
      resourceId: target.id,
      ipAddress: ip,
      details: `${target.accountApproved ? "Approved" : "Suspended"} login access for ${target.email}`,
    });
    return NextResponse.json({ accountApproved: target.accountApproved });
  }

  if (action === "grant-enrollment") {
    const email = String(body?.email || "").trim().toLowerCase();
    const courseSlug = String(body?.courseSlug || "live-class");
    const planType = (["ONE_TIME", "MONTHLY", "YEARLY", "LIVE_24H"].includes(String(body?.planType))
      ? String(body?.planType)
      : "LIVE_24H") as "ONE_TIME" | "MONTHLY" | "YEARLY" | "LIVE_24H";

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
    await flushStoreToSupabase(store);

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
    await flushStoreToSupabase(store);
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
    if (!proof) {
      return NextResponse.json({ error: "UPI proof not found" }, { status: 404 });
    }
    if (proof.status !== "PENDING") {
      return NextResponse.json({ error: "UPI proof has already been reviewed" }, { status: 409 });
    }

    proof.status = decision;
    proof.reviewedBy = user.email;

    let capturedPaymentId: string | null = null;
    let invoiceNumber: string | null = null;

    if (decision === "APPROVED" && proof.qrReference) {
      const linkedPayment = store.payments.find((p) => p.gatewayOrderId === proof.qrReference);
      if (!linkedPayment) {
        return NextResponse.json(
          { error: "Associated payment order not found for this UPI proof" },
          { status: 404 }
        );
      }
      const finalized = await finalizeCapturedPayment({
        gatewayOrderId: proof.qrReference,
        gatewayPaymentId: proof.utrNumber,
        gatewaySignature: "ADMIN_VERIFIED_UTR",
        actorId: user.id,
        actorEmail: user.email,
        ipAddress: ip,
      });
      capturedPaymentId = finalized.payment.id;
      invoiceNumber = finalized.payment.invoiceNumber;

      if (!finalized.alreadyProcessed) {
        const owner = store.users.find((u) => u.id === finalized.payment.userId);
        await sendGstInvoiceForPayment({
          payment: finalized.payment,
          studentName: owner?.name || proof.studentName,
          studentEmail: owner?.email || proof.studentEmail,
        }).catch(() => {});
      }
    } else {
      await flushStoreToSupabase(store);
    }

    await recordAuditLog({
      actorId: user.id,
      actorEmail: user.email,
      action: `ADMIN_UPI_PROOF_${decision}`,
      resource: "UpiProof",
      resourceId: proof.id,
      ipAddress: ip,
      details: `${decision} UPI UTR ${proof.utrNumber} (${proof.studentEmail})${
        invoiceNumber ? ` · Invoice ${invoiceNumber}` : ""
      }`,
    });

    return NextResponse.json({ proof, paymentId: capturedPaymentId, invoiceNumber });
  }

  return NextResponse.json({ error: "Unsupported admin action" }, { status: 400 });
}
