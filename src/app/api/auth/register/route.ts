import crypto from "crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  createOtp,
  issueSessionTokens,
  setAuthCookies,
} from "@/lib/auth";
import {
  doesMobileMatch,
  flushStoreToSupabase,
  normalizeMobileNumber,
  recordAuditLog,
  refreshUsersFromStore,
} from "@/lib/db";
import { sendCyberLynxEmail } from "@/lib/email";
import {
  checkRateLimit,
  getClientIp,
  hashPassword,
  sanitizePlainText,
  verifyCsrfOrigin,
} from "@/lib/security";

const RegisterSchema = z.object({
  name: z.string().trim().min(2).max(80),
  mobileNumber: z.string().trim().min(10).max(20),
  email: z.string().trim().email().max(160),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(128),
});

export async function POST(req: Request) {
  if (!verifyCsrfOrigin(req.headers)) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  }

  const ip = getClientIp(req.headers);
  const rl = checkRateLimit(`register:${ip}`, 10, 15 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many registration attempts. Please try again later." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  try {
    const body = await req.json();
    const parsed = RegisterSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid input" },
        { status: 400 }
      );
    }

    const normalizedMobile = normalizeMobileNumber(parsed.data.mobileNumber);
    if (!normalizedMobile) {
      return NextResponse.json(
        { error: "Enter a valid 10–15 digit mobile number." },
        { status: 400 }
      );
    }

    const store = await refreshUsersFromStore();
    const email = parsed.data.email.toLowerCase();

    if (store.users.some((u) => u.email.toLowerCase() === email)) {
      return NextResponse.json(
        { error: "An account with this email already exists." },
        { status: 409 }
      );
    }

    if (store.users.some((u) => doesMobileMatch(u.mobileNumber, normalizedMobile))) {
      return NextResponse.json(
        { error: "An account with this mobile number already exists." },
        { status: 409 }
      );
    }

    const passwordHash = await hashPassword(parsed.data.password);
    const hasEmailProvider = Boolean(process.env.RESEND_API_KEY);
    const isDevNoResend =
      process.env.NODE_ENV !== "production" && !hasEmailProvider;

    const user = {
      id: `usr-${crypto.randomUUID()}`,
      email,
      username: null,
      mobileNumber: normalizedMobile,
      name: sanitizePlainText(parsed.data.name, 80),
      passwordHash,
      role: "STUDENT" as const,
      emailVerified: !hasEmailProvider && process.env.NODE_ENV === "production",
      accountApproved: true,
      googleId: null,
      totpSecret: null,
      totpEnabled: false,
      certifications: [],
      createdAt: new Date().toISOString(),
    };

    store.users.push(user);
    await flushStoreToSupabase(store);

    let devOtpHint: string | undefined;
    if (hasEmailProvider || isDevNoResend) {
      const otp = await createOtp(email, "VERIFY_EMAIL", user.id);
      await sendCyberLynxEmail({
        to: email,
        subject: "Verify your CyberLynx Academy account",
        html: `<p>Welcome to CyberLynx, ${user.name}.</p><p>Your 6-digit verification code is: <strong>${otp}</strong> (expires in 10 minutes).</p>`,
      });
      if (isDevNoResend) {
        devOtpHint = otp;
      }
    }

    const { accessToken, refreshToken } = await issueSessionTokens(user, {
      ipAddress: ip,
      userAgent: req.headers.get("user-agent"),
    });
    await setAuthCookies(accessToken, refreshToken);

    await recordAuditLog({
      actorId: user.id,
      actorEmail: user.email,
      action: "USER_REGISTERED",
      resource: "User",
      resourceId: user.id,
      ipAddress: ip,
      details: `Registered with mobile ${normalizedMobile} and stored in database.`,
    });

    return NextResponse.json(
      {
        user: {
          id: user.id,
          email: user.email,
          mobileNumber: user.mobileNumber,
          name: user.name,
          role: user.role,
          emailVerified: user.emailVerified,
          accountApproved: user.accountApproved,
        },
        requiresOtpVerification: hasEmailProvider || isDevNoResend,
        ...(devOtpHint ? { devOtpHint } : {}),
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("Register error:", err);
    return NextResponse.json({ error: "Registration failed" }, { status: 500 });
  }
}
