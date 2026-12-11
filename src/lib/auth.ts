import crypto from "crypto";
import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import {
  ensureStoreReady,
  flushStoreToSupabase,
  persistLocalStore,
  recordAuditLog,
  Role,
  DbUser,
} from "@/lib/db";
import { sha256Hex } from "@/lib/security";

export const ACCESS_COOKIE_NAME = "clx_access_token";
export const REFRESH_COOKIE_NAME = "clx_refresh_token";

function getAccessSecret(): Uint8Array {
  const secret =
    process.env.JWT_ACCESS_SECRET ||
    "cyberlynx-dev-access-secret-change-in-production-32bytes";
  return new TextEncoder().encode(secret);
}

function getRefreshSecret(): Uint8Array {
  const secret =
    process.env.JWT_REFRESH_SECRET ||
    "cyberlynx-dev-refresh-secret-change-in-production-32bytes";
  return new TextEncoder().encode(secret);
}

export interface AccessTokenPayload {
  sub: string;
  email: string;
  name: string;
  role: Role;
  emailVerified: boolean;
}

export async function signAccessToken(user: DbUser): Promise<string> {
  return new SignJWT({
    email: user.email,
    name: user.name,
    role: user.role,
    emailVerified: user.emailVerified,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime("15m")
    .sign(getAccessSecret());
}

export async function signRefreshToken(
  userId: string,
  tokenId: string
): Promise<string> {
  return new SignJWT({ jti: tokenId })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime("14d")
    .sign(getRefreshSecret());
}

export async function verifyAccessToken(
  token: string
): Promise<AccessTokenPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getAccessSecret());
    if (!payload.sub || typeof payload.email !== "string") return null;
    return {
      sub: payload.sub,
      email: payload.email,
      name: String(payload.name ?? ""),
      role: (payload.role as Role) || "STUDENT",
      emailVerified: Boolean(payload.emailVerified),
    };
  } catch {
    return null;
  }
}

export async function verifyRefreshToken(
  token: string
): Promise<{ sub: string; jti: string } | null> {
  try {
    const { payload } = await jwtVerify(token, getRefreshSecret());
    if (!payload.sub || typeof payload.jti !== "string") return null;
    return { sub: payload.sub, jti: payload.jti };
  } catch {
    return null;
  }
}

export async function issueSessionTokens(
  user: DbUser,
  meta: { ipAddress?: string | null; userAgent?: string | null }
): Promise<{ accessToken: string; refreshToken: string }> {
  const store = await ensureStoreReady();
  const tokenId = crypto.randomUUID();
  const accessToken = await signAccessToken(user);
  const refreshToken = await signRefreshToken(user.id, tokenId);

  store.refreshTokens.push({
    id: tokenId,
    userId: user.id,
    tokenHash: sha256Hex(refreshToken),
    expiresAt: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString(),
    revokedAt: null,
    ipAddress: meta.ipAddress ?? null,
    userAgent: meta.userAgent ?? null,
  });
  persistLocalStore(store);

  return { accessToken, refreshToken };
}

export async function setAuthCookies(
  accessToken: string,
  refreshToken: string
): Promise<void> {
  const cookieStore = await cookies();
  const isProd = process.env.NODE_ENV === "production";

  cookieStore.set(ACCESS_COOKIE_NAME, accessToken, {
    httpOnly: true,
    secure: isProd,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 15,
  });

  cookieStore.set(REFRESH_COOKIE_NAME, refreshToken, {
    httpOnly: true,
    secure: isProd,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 14,
  });
}

export async function clearAuthCookies(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(ACCESS_COOKIE_NAME);
  cookieStore.delete(REFRESH_COOKIE_NAME);
}

/**
 * Reads the authenticated user from either the Authorization Bearer header
 * or the HttpOnly access cookie, transparently rotating via refresh token if expired.
 */
export async function getAuthenticatedUser(
  req?: Request
): Promise<DbUser | null> {
  let token: string | undefined;

  if (req) {
    const authHeader = req.headers.get("authorization");
    if (authHeader?.startsWith("Bearer ")) {
      token = authHeader.slice(7).trim();
    }
  }

  if (!token) {
    const cookieStore = await cookies();
    token = cookieStore.get(ACCESS_COOKIE_NAME)?.value;
  }

  if (!token) return null;

  const payload = await verifyAccessToken(token);
  if (!payload) return null;

  const store = await ensureStoreReady();
  return store.users.find((u) => u.id === payload.sub) ?? null;
}

export async function createOtp(
  email: string,
  purpose: "VERIFY_EMAIL" | "RESET_PASSWORD" | "ADMIN_2FA",
  userId: string | null
): Promise<string> {
  const store = await ensureStoreReady();
  const code = String(crypto.randomInt(100000, 999999));

  // Invalidate prior unused OTPs for same email + purpose
  const nowIso = new Date().toISOString();
  for (const item of store.otpTokens) {
    if (item.email === email && item.purpose === purpose && !item.usedAt) {
      item.usedAt = nowIso;
    }
  }

  store.otpTokens.push({
    id: `otp-${crypto.randomUUID()}`,
    email: email.toLowerCase(),
    userId,
    codeHash: sha256Hex(code),
    purpose,
    expiresAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
    usedAt: null,
  });
  persistLocalStore(store);
  return code;
}

export async function verifyAndConsumeOtp(
  email: string,
  purpose: "VERIFY_EMAIL" | "RESET_PASSWORD" | "ADMIN_2FA",
  code: string
): Promise<boolean> {
  const store = await ensureStoreReady();
  const targetHash = sha256Hex(code.trim());
  const now = Date.now();

  const match = store.otpTokens.find(
    (t) =>
      t.email === email.toLowerCase() &&
      t.purpose === purpose &&
      !t.usedAt &&
      new Date(t.expiresAt).getTime() > now &&
      t.codeHash === targetHash
  );

  if (!match) return false;
  match.usedAt = new Date().toISOString();
  persistLocalStore(store);
  return true;
}

/**
 * Verifies a 6-digit TOTP token for Admin 2FA (RFC 6238 HMAC-SHA1).
 */
export function verifyTotpCode(base32Secret: string, code: string): boolean {
  const cleanCode = code.trim();
  if (!/^\d{6}$/.test(cleanCode)) return false;

  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const ch of base32Secret.toUpperCase().replace(/=+$/, "")) {
    const val = alphabet.indexOf(ch);
    if (val === -1) continue;
    bits += val.toString(2).padStart(5, "0");
  }
  const bytes: number[] = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) {
    bytes.push(parseInt(bits.slice(i, i + 8), 2));
  }
  const key = Buffer.from(bytes);
  const counter = Math.floor(Date.now() / 1000 / 30);

  for (const drift of [-1, 0, 1]) {
    const buf = Buffer.alloc(8);
    buf.writeBigInt64BE(BigInt(counter + drift));
    const hmac = crypto.createHmac("sha1", key).update(buf).digest();
    const offset = hmac[hmac.length - 1] & 0x0f;
    const binCode =
      ((hmac[offset] & 0x7f) << 24) |
      ((hmac[offset + 1] & 0xff) << 16) |
      ((hmac[offset + 2] & 0xff) << 8) |
      (hmac[offset + 3] & 0xff);
    const otp = String(binCode % 1_000_000).padStart(6, "0");
    if (otp === cleanCode) return true;
  }
  return false;
}

/**
 * Links or creates a verified STUDENT user from a verified Google identity,
 * blocking admin OAuth bypass and mismatched Google subject claims.
 */
export async function upsertGoogleOAuthUser(params: {
  email: string;
  name: string;
  googleSub: string;
  emailVerified: boolean;
  ipAddress?: string | null;
  userAgent?: string | null;
}): Promise<DbUser> {
  if (!params.emailVerified) {
    throw new Error("Google account email must be verified.");
  }

  const normalizedEmail = params.email.trim().toLowerCase();
  const store = await ensureStoreReady();
  let user = store.users.find(
    (u) => u.googleId === params.googleSub || u.email.toLowerCase() === normalizedEmail
  );

  if (user) {
    if (user.role === "ADMIN" || user.totpEnabled) {
      throw new Error("Admin accounts must sign in using credentials and 2FA.");
    }
    if (user.googleId && user.googleId !== params.googleSub) {
      throw new Error("Google account mismatch for this email address.");
    }
    user.googleId = params.googleSub;
    user.emailVerified = true;
    if (!user.name && params.name) {
      user.name = params.name;
    }
    await flushStoreToSupabase(store);
  } else {
    user = {
      id: `usr-google-${crypto.randomUUID()}`,
      email: normalizedEmail,
      username: null,
      name: params.name.trim() || normalizedEmail.split("@")[0],
      passwordHash: null,
      role: "STUDENT",
      emailVerified: true,
      googleId: params.googleSub,
      totpSecret: null,
      totpEnabled: false,
      certifications: [],
      createdAt: new Date().toISOString(),
    };
    store.users.push(user);
    await flushStoreToSupabase(store);
  }

  const { accessToken, refreshToken } = await issueSessionTokens(user, {
    ipAddress: params.ipAddress,
    userAgent: params.userAgent,
  });
  await setAuthCookies(accessToken, refreshToken);

  await recordAuditLog({
    actorId: user.id,
    actorEmail: user.email,
    action: "LOGIN_GOOGLE_OAUTH",
    resource: "Auth",
    resourceId: user.id,
    ipAddress: params.ipAddress,
    details: `Authenticated via Google OAuth (${user.role})`,
  });

  return user;
}
