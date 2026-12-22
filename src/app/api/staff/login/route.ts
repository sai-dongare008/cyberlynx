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
  checkRateLimit,
  getClientIp,
  verifyCsrfOrigin,
  verifyPassword,
} from "@/lib/security";

const StaffLoginSchema = z.object({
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
  const rl = checkRateLimit(`staff-login:${ip}`, 12, 15 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many staff login attempts. Please wait before retrying." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  try {
    const body = await req.json().catch(() => null);
    const parsed = StaffLoginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid staff credentials" }, { status: 400 });
    }

    const rawId = parsed.data.identifier.trim();
    const acctRl = checkRateLimit(`staff-login:acct:${rawId.toLowerCase()}`, 8, 15 * 60 * 1000);
    if (!acctRl.allowed) {
      return NextResponse.json(
        { error: "Too many login attempts for this account. Please wait before retrying." },
        { status: 429, headers: { "Retry-After": String(acctRl.retryAfterSec) } }
      );
    }

    const store = await refreshUsersFromStore();
    const user = findUserByIdentifier(store.users, rawId);

    if (
      !user ||
      !user.passwordHash ||
      (user.role !== "INSTRUCTOR" && user.role !== "ADMIN")
    ) {
      await verifyPassword(DUMMY_ARGON2_HASH, parsed.data.password).catch(() => {});
      await recordAuditLog({
        actorEmail: rawId.toLowerCase(),
        action: "STAFF_LOGIN_FAILED",
        resource: "StaffAuth",
        ipAddress: ip,
        details: "Staff login denied: invalid credentials or non-staff account",
      });
      return NextResponse.json(
        { error: "Invalid staff email / username or password" },
        { status: 401 }
      );
    }

    const ok = await verifyPassword(user.passwordHash, parsed.data.password);
    if (!ok) {
      await recordAuditLog({
        actorId: user.id,
        actorEmail: user.email,
        action: "STAFF_LOGIN_FAILED",
        resource: "StaffAuth",
        ipAddress: ip,
        details: "Invalid staff password attempt",
      });
      return NextResponse.json(
        { error: "Invalid staff email / username or password" },
        { status: 401 }
      );
    }

    if (user.accountApproved === false) {
      return NextResponse.json(
        { error: "Your staff account is suspended." },
        { status: 403 }
      );
    }

    if (user.role === "ADMIN" && user.totpEnabled && user.totpSecret) {
      if (!parsed.data.totpCode) {
        return NextResponse.json(
          { requires2FA: true, message: "Enter 6-digit authenticator code." },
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
      action: "STAFF_LOGIN_APPROVED",
      resource: "StaffAuth",
      ipAddress: ip,
      details: `Staff session started (${user.role})`,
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
    console.error("Staff login error:", err);
    return NextResponse.json({ error: "Staff login failed" }, { status: 500 });
  }
}
