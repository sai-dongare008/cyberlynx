import crypto from "crypto";
import { NextResponse } from "next/server";
import Stripe from "stripe";
import { ensureStoreReady, persistLocalStore, recordAuditLog } from "@/lib/db";
import { finalizeCapturedPayment } from "@/lib/payments";
import { getClientIp, hmacSha256Hex, timingSafeEqualHex } from "@/lib/security";

/**
 * POST /api/payments/webhook
 * Signed & idempotent webhook endpoint for Razorpay and Stripe:
 * Handles payment.captured, payment.failed, refund.processed.
 */
export async function POST(req: Request) {
  const rawBody = await req.text();
  const ip = getClientIp(req.headers);
  const razorpaySig = req.headers.get("x-razorpay-signature");
  const stripeSig = req.headers.get("stripe-signature");

  const store = await ensureStoreReady();

  // 1. Razorpay Webhook Verification
  if (razorpaySig) {
    const secret =
      process.env.RAZORPAY_WEBHOOK_SECRET ||
      process.env.JWT_ACCESS_SECRET ||
      "clx-dev-razorpay-webhook-secret";
    const expected = hmacSha256Hex(secret, rawBody);
    if (!timingSafeEqualHex(expected, razorpaySig)) {
      return NextResponse.json({ error: "Invalid Razorpay webhook signature" }, { status: 401 });
    }

    const payload = JSON.parse(rawBody);
    const eventId =
      req.headers.get("x-razorpay-event-id") ||
      payload?.payload?.payment?.entity?.id ||
      `rzp_evt_${crypto.createHash("sha256").update(rawBody).digest("hex").slice(0, 16)}`;

    // Idempotency check
    if (store.webhookEvents.some((e) => e.eventId === eventId)) {
      return NextResponse.json({ received: true, idempotentDuplicate: true });
    }

    const eventType = String(payload?.event || "");
    const paymentEntity = payload?.payload?.payment?.entity;

    if (eventType === "payment.captured" && paymentEntity?.order_id) {
      try {
        await finalizeCapturedPayment({
          gatewayOrderId: paymentEntity.order_id,
          gatewayPaymentId: paymentEntity.id,
          gatewaySignature: razorpaySig,
          ipAddress: ip,
        });
      } catch {
        // Order may belong to another environment; still record webhook idempotently
      }
    } else if (eventType === "payment.failed" && paymentEntity?.order_id) {
      const payment = store.payments.find(
        (p) => p.gatewayOrderId === paymentEntity.order_id
      );
      if (payment && payment.status !== "CAPTURED") {
        payment.status = "FAILED";
        payment.failureReason =
          paymentEntity.error_description || "Payment declined by issuer";
        payment.updatedAt = new Date().toISOString();
      }
    } else if (eventType === "refund.processed" || eventType === "refund.created") {
      const refundEntity = payload?.payload?.refund?.entity;
      if (refundEntity?.payment_id) {
        const payment = store.payments.find(
          (p) => p.gatewayPaymentId === refundEntity.payment_id
        );
        if (payment) {
          payment.status = "REFUNDED";
          payment.updatedAt = new Date().toISOString();
          const enr = store.enrollments.find((e) => e.paymentId === payment.id);
          if (enr) enr.status = "REFUNDED";
        }
      }
    }

    store.webhookEvents.push({
      id: `wh-${crypto.randomUUID()}`,
      gateway: "RAZORPAY",
      eventId,
      eventType,
      processedAt: new Date().toISOString(),
    });
    persistLocalStore(store);

    await recordAuditLog({
      action: "WEBHOOK_PROCESSED",
      resource: "PaymentWebhook",
      resourceId: eventId,
      ipAddress: ip,
      details: `Razorpay webhook ${eventType} processed idempotently`,
    });

    return NextResponse.json({ received: true });
  }

  // 2. Stripe Webhook Verification
  if (stripeSig && process.env.STRIPE_SECRET_KEY && process.env.STRIPE_WEBHOOK_SECRET) {
    try {
      const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
      const event = stripe.webhooks.constructEvent(
        rawBody,
        stripeSig,
        process.env.STRIPE_WEBHOOK_SECRET
      );

      if (store.webhookEvents.some((e) => e.eventId === event.id)) {
        return NextResponse.json({ received: true, idempotentDuplicate: true });
      }

      if (event.type === "payment_intent.succeeded") {
        const pi = event.data.object as Stripe.PaymentIntent;
        await finalizeCapturedPayment({
          gatewayOrderId: pi.id,
          gatewayPaymentId: pi.latest_charge ? String(pi.latest_charge) : pi.id,
          gatewaySignature: stripeSig.slice(0, 64),
          ipAddress: ip,
        }).catch(() => {});
      }

      store.webhookEvents.push({
        id: `wh-${crypto.randomUUID()}`,
        gateway: "STRIPE",
        eventId: event.id,
        eventType: event.type,
        processedAt: new Date().toISOString(),
      });
      persistLocalStore(store);

      return NextResponse.json({ received: true });
    } catch {
      return NextResponse.json({ error: "Invalid Stripe webhook signature" }, { status: 401 });
    }
  }

  return NextResponse.json({ error: "Missing valid gateway signature header" }, { status: 400 });
}
