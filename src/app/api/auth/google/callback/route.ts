import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { upsertGoogleOAuthUser } from "@/lib/auth";
import { getClientIp } from "@/lib/security";
import {
  GOOGLE_OAUTH_COOKIE,
  unsealOAuthCookiePayload,
} from "../route";

const GOOGLE_JWKS = createRemoteJWKSet(
  new URL("https://www.googleapis.com/oauth2/v3/certs")
);

function redirectWithError(origin: string, message: string) {
  return NextResponse.redirect(
    new URL(`/login?error=${encodeURIComponent(message)}`, origin)
  );
}

/**
 * GET /api/auth/google/callback
 * Completes direct Google OAuth 2.0 + OIDC + PKCE sign-in:
 * 1. Verifies HMAC-signed state + expiry cookie
 * 2. Exchanges code + PKCE code_verifier at Google's token endpoint
 * 3. Verifies ID token signature via Google JWKS, aud, iss, nonce, and email_verified
 * 4. Provisions/links CyberLynx user and sets HttpOnly JWT cookies
 */
export async function GET(req: Request) {
  const reqUrl = new URL(req.url);
  const origin = reqUrl.origin;

  const oauthErr = reqUrl.searchParams.get("error");
  if (oauthErr) {
    return redirectWithError(origin, "Google sign-in was cancelled or denied.");
  }

  const code = reqUrl.searchParams.get("code");
  const state = reqUrl.searchParams.get("state");
  if (!code || !state) {
    return redirectWithError(origin, "Missing Google OAuth authorization parameters.");
  }

  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    return redirectWithError(origin, "Google OAuth credentials are not configured on the server.");
  }

  const cookieStore = await cookies();
  const sealed = cookieStore.get(GOOGLE_OAUTH_COOKIE)?.value;
  const saved = unsealOAuthCookiePayload(sealed);
  cookieStore.delete(GOOGLE_OAUTH_COOKIE);

  if (
    !saved ||
    typeof saved.state !== "string" ||
    typeof saved.nonce !== "string" ||
    typeof saved.codeVerifier !== "string" ||
    typeof saved.redirectUri !== "string" ||
    Number(saved.exp) < Math.floor(Date.now() / 1000) ||
    saved.state !== state
  ) {
    return redirectWithError(origin, "Google OAuth state expired or failed CSRF check.");
  }

  try {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: saved.redirectUri,
        grant_type: "authorization_code",
        code_verifier: saved.codeVerifier,
      }),
    });

    const tokenJson = (await tokenRes.json()) as {
      id_token?: string;
      error_description?: string;
    };

    if (!tokenRes.ok || !tokenJson.id_token) {
      return redirectWithError(
        origin,
        tokenJson.error_description || "Failed to exchange Google authorization code."
      );
    }

    const { payload } = await jwtVerify(tokenJson.id_token, GOOGLE_JWKS, {
      issuer: ["https://accounts.google.com", "accounts.google.com"],
      audience: clientId,
    });

    if (payload.nonce !== saved.nonce) {
      return redirectWithError(origin, "Google ID token nonce verification failed.");
    }

    const email = typeof payload.email === "string" ? payload.email : "";
    const sub = typeof payload.sub === "string" ? payload.sub : "";
    const emailVerified = Boolean(payload.email_verified);
    const name =
      typeof payload.name === "string" ? payload.name : email.split("@")[0];

    if (!email || !sub || !emailVerified) {
      return redirectWithError(origin, "Google account must have a verified email address.");
    }

    await upsertGoogleOAuthUser({
      email,
      name,
      googleSub: sub,
      emailVerified,
      ipAddress: getClientIp(req.headers),
      userAgent: req.headers.get("user-agent"),
    });

    return NextResponse.redirect(new URL("/dashboard", origin));
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Google sign-in verification failed.";
    return redirectWithError(origin, msg);
  }
}
