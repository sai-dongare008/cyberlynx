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
 * PATCH /api/auth/me — Google OAuth sign-in entrypoint
 * Uses direct Google OAuth + PKCE when GOOGLE_CLIENT_ID & GOOGLE_CLIENT_SECRET are set,
 * otherwise delegates to Supabase Google OAuth when configured, or local dev fallback.
 */
export async function PATCH(req: Request) {
  if (!verifyCsrfOrigin(req.headers)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }
  const ip = getClientIp(req.headers);

  // 1. Direct Google OAuth 2.0 + OIDC + PKCE
  if (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) {
    return NextResponse.json({
      mode: "google_oauth",
      redirectUrl: "/api/auth/google",
    });
  }

  // 2. Supabase Auth Google OAuth when Supabase public client is configured
  const supaUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supaAnonKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (supaUrl && supaAnonKey) {
    try {
      const settingsRes = await fetch(`${supaUrl}/auth/v1/settings`, {
        headers: { apikey: supaAnonKey },
        cache: "no-store",
      });
      if (settingsRes.ok) {
        const settings = (await settingsRes.json()) as {
          external?: { google?: boolean };
        };
        if (settings?.external?.google !== true) {
          return NextResponse.json(
            {
              error:
                "Google provider is disabled in Supabase. Enable it under Supabase Dashboard → Authentication → Sign In / Providers → Google (Callback URL: https://xewrpkeeoyxispjgzytd.supabase.co/auth/v1/callback), or set GOOGLE_CLIENT_ID & GOOGLE_CLIENT_SECRET in Vercel.",
              needsProviderSetup: true,
            },
            { status: 503 }
          );
        }
      }
    } catch {
      // Proceed to client OAuth check if settings fetch fails transiently
    }

    return NextResponse.json({
      mode: "supabase_oauth",
    });
  }

  // 3. Local dev fallback only when NODE_ENV !== production & no OAuth configured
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
