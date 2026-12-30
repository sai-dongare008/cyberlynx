"use client";

import React, { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  FileDown,
  Lock,
  Phone,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Tag,
  X,
} from "lucide-react";
import { PlanType } from "@/lib/db";
import { fetchWithAuthRefresh } from "@/lib/client-auth";
import { toSafeExternalUrl } from "@/lib/safe-url";

interface CheckoutModalProps {
  open: boolean;
  onClose: () => void;
  defaultCourseSlug?: string;
  defaultPlanType?: PlanType;
  defaultPriceInr?: number;
}

interface GatewaySummary {
  pspConfigured: boolean;
  provider: "phonepe-v2" | "phonepe" | "paytm" | null;
  environment: "sandbox" | "production";
  qrVpaConfigured: boolean;
  vpaMasked: string | null;
  merchantName: string;
}

interface UpiPaySessionData {
  mode: "PSP_REDIRECT" | "UPI_QR_MANUAL" | "DEV_SANDBOX";
  provider: string;
  environment: "sandbox" | "production";
  paymentUrl: string | null;
  qrImage: string | null;
  upiUri: string | null;
  intentLinks: {
    generic: string;
    phonepe: string;
    gpay: string;
    gpayApp?: string;
    paytm: string;
    bhim: string;
  } | null;
  requiresPhone: boolean;
}

interface CreatedOrderState {
  orderId: string;
  paymentId: string;
  amountInr: number;
  mode: "live" | "sandbox";
  upiPay: UpiPaySessionData;
}

function isSafeUpiIntent(raw?: string | null): string | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed || /[\s"'<>\\]/.test(trimmed)) return null;
  const allowedSchemes = ["upi://", "phonepe://", "paytmmp://", "tez://", "gpay://", "bhim://"];
  return allowedSchemes.some((s) => trimmed.toLowerCase().startsWith(s)) ? trimmed : null;
}

function isSafeQrDataUrl(raw?: string | null): string | null {
  if (!raw || typeof raw !== "string") return null;
  return raw.startsWith("data:image/png;base64,") ? raw : null;
}

function createOrderIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `clx_${crypto.randomUUID()}`;
  }
  return `clx_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

const PLAN_LABELS: Record<
  string,
  {
    label: string;
    badge: string;
    courseSlug: string;
    planType: PlanType;
    priceInr: number;
    durationLabel: string;
    subtitle: string;
  }
> = {
  "live-24h": {
    label: "Live Class Pass",
    badge: "24h Live",
    courseSlug: "live-class",
    planType: "LIVE_24H",
    priceInr: 29,
    durationLabel: "Resets after 24h",
    subtitle: "UPI · PhonePe · Google Pay · Paytm · BHIM",
  },
  monthly: {
    label: "All-Access Monthly",
    badge: "30 Days",
    courseSlug: "all-access-monthly",
    planType: "MONTHLY",
    priceInr: 2999,
    durationLabel: "Billed monthly",
    subtitle: "Unlimited Live & Recorded Sessions + Study PDFs",
  },
  yearly: {
    label: "Annual Pro Pass",
    badge: "Best Value",
    courseSlug: "annual-pro-pass",
    planType: "YEARLY",
    priceInr: 9999,
    durationLabel: "Full 365 days",
    subtitle: "Full Year Unlimited Access + Materials + GST Invoice",
  },
};

export function CheckoutModal(props: CheckoutModalProps) {
  if (!props.open) return null;
  const resetKey = `${props.defaultCourseSlug || "live-class"}:${props.defaultPlanType || "LIVE_24H"}`;
  return <CheckoutModalInner key={resetKey} {...props} />;
}

function CheckoutModalInner({
  onClose,
  defaultCourseSlug = "live-class",
  defaultPlanType = "LIVE_24H",
  defaultPriceInr = 999,
}: CheckoutModalProps) {
  const initialPlanKey =
    defaultPlanType === "MONTHLY"
      ? "monthly"
      : defaultPlanType === "YEARLY"
      ? "yearly"
      : defaultPlanType === "ONE_TIME" && defaultCourseSlug !== "live-class"
      ? "course-custom"
      : "live-24h";

  const [selectedKey, setSelectedKey] = useState<string>(initialPlanKey);
  const [couponCode, setCouponCode] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [utrNumber, setUtrNumber] = useState("");
  const [csrfToken, setCsrfToken] = useState("");
  const [gatewaySummary, setGatewaySummary] = useState<GatewaySummary | null>(null);
  const [orderState, setOrderState] = useState<CreatedOrderState | null>(null);
  const [loading, setLoading] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingMessage, setPendingMessage] = useState<string | null>(null);
  const [checkingInvoice, setCheckingInvoice] = useState(false);
  const [result, setResult] = useState<{
    paymentId: string;
    invoiceNumber: string;
    courseSlug: string;
  } | null>(null);

  // Interactive 3D tilt state for the floating payment pass card
  const [cardTilt, setCardTilt] = useState({ rx: 0, ry: 0, glowX: 50, glowY: 35 });

  const activeOrderId = orderState?.orderId;

  const checkVerificationAndInvoice = useCallback(async () => {
    if (!activeOrderId || result) return;
    setCheckingInvoice(true);
    try {
      const res = await fetchWithAuthRefresh(
        `/api/payments/verify?orderId=${encodeURIComponent(activeOrderId)}`
      );
      if (!res.ok) return;
      const data = await res.json().catch(() => ({}));
      if (data.verified && data.paymentId) {
        setPendingMessage(null);
        setError(null);
        setResult({
          paymentId: data.paymentId,
          invoiceNumber: data.invoiceNumber || data.paymentId,
          courseSlug: data.courseSlug || "live-class",
        });
        window.dispatchEvent(new Event("clx-auth-changed"));
      } else if (data.status === "REJECTED" || data.status === "FAILED") {
        setPendingMessage(null);
        setError(data.error || "Payment verification failed.");
      }
    } catch {
      // ignore transient poll failure
    } finally {
      setCheckingInvoice(false);
    }
  }, [activeOrderId, result]);

  useEffect(() => {
    if (!activeOrderId || !pendingMessage || result) return;
    const id = setInterval(() => {
      void checkVerificationAndInvoice();
    }, 5000);
    return () => clearInterval(id);
  }, [activeOrderId, pendingMessage, result, checkVerificationAndInvoice]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  useEffect(() => {
    fetch("/api/auth/csrf", { credentials: "same-origin", cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.csrfToken) setCsrfToken(d.csrfToken);
      })
      .catch(() => {});

    fetchWithAuthRefresh("/api/auth/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const mob = String(d?.user?.mobileNumber || "").replace(/\D/g, "");
        const ten = mob.length === 12 && mob.startsWith("91") ? mob.slice(2) : mob;
        if (/^[6-9]\d{9}$/.test(ten)) setCustomerPhone(ten);
      })
      .catch(() => {});

    fetchWithAuthRefresh("/api/payments/create-order")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.upipay) setGatewaySummary(d.upipay);
      })
      .catch(() => {});
  }, []);

  const hasCustomTrack = defaultPlanType === "ONE_TIME" && defaultCourseSlug !== "live-class";

  const availablePlans = [
    ...(hasCustomTrack
      ? [
          {
            key: "course-custom",
            label: defaultCourseSlug,
            badge: "Full Track",
            courseSlug: defaultCourseSlug,
            planType: "ONE_TIME" as PlanType,
            priceInr: defaultPriceInr,
            durationLabel: "Lifetime Access",
            subtitle: "Instant zero-fee UPI verification via UPIPay",
          },
        ]
      : []),
    { key: "live-24h", ...PLAN_LABELS["live-24h"] },
    { key: "monthly", ...PLAN_LABELS["monthly"] },
    { key: "yearly", ...PLAN_LABELS["yearly"] },
  ];

  const currentPlan =
    availablePlans.find((p) => p.key === selectedKey) || availablePlans[0];

  const displayPriceInr = orderState
    ? Math.round(orderState.amountInr / 100)
    : currentPlan.priceInr;

  const currentStep = result ? 3 : orderState ? 2 : 1;

  const ensureCsrfToken = async (): Promise<string> => {
    if (csrfToken) return csrfToken;
    const csrfRes = await fetch("/api/auth/csrf", {
      credentials: "same-origin",
      cache: "no-store",
    });
    const csrfData = await csrfRes.json().catch(() => ({}));
    const token = csrfData?.csrfToken || "";
    setCsrfToken(token);
    return token;
  };

  const verifyPaymentOrder = async (opts: {
    orderId: string;
    paymentId?: string;
    signature?: string;
    utr?: string;
    sandboxAutoSign?: boolean;
  }) => {
    setVerifying(true);
    setError(null);
    setPendingMessage(null);
    try {
      const token = await ensureCsrfToken();
      const res = await fetchWithAuthRefresh("/api/payments/verify", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-clx-csrf": token,
        },
        body: JSON.stringify({
          gateway: "UPIPAY",
          gatewayOrderId: opts.orderId,
          gatewayPaymentId: opts.paymentId || opts.orderId,
          gatewaySignature: opts.signature || "upipay_psp",
          ...(opts.utr ? { utrNumber: opts.utr } : {}),
          ...(opts.sandboxAutoSign ? { sandboxAutoSign: true } : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 202) {
        setPendingMessage(
          data.message || data.error || "Payment is awaiting confirmation."
        );
        return;
      }
      if (!res.ok) {
        throw new Error(data.error || "Payment verification failed");
      }

      setResult({
        paymentId: data.paymentId,
        invoiceNumber: data.invoiceNumber,
        courseSlug: data.courseSlug,
      });
      window.dispatchEvent(new Event("clx-auth-changed"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Payment verification failed");
    } finally {
      setVerifying(false);
    }
  };

  const startUpiPayCheckout = async () => {
    setLoading(true);
    setError(null);
    setPendingMessage(null);
    try {
      const token = await ensureCsrfToken();
      const idempotencyKey = createOrderIdempotencyKey();
      const res = await fetchWithAuthRefresh("/api/payments/create-order", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-clx-csrf": token,
        },
        body: JSON.stringify({
          courseSlug: currentPlan.courseSlug,
          planType: currentPlan.planType,
          currency: "INR",
          gateway: "UPIPAY",
          couponCode: couponCode.trim() || undefined,
          customerPhone: customerPhone.trim() || undefined,
          idempotencyKey,
        }),
      });

      const orderData = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(orderData.error || "Could not start UPIPay checkout");
      }

      const upiPaySession: UpiPaySessionData | null = orderData.upiPay || null;
      if (!upiPaySession) {
        throw new Error("UPIPay checkout session unavailable");
      }

      setOrderState({
        orderId: orderData.orderId,
        paymentId: orderData.paymentId,
        amountInr: orderData.amountInr,
        mode: orderData.mode,
        upiPay: upiPaySession,
      });

      if (upiPaySession.mode === "PSP_REDIRECT" && upiPaySession.paymentUrl) {
        const safeUrl = toSafeExternalUrl(upiPaySession.paymentUrl);
        if (safeUrl) {
          window.open(safeUrl, "_blank", "noopener,noreferrer");
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "UPIPay checkout failed");
    } finally {
      setLoading(false);
    }
  };

  const handleCardPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const xPct = (e.clientX - rect.left) / Math.max(1, rect.width);
    const yPct = (e.clientY - rect.top) / Math.max(1, rect.height);
    setCardTilt({
      rx: (0.5 - yPct) * 11,
      ry: (xPct - 0.5) * 14,
      glowX: Math.round(xPct * 100),
      glowY: Math.round(yPct * 100),
    });
  };

  const resetCardTilt = () => {
    setCardTilt({ rx: 0, ry: 0, glowX: 50, glowY: 35 });
  };

  const needsPhoneInput = Boolean(gatewaySummary?.pspConfigured);
  const safeCheckoutUrl = orderState?.upiPay.paymentUrl
    ? toSafeExternalUrl(orderState.upiPay.paymentUrl)
    : null;
  const safeQrSrc = orderState?.upiPay.qrImage
    ? isSafeQrDataUrl(orderState.upiPay.qrImage)
    : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-3 sm:p-5 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="Learnkot Secure 3D Payment"
    >
      {/* Ambient 3D Halo Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute h-[420px] w-[420px] rounded-full bg-gradient-to-tr from-[#6D4AFF]/25 via-[#0D9488]/15 to-amber-300/20 blur-3xl"
      />

      <div className="relative max-h-[94vh] w-full max-w-[540px] overflow-y-auto rounded-[28px] border border-white/80 bg-gradient-to-b from-white via-[#FAFBFD] to-[#F4F6FB] p-5 shadow-[0_32px_70px_-12px_rgba(15,23,42,0.38),0_0_0_1px_rgba(109,74,255,0.12),inset_0_2px_0_rgba(255,255,255,0.9)] sm:p-7">
        {/* Top Security Header */}
        <div className="flex items-center justify-between gap-3">
          <div className="inline-flex items-center gap-2 rounded-full border border-amber-300/60 bg-gradient-to-r from-amber-50 to-orange-50/70 px-3 py-1 text-[10px] font-bold tracking-[0.18em] text-[#B45309] uppercase shadow-[0_2px_6px_rgba(217,119,6,0.12),inset_0_1px_0_rgba(255,255,255,0.9)]">
            <Lock className="h-3 w-3 text-[#D97706]" />
            Learnkot 3D Secure · UPIPay
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close checkout"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-200/90 bg-white text-slate-500 shadow-[0_2px_6px_rgba(15,23,42,0.08)] transition hover:-translate-y-0.5 hover:border-slate-300 hover:text-slate-900 active:translate-y-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 3-Step Payment Flow Progress Bar */}
        <div className="mt-4 grid grid-cols-3 gap-2 rounded-2xl border border-slate-200/80 bg-white/80 p-1.5 shadow-[inset_0_1px_2px_rgba(15,23,42,0.05)]">
          {[
            { step: 1, label: "Select Pass" },
            { step: 2, label: "UPIPay Scan" },
            { step: 3, label: "GST Invoice" },
          ].map((item) => {
            const active = currentStep === item.step;
            const done = currentStep > item.step;
            return (
              <div
                key={item.step}
                className={`flex items-center justify-center gap-1.5 rounded-xl px-2 py-1.5 text-[10px] font-semibold tracking-wide transition ${
                  active
                    ? "bg-gradient-to-b from-[#7B5CFA] to-[#5B38F2] text-white shadow-[0_3px_10px_rgba(109,74,255,0.32),inset_0_1px_0_rgba(255,255,255,0.35)]"
                    : done
                    ? "bg-teal-50 text-[#0D9488]"
                    : "text-slate-400"
                }`}
              >
                <span
                  className={`flex h-4 w-4 items-center justify-center rounded-full text-[9px] font-bold ${
                    active
                      ? "bg-white/25 text-white"
                      : done
                      ? "bg-[#0D9488] text-white"
                      : "bg-slate-100 text-slate-500"
                  }`}
                >
                  {done ? "✓" : item.step}
                </span>
                <span>{item.label}</span>
              </div>
            );
          })}
        </div>

        {/* Interactive 3D Perspective Pass Card */}
        <div
          className="mt-4"
          style={{ perspective: "1100px" }}
          onPointerMove={handleCardPointerMove}
          onPointerLeave={resetCardTilt}
        >
          <div
            style={{
              transform: `rotateX(${cardTilt.rx}deg) rotateY(${cardTilt.ry}deg)`,
              transformStyle: "preserve-3d",
              transition:
                cardTilt.rx === 0 && cardTilt.ry === 0
                  ? "transform 0.45s cubic-bezier(0.22, 1, 0.36, 1)"
                  : "transform 0.08s ease-out",
            }}
            className={`relative overflow-hidden rounded-2xl border p-5 transition-colors duration-300 ${
              result
                ? "border-teal-300/80 bg-gradient-to-br from-[#F0FDFA] via-white to-[#CCFBF1]/70 shadow-[0_20px_38px_-14px_rgba(13,148,136,0.35),0_4px_0_#99F6E4,inset_0_1px_0_rgba(255,255,255,1)]"
                : "border-indigo-200/90 bg-gradient-to-br from-white via-[#F7F8FF] to-[#EDE9FE]/80 shadow-[0_22px_40px_-14px_rgba(109,74,255,0.28),0_4px_0_#DDD6FE,inset_0_1px_0_rgba(255,255,255,1)]"
            }`}
          >
            {/* Dynamic specular light tracking cursor */}
            <div
              aria-hidden="true"
              style={{
                background: `radial-gradient(280px circle at ${cardTilt.glowX}% ${cardTilt.glowY}%, rgba(255,255,255,0.85), rgba(109,74,255,0.06) 45%, transparent 72%)`,
              }}
              className="pointer-events-none absolute inset-0"
            />

            {/* Subtle 3D Grid Mesh */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 opacity-30"
              style={{
                backgroundImage:
                  "linear-gradient(to right, rgba(109,74,255,0.07) 1px, transparent 1px), linear-gradient(to bottom, rgba(109,74,255,0.07) 1px, transparent 1px)",
                backgroundSize: "24px 24px",
              }}
            />

            <div
              className="relative flex items-start justify-between gap-4"
              style={{ transform: "translateZ(26px)" }}
            >
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  {/* Metallic 3D EMV-style chip */}
                  <span
                    aria-hidden="true"
                    className="inline-flex h-6 w-8 items-center justify-center rounded-md border border-amber-300/90 bg-gradient-to-br from-amber-100 via-amber-200 to-yellow-100 shadow-[inset_0_1px_1px_rgba(255,255,255,0.9),0_2px_4px_rgba(180,83,9,0.2)]"
                  >
                    <span className="h-3.5 w-4.5 rounded-[2px] border border-amber-500/40" />
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#6D4AFF]/20 bg-white/90 px-2.5 py-0.5 text-[10px] font-bold tracking-wider text-[#6D4AFF] uppercase shadow-xs">
                    <Sparkles className="h-2.5 w-2.5" />
                    {result ? "Verified Active" : currentPlan.badge}
                  </span>
                </div>

                <h3 className="text-base font-bold tracking-tight text-slate-900 sm:text-lg">
                  {currentPlan.label}
                </h3>
                <p className="text-[11px] font-medium text-slate-500">
                  {orderState ? `Order ID: ${orderState.orderId}` : currentPlan.subtitle}
                </p>
              </div>

              <div
                className="text-right"
                style={{ transform: "translateZ(36px)" }}
              >
                <div className="text-[10px] font-semibold tracking-widest text-slate-400 uppercase">
                  Total INR
                </div>
                <div className="bg-gradient-to-br from-[#6D4AFF] via-[#4F46E5] to-[#0D9488] bg-clip-text text-2xl font-extrabold tracking-tight text-transparent sm:text-3xl">
                  ₹{displayPriceInr.toLocaleString("en-IN")}
                </div>
                <div className="text-[10px] font-medium text-[#0D9488]">
                  Incl. 18% GST Invoice
                </div>
              </div>
            </div>

            <div
              className="relative mt-4 flex items-center justify-between border-t border-slate-200/70 pt-3 text-[10px] font-semibold tracking-wider text-slate-500 uppercase"
              style={{ transform: "translateZ(18px)" }}
            >
              <span>{gatewaySummary?.merchantName || "Learnkot Academy"}</span>
              <span className="inline-flex items-center gap-1 text-[#0D9488]">
                <ShieldCheck className="h-3.5 w-3.5" />
                Zero Gateway Fee
              </span>
            </div>
          </div>
        </div>

        {/* Step 3: Verified Result & GST Invoice */}
        {result ? (
          <div className="mt-5 rounded-2xl border border-teal-200 bg-gradient-to-b from-teal-50/90 to-white p-5 text-slate-900 shadow-[0_12px_26px_-10px_rgba(13,148,136,0.22),0_3px_0_#CCFBF1]">
            <div className="flex items-center gap-2.5 text-[#0D9488]">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0D9488] text-white shadow-[0_4px_12px_rgba(13,148,136,0.35)]">
                <CheckCircle2 className="h-5 w-5" />
              </div>
              <div>
                <div className="text-sm font-bold text-slate-900">
                  Payment Verified &amp; Enrollment Active!
                </div>
                <div className="text-xs text-slate-600">
                  GST Invoice:{" "}
                  <span className="font-mono font-semibold text-slate-900">
                    {result.invoiceNumber}
                  </span>
                </div>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap gap-2.5">
              <a
                href={`/api/payments/invoice/${result.paymentId}`}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-[#0D9488] to-[#0F766E] px-4 py-2.5 text-xs font-bold tracking-wide text-white shadow-[0_4px_0_#115E59,0_10px_20px_rgba(13,148,136,0.28)] transition hover:brightness-105 active:translate-y-[2px] active:shadow-[0_2px_0_#115E59]"
              >
                <FileDown className="h-4 w-4" />
                Download GST Invoice PDF
              </a>
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 shadow-[0_3px_0_#E2E8F0] transition hover:bg-slate-50 active:translate-y-[2px] active:shadow-[0_1px_0_#E2E8F0]"
              >
                Access Classes
              </button>
            </div>
          </div>
        ) : orderState ? (
          /* Step 2: UPIPay QR / PSP Checkout */
          <div className="mt-5 space-y-4">
            {orderState.upiPay.mode === "PSP_REDIRECT" && (
              <div className="space-y-3 rounded-2xl border border-indigo-200/80 bg-gradient-to-b from-indigo-50/70 to-white p-4 text-sm shadow-[0_10px_25px_-12px_rgba(109,74,255,0.2)]">
                <div className="font-semibold text-slate-900">
                  Complete payment in your {orderState.upiPay.provider.toUpperCase()} window
                </div>
                <p className="text-xs text-slate-600">
                  Once you authorize the UPI payment, return here and verify status (or wait for the
                  automatic redirect).
                </p>
                <div className="flex flex-wrap gap-2.5">
                  {safeCheckoutUrl && (
                    <a
                      href={safeCheckoutUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-b from-[#7B5CFA] to-[#5B38F2] px-4 py-2.5 text-xs font-semibold text-white shadow-[0_4px_0_#3B21B8] transition active:translate-y-[2px] active:shadow-[0_2px_0_#3B21B8]"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Open UPIPay Checkout
                    </a>
                  )}
                  <button
                    type="button"
                    disabled={verifying}
                    onClick={() => verifyPaymentOrder({ orderId: orderState.orderId })}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 shadow-[0_3px_0_#E2E8F0] transition hover:bg-slate-50 active:translate-y-[1px] disabled:opacity-60"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${verifying ? "animate-spin" : ""}`} />
                    {verifying ? "Checking PSP..." : "Verify Payment Status"}
                  </button>
                </div>
              </div>
            )}

            {(orderState.upiPay.mode === "UPI_QR_MANUAL" ||
              orderState.upiPay.mode === "DEV_SANDBOX") && (
              <div className="space-y-4 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-[0_14px_30px_-14px_rgba(15,23,42,0.16),0_4px_0_#E2E8F0]">
                <div className="flex flex-col items-center gap-3 text-center">
                  <div className="inline-flex items-center gap-1.5 rounded-full border border-indigo-100 bg-indigo-50/70 px-3 py-1 text-[11px] font-semibold text-[#5B38F2]">
                    <QrCode className="h-3.5 w-3.5" />
                    Scan NPCI Fixed-Amount QR (
                    {orderState.upiPay.mode === "DEV_SANDBOX" ? "Local Sandbox" : "₹" + displayPriceInr}
                    )
                  </div>

                  {/* Elevated 3D QR Pedestal */}
                  {safeQrSrc && (
                    <div className="relative rounded-2xl border-2 border-indigo-100 bg-white p-3 shadow-[0_16px_30px_-10px_rgba(109,74,255,0.22),0_5px_0_#E0E7FF]">
                      <Image
                        src={safeQrSrc}
                        alt="UPIPay QR Code"
                        width={176}
                        height={176}
                        unoptimized
                        className="h-44 w-44 rounded-lg object-contain"
                      />
                    </div>
                  )}
                </div>

                {orderState.upiPay.intentLinks && (
                  <div className="grid grid-cols-2 gap-2.5 text-xs">
                    {[
                      { label: "Pay via GPay", href: orderState.upiPay.intentLinks.gpay },
                      { label: "Pay via PhonePe", href: orderState.upiPay.intentLinks.phonepe },
                      { label: "Pay via Paytm", href: orderState.upiPay.intentLinks.paytm },
                      { label: "Any UPI App", href: orderState.upiPay.intentLinks.generic },
                    ]
                      .map((item) => ({
                        ...item,
                        safeHref: isSafeUpiIntent(item.href),
                      }))
                      .filter((item) => item.safeHref)
                      .map((item) => (
                        <a
                          key={item.label}
                          href={item.safeHref!}
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-gradient-to-b from-white to-slate-50 px-3 py-2.5 font-semibold text-slate-700 shadow-[0_3px_0_#E2E8F0] transition hover:border-[#6D4AFF]/50 hover:text-[#6D4AFF] active:translate-y-[2px] active:shadow-[0_1px_0_#E2E8F0]"
                        >
                          <Smartphone className="h-3.5 w-3.5" />
                          {item.label}
                        </a>
                      ))}
                  </div>
                )}

                {orderState.upiPay.mode === "UPI_QR_MANUAL" ? (
                  <div className="space-y-2 border-t border-slate-100 pt-3.5">
                    <label className="block text-[11px] font-bold tracking-wider text-slate-500 uppercase">
                      Enter 12-Digit UPI UTR / Reference Number
                    </label>
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <input
                        type="text"
                        value={utrNumber}
                        onChange={(e) => setUtrNumber(e.target.value.trim())}
                        placeholder="e.g. 412398765432"
                        maxLength={24}
                        className="flex-1 rounded-xl border border-slate-300 bg-slate-50/70 px-3.5 py-2.5 font-mono text-sm text-slate-900 shadow-[inset_0_2px_4px_rgba(15,23,42,0.04)] focus:border-[#6D4AFF] focus:bg-white focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={verifying || utrNumber.length < 10}
                        onClick={() =>
                          verifyPaymentOrder({
                            orderId: orderState.orderId,
                            utr: utrNumber,
                          })
                        }
                        className="rounded-xl bg-gradient-to-b from-[#7B5CFA] to-[#5B38F2] px-5 py-2.5 text-xs font-bold tracking-wide text-white shadow-[0_4px_0_#3B21B8,0_8px_16px_rgba(109,74,255,0.28)] transition hover:brightness-105 active:translate-y-[2px] active:shadow-[0_2px_0_#3B21B8] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {verifying ? "Submitting..." : "Verify UTR"}
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={verifying}
                    onClick={() =>
                      verifyPaymentOrder({
                        orderId: orderState.orderId,
                        sandboxAutoSign: true,
                      })
                    }
                    className="w-full rounded-xl bg-gradient-to-b from-[#7B5CFA] to-[#5B38F2] py-3 text-center text-xs font-bold tracking-[0.14em] text-white uppercase shadow-[0_5px_0_#3B21B8,0_14px_24px_rgba(109,74,255,0.3)] transition active:translate-y-[2px] active:shadow-[0_2px_0_#3B21B8] disabled:opacity-60"
                  >
                    {verifying ? "Completing Sandbox..." : "Complete Local Sandbox Payment"}
                  </button>
                )}
              </div>
            )}

            {pendingMessage && (
              <div className="space-y-2.5 rounded-2xl border border-amber-200 bg-amber-50/90 p-3.5 text-xs text-amber-900 shadow-[0_3px_0_#FDE68A]">
                <div className="flex items-start gap-2">
                  <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[#D97706]" />
                  <span>{pendingMessage}</span>
                </div>
                <button
                  type="button"
                  disabled={checkingInvoice}
                  onClick={() => void checkVerificationAndInvoice()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-white px-3.5 py-2 text-[11px] font-bold text-amber-900 shadow-[0_2px_0_#FCD34D] transition hover:bg-amber-50 active:translate-y-[1px] disabled:opacity-60"
                >
                  <RefreshCw className={`h-3 w-3 ${checkingInvoice ? "animate-spin" : ""}`} />
                  {checkingInvoice
                    ? "Checking Verification..."
                    : "Check Verification & Generate Invoice"}
                </button>
              </div>
            )}

            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                {error}
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                setOrderState(null);
                setError(null);
                setPendingMessage(null);
              }}
              className="text-xs font-semibold text-slate-500 underline hover:text-slate-800"
            >
              ← Change pass or coupon
            </button>
          </div>
        ) : (
          /* Step 1: 3D Tactile Plan Selector + Details */
          <div className="mt-5 space-y-4">
            <div>
              <label className="mb-2 block text-[11px] font-bold tracking-[0.14em] text-slate-500 uppercase">
                Select Pass
              </label>
              <div className="grid gap-2.5 sm:grid-cols-3">
                {availablePlans.map((plan) => {
                  const isSelected = plan.key === currentPlan.key;
                  return (
                    <button
                      key={plan.key}
                      type="button"
                      onClick={() => setSelectedKey(plan.key)}
                      className={`group relative rounded-2xl border p-3 text-left transition-all ${
                        isSelected
                          ? "border-[#6D4AFF] bg-gradient-to-b from-white to-indigo-50/80 shadow-[0_10px_20px_-8px_rgba(109,74,255,0.3),0_4px_0_#6D4AFF] -translate-y-0.5"
                          : "border-slate-200 bg-white shadow-[0_3px_0_#E2E8F0] hover:-translate-y-0.5 hover:border-indigo-300"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[9px] font-bold uppercase ${
                            isSelected
                              ? "bg-[#6D4AFF] text-white"
                              : "bg-slate-100 text-slate-500"
                          }`}
                        >
                          {plan.badge}
                        </span>
                        <span
                          className={`h-2.5 w-2.5 rounded-full border ${
                            isSelected
                              ? "border-[#6D4AFF] bg-[#6D4AFF]"
                              : "border-slate-300 bg-white"
                          }`}
                        />
                      </div>
                      <div className="mt-2 text-xs font-bold text-slate-900">
                        {plan.label}
                      </div>
                      <div className="mt-0.5 text-base font-extrabold text-[#6D4AFF]">
                        ₹{plan.priceInr.toLocaleString("en-IN")}
                      </div>
                      <div className="text-[10px] text-slate-500">{plan.durationLabel}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {needsPhoneInput && (
              <div>
                <label className="mb-1.5 block text-[11px] font-bold tracking-[0.14em] text-slate-500 uppercase">
                  10-Digit Mobile Number (Required for UPIPay)
                </label>
                <div className="relative">
                  <Phone className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-slate-400" />
                  <input
                    type="tel"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="9876543210"
                    maxLength={13}
                    className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-4 pl-10 text-sm text-slate-900 shadow-[inset_0_2px_4px_rgba(15,23,42,0.04)] placeholder:text-slate-400 focus:border-[#6D4AFF] focus:outline-none"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-[11px] font-bold tracking-[0.14em] text-slate-500 uppercase">
                Coupon Code (Optional)
              </label>
              <div className="relative">
                <Tag className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={couponCode}
                  onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                  placeholder="E.G. CYBER20"
                  className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-4 pl-10 font-mono text-sm text-slate-900 uppercase shadow-[inset_0_2px_4px_rgba(15,23,42,0.04)] placeholder:text-slate-400 focus:border-[#6D4AFF] focus:outline-none"
                />
              </div>
            </div>

            {gatewaySummary && (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/90 bg-white px-3.5 py-2.5 text-[11px] text-slate-600 shadow-[0_2px_6px_rgba(15,23,42,0.04)]">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-[#0D9488]" />
                  <span>
                    {gatewaySummary.pspConfigured
                      ? `UPIPay (${gatewaySummary.provider}) active · ${gatewaySummary.environment}`
                      : gatewaySummary.qrVpaConfigured
                      ? `UPIPay NPCI QR active (${gatewaySummary.vpaMasked})`
                      : "UPIPay local sandbox mode active"}
                  </span>
                </div>
                <span className="font-mono text-[10px] font-semibold text-[#0D9488]">256-BIT</span>
              </div>
            )}

            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                {error}
              </div>
            )}

            {/* Tactile 3D Extruded CTA Button */}
            <button
              type="button"
              disabled={loading}
              onClick={startUpiPayCheckout}
              className="flex w-full items-center justify-center gap-2.5 rounded-2xl bg-gradient-to-b from-[#7B5CFA] via-[#6D4AFF] to-[#5633EB] py-3.5 text-center text-xs font-bold tracking-[0.16em] text-white uppercase shadow-[0_6px_0_#3E20C4,0_16px_30px_-6px_rgba(109,74,255,0.48),inset_0_1px_0_rgba(255,255,255,0.35)] transition-all hover:-translate-y-0.5 hover:brightness-105 active:translate-y-[3px] active:shadow-[0_2px_0_#3E20C4,0_8px_16px_rgba(109,74,255,0.3)] disabled:cursor-not-allowed disabled:opacity-60"
            >
              <QrCode className="h-4 w-4" />
              {loading
                ? "Initializing 3D UPIPay..."
                : `Pay ₹${currentPlan.priceInr.toLocaleString("en-IN")} with UPIPay`}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
