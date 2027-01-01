import crypto from "crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  getAuthenticatedUser,
  issueSessionTokens,
  LEGACY_REFRESH_COOKIE_NAME,
  REFRESH_COOKIE_NAME,
  setAuthCookies,
  verifyRefreshToken,
  verifyTotpCode,
} from "@/lib/auth";
import { flushStoreToSupabase, recordAuditLog, refreshUsersFromStore } from "@/lib/db";
import {
  checkRateLimit,
  CSRF_NONCE_COOKIE,
  getClientIp,
  sha256Hex,
  verifyCsrfDoubleSubmit,
} from "@/lib/security";

/**
 * GET /api/auth/me — returns current authenticated user (or silently refreshes via valid refresh cookie)
 */
export async function GET(req: Request) {
  let user = await getAuthenticatedUser(req);

  if (!user && !req.headers.get("authorization")) {
    const cookieStore = await cookies();
    const rawRefresh =
      cookieStore.get(REFRESH_COOKIE_NAME)?.value ??
      cookieStore.get(LEGACY_REFRESH_COOKIE_NAME)?.value;
    if (rawRefresh) {
      const decoded = await verifyRefreshToken(rawRefresh);
      if (decoded) {
        const store = await refreshUsersFromStore();
        const tokenHash = sha256Hex(rawRefresh);
        const existingRecord = store.refreshTokens.find(
          (t) => t.id === decoded.jti && t.tokenHash === tokenHash
        );
        const isTrackedValid =
          existingRecord &&
          !existingRecord.revokedAt &&
          new Date(existingRecord.expiresAt).getTime() > Date.now();
        const canStatelessStudentRefresh =
          !existingRecord &&
          decoded.role === "STUDENT" &&
          decoded.emailVerified === true &&
          Boolean(decoded.email);

        if (isTrackedValid || canStatelessStudentRefresh) {
          let dbUser =
            store.users.find(
              (u) =>
                u.id === decoded.sub ||
                (decoded.role === "STUDENT" &&
                  decoded.email &&
                  u.email.toLowerCase() === decoded.email.toLowerCase())
            ) ?? null;

          if (!dbUser && canStatelessStudentRefresh && decoded.email) {
            dbUser = {
              id: decoded.sub,
              email: decoded.email.toLowerCase(),
              username: null,
              mobileNumber: null,
              name: decoded.name || decoded.email.split("@")[0] || "Student",
              passwordHash: null,
              role: "STUDENT",
              emailVerified: true,
              accountApproved: true,
              freeLivePassExpiresAt: decoded.freeLiveUntil ?? null,
              googleId: null,
              totpSecret: null,
              totpEnabled: false,
              certifications: [],
              createdAt: new Date().toISOString(),
            };
            store.users.push(dbUser);
          }

          if (dbUser && dbUser.accountApproved !== false) {
            if (existingRecord) {
              existingRecord.revokedAt = new Date().toISOString();
              await flushStoreToSupabase(store);
            }
            const tokens = await issueSessionTokens(dbUser, {
              ipAddress: getClientIp(req.headers),
              userAgent: req.headers.get("user-agent"),
            });
            await setAuthCookies(tokens.accessToken, tokens.refreshToken);
            user = dbUser;
          }
        }
      }
    }
  }

  if (!user) {
    return NextResponse.json({ user: null });
  }
  return NextResponse.json({
    user: {
      id: user.id,
      email: user.email,
      mobileNumber: user.mobileNumber ?? null,
      name: user.name,
      role: user.role,
      emailVerified: user.emailVerified,
      accountApproved: user.accountApproved !== false,
      totpEnabled: user.totpEnabled,
    },
  });
}

/**
 * POST /api/auth/me — Admin 2FA enrollment/verification helper
 */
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
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  const ip = getClientIp(req.headers);
  const rl = checkRateLimit(`admin-2fa:${user.id}:${ip}`, 10, 15 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many 2FA requests" }, { status: 429 });
  }

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  const store = await refreshUsersFromStore();
  const dbUser = store.users.find((u) => u.id === user.id);
  if (!dbUser) {
    return NextResponse.json({ error: "Account not found" }, { status: 404 });
  }

  if (body?.action === "setup-2fa") {
    const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
    let secret = "";
    const bytes = crypto.randomBytes(20);
    for (let i = 0; i < 16; i++) {
      secret += alphabet[bytes[i] % alphabet.length];
    }
    dbUser.totpSecret = secret;
    await flushStoreToSupabase(store);
    await recordAuditLog({
      actorId: dbUser.id,
      actorEmail: dbUser.email,
      action: "ADMIN_2FA_SETUP_STARTED",
      resource: "User",
      resourceId: dbUser.id,
      ipAddress: ip,
      details: "Admin initialized TOTP 2FA secret",
    });

    const otpAuthUrl = `otpauth://totp/Learnkot:${encodeURIComponent(
      dbUser.email
    )}?secret=${secret}&issuer=Learnkot`;
    return NextResponse.json({ secret, otpAuthUrl });
  }

  if (body?.action === "enable-2fa") {
    const code = String(body?.code || "").trim();
    if (!/^\d{6}$/.test(code) || !dbUser.totpSecret || !verifyTotpCode(dbUser.totpSecret, code)) {
      return NextResponse.json({ error: "Invalid TOTP verification code" }, { status: 400 });
    }
    dbUser.totpEnabled = true;
    const nowIso = new Date().toISOString();
    for (const rt of store.refreshTokens) {
      if (rt.userId === dbUser.id && !rt.revokedAt) rt.revokedAt = nowIso;
    }
    await flushStoreToSupabase(store);
    await recordAuditLog({
      actorId: dbUser.id,
      actorEmail: dbUser.email,
      action: "ADMIN_2FA_ENABLED",
      resource: "User",
      resourceId: dbUser.id,
      ipAddress: getClientIp(req.headers),
      details: "Admin enabled TOTP 2FA",
    });
    return NextResponse.json({ totpEnabled: true });
  }

  return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
}
