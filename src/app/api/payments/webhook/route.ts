import crypto from "crypto";
import { NextResponse } from "next/server";
import Stripe from "stripe";
import {
  ensureStoreReady,
  flushStoreToSupabase,
  recordAuditLog,
} from "@/lib/db";
import { finalizeCapturedPayment } from "@/lib/payments";
import { getClientIp, hmacSha256Hex, timingSafeEqualHex } from "@/lib/security";

function isProdEnv(): boolean {
  return process.env.NODE_ENV === "production" || Boolean(process.env.VERCEL);
}

/**
 * POST /api/payments/webhook
 * Signed & idempotent webhook endpoint for Razorpay and Stripe:
 * Handles payment.captured, payment.failed, refund.processed.
 * Fails closed when webhook secrets are missing in production.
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
      (isProdEnv() ? "" : "clx-dev-razorpay-webhook-secret");
    if (!secret) {
      return NextResponse.json(
        { error: "RAZORPAY_WEBHOOK_SECRET is not configured" },
        { status: 503 }
      );
    }

    const expected = hmacSha256Hex(secret, rawBody);
    if (!timingSafeEqualHex(expected, razorpaySig)) {
      return NextResponse.json({ error: "Invalid Razorpay webhook signature" }, { status: 401 });
    }

    let payload: Record<string, unknown>;
    try {
      payload = JSON.parse(rawBody) as Record<string, unknown>;
    } catch {
      return NextResponse.json({ error: "Invalid JSON webhook payload" }, { status: 400 });
    }

    const payloadBody = payload?.payload as Record<string, { entity?: Record<string, unknown> }> | undefined;
    const paymentEntity = payloadBody?.payment?.entity;
    const refundEntity = payloadBody?.refund?.entity;

    const eventType = String(payload?.event || "");
    const fallbackEntityId =
      typeof paymentEntity?.id === "string"
        ? paymentEntity.id
        : typeof refundEntity?.id === "string"
        ? refundEntity.id
        : crypto.createHash("sha256").update(rawBody).digest("hex").slice(0, 16);

    const eventId =
      req.headers.get("x-razorpay-event-id") ||
      `rzp_${eventType || "evt"}_${fallbackEntityId}`;

    if (store.webhookEvents.some((e) => e.eventId === eventId)) {
      return NextResponse.json({ received: true, idempotentDuplicate: true });
    }

    if (
      eventType === "payment.captured" &&
      typeof paymentEntity?.order_id === "string" &&
      typeof paymentEntity?.id === "string"
    ) {
      const existingPayment = store.payments.find(
        (p) => p.gatewayOrderId === paymentEntity.order_id
      );
      if (
        existingPayment &&
        Number(paymentEntity.amount) === existingPayment.amountInr &&
        String(paymentEntity.currency || "INR").toUpperCase() === existingPayment.currency
      ) {
        await finalizeCapturedPayment({
          gatewayOrderId: paymentEntity.order_id,
          gatewayPaymentId: paymentEntity.id,
          gatewaySignature: razorpaySig,
          ipAddress: ip,
        });
      }
    } else if (
      eventType === "payment.failed" &&
      typeof paymentEntity?.order_id === "string"
    ) {
      const payment = store.payments.find(
        (p) => p.gatewayOrderId === paymentEntity.order_id
      );
      if (payment && payment.status !== "CAPTURED") {
        payment.status = "FAILED";
        payment.failureReason =
          String(paymentEntity.error_description || "Payment declined by issuer");
        payment.updatedAt = new Date().toISOString();
      }
    } else if (
      (eventType === "refund.processed" || eventType === "refund.created") &&
      typeof refundEntity?.payment_id === "string"
    ) {
      const payment = store.payments.find(
        (p) => p.gatewayPaymentId === refundEntity.payment_id
      );
      if (payment) {
        const refundedPaise = Number(refundEntity.amount || payment.amountInr);
        const isFullRefund = refundedPaise >= payment.amountInr;
        payment.status = isFullRefund ? "REFUNDED" : "PARTIAL_REFUND";
        payment.updatedAt = new Date().toISOString();
        if (isFullRefund) {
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
    await flushStoreToSupabase(store);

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
  if (stripeSig) {
    if (!process.env.STRIPE_SECRET_KEY || !process.env.STRIPE_WEBHOOK_SECRET) {
      return NextResponse.json(
        { error: "Stripe webhook secrets are not configured" },
        { status: 503 }
      );
    }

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
        const existingPayment = store.payments.find((p) => p.gatewayOrderId === pi.id);
        const expectedMinor =
          existingPayment?.currency === "USD"
            ? existingPayment.amountUsd
            : existingPayment?.amountInr;
        if (existingPayment && expectedMinor && pi.amount_received >= expectedMinor) {
          await finalizeCapturedPayment({
            gatewayOrderId: pi.id,
            gatewayPaymentId: pi.latest_charge ? String(pi.latest_charge) : pi.id,
            gatewaySignature: stripeSig.slice(0, 64),
            ipAddress: ip,
          });
        }
      }

      store.webhookEvents.push({
        id: `wh-${crypto.randomUUID()}`,
        gateway: "STRIPE",
        eventId: event.id,
        eventType: event.type,
        processedAt: new Date().toISOString(),
      });
      await flushStoreToSupabase(store);

      return NextResponse.json({ received: true });
    } catch {
      return NextResponse.json({ error: "Invalid Stripe webhook signature" }, { status: 401 });
    }
  }

  return NextResponse.json({ error: "Missing valid gateway signature header" }, { status: 400 });
}
