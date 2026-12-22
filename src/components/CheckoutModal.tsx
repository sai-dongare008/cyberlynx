"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  X,
  ShieldCheck,
  Lock,
  CheckCircle2,
  Loader2,
  CreditCard,
  Download,
  Tag,
} from "lucide-react";
import { PlanType } from "@/lib/db";

interface CheckoutModalProps {
  open: boolean;
  onClose: () => void;
  defaultCourseSlug?: string;
  defaultPlanType?: PlanType;
  defaultCurrency?: "INR" | "USD";
}

interface RazorpayHandlerResponse {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

interface RazorpayInstance {
  open: () => void;
  on: (event: string, cb: (res: { error?: { description?: string } }) => void) => void;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => RazorpayInstance;
  }
}

function getDefaultOption(defaultCourseSlug: string | undefined, planType: PlanType): string {
  if (
    defaultCourseSlug &&
    defaultCourseSlug !== "live-class" &&
    defaultCourseSlug !== "live-24h" &&
    planType === "ONE_TIME"
  ) {
    return defaultCourseSlug;
  }
  if (planType === "MONTHLY") return "all-access-monthly";
  if (planType === "YEARLY") return "annual-pro-pass";
  return "live-24h";
}

function getPlanTypeForTarget(target: string, fallbackPlan: PlanType): PlanType {
  if (target === "all-access-monthly") return "MONTHLY";
  if (target === "annual-pro-pass") return "YEARLY";
  if (target === "live-24h" || target === "live-class") return "LIVE_24H";
  return fallbackPlan;
}

function makeClientIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `clx_${crypto.randomUUID()}`;
  }
  return `clx_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function makeSandboxPaymentId(): string {
  return `pay_sandbox_${Date.now()}`;
}

function loadRazorpayScript(): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);

  return new Promise((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]'
    );
    if (existing) {
      existing.addEventListener("load", () => resolve(Boolean(window.Razorpay)), { once: true });
      existing.addEventListener("error", () => resolve(false), { once: true });
      return;
    }
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve(Boolean(window.Razorpay));
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export function CheckoutModal(props: CheckoutModalProps) {
  if (!props.open) return null;
  const resetKey = `${props.defaultCourseSlug ?? "live-class"}-${props.defaultPlanType ?? "LIVE_24H"}`;
  return <CheckoutModalInner key={resetKey} {...props} />;
}

function CheckoutModalInner({
  onClose,
  defaultCourseSlug = "live-class",
  defaultPlanType = "LIVE_24H",
}: CheckoutModalProps) {
  const [csrfToken, setCsrfToken] = useState<string>("");
  const [selectedTarget, setSelectedTarget] = useState<string>(() =>
    getDefaultOption(defaultCourseSlug, defaultPlanType)
  );
  const [authRequired, setAuthRequired] = useState(false);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [studentName, setStudentName] = useState("");
  const [studentEmail, setStudentEmail] = useState("");
  const [customCourse, setCustomCourse] = useState<{ title: string; priceInr: number } | null>(
    null
  );
  const [couponCode, setCouponCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [razorpaySuccess, setRazorpaySuccess] = useState<{
    paymentId: string;
    invoiceNumber: string;
    courseSlug: string;
  } | null>(null);

  const isCustomCourse =
    Boolean(defaultCourseSlug) &&
    defaultCourseSlug !== "live-class" &&
    defaultCourseSlug !== "live-24h" &&
    defaultPlanType === "ONE_TIME";

  const fetchCsrf = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/csrf", { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        if (json?.csrfToken) {
          setCsrfToken(String(json.csrfToken));
          return String(json.csrfToken);
        }
      }
    } catch {
      // handled on request
    }
    return csrfToken;
  }, [csrfToken]);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/auth/csrf", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
      fetch("/api/auth/me", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
      isCustomCourse
        ? fetch("/api/courses", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null))
        : Promise.resolve(null),
    ])
      .then(([csrfJson, meJson, coursesJson]) => {
        if (!active) return;
        if (csrfJson?.csrfToken) setCsrfToken(String(csrfJson.csrfToken));
        if (!meJson?.user) {
          setAuthRequired(true);
        } else {
          setAuthRequired(false);
          setStudentName(meJson.user.name || "");
          setStudentEmail(meJson.user.email || "");
        }
        if (isCustomCourse && Array.isArray(coursesJson?.courses)) {
          const found = coursesJson.courses.find(
            (c: { slug: string; title: string; priceInr: number }) =>
              c.slug === defaultCourseSlug
          );
          if (found) {
            setCustomCourse({ title: found.title, priceInr: found.priceInr });
          }
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setCheckingAuth(false);
      });
    return () => {
      active = false;
    };
  }, [defaultCourseSlug, isCustomCourse]);

  const selectedOption = isCustomCourse
    ? {
        title: customCourse?.title || defaultCourseSlug,
        priceInr: customCourse?.priceInr ?? 999,
      }
    : selectedTarget === "all-access-monthly"
    ? { title: "Live Class Monthly Pass", priceInr: 2999 }
    : selectedTarget === "annual-pro-pass"
    ? { title: "Live Class Annual Pro", priceInr: 9999 }
    : { title: "Live Class Pass (Resets after 24h)", priceInr: 29 };

  async function verifyGatewayCapture(params: {
    token: string;
    orderId: string;
    paymentId: string;
    signature: string;
    sandboxAutoSign?: boolean;
  }) {
    const verifyRes = await fetch("/api/payments/verify", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(params.token ? { "x-clx-csrf": params.token } : {}),
      },
      body: JSON.stringify({
        gateway: "RAZORPAY",
        gatewayOrderId: params.orderId,
        gatewayPaymentId: params.paymentId,
        gatewaySignature: params.signature,
        sandboxAutoSign: params.sandboxAutoSign,
      }),
    });
    const verifyJson = await verifyRes.json();
    if (!verifyRes.ok || !verifyJson.verified) {
      throw new Error(verifyJson.error || "Payment verification failed");
    }

    setRazorpaySuccess({
      paymentId: verifyJson.paymentId || "",
      invoiceNumber: verifyJson.invoiceNumber || "",
      courseSlug: verifyJson.courseSlug || selectedTarget,
    });
    window.dispatchEvent(new Event("clx-auth-changed"));
  }

  async function handleRazorpayCheckout(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setRazorpaySuccess(null);

    if (authRequired) {
      setError("Please sign in first to continue.");
      return;
    }

    setLoading(true);
    try {
      const token = csrfToken || (await fetchCsrf());
      const planType = getPlanTypeForTarget(selectedTarget, defaultPlanType);
      const idempotencyKey = makeClientIdempotencyKey();

      const orderRes = await fetch("/api/payments/create-order", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { "x-clx-csrf": token } : {}),
        },
        body: JSON.stringify({
          courseSlug: selectedTarget,
          planType,
          currency: "INR",
          gateway: "RAZORPAY",
          couponCode: couponCode.trim() || undefined,
          idempotencyKey,
        }),
      });
      const orderJson = await orderRes.json();
      if (!orderRes.ok) {
        setError(orderJson.error || "Could not initialize Razorpay order.");
        return;
      }

      if (orderJson.mode === "live" && orderJson.publicKey) {
        const sdkLoaded = await loadRazorpayScript();
        if (!sdkLoaded || !window.Razorpay) {
          setError("Unable to load Razorpay Checkout SDK. Please check your internet connection.");
          return;
        }

        const rzp = new window.Razorpay({
          key: orderJson.publicKey,
          amount: orderJson.amountInr,
          currency: orderJson.currency || "INR",
          name: "Learnkot",
          description: selectedOption.title,
          order_id: orderJson.orderId,
          prefill: {
            name: studentName,
            email: studentEmail,
          },
          theme: { color: "#6D4AFF" },
          handler: async (response: RazorpayHandlerResponse) => {
            setLoading(true);
            setError(null);
            try {
              const freshToken = await fetchCsrf();
              await verifyGatewayCapture({
                token: freshToken,
                orderId: response.razorpay_order_id,
                paymentId: response.razorpay_payment_id,
                signature: response.razorpay_signature,
              });
            } catch (err) {
              setError(err instanceof Error ? err.message : "Payment verification failed");
            } finally {
              setLoading(false);
            }
          },
          modal: {
            ondismiss: () => setLoading(false),
          },
        });

        rzp.on("payment.failed", (resp) => {
          setError(resp?.error?.description || "Payment was declined by Razorpay.");
          setLoading(false);
        });
        rzp.open();
        return;
      }

      // Local dev sandbox mode (non-production)
      await verifyGatewayCapture({
        token,
        orderId: orderJson.orderId,
        paymentId: makeSandboxPaymentId(),
        signature: "sandbox_auto_sign",
        sandboxAutoSign: true,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Razorpay checkout failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Learnkot Razorpay Checkout"
      className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-md"
    >
      <div className="clx-glass relative max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl p-6 text-slate-900 sm:p-8">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close payment modal"
          className="absolute top-4 right-4 rounded-full p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="mb-4 flex items-center gap-2 text-[11px] font-semibold tracking-[0.18em] text-[#D97706] uppercase">
          <Lock className="h-3.5 w-3.5" />
          LEARNKOT SECURE PAYMENT · RAZORPAY
        </div>

        {checkingAuth ? (
          <div className="flex items-center justify-center gap-2 py-10 text-xs text-slate-600">
            <Loader2 className="h-4 w-4 animate-spin text-[#6D4AFF]" />
            Checking registration status...
          </div>
        ) : authRequired ? (
          <div className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#D97706]" />
            <div>
              <p className="text-sm font-semibold">Sign in required</p>
              <p className="mt-1 text-amber-900/80">
                Please register or sign in to continue.
              </p>
              <a
                href="/login?next=/live&mode=register"
                className="mt-3 inline-block font-semibold text-[#0D9488] underline"
              >
                Register / Sign In →
              </a>
            </div>
          </div>
        ) : (
          <form onSubmit={handleRazorpayCheckout} className="space-y-4">
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-900">
                  {selectedOption.title}
                </span>
                <span className="font-mono text-sm font-bold text-[#6D4AFF]">
                  ₹{selectedOption.priceInr.toLocaleString("en-IN")}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-slate-500">
                UPI, Cards, NetBanking &amp; Wallets via Razorpay
              </p>
            </div>

            {!isCustomCourse && (
              <div>
                <label className="mb-1 block text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
                  Select Pass
                </label>
                <select
                  value={selectedTarget}
                  onChange={(e) => setSelectedTarget(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#6D4AFF]"
                >
                  <option value="live-24h">Live Class Pass — ₹29 (resets in 24h)</option>
                  <option value="all-access-monthly">Live Class Monthly Pass — ₹2,999/mo</option>
                  <option value="annual-pro-pass">Live Class Annual Pro — ₹9,999/yr</option>
                </select>
              </div>
            )}

            <div>
              <label className="mb-1 block text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
                Coupon Code (Optional)
              </label>
              <div className="relative">
                <Tag className="absolute top-2.5 left-3 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  value={couponCode}
                  onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                  placeholder="e.g. CYBER20"
                  className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-8 font-mono text-xs text-slate-900 uppercase outline-none placeholder:text-slate-400 focus:border-[#6D4AFF]"
                />
              </div>
            </div>

            {error && (
              <div className="rounded-lg border border-red-300 bg-red-50 p-3 text-xs text-red-700">
                {error}
              </div>
            )}

            {razorpaySuccess && (
              <div className="space-y-2 rounded-xl border border-teal-300 bg-teal-50 p-4 text-xs text-teal-900">
                <div className="flex items-center gap-2 font-semibold">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[#0D9488]" />
                  Payment verified &amp; access unlocked!
                </div>
                {razorpaySuccess.invoiceNumber && (
                  <p className="font-mono text-[11px]">
                    Invoice: {razorpaySuccess.invoiceNumber}
                  </p>
                )}
                <div className="flex flex-wrap gap-3 pt-1">
                  {razorpaySuccess.paymentId && (
                    <a
                      href={`/api/payments/invoice/${encodeURIComponent(razorpaySuccess.paymentId)}`}
                      className="inline-flex items-center gap-1.5 font-semibold text-[#6D4AFF] underline"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download GST Invoice PDF
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={onClose}
                    className="font-semibold text-[#0D9488] underline"
                  >
                    Continue →
                  </button>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="clx-pill-btn flex w-full items-center justify-center gap-2 py-3 disabled:opacity-50"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CreditCard className="h-4 w-4" />
              )}
              Pay ₹{selectedOption.priceInr.toLocaleString("en-IN")} with Razorpay
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
