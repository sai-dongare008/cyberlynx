import crypto from "crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { upsertGoogleOAuthUser } from "@/lib/auth";
import {
  checkRateLimit,
  getClientIp,
  hmacSha256Hex,
  verifyCsrfOrigin,
} from "@/lib/security";
import { getSupabasePublic } from "@/lib/supabase";

export const GOOGLE_OAUTH_COOKIE = "clx_google_oauth";

function getOAuthStateSecret(): string {
  return (
    process.env.JWT_ACCESS_SECRET ||
    process.env.CSRF_SECRET ||
    "cyberlynx-dev-oauth-state-secret-32bytes"
  );
}

export function sealOAuthCookiePayload(data: Record<string, string | number>): string {
  const encoded = Buffer.from(JSON.stringify(data), "utf8").toString("base64url");
  const sig = hmacSha256Hex(getOAuthStateSecret(), encoded);
  return `${encoded}.${sig}`;
}

export function unsealOAuthCookiePayload(
  raw: string | undefined
): Record<string, string | number> | null {
  if (!raw) return null;
  const parts = raw.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expected = hmacSha256Hex(getOAuthStateSecret(), encoded);
  if (expected.length !== sig.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(expected, "hex"), Buffer.from(sig, "hex"))) {
    return null;
  }
  try {
    return JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as Record<
      string,
      string | number
    >;
  } catch {
    return null;
  }
}

/**
 * GET /api/auth/google
 * Starts Google OAuth 2.0 + OIDC + PKCE when GOOGLE_CLIENT_ID & GOOGLE_CLIENT_SECRET are set.
 */
export async function GET(req: Request) {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const origin = process.env.NEXT_PUBLIC_SITE_URL || new URL(req.url).origin;

  if (!clientId || !clientSecret) {
    return NextResponse.redirect(
      new URL(
        "/login?error=" +
          encodeURIComponent(
            "Direct Google OAuth client is not configured; use Supabase Google OAuth or set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET."
          ),
        origin
      )
    );
  }

  const state = crypto.randomBytes(24).toString("hex");
  const nonce = crypto.randomBytes(24).toString("hex");
  const codeVerifier = crypto.randomBytes(32).toString("base64url");
  const codeChallenge = crypto
    .createHash("sha256")
    .update(codeVerifier)
    .digest("base64url");

  const redirectUri =
    process.env.GOOGLE_REDIRECT_URI || `${new URL(req.url).origin}/api/auth/google/callback`;

  const sealed = sealOAuthCookiePayload({
    state,
    nonce,
    codeVerifier,
    redirectUri,
    exp: Math.floor(Date.now() / 1000) + 600,
  });

  const cookieStore = await cookies();
  cookieStore.set(GOOGLE_OAUTH_COOKIE, sealed, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 600,
  });

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "openid email profile",
    state,
    nonce,
    code_challenge: codeChallenge,
    code_challenge_method: "S256",
    access_type: "offline",
    prompt: "select_account",
  });

  return NextResponse.redirect(
    `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`
  );
}

const SupabaseExchangeSchema = z.object({
  accessToken: z.string().min(20).max(4096),
});

/**
 * POST /api/auth/google
 * Verifies a Supabase Google OAuth access token directly via Supabase Auth API,
 * links/creates the CyberLynx user, and issues CyberLynx HttpOnly JWT session cookies.
 */
export async function POST(req: Request) {
  if (!verifyCsrfOrigin(req.headers)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }

  const ip = getClientIp(req.headers);
  const rl = checkRateLimit(`google-oauth:${ip}`, 15, 15 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many authentication attempts" }, { status: 429 });
  }

  const supa = getSupabasePublic();
  if (!supa) {
    return NextResponse.json(
      { error: "Supabase Auth is not configured on this deployment." },
      { status: 503 }
    );
  }

  try {
    const body = await req.json();
    const parsed = SupabaseExchangeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid OAuth token payload" }, { status: 400 });
    }

    const { data, error } = await supa.auth.getUser(parsed.data.accessToken);
    const supaUser = data?.user;
    const verifiedEmail = supaUser?.email;
    if (error || !supaUser || !verifiedEmail) {
      return NextResponse.json({ error: "Invalid or expired Google session" }, { status: 401 });
    }

    const hasGoogleIdentity =
      supaUser.app_metadata?.provider === "google" ||
      Boolean(supaUser.identities?.some((i) => i.provider === "google"));

    if (!hasGoogleIdentity) {
      return NextResponse.json(
        { error: "Session is not backed by a Google OAuth identity" },
        { status: 403 }
      );
    }

    const googleSub =
      supaUser.identities?.find((i) => i.provider === "google")?.id || supaUser.id;
    const fullName = String(
      supaUser.user_metadata?.full_name ||
        supaUser.user_metadata?.name ||
        verifiedEmail.split("@")[0]
    );

    const user = await upsertGoogleOAuthUser({
      email: verifiedEmail,
      name: fullName,
      googleSub,
      emailVerified: Boolean(supaUser.email_confirmed_at),
      ipAddress: ip,
      userAgent: req.headers.get("user-agent"),
    });

    return NextResponse.json({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        emailVerified: user.emailVerified,
      },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Google authentication failed";
    return NextResponse.json({ error: msg }, { status: 403 });
  }
}
