import { NextRequest, NextResponse } from "next/server";

const isDev = process.env.NODE_ENV === "development";

function buildCspHeader(nonce: string): string {
  const cloudfrontHost = process.env.CLOUDFRONT_DOMAIN?.trim();
  const extraMediaSrc =
    cloudfrontHost && /^[a-zA-Z0-9.-]+$/.test(cloudfrontHost)
      ? ` https://${cloudfrontHost}`
      : "";

  const directives = [
    "default-src 'self'",
    // Nonce + strict-dynamic eliminates unsafe-inline in script-src (CRLX-001)
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' https://apis.google.com https://www.gstatic.com${
      isDev ? " 'unsafe-eval'" : ""
    }`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https://firebasestorage.googleapis.com https://lh3.googleusercontent.com https://storage.googleapis.com https://www.gstatic.com",
    "font-src 'self' data:",
    `connect-src 'self' https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://www.googleapis.com https://apis.google.com https://www.gstatic.com https://firebasestorage.googleapis.com https://learnkot.firebaseapp.com${
      isDev ? " ws: wss:" : ""
    }`,
    "frame-src 'self' https://learnkot.firebaseapp.com https://accounts.google.com https://apis.google.com https://zoom.us https://meet.google.com",
    // Restrict media-src to explicit trusted origins only (CRLX-003)
    `media-src 'self' blob: https://firebasestorage.googleapis.com https://storage.googleapis.com${extraMediaSrc}`,
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(isDev ? [] : ["upgrade-insecure-requests"]),
  ];

  return directives.join("; ");
}

export function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const cspHeader = buildCspHeader(nonce);

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("content-security-policy", cspHeader);

  if (request.method === "OPTIONS") {
    const preflight = new NextResponse(null, { status: 204 });
    preflight.headers.set("Content-Security-Policy", cspHeader);
    preflight.headers.set("Vary", "Origin");
    preflight.headers.set("Cache-Control", "private, no-store");
    preflight.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
    preflight.headers.set("X-Content-Type-Options", "nosniff");
    preflight.headers.set("X-Frame-Options", "DENY");
    return preflight;
  }

  const response = NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });

  response.headers.set("Content-Security-Policy", cspHeader);
  response.headers.delete("access-control-allow-origin");
  response.headers.delete("access-control-allow-credentials");
  return response;
}

export const config = {
  matcher: [
    {
      source: "/((?!_next/static|_next/image|favicon.ico).*)",
    },
  ],
};
