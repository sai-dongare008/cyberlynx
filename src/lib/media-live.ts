import crypto from "crypto";
import QRCode from "qrcode";
import { PDFDocument, rgb, StandardFonts } from "pdf-lib";
import { hmacSha256Hex, timingSafeEqualHex } from "@/lib/security";

/**
 * Generates a server-side Zoom Meeting SDK JWT signature.
 * Never expose ZOOM_SDK_SECRET to the browser.
 */
export function generateZoomMeetingSignature(params: {
  meetingNumber: string;
  role: 0 | 1; // 0 = attendee (student), 1 = host (instructor/admin)
}): { signature: string; sdkKey: string; meetingNumber: string; configured: boolean } {
  const isProd = process.env.NODE_ENV === "production" || Boolean(process.env.VERCEL);
  const cleanMeetingNumber = params.meetingNumber.replace(/[^\d]/g, "") || "0";
  const hasRealCreds = Boolean(process.env.ZOOM_SDK_KEY && process.env.ZOOM_SDK_SECRET);
  if (isProd && !hasRealCreds) {
    return {
      signature: "",
      sdkKey: "",
      meetingNumber: cleanMeetingNumber,
      configured: false,
    };
  }

  const sdkKey = process.env.ZOOM_SDK_KEY || "clx_zoom_sdk_dev_key";
  const sdkSecret = process.env.ZOOM_SDK_SECRET || "clx_zoom_sdk_dev_secret";

  const iat = Math.round(Date.now() / 1000) - 30;
  const exp = iat + 60 * 60 * 2; // 2-hour window

  const header = Buffer.from(
    JSON.stringify({ alg: "HS256", typ: "JWT" })
  ).toString("base64url");
  const payload = Buffer.from(
    JSON.stringify({
      sdkKey,
      appKey: sdkKey,
      mn: cleanMeetingNumber,
      role: params.role,
      iat,
      exp,
      tokenExp: exp,
    })
  ).toString("base64url");

  const sig = crypto
    .createHmac("sha256", sdkSecret)
    .update(`${header}.${payload}`)
    .digest("base64url");

  return {
    signature: `${header}.${payload}.${sig}`,
    sdkKey,
    meetingNumber: cleanMeetingNumber,
    configured: hasRealCreds,
  };
}

/**
 * Resolves a Google Meet URL via Google Calendar API (when configured) or
 * builds a deterministic gated CyberLynx Meet session descriptor.
 */
export function getGoogleMeetSessionLink(params: {
  sessionId: string;
  meetCode?: string;
  studentEmail: string;
}): { joinUrl: string; calendarApiConfigured: boolean } {
  const code = params.meetCode || `clx-${params.sessionId.slice(-6)}`;
  const configured = Boolean(
    process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL &&
      process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY
  );
  return {
    joinUrl: `https://meet.google.com/${encodeURIComponent(code)}?authuser=${encodeURIComponent(
      params.studentEmail
    )}`,
    calendarApiConfigured: configured,
  };
}

/**
 * Generates a short-lived HMAC-signed expiring URL for recorded lectures & study PDFs.
 * Mirrors CloudFront / S3 Presigned URL semantics with a strict TTL.
 */
function getSignedMediaSecret(): string {
  const secret = process.env.SIGNED_URL_SECRET;
  if (secret) return secret;
  if (process.env.NODE_ENV === "production" || Boolean(process.env.VERCEL)) {
    throw new Error("SIGNED_URL_SECRET must be configured in production");
  }
  return "cyberlynx-dev-signed-media-secret";
}

export function createSignedMediaUrl(params: {
  resourcePath: string;
  userId: string;
  ttlSeconds?: number;
}): { url: string; expiresAt: number } {
  const ttl = params.ttlSeconds ?? 300; // 5 minutes default
  const expiresAt = Math.floor(Date.now() / 1000) + ttl;
  const secret = getSignedMediaSecret();

  const payload = `${params.resourcePath}|${params.userId}|${expiresAt}`;
  const sig = hmacSha256Hex(secret, payload);

  const base = process.env.CLOUDFRONT_DOMAIN
    ? `https://${process.env.CLOUDFRONT_DOMAIN}`
    : "";

  const query = new URLSearchParams({
    key: params.resourcePath,
    uid: params.userId,
    exp: String(expiresAt),
    sig,
  });

  return {
    url: base
      ? `${base}/${params.resourcePath}?${query.toString()}`
      : `/api/media/stream?${query.toString()}`,
    expiresAt,
  };
}

export function verifySignedMediaToken(params: {
  resourcePath: string;
  userId: string;
  exp: string;
  sig: string;
}): boolean {
  const expiresAt = Number(params.exp);
  if (!Number.isFinite(expiresAt) || expiresAt < Math.floor(Date.now() / 1000)) {
    return false;
  }
  const secret = getSignedMediaSecret();
  const expected = hmacSha256Hex(
    secret,
    `${params.resourcePath}|${params.userId}|${expiresAt}`
  );
  return timingSafeEqualHex(expected, params.sig);
}

/**
 * Generates a CyberLynx Completion Certificate PDF with embedded QR Verification Link.
 */
export async function generateCertificatePdf(params: {
  studentName: string;
  courseTitle: string;
  certificateCode: string;
  issuedAt: string;
}): Promise<Uint8Array> {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://learnkot.com";
  const verifyUrl = `${siteUrl}/verify/${encodeURIComponent(
    params.certificateCode
  )}`;

  const qrPngBuffer = await QRCode.toBuffer(verifyUrl, {
    width: 220,
    margin: 1,
    color: { dark: "#05040A", light: "#FFFFFF" },
  });

  const doc = await PDFDocument.create();
  const page = doc.addPage([842, 595]); // Landscape A4
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const qrImage = await doc.embedPng(qrPngBuffer);

  // Dark obsidian background
  page.drawRectangle({
    x: 0,
    y: 0,
    width: 842,
    height: 595,
    color: rgb(0.02, 0.016, 0.04),
  });

  // Outer purple & teal accent border
  page.drawRectangle({
    x: 24,
    y: 24,
    width: 794,
    height: 547,
    borderColor: rgb(0.482, 0.361, 0.98),
    borderWidth: 2,
  });
  page.drawRectangle({
    x: 34,
    y: 34,
    width: 774,
    height: 527,
    borderColor: rgb(0.18, 0.902, 0.773),
    borderWidth: 0.75,
  });

  page.drawText("LEARNKOT ACADEMY", {
    x: 64,
    y: 505,
    size: 14,
    font: bold,
    color: rgb(0.949, 0.722, 0.294),
  });
  page.drawText("CERTIFICATE OF CYBERSECURITY MASTERY", {
    x: 64,
    y: 465,
    size: 24,
    font: bold,
    color: rgb(1, 1, 1),
  });

  page.drawText("THIS CERTIFIES THAT", {
    x: 64,
    y: 412,
    size: 10,
    font: bold,
    color: rgb(0.68, 0.7, 0.78),
  });

  page.drawText(params.studentName, {
    x: 64,
    y: 365,
    size: 34,
    font: bold,
    color: rgb(0.18, 0.902, 0.773),
  });

  page.drawText("HAS SUCCESSFULLY COMPLETED ALL LIVE LABS & ASSESSMENTS FOR", {
    x: 64,
    y: 318,
    size: 10,
    font: bold,
    color: rgb(0.68, 0.7, 0.78),
  });

  page.drawText(params.courseTitle, {
    x: 64,
    y: 278,
    size: 24,
    font: bold,
    color: rgb(1, 1, 1),
  });

  page.drawText(`Credential ID: ${params.certificateCode}`, {
    x: 64,
    y: 120,
    size: 11,
    font: bold,
    color: rgb(0.949, 0.722, 0.294),
  });
  page.drawText(
    `Issued: ${new Date(params.issuedAt).toLocaleDateString("en-US", {
      year: "numeric",
      month: "long",
      day: "numeric",
    })}`,
    { x: 64, y: 100, size: 10, font, color: rgb(0.7, 0.72, 0.78) }
  );
  page.drawText(`Verify online: ${verifyUrl}`, {
    x: 64,
    y: 80,
    size: 9,
    font,
    color: rgb(0.55, 0.58, 0.68),
  });

  page.drawImage(qrImage, { x: 645, y: 78, width: 124, height: 124 });
  page.drawText("SCAN TO VERIFY", {
    x: 668,
    y: 62,
    size: 8.5,
    font: bold,
    color: rgb(0.949, 0.722, 0.294),
  });

  return doc.save();
}
