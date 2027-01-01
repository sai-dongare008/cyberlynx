import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  clearAuthCookies,
  issueSessionTokens,
  LEGACY_REFRESH_COOKIE_NAME,
  REFRESH_COOKIE_NAME,
  setAuthCookies,
  verifyRefreshToken,
} from "@/lib/auth";
import { ensureStoreReady, flushStoreToSupabase } from "@/lib/db";
import { checkRateLimit, getClientIp, sha256Hex, verifyCsrfOrigin } from "@/lib/security";

export async function POST(req: Request) {
  if (!verifyCsrfOrigin(req.headers)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }

  const ip = getClientIp(req.headers);
  const rl = checkRateLimit(`refresh:${ip}`, 30, 15 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many session refresh requests" },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  const cookieStore = await cookies();
  const rawToken =
    cookieStore.get(REFRESH_COOKIE_NAME)?.value ??
    cookieStore.get(LEGACY_REFRESH_COOKIE_NAME)?.value;
  if (!rawToken) {
    return NextResponse.json({ error: "Missing refresh token" }, { status: 401 });
  }

  const decoded = await verifyRefreshToken(rawToken);
  if (!decoded) {
    await clearAuthCookies();
    return NextResponse.json({ error: "Invalid refresh token" }, { status: 401 });
  }

  const store = await ensureStoreReady();
  const tokenHash = sha256Hex(rawToken);
  const existingRecord = store.refreshTokens.find(
    (t) => t.id === decoded.jti && t.tokenHash === tokenHash
  );

  // Detect reuse of a previously rotated/revoked refresh token and invalidate user session family
  if (existingRecord?.revokedAt) {
    const nowIso = new Date().toISOString();
    for (const rt of store.refreshTokens) {
      if (rt.userId === decoded.sub && !rt.revokedAt) rt.revokedAt = nowIso;
    }
    await flushStoreToSupabase(store);
    await clearAuthCookies();
    return NextResponse.json({ error: "Refresh token reuse detected" }, { status: 401 });
  }

  const stored =
    existingRecord && new Date(existingRecord.expiresAt).getTime() > Date.now()
      ? existingRecord
      : null;

  const canStatelessStudentRefresh =
    !existingRecord &&
    decoded.role === "STUDENT" &&
    decoded.emailVerified === true &&
    Boolean(decoded.email);

  if (!stored && !canStatelessStudentRefresh) {
    await clearAuthCookies();
    return NextResponse.json({ error: "Refresh token revoked or expired" }, { status: 401 });
  }

  let user =
    store.users.find(
      (u) =>
        u.id === decoded.sub ||
        (decoded.role === "STUDENT" &&
          decoded.email &&
          u.email.toLowerCase() === decoded.email.toLowerCase())
    ) ?? null;

  if (!user && canStatelessStudentRefresh && decoded.email) {
    user = {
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
    store.users.push(user);
  }

  if (!user || user.accountApproved === false) {
    await clearAuthCookies();
    return NextResponse.json({ error: "User not found" }, { status: 401 });
  }

  // Rotate refresh token when tracked in store
  if (stored) {
    stored.revokedAt = new Date().toISOString();
    await flushStoreToSupabase(store);
  }

  const { accessToken, refreshToken } = await issueSessionTokens(user, {
    ipAddress: getClientIp(req.headers),
    userAgent: req.headers.get("user-agent"),
  });
  await setAuthCookies(accessToken, refreshToken);

  return NextResponse.json({
    refreshed: true,
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      emailVerified: user.emailVerified,
    },
  });
}
