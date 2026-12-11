import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { clearAuthCookies, REFRESH_COOKIE_NAME } from "@/lib/auth";
import { ensureStoreReady, persistLocalStore } from "@/lib/db";
import { sha256Hex } from "@/lib/security";

export async function POST() {
  const cookieStore = await cookies();
  const raw = cookieStore.get(REFRESH_COOKIE_NAME)?.value;
  if (raw) {
    const store = await ensureStoreReady();
    const h = sha256Hex(raw);
    const rec = store.refreshTokens.find((t) => t.tokenHash === h && !t.revokedAt);
    if (rec) {
      rec.revokedAt = new Date().toISOString();
      persistLocalStore(store);
    }
  }
  await clearAuthCookies();
  return NextResponse.json({ ok: true });
}
