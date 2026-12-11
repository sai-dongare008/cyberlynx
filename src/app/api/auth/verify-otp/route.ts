import { NextResponse } from "next/server";
import { z } from "zod";
import {
  createOtp,
  issueSessionTokens,
  setAuthCookies,
  verifyAndConsumeOtp,
} from "@/lib/auth";
import { ensureStoreReady, persistLocalStore, recordAuditLog } from "@/lib/db";
import { sendCyberLynxEmail } from "@/lib/email";
import { checkRateLimit, getClientIp, verifyCsrfOrigin } from "@/lib/security";

const VerifySchema = z.object({
  email: z.string().trim().email(),
  code: z.string().trim().length(6),
});

export async function POST(req: Request) {
  if (!verifyCsrfOrigin(req.headers)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }

  const ip = getClientIp(req.headers);
  const rl = checkRateLimit(`verify-otp:${ip}`, 12, 15 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Rate limit exceeded" }, { status: 429 });
  }

  try {
    const body = await req.json();
    const parsed = VerifySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid 6-digit OTP code" }, { status: 400 });
    }

    const email = parsed.data.email.toLowerCase();
    const valid = await verifyAndConsumeOtp(email, "VERIFY_EMAIL", parsed.data.code);
    if (!valid) {
      return NextResponse.json({ error: "Invalid or expired OTP code" }, { status: 400 });
    }

    const store = await ensureStoreReady();
    const user = store.users.find((u) => u.email === email);
    if (!user) {
      return NextResponse.json({ error: "Account not found" }, { status: 404 });
    }

    user.emailVerified = true;
    persistLocalStore(store);

    const { accessToken, refreshToken } = await issueSessionTokens(user, {
      ipAddress: ip,
      userAgent: req.headers.get("user-agent"),
    });
    await setAuthCookies(accessToken, refreshToken);

    await recordAuditLog({
      actorId: user.id,
      actorEmail: user.email,
      action: "EMAIL_OTP_VERIFIED",
      resource: "User",
      resourceId: user.id,
      ipAddress: ip,
      details: "Email verified via 6-digit OTP",
    });

    return NextResponse.json({
      verified: true,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        emailVerified: true,
      },
    });
  } catch {
    return NextResponse.json({ error: "OTP verification failed" }, { status: 500 });
  }
}

export async function PUT(req: Request) {
  if (!verifyCsrfOrigin(req.headers)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }
  const ip = getClientIp(req.headers);
  const rl = checkRateLimit(`resend-otp:${ip}`, 5, 10 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Please wait before resending OTP" }, { status: 429 });
  }

  try {
    const body = await req.json();
    const email = String(body?.email || "").trim().toLowerCase();
    const store = await ensureStoreReady();
    const user = store.users.find((u) => u.email === email);
    if (!user) {
      return NextResponse.json({ ok: true }); // Prevent email enumeration
    }

    const otp = await createOtp(email, "VERIFY_EMAIL", user.id);
    await sendCyberLynxEmail({
      to: email,
      subject: "CyberLynx OTP Verification Code",
      html: `<p>Your new CyberLynx verification code is <strong>${otp}</strong>.</p>`,
    });

    const isDevNoResend =
      process.env.NODE_ENV !== "production" && !process.env.RESEND_API_KEY;
    return NextResponse.json({
      ok: true,
      ...(isDevNoResend ? { devOtpHint: otp } : {}),
    });
  } catch {
    return NextResponse.json({ error: "Failed to resend OTP" }, { status: 500 });
  }
}
