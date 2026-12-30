import crypto from "crypto";
import Razorpay from "razorpay";
import Stripe from "stripe";
import { PDFDocument, rgb, StandardFonts } from "pdf-lib";
import {
  COURSES_CATALOG,
  PRICING_TIERS,
} from "@/lib/cyberlynx-data";
import {
  DbPayment,
  ensureStoreReady,
  flushStoreToSupabase,
  PlanType,
  recordAuditLog,
} from "@/lib/db";
import { hmacSha256Hex, timingSafeEqualHex, escapeHtml } from "@/lib/security";
import { sendCyberLynxEmail } from "@/lib/email";

/**
 * Authoritative server-side price calculation (INR paise / USD cents) with coupon validation.
 * Never trusts client-submitted amounts.
 */
export async function computeOrderPricing(params: {
  userId?: string;
  courseSlug: string;
  planType: PlanType;
  currency: "INR" | "USD";
  couponCode?: string | null;
}) {
  const store = await ensureStoreReady();
  const virtualLiveCourse =
    params.courseSlug === "live-class" ||
    params.courseSlug === "live-24h" ||
    params.courseSlug === "all-access-monthly" ||
    params.courseSlug === "annual-pro-pass" ||
    params.planType === "LIVE_24H" ||
    params.planType === "MONTHLY" ||
    params.planType === "YEARLY"
      ? {
          id: "course-live-class",
          slug: params.courseSlug || "live-class",
          title: "Learnkot Live Class",
          priceInr: 29,
          priceUsd: 1,
          batchName: "Live Batch",
        }
      : null;

  const course =
    store.courses.find((c) => c.slug === params.courseSlug) ??
    COURSES_CATALOG.find((c) => c.slug === params.courseSlug) ??
    virtualLiveCourse;

  if (!course) {
    throw new Error("Live pass or track not found");
  }

  let baseInr = course.priceInr; // rupees
  let baseUsd = course.priceUsd; // dollars

  if (params.planType === "LIVE_24H") {
    const tier = PRICING_TIERS.find((t) => t.planType === "LIVE_24H")!;
    baseInr = tier.priceInr; // ₹10 for 24-hour live pass
    baseUsd = tier.priceUsd;
  } else if (params.planType === "MONTHLY") {
    const tier = PRICING_TIERS.find((t) => t.planType === "MONTHLY")!;
    baseInr = tier.priceInr; // ₹2,999
    baseUsd = tier.priceUsd;
  } else if (params.planType === "YEARLY") {
    const tier = PRICING_TIERS.find((t) => t.planType === "YEARLY")!;
    baseInr = tier.priceInr;
    baseUsd = tier.priceUsd;
  } else if (params.planType === "INSTALLMENT") {
    // 3-month EMI first installment = 1/3 of course fee (rounded up)
    baseInr = Math.ceil(course.priceInr / 3);
    baseUsd = Math.ceil(course.priceUsd / 3);
  }

  let discountInr = 0;
  let discountUsd = 0;
  let appliedCoupon: string | null = null;

  if (params.couponCode && params.couponCode.trim()) {
    const normalized = params.couponCode.trim().toUpperCase();
    const coupon = store.coupons.find(
      (c) => c.code === normalized && c.active && c.usedCount < c.usageLimit
    );
    if (!coupon) {
      throw new Error("Invalid or expired coupon code");
    }
    if (
      params.userId &&
      store.payments.some(
        (p) =>
          p.userId === params.userId &&
          p.couponCode === coupon.code &&
          p.status === "CAPTURED"
      )
    ) {
      throw new Error("You have already redeemed this coupon code.");
    }
    discountInr = Math.round((baseInr * coupon.discountPct) / 100);
    if (coupon.maxDiscountInr && discountInr > coupon.maxDiscountInr) {
      discountInr = coupon.maxDiscountInr;
    }
    discountUsd = Math.round((baseUsd * coupon.discountPct) / 100);
    appliedCoupon = coupon.code;
  }

  const minInr = params.planType === "LIVE_24H" ? 29 : Math.min(100, baseInr);
  const minUsd = params.planType === "LIVE_24H" ? 1 : Math.min(5, baseUsd);
  const finalInrMajor = Math.max(minInr, baseInr - discountInr);
  const finalUsdMajor = Math.max(minUsd, baseUsd - discountUsd);

  const amountInrPaise = finalInrMajor * 100;
  const amountUsdCents = finalUsdMajor * 100;
  // GST 18% included in INR total (base = total / 1.18)
  const gstAmountInrPaise = Math.round((amountInrPaise * 18) / 118);

  return {
    course,
    amountInrPaise,
    amountUsdCents,
    gstAmountInrPaise,
    appliedCoupon,
    discountInr,
  };
}

function isProductionEnv(): boolean {
  return process.env.NODE_ENV === "production" || Boolean(process.env.VERCEL);
}

export function getRazorpaySecret(): string {
  const secret = process.env.RAZORPAY_KEY_SECRET;
  if (secret) return secret;
  if (isProductionEnv()) {
    throw new Error("RAZORPAY_KEY_SECRET is not configured on this server.");
  }
  return "clx-dev-razorpay-sandbox-secret";
}

function getQrChallengeSecret(): string {
  const secret = process.env.SIGNED_URL_SECRET || process.env.CSRF_SECRET;
  if (secret) return secret;
  if (isProductionEnv()) {
    throw new Error("SIGNED_URL_SECRET is required in production.");
  }
  return "cyberlynx-dev-qr-challenge-secret";
}

export function createSignedQrChallenge(params: {
  userId: string;
  courseSlug: string;
  amountInr: number;
}): { qrReference: string; expiresAt: number; signature: string } {
  const qrReference = `CLX-QR-${crypto.randomBytes(6).toString("hex").toUpperCase()}`;
  const expiresAt = Math.floor(Date.now() / 1000) + 60 * 30; // 30 minutes
  const payload = `${qrReference}|${params.userId}|${params.courseSlug}|${params.amountInr}|${expiresAt}`;
  const signature = hmacSha256Hex(getQrChallengeSecret(), payload);
  return { qrReference, expiresAt, signature };
}

export function verifySignedQrChallenge(params: {
  qrReference: string;
  userId: string;
  courseSlug: string;
  amountInr: number;
  expiresAt: number;
  signature: string;
}): boolean {
  if (!Number.isFinite(params.expiresAt) || params.expiresAt < Math.floor(Date.now() / 1000)) {
    return false;
  }
  const payload = `${params.qrReference}|${params.userId}|${params.courseSlug}|${params.amountInr}|${params.expiresAt}`;
  const expected = hmacSha256Hex(getQrChallengeSecret(), payload);
  return timingSafeEqualHex(expected, params.signature);
}

export async function createServerPaymentOrder(params: {
  userId: string;
  userEmail: string;
  userName?: string;
  customerPhone?: string | null;
  siteOrigin?: string;
  courseSlug: string;
  gateway: "UPIPAY" | "RAZORPAY" | "STRIPE";
  planType: PlanType;
  currency: "INR" | "USD";
  couponCode?: string | null;
  idempotencyKey: string;
  ipAddress?: string | null;
}) {
  const store = await ensureStoreReady();

  // Idempotency: return existing CREATED order for same idempotencyKey
  const existing = store.payments.find(
    (p) => p.idempotencyKey === params.idempotencyKey && p.userId === params.userId
  );
  if (existing) {
    if (existing.gateway === "UPIPAY") {
      if (existing.status === "CREATED") {
        const { initiateUpiPayCheckout } = await import("./upipay-gateway");
        const upiPaySession = await initiateUpiPayCheckout({
          orderId: existing.gatewayOrderId,
          amountInrPaise: existing.amountInr,
          courseSlug: existing.courseSlug,
          customerName: params.userName || "Learnkot Student",
          customerEmail: params.userEmail,
          customerPhone: params.customerPhone,
          idempotencyKey: existing.idempotencyKey,
          siteOrigin: params.siteOrigin || "http://localhost:3000",
        });
        return {
          payment: existing,
          mode: upiPaySession.mode === "DEV_SANDBOX" ? ("sandbox" as const) : ("live" as const),
          publicKey: "",
          upiPaySession,
        };
      }
      return {
        payment: existing,
        mode: "live" as const,
        publicKey: "",
        upiPaySession: null,
      };
    }

    return {
      payment: existing,
      mode:
        (params.gateway === "RAZORPAY" &&
          Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET)) ||
        (params.gateway === "STRIPE" && Boolean(process.env.STRIPE_SECRET_KEY))
          ? ("live" as const)
          : ("sandbox" as const),
      publicKey:
        params.gateway === "RAZORPAY"
          ? process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || ""
          : process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY || "",
      upiPaySession: null,
    };
  }

  const pricing = await computeOrderPricing({
    userId: params.userId,
    courseSlug: params.courseSlug,
    planType: params.planType,
    currency: params.currency,
    couponCode: params.couponCode,
  });

  let gatewayOrderId = "";
  let mode: "live" | "sandbox" = "sandbox";
  let upiPaySession: import("./upipay-gateway").UpiPayInitiatedSession | null = null;

  if (params.gateway === "UPIPAY") {
    gatewayOrderId = `CLX_ORD_${crypto.randomBytes(8).toString("hex")}`;
    const { initiateUpiPayCheckout } = await import("./upipay-gateway");
    upiPaySession = await initiateUpiPayCheckout({
      orderId: gatewayOrderId,
      amountInrPaise: pricing.amountInrPaise,
      courseSlug: pricing.course.slug,
      customerName: params.userName || "Learnkot Student",
      customerEmail: params.userEmail,
      customerPhone: params.customerPhone,
      idempotencyKey: params.idempotencyKey,
      siteOrigin: params.siteOrigin || "http://localhost:3000",
    });
    mode = upiPaySession.mode === "DEV_SANDBOX" ? "sandbox" : "live";
  } else if (
    params.gateway === "RAZORPAY" &&
    process.env.RAZORPAY_KEY_ID &&
    process.env.RAZORPAY_KEY_SECRET
  ) {
    const rzp = new Razorpay({
      key_id: process.env.RAZORPAY_KEY_ID,
      key_secret: process.env.RAZORPAY_KEY_SECRET,
    });
    const order = await rzp.orders.create({
      amount: pricing.amountInrPaise,
      currency: "INR",
      receipt: `clx_${Date.now()}`,
      notes: {
        userId: params.userId,
        courseSlug: pricing.course.slug,
        planType: params.planType,
      },
    });
    gatewayOrderId = order.id;
    mode = "live";
  } else if (params.gateway === "STRIPE" && process.env.STRIPE_SECRET_KEY) {
    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
    const intent = await stripe.paymentIntents.create({
      amount:
        params.currency === "USD"
          ? pricing.amountUsdCents
          : pricing.amountInrPaise,
      currency: params.currency.toLowerCase(),
      metadata: {
        userId: params.userId,
        courseSlug: pricing.course.slug,
        planType: params.planType,
      },
    });
    gatewayOrderId = intent.id;
    mode = "live";
  } else if (isProductionEnv()) {
    throw new Error(
      `${params.gateway} live gateway keys are not configured on this deployment. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in Vercel Environment Variables.`
    );
  } else {
    gatewayOrderId =
      params.gateway === "RAZORPAY"
        ? `order_clx_${crypto.randomBytes(6).toString("hex")}`
        : `pi_clx_${crypto.randomBytes(6).toString("hex")}`;
  }

  const now = new Date().toISOString();
  const payment: DbPayment = {
    id: `pay-${crypto.randomUUID()}`,
    userId: params.userId,
    courseId: pricing.course.id,
    courseSlug: pricing.course.slug,
    gateway: params.gateway,
    gatewayOrderId,
    gatewayPaymentId: null,
    gatewaySignature: null,
    amountInr: pricing.amountInrPaise,
    amountUsd: pricing.amountUsdCents,
    currency: params.currency,
    gstAmountInr: pricing.gstAmountInrPaise,
    invoiceNumber: null,
    planType: params.planType,
    couponCode: pricing.appliedCoupon,
    status: "CREATED",
    failureReason: null,
    idempotencyKey: params.idempotencyKey,
    createdAt: now,
    updatedAt: now,
  };

  store.payments.unshift(payment);
  await flushStoreToSupabase(store);

  await recordAuditLog({
    actorId: params.userId,
    actorEmail: params.userEmail,
    action: "PAYMENT_ORDER_CREATED",
    resource: "Payment",
    resourceId: payment.id,
    ipAddress: params.ipAddress,
    details: `${params.gateway} order ${gatewayOrderId} for ${pricing.course.slug} (${params.planType})`,
  });

  return {
    payment,
    mode,
    publicKey:
      params.gateway === "RAZORPAY"
        ? process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID ||
          process.env.RAZORPAY_KEY_ID ||
          (isProductionEnv() ? "" : "rzp_test_cyberlynx_sandbox")
        : params.gateway === "STRIPE"
        ? process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY ||
          (isProductionEnv() ? "" : "pk_test_cyberlynx_sandbox")
        : "",
    upiPaySession,
  };
}

/**
 * Verifies Razorpay HMAC-SHA256 signature AND confirms the payment state/amount
 * directly from Razorpay's server API when live keys are configured.
 */
export function verifyRazorpayPaymentSignature(
  orderId: string,
  paymentId: string,
  signature: string
): boolean {
  const expected = hmacSha256Hex(getRazorpaySecret(), `${orderId}|${paymentId}`);
  return timingSafeEqualHex(expected, signature);
}

export async function verifyRazorpayLiveCapture(params: {
  orderId: string;
  paymentId: string;
  signature: string;
  expectedAmountInrPaise: number;
}): Promise<{ ok: boolean; reason?: string }> {
  if (!verifyRazorpayPaymentSignature(params.orderId, params.paymentId, params.signature)) {
    return { ok: false, reason: "Invalid HMAC-SHA256 Razorpay signature" };
  }

  if (process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET) {
    const rzp = new Razorpay({
      key_id: process.env.RAZORPAY_KEY_ID,
      key_secret: process.env.RAZORPAY_KEY_SECRET,
    });
    const remote = await rzp.payments.fetch(params.paymentId);
    if (remote.order_id !== params.orderId) {
      return { ok: false, reason: "Razorpay payment order_id mismatch" };
    }
    if (remote.currency !== "INR" || Number(remote.amount) !== params.expectedAmountInrPaise) {
      return { ok: false, reason: "Razorpay payment amount or currency mismatch" };
    }
    if (remote.status === "authorized") {
      await rzp.payments.capture(params.paymentId, params.expectedAmountInrPaise, "INR");
      return { ok: true };
    }
    if (remote.status !== "captured") {
      return { ok: false, reason: `Razorpay payment status is ${remote.status}` };
    }
  } else if (isProductionEnv()) {
    return { ok: false, reason: "Razorpay live keys missing in production" };
  }

  return { ok: true };
}

export async function verifyStripeLiveCapture(params: {
  paymentIntentId: string;
  expectedAmountMinor: number;
  expectedCurrency: string;
  expectedUserId: string;
}): Promise<{ ok: boolean; chargeId?: string; reason?: string }> {
  if (!process.env.STRIPE_SECRET_KEY) {
    if (isProductionEnv()) {
      return { ok: false, reason: "Stripe secret key missing in production" };
    }
    return { ok: true, chargeId: params.paymentIntentId };
  }

  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
  const intent = await stripe.paymentIntents.retrieve(params.paymentIntentId);
  if (intent.status !== "succeeded") {
    return { ok: false, reason: `Stripe PaymentIntent status is ${intent.status}` };
  }
  if (intent.amount_received < params.expectedAmountMinor) {
    return { ok: false, reason: "Stripe captured amount is less than order total" };
  }
  if (intent.currency.toLowerCase() !== params.expectedCurrency.toLowerCase()) {
    return { ok: false, reason: "Stripe payment currency mismatch" };
  }
  if (intent.metadata?.userId && intent.metadata.userId !== params.expectedUserId) {
    return { ok: false, reason: "Stripe PaymentIntent user mismatch" };
  }

  return {
    ok: true,
    chargeId: intent.latest_charge ? String(intent.latest_charge) : intent.id,
  };
}

/**
 * Idempotently activates enrollment, updates coupon usage, assigns GST invoice number.
 */
export async function finalizeCapturedPayment(params: {
  gatewayOrderId: string;
  gatewayPaymentId: string;
  gatewaySignature: string;
  actorId?: string | null;
  actorEmail?: string | null;
  ipAddress?: string | null;
}) {
  const store = await ensureStoreReady();
  const payment = store.payments.find(
    (p) => p.gatewayOrderId === params.gatewayOrderId
  );
  if (!payment) {
    throw new Error("Order not found");
  }

  // Idempotency guard: if already captured, return existing payment + enrollment
  if (payment.status === "CAPTURED") {
    const existingEnr = store.enrollments.find(
      (e) =>
        e.paymentId === payment.id ||
        (e.userId === payment.userId && e.courseSlug === payment.courseSlug)
    );
    return { payment, enrollment: existingEnr ?? null, alreadyProcessed: true };
  }

  const now = new Date();
  const nowIso = now.toISOString();
  const invoiceSeq = String(store.payments.filter((p) => p.invoiceNumber).length + 1).padStart(4, "0");

  payment.status = "CAPTURED";
  payment.gatewayPaymentId = params.gatewayPaymentId;
  payment.gatewaySignature = params.gatewaySignature;
  payment.invoiceNumber = `CLX-INV-${now.getFullYear()}-${invoiceSeq}`;
  payment.updatedAt = nowIso;

  if (payment.couponCode) {
    const coupon = store.coupons.find((c) => c.code === payment.couponCode);
    if (coupon && coupon.usedCount < coupon.usageLimit) {
      coupon.usedCount += 1;
    }
  }

  const course =
    store.courses.find((c) => c.slug === payment.courseSlug) ??
    COURSES_CATALOG.find((c) => c.slug === payment.courseSlug);

  let expiresAt: string | null = null;
  if (payment.planType === "LIVE_24H") {
    expiresAt = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString();
  } else if (payment.planType === "MONTHLY") {
    expiresAt = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString();
  } else if (payment.planType === "YEARLY") {
    expiresAt = new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000).toISOString();
  }

  let enrollment = store.enrollments.find((e) =>
    payment.planType === "LIVE_24H"
      ? e.userId === payment.userId && e.planType === "LIVE_24H"
      : e.userId === payment.userId && e.courseSlug === payment.courseSlug && e.planType !== "LIVE_24H"
  );

  if (enrollment) {
    enrollment.status = "ACTIVE";
    enrollment.paymentId = payment.id;
    enrollment.planType = payment.planType;
    enrollment.expiresAt = expiresAt;
  } else {
    enrollment = {
      id: `enr-${crypto.randomUUID()}`,
      userId: payment.userId,
      courseId: payment.courseId,
      courseSlug: payment.courseSlug,
      batchName: course?.batchName || "Batch CLX-LIVE",
      paymentId: payment.id,
      status: "ACTIVE",
      planType: payment.planType,
      progressPct: 0,
      enrolledAt: nowIso,
      expiresAt,
    };
    store.enrollments.unshift(enrollment);
  }

  await flushStoreToSupabase(store);

  await recordAuditLog({
    actorId: params.actorId ?? payment.userId,
    actorEmail: params.actorEmail ?? null,
    action: "PAYMENT_CAPTURED_ENROLLMENT_GRANTED",
    resource: "Enrollment",
    resourceId: enrollment.id,
    ipAddress: params.ipAddress,
    details: `Verified ${payment.gateway} payment ${params.gatewayPaymentId} for ${payment.courseSlug} (Invoice ${payment.invoiceNumber})`,
  });

  return { payment, enrollment, alreadyProcessed: false };
}

/**
 * Generates an official CyberLynx GST Tax Invoice PDF buffer using pdf-lib.
 */
export async function generateGstInvoicePdf(params: {
  payment: DbPayment;
  studentName: string;
  studentEmail: string;
  courseTitle: string;
}): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595, 842]); // A4
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  const bgDark = rgb(0.02, 0.016, 0.04);
  const purple = rgb(0.482, 0.361, 0.98);
  const gold = rgb(0.949, 0.722, 0.294);
  const textWhite = rgb(1, 1, 1);
  const textMuted = rgb(0.7, 0.72, 0.78);

  page.drawRectangle({ x: 0, y: 0, width: 595, height: 842, color: bgDark });

  page.drawText("LEARNKOT ACADEMY PVT. LTD.", {
    x: 48,
    y: 780,
    size: 16,
    font: bold,
    color: textWhite,
  });
  page.drawText("TAX INVOICE (GST 18%)", {
    x: 410,
    y: 780,
    size: 12,
    font: bold,
    color: gold,
  });

  page.drawText(`GSTIN: ${process.env.CYBERLYNX_GSTIN || "27AABCC1234F1Z5"}`, {
    x: 48,
    y: 758,
    size: 9.5,
    font,
    color: textMuted,
  });
  page.drawText(
    process.env.CYBERLYNX_ADDRESS || "Level 9, Cyber Towers, Pune, MH 411057",
    { x: 48, y: 744, size: 9.5, font, color: textMuted }
  );

  page.drawLine({
    start: { x: 48, y: 724 },
    end: { x: 547, y: 724 },
    thickness: 1,
    color: purple,
  });

  page.drawText(`Invoice Number: ${params.payment.invoiceNumber || params.payment.id}`, {
    x: 48,
    y: 696,
    size: 11,
    font: bold,
    color: textWhite,
  });
  page.drawText(`Order Ref: ${params.payment.gatewayOrderId}`, {
    x: 48,
    y: 678,
    size: 10,
    font,
    color: textMuted,
  });
  page.drawText(`Issued At: ${new Date(params.payment.updatedAt).toUTCString()}`, {
    x: 48,
    y: 662,
    size: 10,
    font,
    color: textMuted,
  });

  page.drawText("BILLED TO", { x: 48, y: 622, size: 9, font: bold, color: gold });
  page.drawText(params.studentName, { x: 48, y: 604, size: 12, font: bold, color: textWhite });
  page.drawText(params.studentEmail, { x: 48, y: 588, size: 10, font, color: textMuted });

  const totalRupees = params.payment.amountInr / 100;
  const gstRupees = params.payment.gstAmountInr / 100;
  const taxableRupees = Math.max(0, totalRupees - gstRupees);

  page.drawRectangle({
    x: 48,
    y: 470,
    width: 499,
    height: 86,
    color: rgb(0.06, 0.055, 0.12),
    borderColor: purple,
    borderWidth: 1,
  });

  page.drawText("TRAINING PROGRAM", { x: 64, y: 534, size: 9, font: bold, color: gold });
  page.drawText(`${params.courseTitle} (${params.payment.planType})`, {
    x: 64,
    y: 514,
    size: 12,
    font: bold,
    color: textWhite,
  });
  page.drawText(
    `Taxable Value: INR ${taxableRupees.toFixed(2)}   |   IGST (18%): INR ${gstRupees.toFixed(2)}`,
    { x: 64, y: 492, size: 10, font, color: textMuted }
  );

  page.drawText(`TOTAL PAID (${params.payment.currency}):`, {
    x: 320,
    y: 425,
    size: 11,
    font: bold,
    color: textMuted,
  });
  page.drawText(
    params.payment.currency === "INR"
      ? `INR ${totalRupees.toFixed(2)}`
      : `USD ${(params.payment.amountUsd / 100).toFixed(2)}`,
    { x: 440, y: 425, size: 13, font: bold, color: gold }
  );

  page.drawText(
    "This is a digitally signed computer-generated GST invoice from learnkot.com.",
    { x: 48, y: 90, size: 9, font, color: textMuted }
  );

  return doc.save();
}

/**
 * Generates and emails the GST Invoice PDF for a newly captured payment.
 */
export async function sendGstInvoiceForPayment(params: {
  payment: DbPayment;
  studentName: string;
  studentEmail: string;
}): Promise<void> {
  const store = await ensureStoreReady();
  const course =
    store.courses.find((c) => c.slug === params.payment.courseSlug) ??
    COURSES_CATALOG.find((c) => c.slug === params.payment.courseSlug);
  const courseTitle = course?.title || params.payment.courseSlug;

  const pdfBytes = await generateGstInvoicePdf({
    payment: params.payment,
    studentName: params.studentName,
    studentEmail: params.studentEmail,
    courseTitle,
  });

  await sendCyberLynxEmail({
    to: params.studentEmail,
    subject: `Learnkot Tax Invoice ${params.payment.invoiceNumber} — ${courseTitle}`,
    html: `<p>Hi ${escapeHtml(params.studentName)},</p><p>Your payment is verified and your enrollment in <strong>${escapeHtml(
      courseTitle
    )}</strong> is active! Your GST Invoice (${escapeHtml(
      params.payment.invoiceNumber || ""
    )}) is attached.</p>`,
    attachment: {
      filename: `${params.payment.invoiceNumber || params.payment.id}.pdf`,
      content: pdfBytes,
    },
  });
}
