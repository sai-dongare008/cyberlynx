import { NextResponse } from "next/server";
import { z } from "zod";
import {
  issueSessionTokens,
  setAuthCookies,
  verifyTotpCode,
} from "@/lib/auth";
import {
  findUserByIdentifier,
  recordAuditLog,
  refreshUsersFromStore,
} from "@/lib/db";
import {
  checkLoginAttemptLimit,
  clearLoginAttemptLimits,
  LOGIN_MAX_ATTEMPTS,
  recordFailedLoginAndGetRemaining,
} from "@/lib/login-guard";
import {
  getClientIp,
  verifyCsrfOrigin,
  verifyPassword,
} from "@/lib/security";

const AdminLoginSchema = z.object({
  identifier: z.string().trim().min(2).max(160),
  password: z.string().min(1).max(256),
  totpCode: z.string().max(16).optional(),
});

const DUMMY_ARGON2_HASH =
  "$argon2id$v=19$m=19456,t=2,p=1$c29tZXNhbHQxMjM0NTY3OA$aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";

export async function POST(req: Request) {
  if (!verifyCsrfOrigin(req.headers)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }

  const ip = getClientIp(req.headers);

  try {
    const body = await req.json().catch(() => null);
    const parsed = AdminLoginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid admin credentials" }, { status: 400 });
    }

    const rawId = parsed.data.identifier.trim();
    const guard = await checkLoginAttemptLimit({
      portal: "admin",
      ip,
      identifier: rawId,
      failAction: "ADMIN_LOGIN_FAILED",
      successAction: "ADMIN_LOGIN_APPROVED",
      maxAttempts: LOGIN_MAX_ATTEMPTS,
    });
    if (!guard.allowed) {
      return NextResponse.json(
        {
          error: `Too many failed login attempts. Try again in ${Math.max(
            1,
            Math.ceil(guard.retryAfterSec / 60)
          )} min.`,
          locked: true,
          retryAfterSec: guard.retryAfterSec,
          remainingAttempts: 0,
          maxAttempts: guard.maxAttempts,
        },
        { status: 429, headers: { "Retry-After": String(guard.retryAfterSec) } }
      );
    }

    const store = await refreshUsersFromStore();
    const user = findUserByIdentifier(store.users, rawId);

    if (!user || user.role !== "ADMIN" || !user.passwordHash) {
      await verifyPassword(DUMMY_ARGON2_HASH, parsed.data.password).catch(() => {});
      const outcome = await recordFailedLoginAndGetRemaining({
        portal: "admin",
        ip,
        identifier: rawId,
        failAction: "ADMIN_LOGIN_FAILED",
        successAction: "ADMIN_LOGIN_APPROVED",
        resource: "AdminAuth",
        details: "Admin login denied: invalid credentials or non-admin account",
      });
      if (outcome.locked) {
        return NextResponse.json(
          {
            error: "Too many failed login attempts. Account sign-in temporarily locked for 15 minutes.",
            locked: true,
            retryAfterSec: outcome.retryAfterSec,
            remainingAttempts: 0,
            maxAttempts: LOGIN_MAX_ATTEMPTS,
          },
          { status: 429, headers: { "Retry-After": String(outcome.retryAfterSec) } }
        );
      }
      return NextResponse.json(
        {
          error: "Invalid admin username or password",
          remainingAttempts: outcome.remainingAttempts,
          maxAttempts: LOGIN_MAX_ATTEMPTS,
        },
        { status: 401 }
      );
    }

    const ok = await verifyPassword(user.passwordHash, parsed.data.password);
    if (!ok) {
      const outcome = await recordFailedLoginAndGetRemaining({
        portal: "admin",
        ip,
        identifier: rawId,
        userId: user.id,
        failAction: "ADMIN_LOGIN_FAILED",
        successAction: "ADMIN_LOGIN_APPROVED",
        resource: "AdminAuth",
        details: "Invalid admin password attempt",
      });
      if (outcome.locked) {
        return NextResponse.json(
          {
            error: "Too many failed login attempts. Account sign-in temporarily locked for 15 minutes.",
            locked: true,
            retryAfterSec: outcome.retryAfterSec,
            remainingAttempts: 0,
            maxAttempts: LOGIN_MAX_ATTEMPTS,
          },
          { status: 429, headers: { "Retry-After": String(outcome.retryAfterSec) } }
        );
      }
      return NextResponse.json(
        {
          error: "Invalid admin username or password",
          remainingAttempts: outcome.remainingAttempts,
          maxAttempts: LOGIN_MAX_ATTEMPTS,
        },
        { status: 401 }
      );
    }

    if (user.accountApproved === false) {
      return NextResponse.json(
        { error: "Admin account is suspended." },
        { status: 403 }
      );
    }

    if (user.totpEnabled && user.totpSecret) {
      if (!parsed.data.totpCode) {
        return NextResponse.json(
          { requires2FA: true, message: "Enter 6-digit Admin TOTP authenticator code." },
          { status: 403 }
        );
      }
      if (!verifyTotpCode(user.totpSecret, parsed.data.totpCode)) {
        const outcome = await recordFailedLoginAndGetRemaining({
          portal: "admin",
          ip,
          identifier: rawId,
          userId: user.id,
          failAction: "ADMIN_LOGIN_FAILED",
          successAction: "ADMIN_LOGIN_APPROVED",
          resource: "AdminAuth",
          details: "Invalid admin 2FA code attempt",
        });
        if (outcome.locked) {
          return NextResponse.json(
            {
              error: "Too many failed 2FA attempts. Temporarily locked for 15 minutes.",
              locked: true,
              retryAfterSec: outcome.retryAfterSec,
              remainingAttempts: 0,
              maxAttempts: LOGIN_MAX_ATTEMPTS,
            },
            { status: 429, headers: { "Retry-After": String(outcome.retryAfterSec) } }
          );
        }
        return NextResponse.json(
          {
            error: "Invalid 2FA authenticator code",
            requires2FA: true,
            remainingAttempts: outcome.remainingAttempts,
            maxAttempts: LOGIN_MAX_ATTEMPTS,
          },
          { status: 401 }
        );
      }
    }

    clearLoginAttemptLimits({ portal: "admin", ip, identifier: rawId });
    const { accessToken, refreshToken } = await issueSessionTokens(user, {
      ipAddress: ip,
      userAgent: req.headers.get("user-agent"),
    });
    await setAuthCookies(accessToken, refreshToken);

    await recordAuditLog({
      actorId: user.id,
      actorEmail: user.email,
      action: "ADMIN_LOGIN_APPROVED",
      resource: "AdminAuth",
      ipAddress: ip,
      details: "Admin session started via dedicated admin login",
    });

    return NextResponse.json({
      approved: true,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
      },
    });
  } catch (err) {
    console.error("Admin login error:", err);
    return NextResponse.json({ error: "Admin login failed" }, { status: 500 });
  }
}
