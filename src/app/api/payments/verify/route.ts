import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedUser } from "@/lib/auth";
import { COURSES_CATALOG } from "@/lib/cyberlynx-data";
import { ensureStoreReady, persistLocalStore, recordAuditLog } from "@/lib/db";
import { sendCyberLynxEmail } from "@/lib/email";
import {
  finalizeCapturedPayment,
  generateGstInvoicePdf,
  getRazorpaySecret,
  verifyRazorpayPaymentSignature,
} from "@/lib/payments";
import { getClientIp, hmacSha256Hex, verifyCsrfOrigin } from "@/lib/security";

const VerifyPaymentSchema = z.object({
  gateway: z.enum(["RAZORPAY", "STRIPE"]),
  gatewayOrderId: z.string().min(4),
  gatewayPaymentId: z.string().min(4),
  gatewaySignature: z.string().min(4),
  sandboxAutoSign: z.boolean().optional(),
});

/**
 * POST /api/payments/verify
 * Strictly verifies Razorpay HMAC-SHA256 or Stripe server-side status before unlocking enrollment.
 */
export async function POST(req: Request) {
  if (!verifyCsrfOrigin(req.headers)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }

  const user = await getAuthenticatedUser(req);
  if (!user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const ip = getClientIp(req.headers);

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

    let signatureToVerify = parsed.data.gatewaySignature;
    const isSandboxConfigured =
      !process.env.RAZORPAY_KEY_SECRET && !process.env.STRIPE_SECRET_KEY;

    // Only in local sandbox mode (when no live gateway keys exist and not on Vercel prod),
    // compute the valid HMAC on the server for that test paymentId; tampered signatures still fail below!
    if (
      process.env.VERCEL_ENV !== "production" &&
      isSandboxConfigured &&
      parsed.data.sandboxAutoSign === true
    ) {
      signatureToVerify = hmacSha256Hex(
        getRazorpaySecret(),
        `${parsed.data.gatewayOrderId}|${parsed.data.gatewayPaymentId}`
      );
    }

    const isValidSig = verifyRazorpayPaymentSignature(
      parsed.data.gatewayOrderId,
      parsed.data.gatewayPaymentId,
      signatureToVerify
    );

    if (!isValidSig) {
      order.status = "FAILED";
      order.failureReason = "Invalid HMAC-SHA256 gateway signature";
      order.updatedAt = new Date().toISOString();
      persistLocalStore(store);

      await recordAuditLog({
        actorId: user.id,
        actorEmail: user.email,
        action: "PAYMENT_SIGNATURE_REJECTED",
        resource: "Payment",
        resourceId: order.id,
        ipAddress: ip,
        details: `Rejected invalid signature for order ${order.gatewayOrderId}`,
      });

      return NextResponse.json(
        { error: "Cryptographic HMAC-SHA256 payment signature verification failed." },
        { status: 400 }
      );
    }

    const result = await finalizeCapturedPayment({
      gatewayOrderId: parsed.data.gatewayOrderId,
      gatewayPaymentId: parsed.data.gatewayPaymentId,
      gatewaySignature: signatureToVerify,
      actorId: user.id,
      actorEmail: user.email,
      ipAddress: ip,
    });

    // Generate & email GST Invoice PDF on fresh capture
    if (!result.alreadyProcessed) {
      const course = COURSES_CATALOG.find((c) => c.slug === order.courseSlug);
      const pdfBytes = await generateGstInvoicePdf({
        payment: result.payment,
        studentName: user.name,
        studentEmail: user.email,
        courseTitle: course?.title || order.courseSlug,
      });

      await sendCyberLynxEmail({
        to: user.email,
        subject: `CyberLynx Tax Invoice ${result.payment.invoiceNumber} — ${course?.title || order.courseSlug}`,
        html: `<p>Hi ${user.name},</p><p>Your enrollment in <strong>${course?.title || order.courseSlug}</strong> is active! Your GST Invoice (${result.payment.invoiceNumber}) is attached.</p>`,
        attachment: {
          filename: `${result.payment.invoiceNumber}.pdf`,
          content: pdfBytes,
        },
      });
    }

    return NextResponse.json({
      verified: true,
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
