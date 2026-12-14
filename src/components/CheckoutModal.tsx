"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  X,
  ShieldCheck,
  Lock,
  CheckCircle2,
  Loader2,
  UploadCloud,
  Link2,
} from "lucide-react";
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

function getDefaultQrOption(planType: PlanType): string {
  if (planType === "MONTHLY") return "all-access-monthly";
  if (planType === "YEARLY") return "annual-pro-pass";
  return "live-24h";
}

export function CheckoutModal(props: CheckoutModalProps) {
  if (!props.open) return null;
  const resetKey = `${props.defaultCourseSlug ?? "live-class"}-${props.defaultPlanType ?? "LIVE_24H"}`;
  return <CheckoutModalInner key={resetKey} {...props} />;
}

function CheckoutModalInner({
  onClose,
  defaultPlanType = "LIVE_24H",
}: CheckoutModalProps) {
  const [csrfToken, setCsrfToken] = useState<string>("");
  const [qrTarget, setQrTarget] = useState<string>(() =>
    getDefaultQrOption(defaultPlanType)
  );
  const [qrChallenge, setQrChallenge] = useState<QrChallenge | null>(null);
  const [qrAuthRequired, setQrAuthRequired] = useState(false);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [studentName, setStudentName] = useState("");
  const [studentEmail, setStudentEmail] = useState("");
  const [utrNumber, setUtrNumber] = useState("");
  const [screenshotLink, setScreenshotLink] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [qrSuccess, setQrSuccess] = useState<{
    proofId: string;
    qrReference?: string;
    message: string;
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
      .catch(() => {})
      .finally(() => {
        if (active) setCheckingAuth(false);
      });
    return () => {
      active = false;
    };
  }, [qrTarget]);

  const selectedQrOption =
    qrTarget === "all-access-monthly"
      ? { title: "Live Class Monthly Pass", priceInr: 2999 }
      : qrTarget === "annual-pro-pass"
      ? { title: "Live Class Annual Pro", priceInr: 9999 }
      : { title: "Live Class Pass (Resets after 24h)", priceInr: 29 };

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

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="CyberLynx Payment Proof Upload"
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
          CYBERLYNX LIVE CLASS PAYMENT
        </div>

        {checkingAuth ? (
          <div className="flex items-center justify-center gap-2 py-10 text-xs text-slate-600">
            <Loader2 className="h-4 w-4 animate-spin text-[#6D4AFF]" />
            Checking registration status...
          </div>
        ) : qrAuthRequired ? (
          <div className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#D97706]" />
            <div>
              <p className="text-sm font-semibold">Sign in required for verified payment protection</p>
              <p className="mt-1 text-amber-900/80">
                Payment screenshots and transaction IDs are bound to your CyberLynx account.
              </p>
              <a
                href="/login?next=/r&mode=register"
                className="mt-3 inline-block font-semibold text-[#0D9488] underline"
              >
                Register / Sign In →
              </a>
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            {/* Clean QR Scanner Only — No name, amount, app name, or logo */}
            <div className="flex flex-col items-center border-b border-slate-200 pb-5 text-center">
              <div className="overflow-hidden rounded-2xl border-2 border-[#6D4AFF]/40 bg-white p-3 shadow-md">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/images/upi-qr.png"
                  alt="QR Scanner"
                  className="h-auto w-[210px] object-contain sm:w-[235px]"
                />
              </div>
            </div>

            <form onSubmit={handleQrSubmit} className="space-y-3.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold tracking-wider text-slate-900 uppercase">
                Upload Payment Screenshot
              </h3>
              <span className="font-mono text-xs font-semibold text-[#D97706]">
                ₹{selectedQrOption.priceInr.toLocaleString("en-IN")}
              </span>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
                  Live Class Pass
                </label>
                <select
                  value={qrTarget}
                  onChange={(e) => setQrTarget(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#6D4AFF]"
                >
                  <option value="live-24h">Live Class Pass — ₹29 (resets in 24h)</option>
                  <option value="all-access-monthly">Live Class Monthly Pass — ₹2,999/mo</option>
                  <option value="annual-pro-pass">Live Class Annual Pro — ₹9,999/yr</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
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
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 outline-none placeholder:text-slate-400 focus:border-[#6D4AFF]"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={studentName}
                  onChange={(e) => setStudentName(e.target.value)}
                  placeholder="Your full name"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none placeholder:text-slate-400 focus:border-[#6D4AFF]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
                  Verified Account Email
                </label>
                <input
                  type="email"
                  readOnly
                  value={studentEmail}
                  placeholder="Sign in to bind account email"
                  className="w-full cursor-not-allowed rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-xs text-slate-600 placeholder:text-slate-400"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
                Payment Screenshot Upload (PNG / JPG / WebP · 2 KB–5 MB)
              </label>
              <label
                htmlFor="modal-upi-screenshot-input"
                className="flex cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-[#6D4AFF]/50 bg-[#6D4AFF]/[0.04] px-4 py-3.5 text-center transition hover:border-[#0D9488] hover:bg-[#0D9488]/[0.05]"
              >
                <UploadCloud className="h-5 w-5 text-[#0D9488]" />
                <span className="text-xs font-medium text-slate-900">
                  {file
                    ? `Selected: ${file.name} (${Math.round(file.size / 1024)} KB)`
                    : "Click to upload payment screenshot"}
                </span>
                <span className="text-[11px] text-slate-500">
                  SHA-256 deduplicated &amp; verified receipt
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
              <label className="mb-1 block text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
                Or Paste HTTPS Screenshot Link (Optional)
              </label>
              <div className="relative">
                <Link2 className="absolute top-2.5 left-3 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="url"
                  value={screenshotLink}
                  onChange={(e) => setScreenshotLink(e.target.value)}
                  placeholder="https://..."
                  className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-8 text-xs text-slate-900 outline-none placeholder:text-slate-400 focus:border-[#6D4AFF]"
                />
              </div>
            </div>

            {error && (
              <div className="rounded-lg border border-red-300 bg-red-50 p-3 text-xs text-red-700">
                {error}
              </div>
            )}

            {qrSuccess && (
              <div className="flex items-start gap-2 rounded-lg border border-teal-300 bg-teal-50 p-3 text-xs text-teal-900">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                <div>
                  <p>{qrSuccess.message}</p>
                  <p className="mt-1 font-mono text-[10px] font-semibold text-[#D97706]">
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
        )}
      </div>
    </div>
  );
}
