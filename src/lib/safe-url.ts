const PRIVATE_HOST_PATTERNS = [
  /^localhost$/i,
  /^127\./,
  /^10\./,
  /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./, // CGNAT 100.64.0.0/10
  /^192\.168\./,
  /^192\.0\.0\./,
  /^198\.1[89]\./, // Benchmark 198.18.0.0/15
  /^169\.254\./,
  /^0\./,
  /^172\.(1[6-9]|2\d|3[01])\./,
  /^(22[4-9]|23\d|24\d|25[0-5])\./, // Multicast & reserved 224.0.0.0/4+
  /^\[?::\]?$/i,
  /^\[?::1\]?$/i,
  /^\[?::ffff:/i, // IPv4-mapped IPv6
  /^\[?fe[89ab]/i, // Link-local IPv6
  /^\[?fc00:/i,
  /^\[?fd/i,
  /%/, // Zone ID
  /\.local$/i,
  /\.internal$/i,
  /\.localhost$/i,
];

export function isPrivateOrLoopbackHost(hostname: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/^\[|\]$/g, "");
  if (!host) return true;
  if (PRIVATE_HOST_PATTERNS.some((re) => re.test(host))) return true;
  // Require at least one dot for non-IPv6 hostnames so single-label intranet aliases are blocked
  if (!host.includes(":") && !host.includes(".")) return true;
  return false;
}

/**
 * Server-side validation for instructor/admin-supplied external resource URLs.
 * Enforces HTTPS in production, forbids embedded credentials, and blocks private/SSRF targets.
 */
export function validatePublicHttpsUrl(
  rawUrl: string
): { ok: true; url: string } | { ok: false; error: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) return { ok: false, error: "URL is required" };
  if (trimmed.length > 2048) {
    return { ok: false, error: "URL exceeds maximum length" };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: "Invalid URL format" };
  }

  if (parsed.username || parsed.password) {
    return { ok: false, error: "Embedded credentials are not permitted in URLs" };
  }

  const isDevLocal =
    process.env.NODE_ENV !== "production" && !process.env.VERCEL;
  const allowHttp =
    isDevLocal && parsed.protocol === "http:" && isPrivateOrLoopbackHost(parsed.hostname);

  if (parsed.protocol !== "https:" && !allowHttp) {
    return { ok: false, error: "Only HTTPS URLs are permitted" };
  }

  if (!allowHttp && isPrivateOrLoopbackHost(parsed.hostname)) {
    return { ok: false, error: "Private or internal network URLs are not permitted" };
  }

  return { ok: true, url: parsed.toString() };
}

/**
 * Client-safe URL sanitizer blocking javascript:/data:/vbscript: schemes before
 * binding external links or media URLs to <a href> or <video src>.
 */
export function toSafeExternalUrl(raw?: string | null): string | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith("/") && !trimmed.startsWith("//") && !trimmed.includes("\\")) {
    return trimmed;
  }

  try {
    const u = new URL(trimmed);
    if (u.username || u.password) return null;
    if (u.protocol === "https:") return u.toString();
    if (
      u.protocol === "http:" &&
      (u.hostname === "localhost" || u.hostname === "127.0.0.1")
    ) {
      return u.toString();
    }
    return null;
  } catch {
    return null;
  }
}
