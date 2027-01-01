"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Calendar, Clock, ExternalLink, Lock, ShieldCheck, UserPlus, Video } from "lucide-react";
import { CyberLynxCanvas } from "@/components/three/CyberLynxCanvas";
import { CyberLynxNav } from "@/components/CyberLynxNav";
import { CheckoutModal } from "@/components/CheckoutModal";
import { fetchWithAuthRefresh } from "@/lib/client-auth";
import { toSafeExternalUrl } from "@/lib/safe-url";

interface LiveSessionView {
  id: string;
  courseSlug: string;
  courseTitle: string;
  title: string;
  description: string;
  startsAt: string;
  durationMin: number;
  platform: "ZOOM" | "GOOGLE_MEET";
  hostName: string;
  unlocked: boolean;
}

export default function LiveClassesPage() {
  const router = useRouter();
  const [authReady, setAuthReady] = useState(false);
  const [sessions, setSessions] = useState<LiveSessionView[]>([]);
  const [livePassExpiresAt, setLivePassExpiresAt] = useState<string | null>(null);
  const [remainingText, setRemainingText] = useState<string>("");
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [joinResult, setJoinResult] = useState<{
    sessionId: string;
    platform: string;
    joinUrl: string;
    signature?: string;
    meetingNumber?: string;
  } | null>(null);
  const [paymentBanner, setPaymentBanner] = useState<{
    kind: "success" | "pending" | "error";
    text: string;
    paymentId?: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [errorStatus, setErrorStatus] = useState<number | null>(null);

  const loadSessions = useCallback(() => {
    fetchWithAuthRefresh("/api/live")
      .then((r) => {
        if (r.status === 401) {
          router.replace("/login?next=/live");
          return null;
        }
        return r.ok ? r.json() : null;
      })
      .then((d) => {
        if (!d) return;
        setSessions(d.sessions || []);
        setLivePassExpiresAt(d.livePassExpiresAt || null);
        setAuthReady(true);
      })
      .catch(() => {});
  }, [router]);

  useEffect(() => {
    loadSessions();
    window.addEventListener("clx-auth-changed", loadSessions);
    let timer: ReturnType<typeof setTimeout> | undefined;
    if (typeof window !== "undefined") {
      const sp = new URLSearchParams(window.location.search);
      const paymentParam = sp.get("payment");
      const paymentIdParam = sp.get("paymentId") || undefined;
      if (sp.get("register") === "1") {
        timer = setTimeout(() => setCheckoutOpen(true), 0);
      } else if (paymentParam === "captured") {
        timer = setTimeout(
          () =>
            setPaymentBanner({
              kind: "success",
              text: "UPIPay confirmed! Your live class pass is now active.",
              paymentId: paymentIdParam,
            }),
          0
        );
      } else if (paymentParam === "pending") {
        timer = setTimeout(
          () =>
            setPaymentBanner({
              kind: "pending",
              text: "Your UPIPay transaction is still confirming. Refresh in a few seconds.",
            }),
          0
        );
      } else if (paymentParam === "failed") {
        timer = setTimeout(
          () =>
            setPaymentBanner({
              kind: "error",
              text: "Your UPIPay transaction did not complete. You can try again anytime.",
            }),
          0
        );
      }
    }
    return () => {
      window.removeEventListener("clx-auth-changed", loadSessions);
      if (timer) clearTimeout(timer);
    };
  }, [loadSessions]);

  useEffect(() => {
    if (!livePassExpiresAt) return;
    const updateCountdown = () => {
      const diffMs = new Date(livePassExpiresAt).getTime() - Date.now();
      if (diffMs <= 0) {
        setRemainingText("Expired — 24h reset triggered");
        setLivePassExpiresAt(null);
        loadSessions();
        return;
      }
      const hrs = Math.floor(diffMs / 3600000);
      const mins = Math.floor((diffMs % 3600000) / 60000);
      const secs = Math.floor((diffMs % 60000) / 1000);
      setRemainingText(
        `${String(hrs).padStart(2, "0")}h ${String(mins).padStart(2, "0")}m ${String(secs).padStart(2, "0")}s`
      );
    };
    const t = setTimeout(updateCountdown, 0);
    const id = setInterval(updateCountdown, 1000);
    return () => {
      clearTimeout(t);
      clearInterval(id);
    };
  }, [livePassExpiresAt, loadSessions]);

  async function handleJoin(sessionId: string) {
    setError(null);
    setErrorStatus(null);
    setJoinResult(null);
    const res = await fetchWithAuthRefresh("/api/live", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessionId }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data.error || "Unable to authorize live class join");
      setErrorStatus(res.status);
      return;
    }
    setJoinResult({
      sessionId,
      platform: data.platform,
      joinUrl: data.joinUrl,
      signature: data.zoom?.signature,
      meetingNumber: data.zoom?.meetingNumber,
    });
  }

  return (
    <div className="relative min-h-screen bg-[#F8FAFC] text-slate-900 dark:bg-[#05040A] dark:text-white">
      <CyberLynxCanvas dimmed />
      <CyberLynxNav onEnrolClick={() => setCheckoutOpen(true)} />

      <main className="relative z-10 mx-auto max-w-[1160px] px-6 pt-28 pb-20 sm:px-10">
        {!authReady ? (
          <div className="min-h-[40vh]" />
        ) : (
          <>
            {paymentBanner && (
              <div
                className={`mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
                  paymentBanner.kind === "success"
                    ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                    : paymentBanner.kind === "pending"
                    ? "border-amber-200 bg-amber-50 text-amber-800"
                    : "border-red-200 bg-red-50 text-red-700"
                }`}
              >
                <span>{paymentBanner.text}</span>
                {paymentBanner.paymentId && (
                  <a
                    href={`/api/payments/invoice/${encodeURIComponent(paymentBanner.paymentId)}`}
                    className="font-semibold text-[#7B5CFA] underline"
                  >
                    Download GST Invoice
                  </a>
                )}
              </div>
            )}
            <div className="mb-10 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div className="space-y-2">
            <p className="text-[11px] font-semibold tracking-[0.22em] text-[#D97706] uppercase dark:text-[#F2B84B]">
              LEARNKOT LIVE CLASS · ZOOM &amp; GOOGLE MEET
            </p>
            <h1
              style={{ fontFamily: "var(--font-syne), var(--font-inter), sans-serif" }}
              className="text-4xl leading-[1.08] font-bold tracking-[-0.03em] text-slate-900 sm:text-5xl lg:text-[54px]"
            >
              Live{" "}
              <span className="bg-gradient-to-r from-[#6D4AFF] via-[#4F46E5] to-[#0D9488] bg-clip-text text-transparent">
                Cybersecurity
              </span>{" "}
              Training
            </h1>
          </div>

          {livePassExpiresAt && (
            <div className="clx-glass rounded-xl border border-teal-300 px-4 py-3 text-xs dark:border-[#2EE6C5]/40">
              <div className="flex items-center gap-2 font-semibold text-[#0D9488] dark:text-[#2EE6C5]">
                <Clock className="h-4 w-4" />
                Live Pass Active
              </div>
              <p className="mt-1 font-mono text-slate-700 dark:text-white/80">
                Resets in: {remainingText}
              </p>
            </div>
          )}
        </div>

        {/* Main Showcase: White-Theme Banner + Registration Link */}
        <div className="mb-12">
          <div className="clx-glass mx-auto flex max-w-[720px] flex-col justify-between overflow-hidden rounded-2xl p-6">
            <div className="relative flex min-h-[340px] flex-col items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-white px-6 py-10 text-center">
              {/* Subtle light-slate circuit pattern */}
              <svg
                aria-hidden="true"
                viewBox="0 0 600 380"
                className="pointer-events-none absolute inset-0 h-full w-full opacity-45"
                fill="none"
              >
                <path d="M0 70H110L145 105H220" stroke="#CBD5E1" strokeWidth="1.5" />
                <path d="M600 85H480L445 120H370" stroke="#CBD5E1" strokeWidth="1.5" />
                <path d="M0 285H130L170 245H235" stroke="#CBD5E1" strokeWidth="1.5" />
                <path d="M600 295H465L425 255H365" stroke="#CBD5E1" strokeWidth="1.5" />
                <circle cx="220" cy="105" r="4" fill="#94A3B8" />
                <circle cx="370" cy="120" r="4" fill="#94A3B8" />
                <circle cx="235" cy="245" r="4" fill="#94A3B8" />
                <circle cx="365" cy="255" r="4" fill="#94A3B8" />
              </svg>

              <div className="relative z-10 flex flex-col items-center">
                {/* White-theme shield & padlock badge */}
                <div className="mb-5 flex h-20 w-20 items-center justify-center rounded-2xl border border-[#6D4AFF]/20 bg-[#6D4AFF]/[0.06] shadow-sm">
                  <svg width="46" height="46" viewBox="0 0 48 48" fill="none" aria-hidden="true">
                    <path
                      d="M24 4L40 10.5V22.5C40 32.5 33.2 40.6 24 44C14.8 40.6 8 32.5 8 22.5V10.5L24 4Z"
                      stroke="#6D4AFF"
                      strokeWidth="2.8"
                      strokeLinejoin="round"
                      fill="rgba(109, 74, 255, 0.08)"
                    />
                    <rect x="17" y="22" width="14" height="11" rx="2.5" stroke="#0D9488" strokeWidth="2.5" />
                    <path
                      d="M19.5 22V18.5C19.5 16.015 21.515 14 24 14C26.485 14 28.5 16.015 28.5 18.5V22"
                      stroke="#0D9488"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                    />
                    <circle cx="24" cy="27.5" r="1.6" fill="#0D9488" />
                  </svg>
                </div>

                <h2 className="text-3xl leading-tight font-bold tracking-tight text-slate-900 uppercase sm:text-4xl">
                  CYBER
                  <br />
                  SECURITY
                </h2>
                <p className="mt-2 text-sm font-bold tracking-[0.22em] text-[#0D9488] uppercase sm:text-base">
                  LIVE CLASS ONLINE
                </p>
                <div className="mt-4 space-y-0.5 text-xs font-semibold tracking-[0.18em] text-slate-600 uppercase">
                  <p>LEARN. DEFEND.</p>
                  <p>GET CERTIFIED.</p>
                </div>
              </div>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
              <p className="text-[11px] font-semibold tracking-[0.16em] text-[#D97706] uppercase">
                {livePassExpiresAt ? "24H LIVE ACCESS" : "REGISTRATION"}
              </p>
              {livePassExpiresAt ? (
                <div className="inline-flex items-center gap-2 rounded-full border border-teal-300 bg-teal-50 px-5 py-2 text-xs font-semibold text-[#0D9488]">
                  <ShieldCheck className="h-4 w-4" />
                  Free 24h Live Pass Active {remainingText ? `· ${remainingText}` : ""}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setCheckoutOpen(true)}
                  className="clx-pill-btn inline-flex items-center gap-2 px-6 py-2.5"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  Register Now · ₹29
                </button>
              )}
            </div>
          </div>
        </div>

        {error && (
          <div className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-700 dark:border-red-500/40 dark:bg-red-500/10 dark:text-red-200">
            {error}{" "}
            {errorStatus === 401 ? (
              <Link href="/login?next=/live" className="ml-2 font-semibold text-[#6D4AFF] underline dark:text-[#2EE6C5]">
                Login →
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => setCheckoutOpen(true)}
                className="ml-2 font-semibold text-[#6D4AFF] underline dark:text-[#2EE6C5]"
              >
                Buy Live Class Pass →
              </button>
            )}
          </div>
        )}

        {joinResult && (
          <div className="clx-glass mb-8 rounded-2xl border border-teal-300 p-6 dark:border-[#2EE6C5]/50">
            <div className="flex items-center gap-2 text-xs font-semibold tracking-wider text-[#0D9488] uppercase dark:text-[#2EE6C5]">
              <ShieldCheck className="h-4 w-4" />
              Server-Signed Live Session Authorized ({joinResult.platform})
            </div>
            {joinResult.signature && (
              <div className="mt-3 rounded-lg bg-slate-100 p-3 font-mono text-[11px] break-all text-slate-700 dark:bg-black/60 dark:text-white/75">
                Meeting #{joinResult.meetingNumber} · Server JWT Signature: {joinResult.signature.slice(0, 72)}...
              </div>
            )}
            <a
              href={toSafeExternalUrl(joinResult.joinUrl) ?? "#"}
              target="_blank"
              rel="noopener noreferrer"
              className="clx-pill-btn mt-4 inline-flex items-center gap-2 px-5 py-2.5"
            >
              Launch {joinResult.platform === "ZOOM" ? "Zoom Meeting" : "Google Meet"}
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        )}

        {/* Active Live Classes published from Admin Console */}
        {sessions.length > 0 && (
          <div className="space-y-4">
            <h2 className="text-xs font-semibold tracking-[0.18em] text-slate-500 uppercase dark:text-white/55">
              Scheduled Live Sessions
            </h2>
            <div className="grid gap-5 md:grid-cols-2">
              {sessions.map((s) => (
                <div key={s.id} className="clx-glass flex flex-col justify-between rounded-2xl p-6">
                  <div>
                    <div className="mb-3 flex items-center justify-between text-[11px] uppercase">
                      <span className="font-semibold text-[#0D9488] dark:text-[#2EE6C5]">
                        {s.platform === "ZOOM" ? "Zoom Live SDK" : "Google Meet"}
                      </span>
                      <span className="flex items-center gap-1 text-slate-500 dark:text-white/60">
                        <Calendar className="h-3.5 w-3.5" />
                        {new Date(s.startsAt).toLocaleDateString()} · {s.durationMin}m
                      </span>
                    </div>
                    <h3 className="text-xl font-medium text-slate-900 dark:text-white">{s.title}</h3>
                    <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-white/65">{s.description}</p>
                    <p className="mt-3 text-xs text-slate-500 dark:text-white/50">Host: {s.hostName}</p>
                  </div>

                  <div className="mt-6 flex items-center justify-between border-t border-slate-200 pt-4 dark:border-white/10">
                    {s.unlocked ? (
                      <button
                        type="button"
                        onClick={() => handleJoin(s.id)}
                        className="clx-pill-btn inline-flex items-center gap-2 px-5 py-2.5"
                      >
                        <Video className="h-3.5 w-3.5" />
                        {s.platform === "ZOOM" ? "Join Zoom" : "Join Google Meet"}
                      </button>
                    ) : (
                      <div className="flex w-full items-center justify-between gap-3">
                        <button
                          type="button"
                          disabled
                          className="inline-flex cursor-not-allowed items-center gap-1.5 rounded-full border border-slate-200 bg-slate-100 px-4 py-2 text-[11px] font-medium text-slate-500 uppercase dark:border-white/15 dark:bg-white/5 dark:text-white/45"
                        >
                          <Lock className="h-3.5 w-3.5" />
                          {s.platform === "ZOOM" ? "Join Zoom (Locked)" : "Join Meet (Locked)"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setCheckoutOpen(true)}
                          className="text-xs font-semibold text-[#6D4AFF] underline dark:text-[#2EE6C5]"
                        >
                          Unlock Pass · ₹29
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
          </>
        )}
      </main>

      <CheckoutModal
        open={checkoutOpen}
        onClose={() => {
          setCheckoutOpen(false);
          loadSessions();
        }}
        defaultCourseSlug="live-class"
        defaultPlanType="LIVE_24H"
      />
    </div>
  );
}
