import { NextResponse } from "next/server";
import { z } from "zod";
import {
  issueSessionTokens,
  setAuthCookies,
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

const LoginSchema = z.object({
  identifier: z.string().trim().min(2).max(160).optional(),
  email: z.string().trim().min(2).max(160).optional(),
  mobileNumber: z.string().trim().min(10).max(20).optional(),
  password: z.string().min(1),
});

const DUMMY_ARGON2_HASH =
  "$argon2id$v=19$m=19456,t=2,p=1$c29tZXNhbHQxMjM0NTY3OA$aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";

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
      return NextResponse.json({ error: "Invalid login credentials" }, { status: 400 });
    }

    const rawId = (
      parsed.data.identifier ||
      parsed.data.mobileNumber ||
      parsed.data.email ||
      ""
    ).trim();
    if (!rawId) {
      return NextResponse.json(
        { error: "Mobile number, email, or username is required" },
        { status: 400 }
      );
    }

    const acctRl = checkRateLimit(`login:acct:${rawId.toLowerCase()}`, 8, 15 * 60 * 1000);
    if (!acctRl.allowed) {
      return NextResponse.json(
        { error: "Too many login attempts for this account. Please wait before retrying." },
        { status: 429, headers: { "Retry-After": String(acctRl.retryAfterSec) } }
      );
    }

    const store = await refreshUsersFromStore();
    const user = findUserByIdentifier(store.users, rawId);

    if (!user || !user.passwordHash || user.role !== "STUDENT") {
      await verifyPassword(DUMMY_ARGON2_HASH, parsed.data.password).catch(() => {});
      await recordAuditLog({
        actorEmail: rawId.toLowerCase(),
        action: "LOGIN_FAILED_UNKNOWN_USER",
        resource: "Auth",
        ipAddress: ip,
        details: "Login denied on student portal endpoint",
      });
      return NextResponse.json(
        { error: "Invalid mobile number / email or password" },
        { status: 401 }
      );
    }

    const ok = await verifyPassword(user.passwordHash, parsed.data.password);
    if (!ok) {
      await recordAuditLog({
        actorId: user.id,
        actorEmail: user.email,
        action: "LOGIN_FAILED",
        resource: "Auth",
        ipAddress: ip,
        details: "Invalid password attempt",
      });
      return NextResponse.json(
        { error: "Invalid mobile number / email or password" },
        { status: 401 }
      );
    }

    if (user.accountApproved === false) {
      await recordAuditLog({
        actorId: user.id,
        actorEmail: user.email,
        action: "LOGIN_REJECTED_NOT_APPROVED",
        resource: "Auth",
        ipAddress: ip,
        details: "Login blocked because account approval is disabled",
      });
      return NextResponse.json(
        { error: "Your account is awaiting admin approval or has been suspended." },
        { status: 403 }
      );
    }

    const { accessToken, refreshToken } = await issueSessionTokens(user, {
      ipAddress: ip,
      userAgent: req.headers.get("user-agent"),
    });
    await setAuthCookies(accessToken, refreshToken);

    await recordAuditLog({
      actorId: user.id,
      actorEmail: user.email,
      action: "LOGIN_APPROVED",
      resource: "Auth",
      ipAddress: ip,
      details: `Database details verified & login approved (${user.role})`,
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
        totpEnabled: user.totpEnabled,
      },
    });
  } catch (err) {
    console.error("Login error:", err);
    return NextResponse.json({ error: "Authentication error" }, { status: 500 });
  }
}
