import crypto from "crypto";
import { NextResponse } from "next/server";
import { getAuthenticatedUser, verifyTotpCode } from "@/lib/auth";
import { ensureStoreReady, flushStoreToSupabase, recordAuditLog } from "@/lib/db";
import { checkRateLimit, getClientIp, verifyCsrfOrigin } from "@/lib/security";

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
      mobileNumber: user.mobileNumber ?? null,
      name: user.name,
      role: user.role,
      emailVerified: user.emailVerified,
      accountApproved: user.accountApproved !== false,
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

  const ip = getClientIp(req.headers);
  const rl = checkRateLimit(`admin-2fa:${user.id}:${ip}`, 10, 15 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many 2FA requests" }, { status: 429 });
  }

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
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
    await flushStoreToSupabase(store);

    const otpAuthUrl = `otpauth://totp/Learnkot:${encodeURIComponent(
      dbUser.email
    )}?secret=${secret}&issuer=Learnkot`;
    return NextResponse.json({ secret, otpAuthUrl });
  }

  if (body?.action === "enable-2fa") {
    if (!dbUser.totpSecret || !verifyTotpCode(dbUser.totpSecret, String(body?.code || ""))) {
      return NextResponse.json({ error: "Invalid TOTP verification code" }, { status: 400 });
    }
    dbUser.totpEnabled = true;
    const nowIso = new Date().toISOString();
    for (const rt of store.refreshTokens) {
      if (rt.userId === dbUser.id && !rt.revokedAt) rt.revokedAt = nowIso;
    }
    await flushStoreToSupabase(store);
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
