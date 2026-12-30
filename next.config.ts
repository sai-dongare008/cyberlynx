import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";

const cloudfrontHost = process.env.CLOUDFRONT_DOMAIN?.trim();
const extraMediaSrc =
  cloudfrontHost && /^[a-zA-Z0-9.-]+$/.test(cloudfrontHost)
    ? ` https://${cloudfrontHost}`
    : "";

const cspDirectives = [
  "default-src 'self'",
  `script-src 'self' https://apis.google.com https://www.gstatic.com${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://firebasestorage.googleapis.com https://lh3.googleusercontent.com https://storage.googleapis.com https://www.gstatic.com",
  "font-src 'self' data:",
  `connect-src 'self' https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://www.googleapis.com https://apis.google.com https://www.gstatic.com https://firebasestorage.googleapis.com https://learnkot.firebaseapp.com${isDev ? " ws: wss:" : ""}`,
  "frame-src 'self' https://learnkot.firebaseapp.com https://accounts.google.com https://apis.google.com https://zoom.us https://meet.google.com",
  `media-src 'self' blob: https://firebasestorage.googleapis.com https://storage.googleapis.com${extraMediaSrc}`,
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(isDev ? [] : ["upgrade-insecure-requests"]),
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: cspDirectives },
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), browsing-topics=()",
  },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
  { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
  { key: "X-DNS-Prefetch-Control", value: "off" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  serverExternalPackages: ["@node-rs/argon2", "@prisma/client"],
  images: {
    formats: ["image/avif", "image/webp"],
  },
  async headers() {
    const noStorePrivateHeaders = [
      { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
      { key: "Cache-Control", value: "private, no-store" },
    ];
    return [
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
      {
        source: "/api/:path*",
        headers: noStorePrivateHeaders,
      },
      {
        source: "/hacker-admin221/:path*",
        headers: noStorePrivateHeaders,
      },
      {
        source: "/stapmember/:path*",
        headers: noStorePrivateHeaders,
      },
      {
        source: "/student/:path*",
        headers: noStorePrivateHeaders,
      },
    ];
  },
  async redirects() {
    return [
      { source: "/l", destination: "/live", permanent: false },
      { source: "/m", destination: "/material", permanent: false },
      { source: "/p", destination: "/login", permanent: false },
      { source: "/a", destination: "/hacker-admin221", permanent: false },
      { source: "/r", destination: "/live?register=1", permanent: false },
    ];
  },
};

export default nextConfig;
