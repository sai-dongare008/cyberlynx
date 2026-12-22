import crypto from "crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedUser } from "@/lib/auth";
import { ensureStoreReady, flushStoreToSupabase, recordAuditLog } from "@/lib/db";
import {
  checkRateLimit,
  CSRF_NONCE_COOKIE,
  getClientIp,
  sanitizePlainText,
  verifyPaymentCsrf,
} from "@/lib/security";

const RefundRequestSchema = z.object({
  paymentId: z.string().min(3).max(120),
  reason: z.string().min(5).max(300),
});

export async function POST(req: Request) {
  const cookieStore = await cookies();
  if (!verifyPaymentCsrf(req, cookieStore.get(CSRF_NONCE_COOKIE)?.value)) {
    return NextResponse.json({ error: "Invalid origin or CSRF token" }, { status: 403 });
  }
  const user = await getAuthenticatedUser(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const ip = getClientIp(req.headers);
  const rl = checkRateLimit(`refund:${user.id}:${ip}`, 5, 15 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many refund requests" }, { status: 429 });
  }

  const body = await req.json().catch(() => null);
  const parsed = RefundRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Provide valid paymentId and reason" }, { status: 400 });
  }

  const store = await ensureStoreReady();
  const payment = store.payments.find((p) => p.id === parsed.data.paymentId);
  if (!payment) {
    return NextResponse.json({ error: "Payment not found" }, { status: 404 });
  }
  if (payment.userId !== user.id && user.role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (payment.status !== "CAPTURED") {
    return NextResponse.json({ error: "Only captured payments can be refunded" }, { status: 400 });
  }

  const existing = store.refunds.find(
    (r) => r.paymentId === payment.id && r.status !== "FAILED"
  );
  if (existing) {
    return NextResponse.json({ error: "Refund already requested for this payment" }, { status: 409 });
  }

  const refund = {
    id: `ref-${crypto.randomUUID()}`,
    paymentId: payment.id,
    gatewayRefundId: null,
    amountInr: payment.amountInr,
    reason: sanitizePlainText(parsed.data.reason, 300),
    status: "REQUESTED" as const,
    requestedBy: user.email,
    processedBy: null,
    createdAt: new Date().toISOString(),
  };
  store.refunds.unshift(refund);
  await flushStoreToSupabase(store);

  await recordAuditLog({
    actorId: user.id,
    actorEmail: user.email,
    action: "REFUND_REQUESTED",
    resource: "Refund",
    resourceId: refund.id,
    ipAddress: ip,
    details: `Refund requested for ${payment.invoiceNumber || payment.id}`,
  });

  return NextResponse.json({ refund }, { status: 201 });
}
