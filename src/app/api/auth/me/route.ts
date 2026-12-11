import crypto from "crypto";
import { NextResponse } from "next/server";
import {
  getAuthenticatedUser,
  issueSessionTokens,
  setAuthCookies,
  verifyTotpCode,
} from "@/lib/auth";
import { ensureStoreReady, persistLocalStore, recordAuditLog } from "@/lib/db";
import { getClientIp, verifyCsrfOrigin } from "@/lib/security";

/**
 * GET /api/auth/me — returns current authenticated user or { user: null }
 */
export async function GET(req: Request) {
  const user = await getAuthenticatedUser(req);
  if (!user) {
    return NextResponse.json({ user: null });
  }
  return NextResponse.json({
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      emailVerified: user.emailVerified,
      totpEnabled: user.totpEnabled,
    },
  });
}

/**
 * POST /api/auth/me — Admin 2FA enrollment/verification helper
 */
export async function POST(req: Request) {
  if (!verifyCsrfOrigin(req.headers)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }
  const user = await getAuthenticatedUser(req);
  if (!user || user.role !== "ADMIN") {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  const body = await req.json();
  const store = await ensureStoreReady();
  const dbUser = store.users.find((u) => u.id === user.id)!;

  if (body?.action === "setup-2fa") {
    const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
    let secret = "";
    const bytes = crypto.randomBytes(20);
    for (let i = 0; i < 16; i++) {
      secret += alphabet[bytes[i] % alphabet.length];
    }
    dbUser.totpSecret = secret;
    persistLocalStore(store);

    const otpAuthUrl = `otpauth://totp/CyberLynx:${encodeURIComponent(
      dbUser.email
    )}?secret=${secret}&issuer=CyberLynx`;
    return NextResponse.json({ secret, otpAuthUrl });
  }

  if (body?.action === "enable-2fa") {
    if (!dbUser.totpSecret || !verifyTotpCode(dbUser.totpSecret, String(body?.code || ""))) {
      return NextResponse.json({ error: "Invalid TOTP verification code" }, { status: 400 });
    }
    dbUser.totpEnabled = true;
    persistLocalStore(store);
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

/**
 * PATCH /api/auth/me — Google OAuth sign-in / dev sandbox OAuth link when GOOGLE_CLIENT_ID is unset
 */
export async function PATCH(req: Request) {
  if (!verifyCsrfOrigin(req.headers)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }
  const ip = getClientIp(req.headers);

  // If Google OAuth client is configured, return the official OAuth 2.0 URL
  if (process.env.GOOGLE_CLIENT_ID) {
    const params = new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID,
      redirect_uri:
        process.env.GOOGLE_REDIRECT_URI ||
        "http://localhost:3000/api/auth/google/callback",
      response_type: "code",
      scope: "openid email profile",
      access_type: "offline",
      prompt: "select_account",
    });
    return NextResponse.json({
      redirectUrl: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
    });
  }

  // Local dev fallback only when NODE_ENV !== production & GOOGLE_CLIENT_ID not set
  if (process.env.NODE_ENV === "production") {
    return NextResponse.json(
      { error: "Google OAuth is not configured on this deployment." },
      { status: 501 }
    );
  }

  const store = await ensureStoreReady();
  const email = "google.student@cyberlynx.com";
  let user = store.users.find((u) => u.email === email);
  if (!user) {
    user = {
      id: `usr-google-${crypto.randomUUID()}`,
      email,
      name: "Kabir Verma (Google)",
      passwordHash: null,
      role: "STUDENT",
      emailVerified: true,
      googleId: "google-oauth-dev-sub",
      totpSecret: null,
      totpEnabled: false,
      certifications: [],
      createdAt: new Date().toISOString(),
    };
    store.users.push(user);
    persistLocalStore(store);
  }

  const { accessToken, refreshToken } = await issueSessionTokens(user, {
    ipAddress: ip,
    userAgent: req.headers.get("user-agent"),
  });
  await setAuthCookies(accessToken, refreshToken);

  return NextResponse.json({
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      emailVerified: true,
    },
  });
}
