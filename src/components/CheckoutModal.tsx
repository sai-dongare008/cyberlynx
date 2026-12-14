"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  X,
  ShieldCheck,
  Lock,
  CreditCard,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  QrCode,
  UploadCloud,
  Link2,
} from "lucide-react";
import { COURSES_CATALOG, PRICING_TIERS } from "@/lib/cyberlynx-data";
import { PlanType } from "@/lib/db";

interface CheckoutModalProps {
  open: boolean;
  onClose: () => void;
  defaultCourseSlug?: string;
  defaultPlanType?: PlanType;
  defaultCurrency?: "INR" | "USD";
}

interface QrChallenge {
  qrReference: string;
  amountInr: number;
  expiresAt: number;
  signature: string;
  studentName: string;
  studentEmail: string;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

function getDefaultQrOption(courseSlug: string, planType: PlanType): string {
  if (planType === "LIVE_24H") return "live-24h";
  if (planType === "MONTHLY") return "all-access-monthly";
  if (planType === "YEARLY") return "annual-pro-pass";
  return courseSlug || "ethical-hacking";
}

function loadRazorpayScript(): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);
  return new Promise((resolve) => {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

function createClientPaymentRef(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
}

export function CheckoutModal(props: CheckoutModalProps) {
  if (!props.open) return null;
  const resetKey = `${props.defaultCourseSlug ?? "ethical-hacking"}-${props.defaultPlanType ?? "ONE_TIME"}-${props.defaultCurrency ?? "INR"}`;
  return <CheckoutModalInner key={resetKey} {...props} />;
}

function CheckoutModalInner({
  onClose,
  defaultCourseSlug = "ethical-hacking",
  defaultPlanType = "ONE_TIME",
  defaultCurrency = "INR",
}: CheckoutModalProps) {
  const [payMode, setPayMode] = useState<"QR" | "GATEWAY">("QR");
  const [csrfToken, setCsrfToken] = useState<string>("");

  // QR + Screenshot state
  const [qrTarget, setQrTarget] = useState<string>(() =>
    getDefaultQrOption(defaultCourseSlug, defaultPlanType)
  );
  const [qrChallenge, setQrChallenge] = useState<QrChallenge | null>(null);
  const [qrAuthRequired, setQrAuthRequired] = useState(false);
  const [studentName, setStudentName] = useState("");
  const [studentEmail, setStudentEmail] = useState("");
  const [utrNumber, setUtrNumber] = useState("");
  const [screenshotLink, setScreenshotLink] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [qrSuccess, setQrSuccess] = useState<{
    proofId: string;
    qrReference?: string;
    message: string;
  } | null>(null);

  // Gateway checkout state
  const [courseSlug, setCourseSlug] = useState(defaultCourseSlug);
  const [planType, setPlanType] = useState<PlanType>(defaultPlanType);
  const [currency, setCurrency] = useState<"INR" | "USD">(defaultCurrency);
  const [gateway, setGateway] = useState<"RAZORPAY" | "STRIPE">(
    defaultCurrency === "USD" ? "STRIPE" : "RAZORPAY"
  );
  const [couponCode, setCouponCode] = useState("");
  const [paymentMethodNote, setPaymentMethodNote] = useState<
    "UPI" | "CARD" | "NETBANKING" | "WALLET" | "EMI"
  >("CARD");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [orderInfo, setOrderInfo] = useState<{
    orderId: string;
    amountInr: number;
    amountUsd: number;
    gstAmountInr: number;
    mode: "live" | "sandbox";
    publicKey?: string;
  } | null>(null);
  const [successData, setSuccessData] = useState<{
    invoiceNumber: string;
    enrollmentId: string;
    courseSlug: string;
  } | null>(null);

  const fetchCsrf = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/csrf", { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        if (json?.csrfToken) {
          setCsrfToken(json.csrfToken);
          return String(json.csrfToken);
        }
      }
    } catch {
      // handled on request
    }
    return csrfToken;
  }, [csrfToken]);

  const fetchQrChallenge = useCallback(async (targetSlug: string) => {
    try {
      const res = await fetch(
        `/api/payments/upi-proof?intent=1&courseSlug=${encodeURIComponent(targetSlug)}`,
        { cache: "no-store" }
      );
      if (res.status === 401) {
        setQrAuthRequired(true);
        setQrChallenge(null);
        return;
      }
      if (res.ok) {
        const data = (await res.json()) as QrChallenge;
        setQrAuthRequired(false);
        setQrChallenge(data);
        setStudentName((prev) => prev || data.studentName || "");
        setStudentEmail(data.studentEmail || "");
      }
    } catch {
      // ignore transient errors
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/csrf", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (active && json?.csrfToken) {
          setCsrfToken(String(json.csrfToken));
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (payMode !== "QR") return;
    let active = true;
    fetch(`/api/payments/upi-proof?intent=1&courseSlug=${encodeURIComponent(qrTarget)}`, {
      cache: "no-store",
    })
      .then(async (res) => {
        if (!active) return;
        if (res.status === 401) {
          setQrAuthRequired(true);
          setQrChallenge(null);
          return;
        }
        if (res.ok) {
          const data = (await res.json()) as QrChallenge;
          if (!active) return;
          setQrAuthRequired(false);
          setQrChallenge(data);
          setStudentName((prev) => prev || data.studentName || "");
          setStudentEmail(data.studentEmail || "");
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [payMode, qrTarget]);

  const selectedQrOption =
    qrTarget === "live-24h"
      ? { title: "Live Class 24h Pass (Resets after 24h)", priceInr: 10 }
      : qrTarget === "all-access-monthly"
      ? { title: "All-Access Monthly", priceInr: 2999 }
      : qrTarget === "annual-pro-pass"
      ? { title: "Annual Pro Pass", priceInr: 9999 }
      : COURSES_CATALOG.find((c) => c.slug === qrTarget) ?? COURSES_CATALOG[0];

  const selectedCourse =
    COURSES_CATALOG.find((c) => c.slug === courseSlug) ?? COURSES_CATALOG[0];

  const tierPriceInr =
    planType === "LIVE_24H"
      ? 10
      : planType === "MONTHLY"
      ? PRICING_TIERS.find((t) => t.planType === "MONTHLY")?.priceInr ?? 2999
      : planType === "YEARLY"
      ? PRICING_TIERS.find((t) => t.planType === "YEARLY")?.priceInr ?? 9999
      : planType === "INSTALLMENT"
      ? Math.ceil(selectedCourse.priceInr / 3)
      : selectedCourse.priceInr;

  async function handleQrSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setQrSuccess(null);

    if (qrAuthRequired || !qrChallenge) {
      setError("Please sign in first so this QR payment proof is verified against your account.");
      return;
    }

    const cleanedUtr = utrNumber.replace(/[\s-]+/g, "").toUpperCase();
    if (!/^[A-Z0-9]{10,24}$/.test(cleanedUtr) || /^(.)\1+$/.test(cleanedUtr)) {
      setError("Enter a valid 10–24 character alphanumeric Transaction ID / UTR.");
      return;
    }

    if (!file && !screenshotLink.trim()) {
      setError("Please attach a payment screenshot image or paste an HTTPS screenshot link.");
      return;
    }

    setLoading(true);
    try {
      const token = csrfToken || (await fetchCsrf());
      const fd = new FormData();
      fd.append("courseSlug", qrTarget);
      fd.append("studentName", studentName || qrChallenge.studentName);
      fd.append("utrNumber", cleanedUtr);
      fd.append("qrReference", qrChallenge.qrReference);
      fd.append("qrExpiresAt", String(qrChallenge.expiresAt));
      fd.append("qrSignature", qrChallenge.signature);
      if (screenshotLink.trim()) {
        fd.append("screenshotLink", screenshotLink.trim());
      }
      if (file) {
        fd.append("screenshot", file);
      }

      const res = await fetch("/api/payments/upi-proof", {
        method: "POST",
        headers: token ? { "x-clx-csrf": token } : undefined,
        body: fd,
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Could not submit payment screenshot.");
        return;
      }

      setQrSuccess({
        proofId: json.proofId,
        qrReference: json.qrReference,
        message: json.message,
      });
      setFile(null);
      setScreenshotLink("");
      setUtrNumber("");
      fetchQrChallenge(qrTarget);
    } catch {
      setError("Network error submitting payment screenshot.");
    } finally {
      setLoading(false);
    }
  }

  async function submitServerVerification(payload: {
    gatewayOrderId: string;
    gatewayPaymentId: string;
    gatewaySignature: string;
    sandboxAutoSign?: boolean;
  }) {
    const token = csrfToken || (await fetchCsrf());
    const res = await fetch("/api/payments/verify", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { "x-clx-csrf": token } : {}),
      },
      body: JSON.stringify({
        gateway,
        ...payload,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Payment verification failed");
      return;
    }
    setSuccessData({
      invoiceNumber: data.invoiceNumber,
      enrollmentId: data.enrollmentId,
      courseSlug: data.courseSlug,
    });
  }

  async function handleCreateOrder(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const token = csrfToken || (await fetchCsrf());
      const idempotencyKey = `clx_${Date.now()}_${Math.random()
        .toString(36)
        .slice(2, 9)}`;

      const res = await fetch("/api/payments/create-order", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { "x-clx-csrf": token } : {}),
        },
        body: JSON.stringify({
          courseSlug,
          planType,
          currency,
          gateway,
          couponCode: couponCode.trim() || undefined,
          idempotencyKey,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        if (res.status === 401) {
          setError("Please sign in first to enrol and generate a verified GST invoice.");
        } else {
          setError(data.error || "Could not create server order");
        }
        return;
      }

      setOrderInfo({
        orderId: data.orderId,
        amountInr: data.amountInr,
        amountUsd: data.amountUsd,
        gstAmountInr: data.gstAmountInr,
        mode: data.mode,
        publicKey: data.publicKey,
      });
    } catch {
      setError("Network error creating payment order");
    } finally {
      setLoading(false);
    }
  }

  async function handleCompleteVerification(simulateFail = false) {
    if (!orderInfo) return;
    setError(null);
    setLoading(true);
    try {
      if (simulateFail) {
        await submitServerVerification({
          gatewayOrderId: orderInfo.orderId,
          gatewayPaymentId: createClientPaymentRef("pay_fail"),
          gatewaySignature: "invalid_tampered_signature_0000",
        });
        return;
      }

      if (orderInfo.mode === "live" && gateway === "RAZORPAY" && orderInfo.publicKey) {
        const loaded = await loadRazorpayScript();
        if (!loaded || !window.Razorpay) {
          setError("Unable to load Razorpay Checkout SDK. Check network or blockers.");
          return;
        }
        const rzp = new window.Razorpay({
          key: orderInfo.publicKey,
          amount: orderInfo.amountInr,
          currency: "INR",
          name: "CyberLynx Academy",
          description: selectedCourse.title,
          order_id: orderInfo.orderId,
          handler: async (resp: {
            razorpay_order_id: string;
            razorpay_payment_id: string;
            razorpay_signature: string;
          }) => {
            setLoading(true);
            try {
              await submitServerVerification({
                gatewayOrderId: resp.razorpay_order_id,
                gatewayPaymentId: resp.razorpay_payment_id,
                gatewaySignature: resp.razorpay_signature,
              });
            } finally {
              setLoading(false);
            }
          },
          theme: { color: "#7B5CFA" },
        });
        rzp.open();
        setLoading(false);
        return;
      }

      if (orderInfo.mode === "live" && gateway === "STRIPE") {
        await submitServerVerification({
          gatewayOrderId: orderInfo.orderId,
          gatewayPaymentId: orderInfo.orderId,
          gatewaySignature: "stripe_server_intent_check",
        });
        return;
      }

      await submitServerVerification({
        gatewayOrderId: orderInfo.orderId,
        gatewayPaymentId: createClientPaymentRef("pay_clx"),
        gatewaySignature: "dev_sandbox_sig",
        sandboxAutoSign: orderInfo.mode === "sandbox",
      });
    } catch {
      setError("Verification request failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="CyberLynx Secure Checkout"
      className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-md dark:bg-black/85"
    >
      <div className="clx-glass relative max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl p-6 text-slate-900 sm:p-8 dark:border-white/15 dark:text-white">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close checkout"
          className="absolute top-4 right-4 rounded-full p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:text-white/60 dark:hover:bg-white/10 dark:hover:text-white"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="mb-4 flex items-center gap-2 text-[11px] font-semibold tracking-[0.18em] text-[#D97706] uppercase dark:text-[#F2B84B]">
          <Lock className="h-3.5 w-3.5" />
          CYBERLYNX SECURE PAYMENT · VERIFIED ENROLLMENT
        </div>

        {/* Switch between QR + Screenshot Upload and Online Gateway */}
        {!successData && !orderInfo && (
          <div className="mb-5 flex gap-2 rounded-full border border-slate-200 bg-slate-100 p-1 text-xs dark:border-white/10 dark:bg-black/40">
            <button
              type="button"
              onClick={() => {
                setPayMode("QR");
                setError(null);
              }}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-full py-2 font-medium transition ${
                payMode === "QR" ? "bg-[#6D4AFF] text-white" : "text-slate-600 dark:text-white/60"
              }`}
            >
              <QrCode className="h-3.5 w-3.5" />
              QR &amp; Screenshot Upload
            </button>
            <button
              type="button"
              onClick={() => {
                setPayMode("GATEWAY");
                setError(null);
              }}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-full py-2 font-medium transition ${
                payMode === "GATEWAY" ? "bg-[#6D4AFF] text-white" : "text-slate-600 dark:text-white/60"
              }`}
            >
              <CreditCard className="h-3.5 w-3.5" />
              Card / Online Checkout
            </button>
          </div>
        )}

        {payMode === "QR" ? (
          <div className="space-y-5">
            {/* Clean CyberLynx QR Code & Summary */}
            <div className="flex flex-col items-center border-b border-slate-200 pb-5 text-center dark:border-white/10">
              <div className="mb-3 inline-flex items-center gap-2 text-[11px] font-semibold tracking-[0.18em] text-[#D97706] uppercase dark:text-[#F2B84B]">
                <QrCode className="h-4 w-4" />
                SCAN QR TO PAY ₹{selectedQrOption.priceInr.toLocaleString("en-IN")}
              </div>

              <div className="overflow-hidden rounded-2xl border-2 border-[#6D4AFF]/50 bg-white p-3 shadow-lg shadow-[#6D4AFF]/15 dark:border-[#7B5CFA]/60 dark:shadow-[0_0_40px_rgba(123,92,250,0.28)]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/images/upi-qr.png"
                  alt="CyberLynx Payment QR Code"
                  className="h-auto w-[210px] object-contain sm:w-[235px]"
                />
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-center gap-4 text-xs text-slate-600 dark:text-white/75">
                <span>
                  Payee: <strong className="text-slate-900 dark:text-white">CyberLynx Academy</strong>
                </span>
                <span>
                  Amount:{" "}
                  <strong className="font-mono text-[#0D9488] dark:text-[#2EE6C5]">
                    ₹{selectedQrOption.priceInr.toLocaleString("en-IN")}
                  </strong>
                </span>
                {qrChallenge && (
                  <span className="rounded-full border border-[#6D4AFF]/30 bg-[#6D4AFF]/10 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[#6D4AFF] dark:border-[#7B5CFA]/40 dark:bg-[#7B5CFA]/15 dark:text-[#2EE6C5]">
                    Ref: {qrChallenge.qrReference}
                  </span>
                )}
              </div>
            </div>

            {qrAuthRequired && (
              <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950 dark:border-[#F2B84B]/40 dark:bg-[#F2B84B]/10 dark:text-white/90">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#D97706] dark:text-[#F2B84B]" />
                <div>
                  <p className="font-semibold">Sign in required for verified payment protection</p>
                  <p className="mt-0.5 text-amber-900/80 dark:text-white/70">
                    QR payment receipts, UTR IDs, and SHA-256 screenshot hashes are bound to your authenticated CyberLynx account to prevent spoofing.
                  </p>
                  <a
                    href="/login"
                    className="mt-2 inline-block font-semibold text-[#0D9488] underline dark:text-[#2EE6C5]"
                  >
                    Sign in or Register →
                  </a>
                </div>
              </div>
            )}

            {/* Screenshot Upload & Link Form */}
            <form onSubmit={handleQrSubmit} className="space-y-3.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold tracking-wider text-slate-900 uppercase dark:text-white">
                  Upload Payment Screenshot
                </h3>
                <span className="font-mono text-xs font-semibold text-[#D97706] dark:text-[#F2B84B]">
                  ₹{selectedQrOption.priceInr.toLocaleString("en-IN")}
                </span>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[10px] font-semibold tracking-wider text-slate-500 uppercase dark:text-white/60">
                    Plan / Course Paid For
                  </label>
                  <select
                    value={qrTarget}
                    onChange={(e) => setQrTarget(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#6D4AFF] dark:border-white/15 dark:bg-[#0C0A17] dark:text-white"
                  >
                    <option value="live-24h">Live Class 24h Pass — ₹10 (resets in 24h)</option>
                    <option value="all-access-monthly">All-Access Monthly — ₹2,999/mo</option>
                    <option value="annual-pro-pass">Annual Pro Pass — ₹9,999/yr</option>
                    {COURSES_CATALOG.map((c) => (
                      <option key={c.slug} value={c.slug}>
                        {c.title} — ₹{c.priceInr}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[10px] font-semibold tracking-wider text-slate-500 uppercase dark:text-white/60">
                    Transaction Reference / UTR *
                  </label>
                  <input
                    type="text"
                    required
                    minLength={10}
                    maxLength={24}
                    value={utrNumber}
                    onChange={(e) => setUtrNumber(e.target.value)}
                    placeholder="10–24 char UTR (e.g. 432910884712)"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 outline-none placeholder:text-slate-400 focus:border-[#6D4AFF] dark:border-white/15 dark:bg-[#0C0A17] dark:text-white dark:placeholder:text-white/30"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[10px] font-semibold tracking-wider text-slate-500 uppercase dark:text-white/60">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={studentName}
                    onChange={(e) => setStudentName(e.target.value)}
                    placeholder="Your full name"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none placeholder:text-slate-400 focus:border-[#6D4AFF] dark:border-white/15 dark:bg-[#0C0A17] dark:text-white dark:placeholder:text-white/30"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[10px] font-semibold tracking-wider text-slate-500 uppercase dark:text-white/60">
                    Verified Account Email
                  </label>
                  <input
                    type="email"
                    readOnly
                    value={studentEmail}
                    placeholder="Sign in to bind account email"
                    className="w-full cursor-not-allowed rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-xs text-slate-600 placeholder:text-slate-400 dark:border-white/10 dark:bg-black/60 dark:text-white/75 dark:placeholder:text-white/30"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[10px] font-semibold tracking-wider text-slate-500 uppercase dark:text-white/60">
                  Payment Screenshot Upload (PNG / JPG / WebP · 2 KB–5 MB)
                </label>
                <label
                  htmlFor="modal-upi-screenshot-input"
                  className="flex cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-[#6D4AFF]/50 bg-[#6D4AFF]/[0.04] px-4 py-3.5 text-center transition hover:border-[#0D9488] hover:bg-[#0D9488]/[0.05] dark:border-[#7B5CFA]/60 dark:bg-[#7B5CFA]/[0.07] dark:hover:border-[#2EE6C5] dark:hover:bg-[#2EE6C5]/[0.06]"
                >
                  <UploadCloud className="h-5 w-5 text-[#0D9488] dark:text-[#2EE6C5]" />
                  <span className="text-xs font-medium text-slate-900 dark:text-white">
                    {file
                      ? `Selected: ${file.name} (${Math.round(file.size / 1024)} KB)`
                      : "Click to upload payment screenshot"}
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-white/50">
                    SHA-256 deduplicated &amp; magic-byte verified receipt
                  </span>
                  <input
                    id="modal-upi-screenshot-input"
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                    className="sr-only"
                  />
                </label>
              </div>

              <div>
                <label className="mb-1 block text-[10px] font-semibold tracking-wider text-slate-500 uppercase dark:text-white/60">
                  Or Paste HTTPS Screenshot Link (Optional)
                </label>
                <div className="relative">
                  <Link2 className="absolute top-2.5 left-3 h-3.5 w-3.5 text-slate-400 dark:text-white/40" />
                  <input
                    type="url"
                    value={screenshotLink}
                    onChange={(e) => setScreenshotLink(e.target.value)}
                    placeholder="https://..."
                    className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-8 text-xs text-slate-900 outline-none placeholder:text-slate-400 focus:border-[#6D4AFF] dark:border-white/15 dark:bg-[#0C0A17] dark:text-white dark:placeholder:text-white/30"
                  />
                </div>
              </div>

              {error && (
                <div className="rounded-lg border border-red-300 bg-red-50 p-3 text-xs text-red-700 dark:border-red-500/40 dark:bg-red-500/10 dark:text-red-200">
                  {error}
                </div>
              )}

              {qrSuccess && (
                <div className="flex items-start gap-2 rounded-lg border border-teal-300 bg-teal-50 p-3 text-xs text-teal-900 dark:border-[#2EE6C5]/40 dark:bg-[#2EE6C5]/10 dark:text-[#2EE6C5]">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  <div>
                    <p>{qrSuccess.message}</p>
                    <p className="mt-1 font-mono text-[10px] font-semibold text-[#D97706] dark:text-[#F2B84B]">
                      Reference ID: {qrSuccess.qrReference || qrSuccess.proofId}
                    </p>
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={loading || qrAuthRequired}
                className="clx-pill-btn flex w-full items-center justify-center gap-2 py-3 disabled:opacity-50"
              >
                {loading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <UploadCloud className="h-4 w-4" />
                )}
                Submit Verified Payment Proof
              </button>
            </form>
          </div>
        ) : successData ? (
          <div className="space-y-4 py-4 text-center">
            <CheckCircle2 className="mx-auto h-12 w-12 text-[#0D9488] dark:text-[#2EE6C5]" />
            <h3 className="text-2xl font-light text-slate-900 dark:text-white">Enrollment Activated</h3>
            <p className="text-sm text-slate-600 dark:text-white/70">
              Your payment passed server-side cryptographic signature verification.
              Invoice <span className="font-mono font-semibold text-[#D97706] dark:text-[#F2B84B]">{successData.invoiceNumber}</span>{" "}
              has been issued.
            </p>
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <a
                href={`/learn/${successData.courseSlug}`}
                className="clx-pill-btn px-6 py-2.5"
              >
                Start Learning Now
              </a>
              <a
                href="/dashboard"
                className="rounded-full border border-slate-300 bg-white px-6 py-2.5 text-xs font-semibold tracking-wider text-slate-900 uppercase hover:bg-slate-100 dark:border-white/20 dark:bg-transparent dark:text-white dark:hover:bg-white/10"
              >
                Go to Dashboard
              </a>
            </div>
          </div>
        ) : !orderInfo ? (
          <form onSubmit={handleCreateOrder} className="space-y-4">
            <h3 className="text-2xl font-light tracking-tight text-slate-900 dark:text-white">
              Enrol in <span className="font-normal text-[#0D9488] dark:text-[#2EE6C5]">{selectedCourse.title}</span>
            </h3>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-semibold tracking-wider text-slate-500 uppercase dark:text-white/60">
                  Course Track
                </label>
                <select
                  value={courseSlug}
                  onChange={(e) => setCourseSlug(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#6D4AFF] dark:border-white/15 dark:bg-[#0C0A17] dark:text-white"
                >
                  {COURSES_CATALOG.map((c) => (
                    <option key={c.slug} value={c.slug}>
                      {c.title} (₹{c.priceInr.toLocaleString("en-IN")})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold tracking-wider text-slate-500 uppercase dark:text-white/60">
                  Billing Plan
                </label>
                <select
                  value={planType}
                  onChange={(e) => setPlanType(e.target.value as PlanType)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#6D4AFF] dark:border-white/15 dark:bg-[#0C0A17] dark:text-white"
                >
                  <option value="ONE_TIME">One-Time Course Seat (₹999)</option>
                  <option value="LIVE_24H">Live Class 24h Pass (₹10 · resets in 24h)</option>
                  <option value="INSTALLMENT">3x No-Cost EMI Installment</option>
                  <option value="MONTHLY">All-Access Monthly (₹2,999/mo)</option>
                  <option value="YEARLY">Annual Pro Pass (₹9,999/yr)</option>
                </select>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-semibold tracking-wider text-slate-500 uppercase dark:text-white/60">
                  Currency
                </label>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setGateway("RAZORPAY");
                      setCurrency("INR");
                    }}
                    className={`flex-1 rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                      currency === "INR"
                        ? "border-[#6D4AFF] bg-[#6D4AFF]/10 text-[#6D4AFF] dark:border-[#7B5CFA] dark:bg-[#7B5CFA]/20 dark:text-white"
                        : "border-slate-200 bg-slate-50 text-slate-600 dark:border-white/10 dark:bg-white/5 dark:text-white/60"
                    }`}
                  >
                    INR (₹)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setGateway("STRIPE");
                      setCurrency("USD");
                    }}
                    className={`flex-1 rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                      currency === "USD"
                        ? "border-[#0D9488] bg-[#0D9488]/10 text-[#0D9488] dark:border-[#2EE6C5] dark:bg-[#2EE6C5]/20 dark:text-white"
                        : "border-slate-200 bg-slate-50 text-slate-600 dark:border-white/10 dark:bg-white/5 dark:text-white/60"
                    }`}
                  >
                    USD ($)
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold tracking-wider text-slate-500 uppercase dark:text-white/60">
                  Coupon Code (e.g. CYBER20)
                </label>
                <input
                  type="text"
                  value={couponCode}
                  onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                  placeholder="CYBER20"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-[#6D4AFF] dark:border-white/15 dark:bg-[#0C0A17] dark:text-white dark:placeholder:text-white/30"
                />
              </div>
            </div>

            {currency === "INR" && (
              <div>
                <span className="mb-1.5 block text-[11px] font-semibold tracking-wider text-slate-500 uppercase dark:text-white/60">
                  Payment Method
                </span>
                <div className="flex flex-wrap gap-2">
                  {(["CARD", "UPI", "NETBANKING", "WALLET", "EMI"] as const).map(
                    (m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setPaymentMethodNote(m)}
                        className={`rounded-md border px-2.5 py-1 text-[11px] font-medium ${
                          paymentMethodNote === m
                            ? "border-[#D97706] bg-amber-50 text-[#D97706] dark:border-[#F2B84B] dark:bg-[#F2B84B]/15 dark:text-[#F2B84B]"
                            : "border-slate-200 text-slate-600 dark:border-white/10 dark:text-white/60"
                        }`}
                      >
                        {m}
                      </button>
                    )
                  )}
                </div>
              </div>
            )}

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600 dark:border-white/10 dark:bg-black/40 dark:text-white/75">
              <div className="flex justify-between">
                <span>Estimated Base Total (18% GST incl.)</span>
                <span className="font-mono font-semibold text-slate-900 dark:text-white">
                  {currency === "INR"
                    ? `₹${tierPriceInr.toLocaleString("en-IN")}`
                    : `$${selectedCourse.priceUsd}`}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-white/50">
                Final amount &amp; coupon discount are calculated strictly on the CyberLynx server.
              </p>
            </div>

            {error && (
              <div className="flex items-start gap-2 rounded-lg border border-red-300 bg-red-50 p-3 text-xs text-red-700 dark:border-red-500/40 dark:bg-red-500/10 dark:text-red-200">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
                <div>
                  <p>{error}</p>
                  {error.includes("sign in") && (
                    <a
                      href="/login"
                      className="mt-1 inline-block font-semibold text-[#0D9488] underline dark:text-[#2EE6C5]"
                    >
                      Sign in or register →
                    </a>
                  )}
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="clx-pill-btn flex w-full items-center justify-center gap-2 py-3 disabled:opacity-60"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CreditCard className="h-4 w-4" />
              )}
              Create Verified Server Order
            </button>
          </form>
        ) : (
          <div className="space-y-4">
            <h3 className="text-xl font-light text-slate-900 dark:text-white">
              Order Ready: <span className="font-mono text-[#0D9488] dark:text-[#2EE6C5]">{orderInfo.orderId}</span>
            </h3>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm dark:border-white/10 dark:bg-black/50">
              <div className="flex justify-between text-slate-700 dark:text-white/80">
                <span>Payable Total</span>
                <span className="font-mono font-semibold text-[#D97706] dark:text-[#F2B84B]">
                  {currency === "INR"
                    ? `₹${(orderInfo.amountInr / 100).toLocaleString("en-IN")}`
                    : `$${(orderInfo.amountUsd / 100).toFixed(2)}`}
                </span>
              </div>
              <div className="mt-1 flex justify-between text-xs text-slate-500 dark:text-white/50">
                <span>Included IGST (18%)</span>
                <span>₹{(orderInfo.gstAmountInr / 100).toFixed(2)}</span>
              </div>
              <div className="mt-2 flex items-center gap-1.5 text-[11px] font-medium text-[#0D9488] dark:text-[#2EE6C5]">
                <ShieldCheck className="h-3.5 w-3.5" />
                Zero card data stored · Server-side gateway + HMAC-SHA256 verification
              </div>
            </div>

            {error && (
              <div className="rounded-lg border border-red-300 bg-red-50 p-3 text-xs text-red-700 dark:border-red-500/40 dark:bg-red-500/10 dark:text-red-200">
                {error}
              </div>
            )}

            <div className="flex flex-col gap-2.5 sm:flex-row">
              <button
                type="button"
                disabled={loading}
                onClick={() => handleCompleteVerification(false)}
                className="clx-pill-btn flex-1 py-3"
              >
                {loading
                  ? "Verifying..."
                  : orderInfo.mode === "live"
                  ? `Pay Securely (${paymentMethodNote})`
                  : `Verify Sandbox (${paymentMethodNote})`}
              </button>
              {process.env.NODE_ENV !== "production" && (
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => handleCompleteVerification(true)}
                  className="rounded-full border border-slate-300 px-4 py-3 text-[11px] font-medium text-slate-600 uppercase hover:border-red-400 hover:text-red-600 dark:border-white/15 dark:text-white/70 dark:hover:border-red-400/50 dark:hover:text-red-300"
                >
                  Test Tampered Sig
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
