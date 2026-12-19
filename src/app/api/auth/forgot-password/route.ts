import { NextResponse } from "next/server";
import { z } from "zod";
import { createOtp, verifyAndConsumeOtp } from "@/lib/auth";
import { ensureStoreReady, flushStoreToSupabase, recordAuditLog } from "@/lib/db";
import { sendCyberLynxEmail } from "@/lib/email";
import { checkRateLimit, getClientIp, hashPassword, verifyCsrfOrigin } from "@/lib/security";

const RequestResetSchema = z.object({
  email: z.string().trim().email(),
});

const ConfirmResetSchema = z.object({
  email: z.string().trim().email(),
  code: z.string().trim().length(6),
  newPassword: z.string().min(8).max(128),
});

export async function POST(req: Request) {
  if (!verifyCsrfOrigin(req.headers)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }
  const ip = getClientIp(req.headers);
  const rl = checkRateLimit(`forgot:${ip}`, 6, 15 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many reset requests" }, { status: 429 });
  }

  try {
    const body = await req.json();
    const parsed = RequestResetSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Enter a valid email" }, { status: 400 });
    }

    const email = parsed.data.email.toLowerCase();
    const store = await ensureStoreReady();
    const user = store.users.find((u) => u.email === email);

    let devOtpHint: string | undefined;
    if (user) {
      const otp = await createOtp(email, "RESET_PASSWORD", user.id);
      await sendCyberLynxEmail({
        to: email,
        subject: "CyberLynx Password Reset Code",
        html: `<p>Use OTP <strong>${otp}</strong> to reset your CyberLynx password. Valid for 10 minutes.</p>`,
      });
      if (process.env.NODE_ENV !== "production" && !process.env.RESEND_API_KEY) {
        devOtpHint = otp;
      }
    }

    return NextResponse.json({
      ok: true,
      message: "If that account exists, a 6-digit password reset code has been sent.",
      ...(devOtpHint ? { devOtpHint } : {}),
    });
  } catch {
    return NextResponse.json({ error: "Failed to start password reset" }, { status: 500 });
  }
}

export async function PUT(req: Request) {
  if (!verifyCsrfOrigin(req.headers)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }
  const ip = getClientIp(req.headers);
  const rl = checkRateLimit(`forgot-confirm:${ip}`, 8, 15 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many reset verification attempts. Please wait." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  try {
    const body = await req.json();
    const parsed = ConfirmResetSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid reset payload" }, { status: 400 });
    }

    const email = parsed.data.email.toLowerCase();
    const emailRl = checkRateLimit(`forgot-confirm:email:${email}`, 5, 15 * 60 * 1000);
    if (!emailRl.allowed) {
      return NextResponse.json(
        { error: "Too many failed attempts for this email. Request a new code later." },
        { status: 429, headers: { "Retry-After": String(emailRl.retryAfterSec) } }
      );
    }

    const valid = await verifyAndConsumeOtp(email, "RESET_PASSWORD", parsed.data.code);
    if (!valid) {
      return NextResponse.json({ error: "Invalid or expired reset code" }, { status: 400 });
    }

    const store = await ensureStoreReady();
    const user = store.users.find((u) => u.email === email);
    if (!user) {
      return NextResponse.json({ error: "Invalid or expired reset code" }, { status: 400 });
    }

    user.passwordHash = await hashPassword(parsed.data.newPassword);
    // Revoke active refresh tokens on password change
    const nowIso = new Date().toISOString();
    for (const rt of store.refreshTokens) {
      if (rt.userId === user.id && !rt.revokedAt) rt.revokedAt = nowIso;
    }
    await flushStoreToSupabase(store);

    await recordAuditLog({
      actorId: user.id,
      actorEmail: user.email,
      action: "PASSWORD_RESET_COMPLETED",
      resource: "User",
      resourceId: user.id,
      ipAddress: getClientIp(req.headers),
      details: "Password reset via OTP and existing refresh sessions revoked",
    });

    return NextResponse.json({ ok: true, message: "Password updated. You may now sign in." });
  } catch {
    return NextResponse.json({ error: "Password reset failed" }, { status: 500 });
  }
}
