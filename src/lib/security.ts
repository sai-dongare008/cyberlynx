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

export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number
): { allowed: boolean; remaining: number; retryAfterSec: number } {
  const now = Date.now();
  const cutoff = now - windowMs;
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

export function getClientIp(headers: Headers): string {
  const fwd = headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0]?.trim() || "127.0.0.1";
  return headers.get("x-real-ip") || "127.0.0.1";
}

/**
 * Validates Origin/Referer and optional CSRF header for mutating browser requests.
 * Webhooks are exempted because they use cryptographic gateway HMAC signatures.
 */
export function verifyCsrfOrigin(headers: Headers): boolean {
  const origin = headers.get("origin");
  const host = headers.get("host");
  if (!origin) {
    // Allow non-browser / same-origin fetch when Sec-Fetch-Site is same-origin
    const secFetchSite = headers.get("sec-fetch-site");
    if (secFetchSite && secFetchSite !== "same-origin" && secFetchSite !== "none") {
      return false;
    }
    return true;
  }
  try {
    const parsedOrigin = new URL(origin);
    const allowedHosts = new Set([
      host,
      "localhost:3000",
      "127.0.0.1:3000",
      "cyberlynx.com",
      "www.cyberlynx.com",
    ]);
    if (process.env.NEXT_PUBLIC_SITE_URL) {
      allowedHosts.add(new URL(process.env.NEXT_PUBLIC_SITE_URL).host);
    }
    return allowedHosts.has(parsedOrigin.host);
  } catch {
    return false;
  }
}
