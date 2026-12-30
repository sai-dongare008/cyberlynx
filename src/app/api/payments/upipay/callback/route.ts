import { NextResponse } from "next/server";
import { COURSES_CATALOG } from "@/lib/cyberlynx-data";
import { ensureStoreReady, flushStoreToSupabase } from "@/lib/db";
import { sendCyberLynxEmail } from "@/lib/email";
import { finalizeCapturedPayment, generateGstInvoicePdf } from "@/lib/payments";
import { checkRateLimit, escapeHtml, getClientIp } from "@/lib/security";
import { getUpiPayClient, verifyUpiPayPspStatus } from "@/lib/upipay-gateway";

function redirectToLive(reqUrl: string, query: string): NextResponse {
  const target = new URL(`/live?${query}`, reqUrl);
  return NextResponse.redirect(target, 303);
}

async function handleCallback(req: Request, rawOrderId: string) {
  const ip = getClientIp(req.headers);
  const rl = checkRateLimit(`upipay-callback:${ip}`, 30, 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many callback requests" },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }
  const orderId = rawOrderId.trim();
  if (!orderId || !/^[A-Za-z0-9_-]{4,128}$/.test(orderId)) {
    return redirectToLive(req.url, "payment=invalid");
  }

  const client = getUpiPayClient();
  if (!client) {
    return redirectToLive(req.url, "payment=unavailable");
  }

  const store = await ensureStoreReady();
  const payment = store.payments.find(
    (p) => p.gatewayOrderId === orderId && p.gateway === "UPIPAY"
  );
  if (!payment) {
    return redirectToLive(req.url, "payment=notfound");
  }

  if (payment.status === "CAPTURED") {
    return redirectToLive(
      req.url,
      `payment=captured&paymentId=${encodeURIComponent(payment.id)}`
    );
  }

  try {
    const pspCheck = await verifyUpiPayPspStatus({
      orderId: payment.gatewayOrderId,
      expectedAmountInrPaise: payment.amountInr,
    });

    if (pspCheck.status === "SUCCESS") {
      const ip = getClientIp(req.headers);
      const owner = store.users.find((u) => u.id === payment.userId);
      const finalized = await finalizeCapturedPayment({
        gatewayOrderId: payment.gatewayOrderId,
        gatewayPaymentId: pspCheck.transactionId || payment.gatewayOrderId,
        gatewaySignature: "UPIPAY_CALLBACK_CONFIRMED",
        actorId: payment.userId,
        actorEmail: owner?.email,
        ipAddress: ip,
      });

      if (!finalized.alreadyProcessed && owner) {
        const course =
          store.courses.find((c) => c.slug === payment.courseSlug) ??
          COURSES_CATALOG.find((c) => c.slug === payment.courseSlug);
        const courseTitle = course?.title || payment.courseSlug;
        const pdfBytes = await generateGstInvoicePdf({
          payment: finalized.payment,
          studentName: owner.name,
          studentEmail: owner.email,
          courseTitle,
        });
        await sendCyberLynxEmail({
          to: owner.email,
          subject: `Learnkot Tax Invoice ${finalized.payment.invoiceNumber} — ${courseTitle}`,
          html: `<p>Hi ${escapeHtml(owner.name)},</p><p>Your enrollment in <strong>${escapeHtml(
            courseTitle
          )}</strong> is active! Your GST Invoice (${escapeHtml(
            finalized.payment.invoiceNumber || ""
          )}) is attached.</p>`,
          attachment: {
            filename: `${finalized.payment.invoiceNumber}.pdf`,
            content: pdfBytes,
          },
        });
      }

      return redirectToLive(
        req.url,
        `payment=captured&paymentId=${encodeURIComponent(finalized.payment.id)}`
      );
    }

    if (pspCheck.status === "FAILED") {
      payment.status = "FAILED";
      payment.failureReason = "Payment declined via UPIPay checkout";
      payment.updatedAt = new Date().toISOString();
      await flushStoreToSupabase(store);
      return redirectToLive(req.url, "payment=failed");
    }

    return redirectToLive(
      req.url,
      `payment=pending&orderId=${encodeURIComponent(payment.gatewayOrderId)}`
    );
  } catch (err) {
    console.error("UPIPay callback verification error:", err);
    return redirectToLive(req.url, "payment=pending");
  }
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const orderId = url.searchParams.get("orderId") || "";
  return handleCallback(req, orderId);
}

export async function POST(req: Request) {
  const url = new URL(req.url);
  let orderId = url.searchParams.get("orderId") || "";

  if (!orderId) {
    const raw = await req.text().catch(() => "");
    try {
      const json = JSON.parse(raw) as Record<string, unknown>;
      orderId = String(json.ORDERID || json.orderId || "");
    } catch {
      const params = new URLSearchParams(raw);
      orderId = String(params.get("ORDERID") || params.get("orderId") || "");
    }
  }

  return handleCallback(req, orderId);
}
