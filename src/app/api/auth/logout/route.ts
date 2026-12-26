import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  clearAuthCookies,
  LEGACY_REFRESH_COOKIE_NAME,
  REFRESH_COOKIE_NAME,
} from "@/lib/auth";
import { ensureStoreReady, flushStoreToSupabase } from "@/lib/db";
import { sha256Hex, verifyCsrfOrigin } from "@/lib/security";

export async function POST(req: Request) {
  if (!verifyCsrfOrigin(req.headers)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }
  const cookieStore = await cookies();
  const raw =
    cookieStore.get(REFRESH_COOKIE_NAME)?.value ??
    cookieStore.get(LEGACY_REFRESH_COOKIE_NAME)?.value;
  if (raw) {
    const store = await ensureStoreReady();
    const h = sha256Hex(raw);
    const rec = store.refreshTokens.find((t) => t.tokenHash === h && !t.revokedAt);
    if (rec) {
      rec.revokedAt = new Date().toISOString();
      await flushStoreToSupabase(store);
    }
  }
  await clearAuthCookies();
  return NextResponse.json({ ok: true });
}
