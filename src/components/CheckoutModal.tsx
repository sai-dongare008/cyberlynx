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
  { label: string; courseSlug: string; planType: PlanType; priceInr: number; subtitle: string }
> = {
  "live-24h": {
    label: "Live Class Pass (Resets after 24h)",
    courseSlug: "live-class",
    planType: "LIVE_24H",
    priceInr: 29,
    subtitle: "UPI · PhonePe · Google Pay · Paytm · BHIM via UPIPay",
  },
  monthly: {
    label: "All-Access Monthly Pass",
    courseSlug: "all-access-monthly",
    planType: "MONTHLY",
    priceInr: 2999,
    subtitle: "Unlimited Live & Recorded Sessions · 30 Days Access",
  },
  yearly: {
    label: "Annual Pro Pass",
    courseSlug: "annual-pro-pass",
    planType: "YEARLY",
    priceInr: 9999,
    subtitle: "Full Year Unlimited Access + Study Materials + GST Invoice",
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

  const activeOrderId = orderState?.orderId;

  const checkVerificationAndInvoice = useCallback(async () => {
    if (!activeOrderId || result) return;
    setCheckingInvoice(true);
    try {
      const res = await fetchWithAuthRefresh(
        `/api/payments/verify?orderId=${encodeURIComponent(activeOrderId)}`
      );
      if (!res.ok) return;
      const data = await res.json();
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

  const currentPlan =
    selectedKey === "course-custom"
      ? {
          label: `Course Enrollment (${defaultCourseSlug})`,
          courseSlug: defaultCourseSlug,
          planType: "ONE_TIME" as PlanType,
          priceInr: defaultPriceInr,
          subtitle: "Instant zero-fee UPI verification via UPIPay",
        }
      : PLAN_LABELS[selectedKey] || PLAN_LABELS["live-24h"];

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
      const data = await res.json();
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

      const orderData = await res.json();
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

  const needsPhoneInput = Boolean(gatewaySummary?.pspConfigured);
  const safeCheckoutUrl = orderState?.upiPay.paymentUrl
    ? toSafeExternalUrl(orderState.upiPay.paymentUrl)
    : null;
  const safeQrSrc = orderState?.upiPay.qrImage
    ? isSafeQrDataUrl(orderState.upiPay.qrImage)
    : null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-md">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl md:p-8">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-[11px] font-semibold tracking-[0.22em] text-[#D97706] uppercase">
              <Lock className="h-3.5 w-3.5" />
              LEARNKOT SECURE PAYMENT · UPIPAY
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close checkout"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {result ? (
          <div className="mt-6 rounded-2xl border border-[#0D9488]/30 bg-[#0D9488]/5 p-5 text-slate-900">
            <div className="flex items-center gap-2 text-[#0D9488]">
              <CheckCircle2 className="h-5 w-5" />
              <span className="font-semibold">Payment Verified &amp; Enrollment Active!</span>
            </div>
            <p className="mt-2 text-sm text-slate-600">
              GST Invoice: <span className="font-mono text-slate-900">{result.invoiceNumber}</span>
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <a
                href={`/api/payments/invoice/${result.paymentId}`}
                className="inline-flex items-center gap-2 rounded-full bg-[#0D9488] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#0F766E]"
              >
                <FileDown className="h-4 w-4" />
                Download GST Invoice PDF
              </a>
              <button
                type="button"
                onClick={onClose}
                className="rounded-full border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                Access Classes
              </button>
            </div>
          </div>
        ) : orderState ? (
          <div className="mt-5 space-y-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs font-medium text-slate-500">Order {orderState.orderId}</div>
                  <div className="text-sm font-semibold text-slate-900">{currentPlan.label}</div>
                </div>
                <div className="text-lg font-bold text-[#7B5CFA]">
                  ₹{(orderState.amountInr / 100).toLocaleString("en-IN")}
                </div>
              </div>
            </div>

            {orderState.upiPay.mode === "PSP_REDIRECT" && (
              <div className="space-y-3 rounded-xl border border-[#7B5CFA]/25 bg-[#7B5CFA]/5 p-4 text-sm">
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
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#7B5CFA] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6A48F5]"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Open UPIPay Checkout
                    </a>
                  )}
                  <button
                    type="button"
                    disabled={verifying}
                    onClick={() => verifyPaymentOrder({ orderId: orderState.orderId })}
                    className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-60"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${verifying ? "animate-spin" : ""}`} />
                    {verifying ? "Checking PSP..." : "Verify Payment Status"}
                  </button>
                </div>
              </div>
            )}

            {(orderState.upiPay.mode === "UPI_QR_MANUAL" ||
              orderState.upiPay.mode === "DEV_SANDBOX") && (
              <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4">
                <div className="flex flex-col items-center gap-3 text-center">
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                    <QrCode className="h-4 w-4 text-[#7B5CFA]" />
                    Scan fixed-amount UPI QR ({orderState.upiPay.mode === "DEV_SANDBOX" ? "Local Sandbox" : "NPCI Verified"})
                  </div>
                  {safeQrSrc && (
                    <div className="rounded-xl border border-slate-200 bg-white p-2 shadow-sm">
                      <Image
                        src={safeQrSrc}
                        alt="UPIPay QR Code"
                        width={176}
                        height={176}
                        unoptimized
                        className="h-44 w-44 object-contain"
                      />
                    </div>
                  )}
                </div>

                {orderState.upiPay.intentLinks && (
                  <div className="grid grid-cols-2 gap-2 text-xs">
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
                          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-semibold text-slate-700 transition hover:border-[#7B5CFA]/50 hover:text-[#7B5CFA]"
                        >
                          <Smartphone className="h-3.5 w-3.5" />
                          {item.label}
                        </a>
                      ))}
                  </div>
                )}

                {orderState.upiPay.mode === "UPI_QR_MANUAL" ? (
                  <div className="space-y-2 border-t border-slate-100 pt-3">
                    <label className="block text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
                      Enter 12-Digit UPI UTR / Reference Number
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={utrNumber}
                        onChange={(e) => setUtrNumber(e.target.value.trim())}
                        placeholder="e.g. 412398765432"
                        maxLength={24}
                        className="flex-1 rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 focus:border-[#7B5CFA] focus:outline-none"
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
                        className="rounded-lg bg-[#7B5CFA] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6A48F5] disabled:opacity-50"
                      >
                        {verifying ? "Submitting..." : "Submit UTR"}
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
                    className="clx-pill-btn w-full py-2.5 text-center disabled:opacity-60"
                  >
                    {verifying ? "Completing Sandbox..." : "Complete Local Sandbox Payment"}
                  </button>
                )}
              </div>
            )}

            {pendingMessage && (
              <div className="space-y-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                <div className="flex items-start gap-2">
                  <Clock className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{pendingMessage}</span>
                </div>
                <button
                  type="button"
                  disabled={checkingInvoice}
                  onClick={() => void checkVerificationAndInvoice()}
                  className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-white px-3 py-1.5 text-[11px] font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-60"
                >
                  <RefreshCw className={`h-3 w-3 ${checkingInvoice ? "animate-spin" : ""}`} />
                  {checkingInvoice ? "Checking Verification..." : "Check Verification & Generate Invoice"}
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
              className="text-xs font-medium text-slate-500 underline hover:text-slate-800"
            >
              ← Change plan or coupon
            </button>
          </div>
        ) : (
          <div className="mt-5 space-y-5">
            <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div>
                <div className="text-sm font-semibold text-slate-900">{currentPlan.label}</div>
                <div className="text-xs text-slate-500">{currentPlan.subtitle}</div>
              </div>
              <div className="text-right">
                <div className="text-xl font-semibold text-[#7B5CFA]">
                  ₹{currentPlan.priceInr.toLocaleString("en-IN")}
                </div>
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
                Select Pass
              </label>
              <select
                value={selectedKey}
                onChange={(e) => setSelectedKey(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-[#7B5CFA] focus:outline-none"
              >
                {defaultPlanType === "ONE_TIME" && defaultCourseSlug !== "live-class" && (
                  <option value="course-custom">
                    {defaultCourseSlug} — ₹{defaultPriceInr.toLocaleString("en-IN")} (Full Track)
                  </option>
                )}
                <option value="live-24h">Live Class Pass — ₹29 (resets in 24h)</option>
                <option value="monthly">All-Access Monthly — ₹2,999 / month</option>
                <option value="yearly">Annual Pro Pass — ₹9,999 / year</option>
              </select>
            </div>

            {needsPhoneInput && (
              <div>
                <label className="mb-1.5 block text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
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
                    className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-4 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#7B5CFA] focus:outline-none"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
                Coupon Code (Optional)
              </label>
              <div className="relative">
                <Tag className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={couponCode}
                  onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                  placeholder="E.G. CYBER20"
                  className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-4 pl-10 font-mono text-sm text-slate-900 uppercase placeholder:text-slate-400 focus:border-[#7B5CFA] focus:outline-none"
                />
              </div>
            </div>

            {gatewaySummary && (
              <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
                <ShieldCheck className="h-4 w-4 shrink-0 text-[#0D9488]" />
                <span>
                  {gatewaySummary.pspConfigured
                    ? `UPIPay (${gatewaySummary.provider}) active · ${gatewaySummary.environment}`
                    : gatewaySummary.qrVpaConfigured
                    ? `UPIPay NPCI QR active (${gatewaySummary.vpaMasked})`
                    : "UPIPay waiting for merchant credentials or local sandbox mode"}
                </span>
              </div>
            )}

            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                {error}
              </div>
            )}

            <button
              type="button"
              disabled={loading}
              onClick={startUpiPayCheckout}
              className="clx-pill-btn flex w-full items-center justify-center gap-2 py-3 text-center disabled:opacity-60"
            >
              <QrCode className="h-4 w-4" />
              {loading
                ? "Initializing UPIPay..."
                : `PAY ₹${currentPlan.priceInr.toLocaleString("en-IN")} WITH UPIPAY`}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
