import crypto from "crypto";
import { cookies } from "next/headers";
import { EncryptJWT, jwtDecrypt, SignJWT, jwtVerify } from "jose";
import {
  ensureStoreReady,
  flushStoreToSupabase,
  refreshUsersFromStore,
  Role,
  DbUser,
} from "@/lib/db";
import { sha256Hex } from "@/lib/security";

function isProdEnv(): boolean {
  return process.env.NODE_ENV === "production" || Boolean(process.env.VERCEL);
}

export const ACCESS_COOKIE_NAME = isProdEnv() ? "__Host-_s" : "_s";
export const REFRESH_COOKIE_NAME = "_rt";
export const LEGACY_ACCESS_COOKIE_NAME = "clx_access_token";
export const LEGACY_REFRESH_COOKIE_NAME = "clx_refresh_token";

function getAccessSecret(): Uint8Array {
  const secret = process.env.JWT_ACCESS_SECRET;
  if (secret) return new TextEncoder().encode(secret);
  if (isProdEnv()) {
    throw new Error("JWT_ACCESS_SECRET environment variable must be set in production");
  }
  return new TextEncoder().encode("cyberlynx-dev-access-secret-change-in-production-32bytes");
}

function getRefreshSecret(): Uint8Array {
  const secret = process.env.JWT_REFRESH_SECRET;
  if (secret) return new TextEncoder().encode(secret);
  if (isProdEnv()) {
    throw new Error("JWT_REFRESH_SECRET environment variable must be set in production");
  }
  return new TextEncoder().encode("cyberlynx-dev-refresh-secret-change-in-production-32bytes");
}

export interface AccessTokenPayload {
  sub: string;
  email: string;
  name: string;
  role: Role;
  emailVerified: boolean;
  freeLiveUntil?: string | null;
}

function getAccessEncryptionKey(): Uint8Array {
  return crypto.createHash("sha256").update(getAccessSecret()).digest();
}

export async function signAccessToken(user: DbUser): Promise<string> {
  return new EncryptJWT({
    email: user.email,
    name: user.name,
    role: user.role,
    emailVerified: user.emailVerified,
    freeLiveUntil: user.freeLivePassExpiresAt ?? null,
  })
    .setProtectedHeader({ alg: "dir", enc: "A256GCM" })
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime("1h")
    .encrypt(getAccessEncryptionKey());
}

export async function signRefreshToken(
  user: DbUser,
  tokenId: string
): Promise<string> {
  return new SignJWT({
    jti: tokenId,
    email: user.email,
    name: user.name,
    role: user.role,
    emailVerified: user.emailVerified,
    freeLiveUntil: user.freeLivePassExpiresAt ?? null,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime("14d")
    .sign(getRefreshSecret());
}

export async function verifyAccessToken(
  token: string
): Promise<AccessTokenPayload | null> {
  try {
    const { payload } = await jwtDecrypt(token, getAccessEncryptionKey(), {
      keyManagementAlgorithms: ["dir"],
      contentEncryptionAlgorithms: ["A256GCM"],
    });
    if (!payload.sub || typeof payload.email !== "string") return null;
    return {
      sub: payload.sub,
      email: payload.email,
      name: String(payload.name ?? ""),
      role: (payload.role as Role) || "STUDENT",
      emailVerified: Boolean(payload.emailVerified),
      freeLiveUntil:
        typeof payload.freeLiveUntil === "string" ? payload.freeLiveUntil : null,
    };
  } catch {
    return null;
  }
}

export interface RefreshTokenPayload {
  sub: string;
  jti: string;
  email?: string;
  name?: string;
  role?: Role;
  emailVerified?: boolean;
  freeLiveUntil?: string | null;
}

export async function verifyRefreshToken(
  token: string
): Promise<RefreshTokenPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getRefreshSecret(), {
      algorithms: ["HS256"],
    });
    if (!payload.sub || typeof payload.jti !== "string") return null;
    return {
      sub: payload.sub,
      jti: payload.jti,
      email: typeof payload.email === "string" ? payload.email : undefined,
      name: typeof payload.name === "string" ? payload.name : undefined,
      role: (payload.role as Role | undefined) ?? undefined,
      emailVerified:
        typeof payload.emailVerified === "boolean" ? payload.emailVerified : undefined,
      freeLiveUntil:
        typeof payload.freeLiveUntil === "string" ? payload.freeLiveUntil : null,
    };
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
  const refreshToken = await signRefreshToken(user, tokenId);

  store.refreshTokens.push({
    id: tokenId,
    userId: user.id,
    tokenHash: sha256Hex(refreshToken),
    expiresAt: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString(),
    revokedAt: null,
    ipAddress: meta.ipAddress ?? null,
    userAgent: meta.userAgent ?? null,
  });
  await flushStoreToSupabase(store);

  return { accessToken, refreshToken };
}

export async function setAuthCookies(
  accessToken: string,
  refreshToken: string
): Promise<void> {
  const cookieStore = await cookies();
  const isProd = isProdEnv();

  cookieStore.set(ACCESS_COOKIE_NAME, accessToken, {
    httpOnly: true,
    secure: isProd,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60,
  });

  cookieStore.set(REFRESH_COOKIE_NAME, refreshToken, {
    httpOnly: true,
    secure: isProd,
    sameSite: "lax",
    path: "/api/auth",
    maxAge: 60 * 60 * 24 * 14,
  });

  // Remove legacy descriptive cookie names if present on returning browsers
  cookieStore.set(LEGACY_ACCESS_COOKIE_NAME, "", {
    httpOnly: true,
    secure: isProd,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  cookieStore.set(LEGACY_REFRESH_COOKIE_NAME, "", {
    httpOnly: true,
    secure: isProd,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}

export async function clearAuthCookies(): Promise<void> {
  const cookieStore = await cookies();
  const isProd = isProdEnv();
  cookieStore.set(ACCESS_COOKIE_NAME, "", {
    httpOnly: true,
    secure: isProd,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  cookieStore.set(REFRESH_COOKIE_NAME, "", {
    httpOnly: true,
    secure: isProd,
    sameSite: "lax",
    path: "/api/auth",
    maxAge: 0,
  });
  cookieStore.set(LEGACY_ACCESS_COOKIE_NAME, "", {
    httpOnly: true,
    secure: isProd,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  cookieStore.set(LEGACY_REFRESH_COOKIE_NAME, "", {
    httpOnly: true,
    secure: isProd,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}

/**
 * Reads the authenticated user from either the Authorization Bearer header
 * or the HttpOnly access cookie (never falling back to cookies if Authorization header is sent).
 */
export async function getAuthenticatedUser(
  req?: Request
): Promise<DbUser | null> {
  let token: string | undefined;

  if (req) {
    const authHeader = req.headers.get("authorization");
    if (authHeader !== null) {
      if (!/^Bearer\s+\S+/.test(authHeader.trim())) return null;
      token = authHeader.trim().slice(7).trim();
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
  let found =
    store.users.find(
      (u) =>
        u.id === payload.sub ||
        (payload.role === "STUDENT" && u.email.toLowerCase() === payload.email.toLowerCase())
    ) ?? null;

  if (!found) {
    const freshStore = await refreshUsersFromStore();
    found =
      freshStore.users.find(
        (u) =>
          u.id === payload.sub ||
          (payload.role === "STUDENT" && u.email.toLowerCase() === payload.email.toLowerCase())
      ) ?? null;
  }

  if (found) {
    if (found.accountApproved === false) return null;
    return found;
  }

  // Rehydrate cryptographically verified STUDENT sessions across ephemeral/cold serverless instances
  if (payload.role === "STUDENT" && payload.emailVerified) {
    const hydratedStudent: DbUser = {
      id: payload.sub,
      email: payload.email.toLowerCase(),
      username: null,
      mobileNumber: null,
      name: payload.name || payload.email.split("@")[0] || "Student",
      passwordHash: null,
      role: "STUDENT",
      emailVerified: true,
      accountApproved: true,
      freeLivePassExpiresAt: payload.freeLiveUntil ?? null,
      googleId: null,
      totpSecret: null,
      totpEnabled: false,
      certifications: [],
      createdAt: new Date().toISOString(),
    };
    store.users.push(hydratedStudent);
    return hydratedStudent;
  }

  return null;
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
  await flushStoreToSupabase(store);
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
  await flushStoreToSupabase(store);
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
    if (
      crypto.timingSafeEqual(
        Buffer.from(otp, "utf8"),
        Buffer.from(cleanCode, "utf8")
      )
    ) {
      return true;
    }
  }
  return false;
}
