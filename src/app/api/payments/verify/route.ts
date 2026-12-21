import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedUser } from "@/lib/auth";
import { COURSES_CATALOG } from "@/lib/cyberlynx-data";
import {
  ensureStoreReady,
  flushStoreToSupabase,
  recordAuditLog,
} from "@/lib/db";
import { sendCyberLynxEmail } from "@/lib/email";
import {
  finalizeCapturedPayment,
  generateGstInvoicePdf,
  getRazorpaySecret,
  verifyRazorpayLiveCapture,
  verifyStripeLiveCapture,
} from "@/lib/payments";
import {
  checkRateLimit,
  CSRF_NONCE_COOKIE,
  escapeHtml,
  getClientIp,
  hmacSha256Hex,
  verifyPaymentCsrf,
} from "@/lib/security";

const VerifyPaymentSchema = z.object({
  gateway: z.enum(["RAZORPAY", "STRIPE"]),
  gatewayOrderId: z.string().min(4).max(160),
  gatewayPaymentId: z.string().min(4).max(160),
  gatewaySignature: z.string().min(4).max(512),
  sandboxAutoSign: z.boolean().optional(),
});

const MAX_ORDER_AGE_MS = 2 * 60 * 60 * 1000; // 2 hours

/**
 * POST /api/payments/verify
 * Strictly verifies Razorpay (HMAC-SHA256 + gateway payment fetch) or Stripe
 * (PaymentIntent status + amount/currency/userId match) before unlocking enrollment.
 */
export async function POST(req: Request) {
  const cookieStore = await cookies();
  if (!verifyPaymentCsrf(req, cookieStore.get(CSRF_NONCE_COOKIE)?.value)) {
    return NextResponse.json({ error: "Invalid origin or CSRF token" }, { status: 403 });
  }

  const user = await getAuthenticatedUser(req);
  if (!user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const ip = getClientIp(req.headers);
  const rl = checkRateLimit(`verify-pay:${user.id}:${ip}`, 15, 15 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many verification attempts" }, { status: 429 });
  }

  try {
    const body = await req.json();
    const parsed = VerifyPaymentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid payment verification payload" }, { status: 400 });
    }

    const store = await ensureStoreReady();
    const order = store.payments.find(
      (p) =>
        p.gatewayOrderId === parsed.data.gatewayOrderId && p.userId === user.id
    );

    if (!order) {
      return NextResponse.json({ error: "Order not found for current user" }, { status: 404 });
    }
    if (order.gateway !== parsed.data.gateway) {
      return NextResponse.json({ error: "Payment gateway mismatch for order" }, { status: 400 });
    }
    if (order.status === "FAILED" || order.status === "REFUNDED") {
      return NextResponse.json({ error: "Order is no longer valid for capture" }, { status: 400 });
    }
    if (
      order.status === "CREATED" &&
      Date.now() - new Date(order.createdAt).getTime() > MAX_ORDER_AGE_MS
    ) {
      order.status = "FAILED";
      order.failureReason = "Payment order expired before capture";
      order.updatedAt = new Date().toISOString();
      await flushStoreToSupabase(store);
      return NextResponse.json({ error: "Payment order expired. Please start a fresh checkout." }, { status: 400 });
    }

    let signatureToVerify = parsed.data.gatewaySignature;
    const isLocalDevOnly =
      process.env.NODE_ENV === "development" && !process.env.VERCEL;
    const isSandboxConfigured =
      !process.env.RAZORPAY_KEY_SECRET && !process.env.STRIPE_SECRET_KEY;

    // Sandbox auto-signing is strictly restricted to local non-Vercel dev when no gateway keys exist
    if (isLocalDevOnly && isSandboxConfigured && parsed.data.sandboxAutoSign === true) {
      signatureToVerify = hmacSha256Hex(
        getRazorpaySecret(),
        `${parsed.data.gatewayOrderId}|${parsed.data.gatewayPaymentId}`
      );
    }

    let verification: { ok: boolean; reason?: string; chargeId?: string };

    if (order.gateway === "STRIPE") {
      const expectedMinor =
        order.currency === "USD" ? order.amountUsd : order.amountInr;
      verification = await verifyStripeLiveCapture({
        paymentIntentId: order.gatewayOrderId,
        expectedAmountMinor: expectedMinor,
        expectedCurrency: order.currency,
        expectedUserId: user.id,
      });
    } else {
      verification = await verifyRazorpayLiveCapture({
        orderId: parsed.data.gatewayOrderId,
        paymentId: parsed.data.gatewayPaymentId,
        signature: signatureToVerify,
        expectedAmountInrPaise: order.amountInr,
      });
    }

    if (!verification.ok) {
      order.status = "FAILED";
      order.failureReason = verification.reason || "Cryptographic payment verification failed";
      order.updatedAt = new Date().toISOString();
      await flushStoreToSupabase(store);

      await recordAuditLog({
        actorId: user.id,
        actorEmail: user.email,
        action: "PAYMENT_VERIFICATION_REJECTED",
        resource: "Payment",
        resourceId: order.id,
        ipAddress: ip,
        details: `Rejected verification for ${order.gatewayOrderId}: ${order.failureReason}`,
      });

      return NextResponse.json(
        { error: order.failureReason },
        { status: 400 }
      );
    }

    const result = await finalizeCapturedPayment({
      gatewayOrderId: parsed.data.gatewayOrderId,
      gatewayPaymentId: verification.chargeId || parsed.data.gatewayPaymentId,
      gatewaySignature: signatureToVerify,
      actorId: user.id,
      actorEmail: user.email,
      ipAddress: ip,
    });

    if (!result.alreadyProcessed) {
      const course =
        store.courses.find((c) => c.slug === order.courseSlug) ??
        COURSES_CATALOG.find((c) => c.slug === order.courseSlug);
      const courseTitle = course?.title || order.courseSlug;
      const pdfBytes = await generateGstInvoicePdf({
        payment: result.payment,
        studentName: user.name,
        studentEmail: user.email,
        courseTitle,
      });

      await sendCyberLynxEmail({
        to: user.email,
        subject: `Learnkot Tax Invoice ${result.payment.invoiceNumber} — ${courseTitle}`,
        html: `<p>Hi ${escapeHtml(user.name)},</p><p>Your enrollment in <strong>${escapeHtml(courseTitle)}</strong> is active! Your GST Invoice (${escapeHtml(result.payment.invoiceNumber || "")}) is attached.</p>`,
        attachment: {
          filename: `${result.payment.invoiceNumber}.pdf`,
          content: pdfBytes,
        },
      });
    }

    return NextResponse.json({
      verified: true,
      paymentId: result.payment.id,
      invoiceNumber: result.payment.invoiceNumber,
      enrollmentId: result.enrollment?.id,
      courseSlug: result.payment.courseSlug,
      alreadyProcessed: result.alreadyProcessed,
    });
  } catch (err) {
    console.error("Verify payment error:", err);
    return NextResponse.json({ error: "Payment verification failed" }, { status: 500 });
  }
}
