import {
  DbAuditLog,
  DbCertificate,
  DbCoupon,
  DbCourseRecord,
  DbEnrollment,
  DbLiveSession,
  DbOtpToken,
  DbPayment,
  DbQuizAttempt,
  DbRefreshToken,
  DbRefund,
  DbStudyMaterial,
  DbUpiProof,
  DbUser,
  DbVideoLecture,
  DbVideoProgress,
  DbWebhookEvent,
  LocalStoreData,
} from "@/lib/db";
import { getSupabaseAdmin } from "@/lib/supabase";

/**
 * Hydrates the in-memory/local store from live Supabase Postgres tables.
 * Uses the server-only service_role client.
 */
export async function loadStoreFromSupabase(): Promise<Partial<LocalStoreData> | null> {
  const sb = getSupabaseAdmin();
  if (!sb) return null;

  try {
    const [
      usersRes,
      coursesRes,
      videosRes,
      materialsRes,
      liveRes,
      enrollmentsRes,
      paymentsRes,
      refundsRes,
      upiProofsRes,
      couponsRes,
      certsRes,
      progressRes,
      quizRes,
      refreshRes,
      otpRes,
      webhookRes,
      attendanceRes,
      auditRes,
    ] = await Promise.all([
      sb.from("clx_users").select("*"),
      sb.from("clx_courses").select("*"),
      sb.from("clx_videos").select("*").order("created_at", { ascending: true }),
      sb.from("clx_materials").select("*").order("created_at", { ascending: false }),
      sb.from("clx_live_sessions").select("*").order("starts_at", { ascending: true }),
      sb.from("clx_enrollments").select("*").order("enrolled_at", { ascending: false }),
      sb.from("clx_payments").select("*").order("created_at", { ascending: false }),
      sb.from("clx_refunds").select("*").order("created_at", { ascending: false }),
      sb.from("clx_upi_proofs").select("*").order("created_at", { ascending: false }),
      sb.from("clx_coupons").select("*"),
      sb.from("clx_certificates").select("*"),
      sb.from("clx_video_progress").select("*"),
      sb.from("clx_quiz_attempts").select("*").order("attempted_at", { ascending: false }),
      sb.from("clx_refresh_tokens").select("*"),
      sb.from("clx_otp_tokens").select("*"),
      sb.from("clx_webhook_events").select("*"),
      sb.from("clx_attendance").select("*"),
      sb.from("clx_audit_logs").select("*").order("created_at", { ascending: false }).limit(100),
    ]);

    if (usersRes.error || coursesRes.error) {
      console.error("[Supabase Hydrate Error]", usersRes.error || coursesRes.error);
      return null;
    }

    const users: DbUser[] = (usersRes.data || []).map((r) => ({
      id: r.id,
      email: r.email,
      username: r.username,
      mobileNumber: r.mobile_number ?? null,
      name: r.name,
      passwordHash: r.password_hash,
      role: r.role,
      emailVerified: Boolean(r.email_verified),
      accountApproved: r.account_approved !== false,
      googleId: r.google_id,
      totpSecret: r.totp_secret,
      totpEnabled: Boolean(r.totp_enabled),
      certifications: Array.isArray(r.certifications) ? r.certifications : [],
      createdAt: r.created_at,
    }));

    const courses: DbCourseRecord[] = (coursesRes.data || []).map((r) => ({
      id: r.id,
      slug: r.slug,
      title: r.title,
      subtitle: r.subtitle,
      description: r.description,
      level: r.level,
      durationWeeks: r.duration_weeks,
      priceInr: r.price_inr,
      priceUsd: r.price_usd,
      category: r.category,
      accent: r.accent,
      instructorName: r.instructor_name,
      instructorCerts: Array.isArray(r.instructor_certs) ? r.instructor_certs : [],
      batchName: r.batch_name,
      batchStart: r.batch_start,
      scheduleText: r.schedule_text,
      seatsLeft: r.seats_left,
      published: Boolean(r.published),
    }));

    const videos: DbVideoLecture[] = (videosRes.data || []).map((r) => ({
      id: r.id,
      courseSlug: r.course_slug,
      moduleIndex: r.module_index,
      lessonIndex: r.lesson_index,
      title: r.title,
      description: r.description,
      durationSec: r.duration_sec,
      storageKey: r.storage_key,
      uploadedFileName: r.uploaded_file_name,
      externalUrl: r.external_url,
      chapters: Array.isArray(r.chapters_json) ? r.chapters_json : [],
      isFreePreview: Boolean(r.is_free_preview),
      createdAt: r.created_at,
    }));

    const materials: DbStudyMaterial[] = (materialsRes.data || []).map((r) => ({
      id: r.id,
      courseSlug: r.course_slug,
      title: r.title,
      kind: r.kind,
      fileSizeKb: r.file_size_kb,
      storageKey: r.storage_key,
      externalUrl: r.external_url,
    }));

    const liveSessions: DbLiveSession[] = (liveRes.data || []).map((r) => ({
      id: r.id,
      courseSlug: r.course_slug,
      courseTitle: r.course_title,
      title: r.title,
      description: r.description,
      startsAt: r.starts_at,
      durationMin: r.duration_min,
      platform: r.platform,
      hostName: r.host_name,
      zoomMeetingId: r.zoom_meeting_id ?? undefined,
      zoomPasscode: r.zoom_passcode ?? undefined,
      zoomJoinUrl: r.zoom_join_url ?? undefined,
      meetCode: r.meet_code ?? undefined,
      meetUrl: r.meet_url ?? undefined,
    }));

    const enrollments: DbEnrollment[] = (enrollmentsRes.data || []).map((r) => ({
      id: r.id,
      userId: r.user_id,
      courseId: r.course_id,
      courseSlug: r.course_slug,
      batchName: r.batch_name,
      paymentId: r.payment_id,
      status: r.status,
      planType: r.plan_type,
      progressPct: r.progress_pct,
      enrolledAt: r.enrolled_at,
      expiresAt: r.expires_at,
    }));

    const payments: DbPayment[] = (paymentsRes.data || []).map((r) => ({
      id: r.id,
      userId: r.user_id,
      courseId: r.course_id,
      courseSlug: r.course_slug,
      gateway: r.gateway,
      gatewayOrderId: r.gateway_order_id,
      gatewayPaymentId: r.gateway_payment_id,
      gatewaySignature: r.gateway_signature,
      amountInr: r.amount_inr,
      amountUsd: r.amount_usd,
      currency: r.currency,
      gstAmountInr: r.gst_amount_inr,
      invoiceNumber: r.invoice_number,
      planType: r.plan_type,
      couponCode: r.coupon_code,
      status: r.status,
      failureReason: r.failure_reason,
      idempotencyKey: r.idempotency_key,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));

    const refunds: DbRefund[] = (refundsRes.data || []).map((r) => ({
      id: r.id,
      paymentId: r.payment_id,
      gatewayRefundId: r.gateway_refund_id,
      amountInr: r.amount_inr,
      reason: r.reason,
      status: r.status,
      requestedBy: r.requested_by,
      processedBy: r.processed_by,
      createdAt: r.created_at,
    }));

    const upiProofs: DbUpiProof[] = (upiProofsRes.data || []).map((r) => ({
      id: r.id,
      userId: r.user_id,
      studentName: r.student_name,
      studentEmail: r.student_email,
      courseSlug: r.course_slug,
      amountInr: r.amount_inr,
      utrNumber: r.utr_number,
      qrReference: r.qr_reference ?? null,
      imageSha256: r.image_sha256 ?? null,
      screenshotLink: r.screenshot_link,
      storedFileName: r.stored_file_name,
      status: r.status,
      reviewedBy: r.reviewed_by,
      createdAt: r.created_at,
    }));

    const coupons: DbCoupon[] = (couponsRes.data || []).map((r) => ({
      id: r.id,
      code: r.code,
      discountPct: r.discount_pct,
      maxDiscountInr: r.max_discount_inr,
      usageLimit: r.usage_limit,
      usedCount: r.used_count,
      active: Boolean(r.active),
    }));

    const certificates: DbCertificate[] = (certsRes.data || []).map((r) => ({
      id: r.id,
      userId: r.user_id,
      userName: r.user_name,
      courseId: r.course_id,
      courseSlug: r.course_slug,
      courseTitle: r.course_title,
      code: r.code,
      issuedAt: r.issued_at,
    }));

    const videoProgress: DbVideoProgress[] = (progressRes.data || []).map((r) => ({
      userId: r.user_id,
      videoId: r.video_id,
      courseSlug: r.course_slug,
      positionSec: r.position_sec,
      completed: Boolean(r.completed),
      updatedAt: r.updated_at,
    }));

    const quizAttempts: DbQuizAttempt[] = (quizRes.data || []).map((r) => ({
      id: r.id,
      quizId: r.quiz_id,
      courseSlug: r.course_slug,
      userId: r.user_id,
      score: r.score,
      passed: Boolean(r.passed),
      attemptedAt: r.attempted_at,
    }));

    const refreshTokens: DbRefreshToken[] = (refreshRes.data || []).map((r) => ({
      id: r.id,
      userId: r.user_id,
      tokenHash: r.token_hash,
      expiresAt: r.expires_at,
      revokedAt: r.revoked_at,
      ipAddress: r.ip_address,
      userAgent: r.user_agent,
    }));

    const otpTokens: DbOtpToken[] = (otpRes.data || []).map((r) => ({
      id: r.id,
      email: r.email,
      userId: r.user_id,
      codeHash: r.code_hash,
      purpose: r.purpose,
      expiresAt: r.expires_at,
      usedAt: r.used_at,
    }));

    const webhookEvents: DbWebhookEvent[] = (webhookRes.data || []).map((r) => ({
      id: r.id,
      gateway: r.gateway,
      eventId: r.event_id,
      eventType: r.event_type,
      processedAt: r.processed_at,
    }));

    const attendance = (attendanceRes.data || []).map((r) => ({
      sessionId: r.session_id,
      userId: r.user_id,
      joinedAt: r.joined_at,
      provider: r.provider,
    }));

    const auditLogs: DbAuditLog[] = (auditRes.data || []).map((r) => ({
      id: r.id,
      actorId: r.actor_id,
      actorEmail: r.actor_email,
      action: r.action,
      resource: r.resource,
      resourceId: r.resource_id,
      ipAddress: r.ip_address,
      details: r.details,
      createdAt: r.created_at,
    }));

    return {
      users,
      courses,
      videos,
      materials,
      liveSessions,
      enrollments,
      payments,
      refunds,
      upiProofs,
      coupons,
      certificates,
      videoProgress,
      quizAttempts,
      refreshTokens,
      otpTokens,
      webhookEvents,
      attendance,
      auditLogs,
    };
  } catch (err) {
    console.error("[Supabase Hydrate Exception]", err);
    return null;
  }
}

export async function fetchUsersFromSupabase(): Promise<DbUser[] | null> {
  const sb = getSupabaseAdmin();
  if (!sb) return null;
  try {
    const { data, error } = await sb.from("clx_users").select("*");
    if (error || !data) return null;
    return data.map((r) => ({
      id: r.id,
      email: r.email,
      username: r.username,
      mobileNumber: r.mobile_number ?? null,
      name: r.name,
      passwordHash: r.password_hash,
      role: r.role,
      emailVerified: Boolean(r.email_verified),
      accountApproved: r.account_approved !== false,
      googleId: r.google_id,
      totpSecret: r.totp_secret,
      totpEnabled: Boolean(r.totp_enabled),
      certifications: Array.isArray(r.certifications) ? r.certifications : [],
      createdAt: r.created_at,
    }));
  } catch {
    return null;
  }
}

/**
 * Syncs store state cleanly to Supabase Postgres tables.
 */
export async function syncStoreToSupabase(store: LocalStoreData): Promise<void> {
  const sb = getSupabaseAdmin();
  if (!sb) return;

  try {
    if (store.users.length) {
      await sb.from("clx_users").upsert(
        store.users.map((u) => ({
          id: u.id,
          email: u.email,
          username: u.username ?? null,
          mobile_number: u.mobileNumber ?? null,
          name: u.name,
          password_hash: u.passwordHash,
          role: u.role,
          email_verified: u.emailVerified,
          account_approved: u.accountApproved !== false,
          google_id: u.googleId,
          totp_secret: u.totpSecret,
          totp_enabled: u.totpEnabled,
          certifications: u.certifications,
          created_at: u.createdAt,
        })),
        { onConflict: "id" }
      );
    }

    if (store.courses.length) {
      await sb.from("clx_courses").upsert(
        store.courses.map((c) => ({
          id: c.id,
          slug: c.slug,
          title: c.title,
          subtitle: c.subtitle,
          description: c.description,
          level: c.level,
          duration_weeks: c.durationWeeks,
          price_inr: c.priceInr,
          price_usd: c.priceUsd,
          category: c.category,
          accent: c.accent,
          instructor_name: c.instructorName,
          instructor_certs: c.instructorCerts,
          batch_name: c.batchName,
          batch_start: c.batchStart,
          schedule_text: c.scheduleText,
          seats_left: c.seatsLeft,
          published: c.published,
        })),
        { onConflict: "id" }
      );
    }
    const courseIds = store.courses.map((c) => c.id);
    if (courseIds.length) {
      await sb.from("clx_courses").delete().not("id", "in", `(${courseIds.map((id) => `"${id}"`).join(",")})`);
    } else {
      await sb.from("clx_courses").delete().neq("id", "");
    }

    if (store.videos.length) {
      await sb.from("clx_videos").upsert(
        store.videos.map((v) => ({
          id: v.id,
          course_slug: v.courseSlug,
          module_index: v.moduleIndex,
          lesson_index: v.lessonIndex,
          title: v.title,
          description: v.description,
          duration_sec: v.durationSec,
          storage_key: v.storageKey,
          uploaded_file_name: v.uploadedFileName ?? null,
          external_url: v.externalUrl ?? null,
          chapters_json: v.chapters,
          is_free_preview: v.isFreePreview,
          created_at: v.createdAt,
        })),
        { onConflict: "id" }
      );
    }
    // Remove deleted videos from Supabase
    const videoIds = store.videos.map((v) => v.id);
    if (videoIds.length) {
      await sb.from("clx_videos").delete().not("id", "in", `(${videoIds.map((id) => `"${id}"`).join(",")})`);
    } else {
      await sb.from("clx_videos").delete().neq("id", "");
    }

    if (store.materials.length) {
      await sb.from("clx_materials").upsert(
        store.materials.map((m) => ({
          id: m.id,
          course_slug: m.courseSlug,
          title: m.title,
          kind: m.kind,
          file_size_kb: m.fileSizeKb,
          storage_key: m.storageKey,
          external_url: m.externalUrl ?? null,
        })),
        { onConflict: "id" }
      );
    }
    const matIds = store.materials.map((m) => m.id);
    if (matIds.length) {
      await sb.from("clx_materials").delete().not("id", "in", `(${matIds.map((id) => `"${id}"`).join(",")})`);
    } else {
      await sb.from("clx_materials").delete().neq("id", "");
    }

    if (store.liveSessions.length) {
      await sb.from("clx_live_sessions").upsert(
        store.liveSessions.map((s) => ({
          id: s.id,
          course_slug: s.courseSlug,
          course_title: s.courseTitle,
          title: s.title,
          description: s.description,
          starts_at: s.startsAt,
          duration_min: s.durationMin,
          platform: s.platform,
          host_name: s.hostName,
          zoom_meeting_id: s.zoomMeetingId ?? null,
          zoom_passcode: s.zoomPasscode ?? null,
          zoom_join_url: s.zoomJoinUrl ?? null,
          meet_code: s.meetCode ?? null,
          meet_url: s.meetUrl ?? null,
        })),
        { onConflict: "id" }
      );
    }
    const liveIds = store.liveSessions.map((s) => s.id);
    if (liveIds.length) {
      await sb.from("clx_live_sessions").delete().not("id", "in", `(${liveIds.map((id) => `"${id}"`).join(",")})`);
    }

    if (store.payments.length) {
      await sb.from("clx_payments").upsert(
        store.payments.map((p) => ({
          id: p.id,
          user_id: p.userId,
          course_id: p.courseId,
          course_slug: p.courseSlug,
          gateway: p.gateway,
          gateway_order_id: p.gatewayOrderId,
          gateway_payment_id: p.gatewayPaymentId,
          gateway_signature: p.gatewaySignature,
          amount_inr: p.amountInr,
          amount_usd: p.amountUsd,
          currency: p.currency,
          gst_amount_inr: p.gstAmountInr,
          invoice_number: p.invoiceNumber,
          plan_type: p.planType,
          coupon_code: p.couponCode,
          status: p.status,
          failure_reason: p.failureReason,
          idempotency_key: p.idempotencyKey,
          created_at: p.createdAt,
          updated_at: p.updatedAt,
        })),
        { onConflict: "id" }
      );
    }

    if (store.enrollments.length) {
      await sb.from("clx_enrollments").upsert(
        store.enrollments.map((e) => ({
          id: e.id,
          user_id: e.userId,
          course_id: e.courseId,
          course_slug: e.courseSlug,
          batch_name: e.batchName,
          payment_id: e.paymentId,
          status: e.status,
          plan_type: e.planType,
          progress_pct: e.progressPct,
          enrolled_at: e.enrolledAt,
          expires_at: e.expiresAt,
        })),
        { onConflict: "id" }
      );
    }

    if (store.upiProofs.length) {
      await sb.from("clx_upi_proofs").upsert(
        store.upiProofs.map((p) => ({
          id: p.id,
          user_id: p.userId,
          student_name: p.studentName,
          student_email: p.studentEmail,
          course_slug: p.courseSlug,
          amount_inr: p.amountInr,
          utr_number: p.utrNumber,
          qr_reference: p.qrReference ?? null,
          image_sha256: p.imageSha256 ?? null,
          screenshot_link: p.screenshotLink,
          stored_file_name: p.storedFileName,
          status: p.status,
          reviewed_by: p.reviewedBy,
          created_at: p.createdAt,
        })),
        { onConflict: "id" }
      );
    }

    if (store.refunds.length) {
      await sb.from("clx_refunds").upsert(
        store.refunds.map((r) => ({
          id: r.id,
          payment_id: r.paymentId,
          gateway_refund_id: r.gatewayRefundId,
          amount_inr: r.amountInr,
          reason: r.reason,
          status: r.status,
          requested_by: r.requestedBy,
          processed_by: r.processedBy,
          created_at: r.createdAt,
        })),
        { onConflict: "id" }
      );
    }

    if (store.coupons.length) {
      await sb.from("clx_coupons").upsert(
        store.coupons.map((c) => ({
          id: c.id,
          code: c.code,
          discount_pct: c.discountPct,
          max_discount_inr: c.maxDiscountInr,
          usage_limit: c.usageLimit,
          used_count: c.usedCount,
          active: c.active,
        })),
        { onConflict: "id" }
      );
    }

    if (store.certificates.length) {
      await sb.from("clx_certificates").upsert(
        store.certificates.map((c) => ({
          id: c.id,
          user_id: c.userId,
          user_name: c.userName,
          course_id: c.courseId,
          course_slug: c.courseSlug,
          course_title: c.courseTitle,
          code: c.code,
          issued_at: c.issuedAt,
        })),
        { onConflict: "id" }
      );
    }

    if (store.videoProgress.length) {
      await sb.from("clx_video_progress").upsert(
        store.videoProgress.map((p) => ({
          id: `${p.userId}_${p.videoId}`,
          user_id: p.userId,
          video_id: p.videoId,
          course_slug: p.courseSlug,
          position_sec: p.positionSec,
          completed: p.completed,
          updated_at: p.updatedAt,
        })),
        { onConflict: "user_id,video_id" }
      );
    }

    if (store.quizAttempts.length) {
      await sb.from("clx_quiz_attempts").upsert(
        store.quizAttempts.map((q) => ({
          id: q.id,
          quiz_id: q.quizId,
          course_slug: q.courseSlug,
          user_id: q.userId,
          score: q.score,
          passed: q.passed,
          attempted_at: q.attemptedAt,
        })),
        { onConflict: "id" }
      );
    }

    if (store.refreshTokens.length) {
      await sb.from("clx_refresh_tokens").upsert(
        store.refreshTokens.map((t) => ({
          id: t.id,
          user_id: t.userId,
          token_hash: t.tokenHash,
          expires_at: t.expiresAt,
          revoked_at: t.revokedAt,
          ip_address: t.ipAddress,
          user_agent: t.userAgent,
        })),
        { onConflict: "id" }
      );
    }

    if (store.otpTokens.length) {
      await sb.from("clx_otp_tokens").upsert(
        store.otpTokens.map((o) => ({
          id: o.id,
          email: o.email,
          user_id: o.userId,
          code_hash: o.codeHash,
          purpose: o.purpose,
          expires_at: o.expiresAt,
          used_at: o.usedAt,
        })),
        { onConflict: "id" }
      );
    }

    if (store.webhookEvents.length) {
      await sb.from("clx_webhook_events").upsert(
        store.webhookEvents.map((w) => ({
          id: w.id,
          gateway: w.gateway,
          event_id: w.eventId,
          event_type: w.eventType,
          processed_at: w.processedAt,
        })),
        { onConflict: "id" }
      );
    }

    if (store.attendance.length) {
      await sb.from("clx_attendance").upsert(
        store.attendance.map((a) => ({
          id: `${a.sessionId}_${a.userId}`,
          session_id: a.sessionId,
          user_id: a.userId,
          provider: a.provider,
          joined_at: a.joinedAt,
        })),
        { onConflict: "session_id,user_id" }
      );
    }

    if (store.auditLogs.length) {
      await sb.from("clx_audit_logs").upsert(
        store.auditLogs.slice(0, 50).map((l) => ({
          id: l.id,
          actor_id: l.actorId,
          actor_email: l.actorEmail,
          action: l.action,
          resource: l.resource,
          resource_id: l.resourceId,
          ip_address: l.ipAddress,
          details: l.details,
          created_at: l.createdAt,
        })),
        { onConflict: "id" }
      );
    }
  } catch (err) {
    console.error("[Supabase Sync Error]", err);
  }
}
