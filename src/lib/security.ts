import crypto from "crypto";
import { hash, verify } from "@node-rs/argon2";

/**
 * Security utilities for CyberLynx:
 * - Argon2id password hashing (memory-hard, GPU/ASIC-resistant)
 * - Timing-safe HMAC-SHA256 verification
 * - In-memory sliding-window rate limiter (per IP + route)
 * - CSRF origin / double-submit header validation
 * - Input sanitization against XSS
 */

export async function hashPassword(plainText: string): Promise<string> {
  return hash(plainText, {
    algorithm: 2, // Argon2id
    memoryCost: 19456, // 19 MiB
    timeCost: 2,
    parallelism: 1,
    outputLen: 32,
  });
}

export async function verifyPassword(
  storedHash: string,
  plainText: string
): Promise<boolean> {
  try {
    return await verify(storedHash, plainText);
  } catch {
    return false;
  }
}

export function sha256Hex(value: string): string {
  return crypto.createHash("sha256").update(value, "utf8").digest("hex");
}

export function hmacSha256Hex(secret: string, payload: string | Buffer): string {
  return crypto.createHmac("sha256", secret).update(payload).digest("hex");
}

export function timingSafeEqualHex(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));
  } catch {
    return false;
  }
}

export function sanitizePlainText(input: string, maxLen = 500): string {
  return input
    .replace(/[<>]/g, "")
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .trim()
    .slice(0, maxLen);
}

export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Sliding window rate limiter
interface RateEntry {
  timestamps: number[];
}

const globalRateMap =
  (globalThis as unknown as { __clxRateMap?: Map<string, RateEntry> })
    .__clxRateMap ?? new Map<string, RateEntry>();

if (!(globalThis as unknown as { __clxRateMap?: Map<string, RateEntry> }).__clxRateMap) {
  (globalThis as unknown as { __clxRateMap?: Map<string, RateEntry> }).__clxRateMap =
    globalRateMap;
}

const MAX_RATE_KEYS = 5000;

export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number
): { allowed: boolean; remaining: number; retryAfterSec: number } {
  const now = Date.now();
  const cutoff = now - windowMs;

  if (globalRateMap.size >= MAX_RATE_KEYS && !globalRateMap.has(key)) {
    for (const [k, v] of globalRateMap.entries()) {
      v.timestamps = v.timestamps.filter((ts) => ts > cutoff);
      if (v.timestamps.length === 0) globalRateMap.delete(k);
    }
    if (globalRateMap.size >= MAX_RATE_KEYS) {
      const oldestKey = globalRateMap.keys().next().value;
      if (oldestKey) globalRateMap.delete(oldestKey);
    }
  }

  const entry = globalRateMap.get(key) ?? { timestamps: [] };
  entry.timestamps = entry.timestamps.filter((ts) => ts > cutoff);

  if (entry.timestamps.length >= limit) {
    const oldest = entry.timestamps[0] ?? now;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    globalRateMap.set(key, entry);
    return { allowed: false, remaining: 0, retryAfterSec };
  }

  entry.timestamps.push(now);
  globalRateMap.set(key, entry);
  return {
    allowed: true,
    remaining: Math.max(0, limit - entry.timestamps.length),
    retryAfterSec: 0,
  };
}

export function resetRateLimit(key: string): void {
  globalRateMap.delete(key);
}

function normalizeIp(raw: string | null): string | null {
  if (!raw) return null;
  const candidate = raw.split(",")[0]?.trim() || "";
  if (/^[0-9a-fA-F:.]{3,45}$/.test(candidate)) return candidate;
  return null;
}

export function getClientIp(headers: Headers): string {
  return (
    normalizeIp(headers.get("x-vercel-forwarded-for")) ||
    normalizeIp(headers.get("x-real-ip")) ||
    (!process.env.VERCEL ? normalizeIp(headers.get("x-forwarded-for")) : null) ||
    "127.0.0.1"
  );
}

function getCsrfSecret(): string {
  const secret = process.env.CSRF_SECRET;
  if (secret) return secret;
  if (process.env.NODE_ENV === "production" || Boolean(process.env.VERCEL)) {
    throw new Error("CSRF_SECRET environment variable must be set in production");
  }
  return "cyberlynx-dev-csrf-secret-32bytes";
}

export function sanitizeDownloadFilename(rawName: string, fallback = "download.pdf"): string {
  const cleaned = pathBasename(rawName).replace(/[^a-zA-Z0-9._-]/g, "_");
  return cleaned || fallback;
}

function pathBasename(value: string): string {
  const normalized = value.replace(/\\/g, "/");
  return normalized.split("/").pop() || "";
}

export const CSRF_NONCE_COOKIE =
  process.env.NODE_ENV === "production" || Boolean(process.env.VERCEL)
    ? "__Host-_cs"
    : "_cs";

/**
 * Generates an HttpOnly nonce + HMAC-signed double-submit CSRF token bound to expiry.
 */
export function issueSignedCsrfPair(): {
  nonce: string;
  token: string;
  maxAgeSec: number;
} {
  const nonce = crypto.randomBytes(24).toString("hex");
  const exp = Math.floor(Date.now() / 1000) + 60 * 60 * 4; // 4h
  const sig = hmacSha256Hex(getCsrfSecret(), `${nonce}.${exp}`);
  return {
    nonce,
    token: `${nonce}.${exp}.${sig}`,
    maxAgeSec: 60 * 60 * 4,
  };
}

export function verifySignedCsrfPair(
  cookieNonce: string | undefined,
  headerToken: string | null
): boolean {
  if (!cookieNonce || !headerToken) return false;
  const parts = headerToken.trim().split(".");
  if (parts.length !== 3) return false;
  const [nonce, expStr, sig] = parts;
  const exp = Number(expStr);
  if (!nonce || !Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) {
    return false;
  }
  if (nonce.length !== cookieNonce.length) return false;
  if (
    !crypto.timingSafeEqual(Buffer.from(nonce, "utf8"), Buffer.from(cookieNonce, "utf8"))
  ) {
    return false;
  }
  const expected = hmacSha256Hex(getCsrfSecret(), `${nonce}.${exp}`);
  return timingSafeEqualHex(expected, sig);
}

/**
 * Validates Origin/Referer and Sec-Fetch-Site for mutating browser requests.
 * Webhooks are exempted because they use cryptographic gateway HMAC signatures.
 */
export function verifyCsrfOrigin(headers: Headers): boolean {
  const secFetchSite = headers.get("sec-fetch-site");
  if (secFetchSite && secFetchSite !== "same-origin" && secFetchSite !== "none") {
    return false;
  }

  const origin = headers.get("origin");
  const referer = headers.get("referer");
  const host = headers.get("host");

  const allowedHosts = new Set([
    "localhost:3000",
    "127.0.0.1:3000",
    "learnkot.com",
    "www.learnkot.com",
    "learnkot.web.app",
    "learnkot.firebaseapp.com",
    "cyberlynx.com",
    "www.cyberlynx.com",
  ]);
  const isDev = process.env.NODE_ENV !== "production" && !process.env.VERCEL;
  if (
    host &&
    (isDev ||
      host.endsWith(".vercel.app") ||
      host.endsWith(".hosted.app") ||
      host.endsWith(".web.app") ||
      host.endsWith(".firebaseapp.com"))
  ) {
    allowedHosts.add(host);
  }
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    allowedHosts.add(process.env.VERCEL_PROJECT_PRODUCTION_URL);
  }
  if (process.env.NEXT_PUBLIC_SITE_URL) {
    try {
      allowedHosts.add(new URL(process.env.NEXT_PUBLIC_SITE_URL).host);
    } catch {
      // ignore invalid URL
    }
  }
  if (process.env.VERCEL_URL) {
    allowedHosts.add(process.env.VERCEL_URL);
  }

  const isAllowedUrl = (rawUrl: string): boolean => {
    try {
      const parsed = new URL(rawUrl);
      if (isDev) {
        if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;
      } else if (parsed.protocol !== "https:") {
        return false;
      }
      return allowedHosts.has(parsed.host);
    } catch {
      return false;
    }
  };

  if (origin) {
    return isAllowedUrl(origin);
  }

  if (referer) {
    return isAllowedUrl(referer);
  }

  // Allow bearer-authenticated or same-origin non-browser calls without Origin
  return secFetchSite === "same-origin" || Boolean(headers.get("authorization"));
}

export function verifyCsrfDoubleSubmit(req: Request, cookieNonce: string | undefined): boolean {
  if (!verifyCsrfOrigin(req.headers)) return false;
  const authHeader = req.headers.get("authorization");
  if (authHeader && /^Bearer\s+\S+/.test(authHeader.trim())) return true;
  const headerToken = req.headers.get("x-clx-csrf");
  return verifySignedCsrfPair(cookieNonce, headerToken);
}

/**
 * Strict double-submit CSRF enforcement for sensitive payment & account mutations.
 */
export const verifyPaymentCsrf = verifyCsrfDoubleSubmit;
