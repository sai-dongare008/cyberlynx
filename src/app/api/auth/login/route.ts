import { NextResponse } from "next/server";
import { z } from "zod";
import { issueSessionTokens, setAuthCookies } from "@/lib/auth";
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

const StudentLoginSchema = z.object({
  loginId: z.string().trim().min(2).max(160).optional(),
  identifier: z.string().trim().min(2).max(160).optional(),
  password: z.string().min(1).max(256),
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
    const parsed = StudentLoginSchema.safeParse(body);
    const rawId = (parsed.success ? parsed.data.loginId || parsed.data.identifier || "" : "").trim();
    if (!parsed.success || rawId.length < 2) {
      return NextResponse.json(
        { error: "Enter valid Login ID and Password." },
        { status: 400 }
      );
    }
    const guard = await checkLoginAttemptLimit({
      portal: "student",
      ip,
      identifier: rawId,
      failAction: "STUDENT_LOGIN_FAILED",
      successAction: "STUDENT_LOGIN_APPROVED",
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

    const passwordOk = user?.passwordHash
      ? await verifyPassword(user.passwordHash, parsed.data.password)
      : await verifyPassword(DUMMY_ARGON2_HASH, parsed.data.password).then(() => false);

    if (!user || !passwordOk || user.role !== "STUDENT") {
      const outcome = await recordFailedLoginAndGetRemaining({
        portal: "student",
        ip,
        identifier: rawId,
        failAction: "STUDENT_LOGIN_FAILED",
        successAction: "STUDENT_LOGIN_APPROVED",
        resource: "Auth",
        details: "Student login denied: invalid credentials or non-student account",
      });
      if (outcome.locked) {
        return NextResponse.json(
          {
            error: "Too many failed login attempts. Account login temporarily locked for 15 minutes.",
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
          error: `Invalid Login ID or Password. ${outcome.remainingAttempts} attempt${
            outcome.remainingAttempts === 1 ? "" : "s"
          } left.`,
          remainingAttempts: outcome.remainingAttempts,
          maxAttempts: LOGIN_MAX_ATTEMPTS,
        },
        { status: 401 }
      );
    }

    if (user.accountApproved === false) {
      await recordAuditLog({
        actorId: user.id,
        actorEmail: user.email,
        action: "STUDENT_LOGIN_SUSPENDED",
        resource: "Auth",
        resourceId: user.id,
        ipAddress: ip,
        details: "Suspended student attempted login",
      });
      return NextResponse.json(
        { error: "Your account has been suspended by an administrator." },
        { status: 403 }
      );
    }

    clearLoginAttemptLimits({ portal: "student", ip, identifier: rawId });
    clearLoginAttemptLimits({ portal: "student", ip, identifier: user.email });

    const { accessToken, refreshToken } = await issueSessionTokens(user, {
      ipAddress: ip,
      userAgent: req.headers.get("user-agent"),
    });
    await setAuthCookies(accessToken, refreshToken);

    await recordAuditLog({
      actorId: user.id,
      actorEmail: user.email,
      action: "STUDENT_LOGIN_APPROVED",
      resource: "Auth",
      resourceId: user.id,
      ipAddress: ip,
      details: "Student logged in via credential portal",
    });

    return NextResponse.json({
      approved: true,
      user: {
        id: user.id,
        email: user.email,
        mobileNumber: user.mobileNumber ?? null,
        name: user.name,
        role: user.role,
        emailVerified: user.emailVerified,
        accountApproved: true,
      },
    });
  } catch (err) {
    console.error("[Student Login Error]", err);
    return NextResponse.json(
      { error: "Unable to verify login credentials." },
      { status: 500 }
    );
  }
}
