import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuthenticatedUser } from "@/lib/auth";
import { createServerPaymentOrder } from "@/lib/payments";
import {
  checkRateLimit,
  CSRF_NONCE_COOKIE,
  getClientIp,
  verifyPaymentCsrf,
} from "@/lib/security";

const CreateOrderSchema = z.object({
  courseSlug: z.string().min(2).max(100),
  planType: z.enum(["ONE_TIME", "INSTALLMENT", "MONTHLY", "YEARLY", "LIVE_24H"]),
  currency: z.enum(["INR", "USD"]).default("INR"),
  gateway: z.enum(["RAZORPAY", "STRIPE"]).default("RAZORPAY"),
  couponCode: z.string().max(40).optional(),
  idempotencyKey: z.string().min(8).max(120),
});

export async function POST(req: Request) {
  const cookieStore = await cookies();
  if (!verifyPaymentCsrf(req, cookieStore.get(CSRF_NONCE_COOKIE)?.value)) {
    return NextResponse.json({ error: "Invalid security origin or CSRF token" }, { status: 403 });
  }

  const user = await getAuthenticatedUser(req);
  if (!user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }
  if (!user.emailVerified) {
    return NextResponse.json(
      { error: "Please verify your email OTP before creating a payment order." },
      { status: 403 }
    );
  }

  const ip = getClientIp(req.headers);
  const rl = checkRateLimit(`order:${user.id}:${ip}`, 15, 15 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many checkout attempts" }, { status: 429 });
  }

  try {
    const body = await req.json();
    const parsed = CreateOrderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid order request" },
        { status: 400 }
      );
    }

    const result = await createServerPaymentOrder({
      userId: user.id,
      userEmail: user.email,
      courseSlug: parsed.data.courseSlug,
      gateway: parsed.data.gateway,
      planType: parsed.data.planType,
      currency: parsed.data.currency,
      couponCode: parsed.data.couponCode,
      idempotencyKey: parsed.data.idempotencyKey,
      ipAddress: ip,
    });

    return NextResponse.json({
      orderId: result.payment.gatewayOrderId,
      paymentId: result.payment.id,
      amountInr: result.payment.amountInr,
      amountUsd: result.payment.amountUsd,
      gstAmountInr: result.payment.gstAmountInr,
      currency: result.payment.currency,
      gateway: result.payment.gateway,
      mode: result.mode,
      publicKey: result.publicKey,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Could not create order";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
