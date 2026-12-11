import { NextResponse } from "next/server";
import { z } from "zod";
import {
  issueSessionTokens,
  setAuthCookies,
  verifyTotpCode,
} from "@/lib/auth";
import { ensureStoreReady, recordAuditLog } from "@/lib/db";
import {
  checkRateLimit,
  getClientIp,
  verifyCsrfOrigin,
  verifyPassword,
} from "@/lib/security";

const LoginSchema = z.object({
  identifier: z.string().trim().min(2).max(160).optional(),
  email: z.string().trim().min(2).max(160).optional(),
  password: z.string().min(1),
  totpCode: z.string().optional(),
});

export async function POST(req: Request) {
  if (!verifyCsrfOrigin(req.headers)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }

  const ip = getClientIp(req.headers);
  const rl = checkRateLimit(`login:${ip}`, 15, 15 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many login attempts. Please wait before retrying." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  try {
    const body = await req.json();
    const parsed = LoginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid credentials" }, { status: 400 });
    }

    const rawId = (parsed.data.identifier || parsed.data.email || "").trim().toLowerCase();
    if (!rawId) {
      return NextResponse.json({ error: "Email or username is required" }, { status: 400 });
    }

    const store = await ensureStoreReady();
    const user = store.users.find(
      (u) => u.email.toLowerCase() === rawId || (u.username && u.username.toLowerCase() === rawId)
    );

    if (!user || !user.passwordHash) {
      return NextResponse.json({ error: "Invalid username/email or password" }, { status: 401 });
    }

    const ok = await verifyPassword(user.passwordHash, parsed.data.password);
    if (!ok) {
      await recordAuditLog({
        actorEmail: rawId,
        action: "LOGIN_FAILED",
        resource: "Auth",
        ipAddress: ip,
        details: "Invalid password attempt",
      });
      return NextResponse.json({ error: "Invalid username/email or password" }, { status: 401 });
    }

    // Enforce Admin 2FA when enabled
    if (user.role === "ADMIN" && user.totpEnabled && user.totpSecret) {
      if (!parsed.data.totpCode) {
        return NextResponse.json(
          { requires2FA: true, message: "Enter 6-digit Admin TOTP authenticator code." },
          { status: 403 }
        );
      }
      if (!verifyTotpCode(user.totpSecret, parsed.data.totpCode)) {
        return NextResponse.json(
          { error: "Invalid 2FA authenticator code", requires2FA: true },
          { status: 401 }
        );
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
      action: "LOGIN_SUCCESS",
      resource: "Auth",
      ipAddress: ip,
      details: `Signed in as ${user.role}`,
    });

    return NextResponse.json({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        emailVerified: user.emailVerified,
        totpEnabled: user.totpEnabled,
      },
    });
  } catch (err) {
    console.error("Login error:", err);
    return NextResponse.json({ error: "Authentication error" }, { status: 500 });
  }
}
