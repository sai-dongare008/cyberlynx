"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Calendar, Clock, ExternalLink, Lock, ShieldCheck, UploadCloud, UserPlus, Video } from "lucide-react";
import { CyberLynxCanvas } from "@/components/three/CyberLynxCanvas";
import { CyberLynxNav } from "@/components/CyberLynxNav";
import { CheckoutModal } from "@/components/CheckoutModal";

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
  const [error, setError] = useState<string | null>(null);

  const loadSessions = () => {
    fetch("/api/live")
      .then((r) => r.json())
      .then((d) => {
        setSessions(d.sessions || []);
        setLivePassExpiresAt(d.livePassExpiresAt || null);
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadSessions();
  }, []);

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
  }, [livePassExpiresAt]);

  async function handleJoin(sessionId: string) {
    setError(null);
    setJoinResult(null);
    const res = await fetch("/api/live", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessionId }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Unable to authorize live class join");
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
        <div className="mb-10 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div className="space-y-2">
            <p className="text-[11px] font-semibold tracking-[0.22em] text-[#D97706] uppercase dark:text-[#F2B84B]">
              CYBERLYNX LIVE CLASS · ZOOM &amp; GOOGLE MEET
            </p>
            <h1 className="text-4xl font-light tracking-tight text-slate-900 sm:text-5xl dark:text-white">
              Live Cybersecurity Training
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

        {/* Main Showcase: Banner Image + Registration Link + Clean Scanner (₹29) */}
        <div className="mb-12 grid gap-8 lg:grid-cols-12">
          <div className="clx-glass flex flex-col justify-between overflow-hidden rounded-2xl p-6 lg:col-span-6">
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-[#06142e] dark:border-white/10">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/live-banner.jpg"
                alt="Cyber Security Online Live Training"
                className="mx-auto h-auto max-h-[380px] w-full object-contain"
              />
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4 dark:border-white/10">
              <div>
                <p className="text-xs font-semibold text-slate-900 dark:text-white">
                  Live Class Pass
                </p>
                <p className="text-xs text-slate-500 dark:text-white/60">
                  Register first, then complete the ₹29 QR payment below.
                </p>
              </div>
              <span className="rounded-full bg-[#6D4AFF]/10 px-4 py-1.5 font-mono text-base font-semibold text-[#6D4AFF] dark:bg-[#7B5CFA]/20 dark:text-[#2EE6C5]">
                ₹29
              </span>
            </div>
          </div>

          <div className="clx-glass flex flex-col items-center justify-between space-y-5 rounded-2xl p-6 text-center lg:col-span-6">
            {/* Registration Link ABOVE Scanner */}
            <div className="w-full rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-white/10 dark:bg-white/[0.03]">
              <p className="text-[11px] font-semibold tracking-[0.16em] text-[#D97706] uppercase dark:text-[#F2B84B]">
                STEP 1 · REGISTRATION LINK
              </p>
              <p className="mt-1 text-xs text-slate-600 dark:text-white/70">
                Create or verify your CyberLynx student account before uploading your payment screenshot.
              </p>
              <Link
                href="/login"
                className="clx-pill-btn mt-3 inline-flex items-center gap-2 px-6 py-2.5"
              >
                <UserPlus className="h-3.5 w-3.5" />
                Register / Login Link
              </Link>
            </div>

            {/* Clean QR Scanner ONLY (No name, amount, UPI ID, app name, or logo) */}
            <div className="space-y-3">
              <div className="flex items-center justify-center gap-2 text-xs font-semibold tracking-wider text-slate-900 uppercase dark:text-white">
                <span>Live Class Fee:</span>
                <span className="font-mono text-base font-bold text-[#0D9488] dark:text-[#2EE6C5]">
                  ₹29
                </span>
              </div>

              <div className="mx-auto inline-block overflow-hidden rounded-2xl border border-slate-200 bg-white p-3 shadow-sm dark:border-white/15">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/images/upi-qr.png"
                  alt="QR Scanner"
                  className="h-auto w-[210px] object-contain sm:w-[230px]"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => setCheckoutOpen(true)}
              className="clx-pill-btn inline-flex w-full items-center justify-center gap-2 px-6 py-3"
            >
              <UploadCloud className="h-4 w-4" />
              Upload ₹29 Payment Screenshot
            </button>
          </div>
        </div>

        {error && (
          <div className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-700 dark:border-red-500/40 dark:bg-red-500/10 dark:text-red-200">
            {error}{" "}
            <Link href="/login" className="ml-2 font-semibold text-[#6D4AFF] underline dark:text-[#2EE6C5]">
              Sign in / Register →
            </Link>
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
              href={joinResult.joinUrl}
              target="_blank"
              rel="noreferrer"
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
