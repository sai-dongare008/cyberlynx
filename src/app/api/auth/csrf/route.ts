import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { CSRF_NONCE_COOKIE, issueSignedCsrfPair } from "@/lib/security";

/**
 * GET /api/auth/csrf
 * Issues an HttpOnly nonce cookie paired with an HMAC-SHA256 signed CSRF token
 * for double-submit protection on payment and account mutations.
 */
export async function GET() {
  const pair = issueSignedCsrfPair();
  const cookieStore = await cookies();
  cookieStore.set(CSRF_NONCE_COOKIE, pair.nonce, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production" || Boolean(process.env.VERCEL),
    sameSite: "lax",
    path: "/",
    maxAge: pair.maxAgeSec,
  });

  return NextResponse.json(
    { csrfToken: pair.token, expiresInSec: pair.maxAgeSec },
    {
      headers: {
        "Cache-Control": "private, no-store",
        "X-Robots-Tag": "noindex, nofollow, noarchive",
      },
    }
  );
}
