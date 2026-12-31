"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Award,
  BookOpen,
  Calendar,
  CreditCard,
  Download,
  ExternalLink,
  FileText,
  Lock,
  Play,
  ShieldCheck,
  Video,
} from "lucide-react";
import { CyberLynxCanvas } from "@/components/three/CyberLynxCanvas";
import { CyberLynxNav } from "@/components/CyberLynxNav";
import { CheckoutModal } from "@/components/CheckoutModal";
import { fetchWithAuthRefresh } from "@/lib/client-auth";
import { toSafeExternalUrl } from "@/lib/safe-url";

interface StudentDashboardData {
  user: {
    id: string;
    name: string;
    email: string;
    role: string;
    emailVerified: boolean;
  };
  enrollments: Array<{
    id: string;
    courseSlug: string;
    courseTitle: string;
    batchName: string;
    status: string;
    planType: string;
    progressPct: number;
    enrolledAt: string;
    expiresAt: string | null;
  }>;
  upcomingSessions: Array<{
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
  }>;
  payments: Array<{
    id: string;
    courseSlug: string;
    amountInr: number;
    currency: string;
    invoiceNumber: string | null;
    status: string;
    createdAt: string;
  }>;
  certificates: Array<{
    id: string;
    courseTitle: string;
    code: string;
    issuedAt: string;
  }>;
}

export default function StudentPortalPage() {
  const [data, setData] = useState<StudentDashboardData | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [joinInfo, setJoinInfo] = useState<{
    sessionId: string;
    platform: string;
    joinUrl: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadPortal = useCallback(() => {
    fetchWithAuthRefresh("/api/dashboard")
      .then(async (res) => {
        if (res.status === 401) {
          setData(null);
          return;
        }
        if (res.ok) {
          setData(await res.json());
        }
      })
      .catch(() => {})
      .finally(() => setLoaded(true));
  }, []);

  useEffect(() => {
    loadPortal();
    const onAuthChange = () => loadPortal();
    window.addEventListener("clx-auth-changed", onAuthChange);
    return () => window.removeEventListener("clx-auth-changed", onAuthChange);
  }, [loadPortal]);

  async function handleJoinSession(sessionId: string) {
    setError(null);
    setJoinInfo(null);
    const res = await fetchWithAuthRefresh("/api/live", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessionId }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(json.error || "Could not launch live session");
      return;
    }
    setJoinInfo({
      sessionId,
      platform: json.platform,
      joinUrl: json.joinUrl,
    });
  }

  return (
    <div className="relative min-h-screen bg-[#F8FAFC] text-slate-900">
      <CyberLynxCanvas dimmed />
      <CyberLynxNav onEnrolClick={() => setCheckoutOpen(true)} />

      <main className="relative z-10 mx-auto max-w-[1240px] px-6 pt-28 pb-20 sm:px-10">
        {!loaded ? (
          <div className="min-h-[40vh]" />
        ) : !data ? (
          <div className="clx-glass mx-auto max-w-md rounded-2xl p-8 text-center">
            <Lock className="mx-auto mb-3 h-10 w-10 text-[#6D4AFF]" />
            <p className="text-[11px] font-semibold tracking-[0.2em] text-[#D97706] uppercase">
              LEARNKOT STUDENT PORTAL
            </p>
            <h1 className="mt-1 text-2xl font-light text-slate-900">Sign in required</h1>
            <p className="mt-2 text-xs text-slate-600">
              Sign in with your student account to view enrollments, live classes, study material, and certificates.
            </p>
            <Link
              href="/login?next=/student"
              className="clx-pill-btn mt-5 inline-flex items-center gap-2 px-6 py-2.5"
            >
              Sign In to Student Portal
            </Link>
          </div>
        ) : (
          <div className="space-y-8">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-[11px] font-semibold tracking-[0.22em] text-[#D97706] uppercase">
                  LEARNKOT · STUDENT PORTAL
                </p>
                <h1
                  style={{ fontFamily: "var(--font-syne), var(--font-inter), sans-serif" }}
                  className="mt-1 text-3xl font-bold tracking-tight text-slate-900 sm:text-5xl"
                >
                  Welcome, <span className="text-[#6D4AFF]">{data.user.name}</span>
                </h1>
              </div>
              <div className="flex flex-wrap gap-2.5">
                <Link
                  href="/courses"
                  className="rounded-full border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:border-[#6D4AFF] hover:text-[#6D4AFF]"
                >
                  Browse Courses
                </Link>
                <Link
                  href="/material"
                  className="rounded-full border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:border-[#6D4AFF] hover:text-[#6D4AFF]"
                >
                  Study Material
                </Link>
                <button
                  type="button"
                  onClick={() => setCheckoutOpen(true)}
                  className="clx-pill-btn px-5 py-2"
                >
                  Buy Pass
                </button>
              </div>
            </div>

            {/* Summary Metrics */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="clx-glass rounded-2xl p-5">
                <BookOpen className="h-5 w-5 text-[#6D4AFF]" />
                <p className="mt-3 text-3xl font-light text-slate-900">
                  {data.enrollments.filter((e) => e.status === "ACTIVE").length}
                </p>
                <p className="text-xs text-slate-500">Active Enrollments &amp; Passes</p>
              </div>
              <div className="clx-glass rounded-2xl p-5">
                <Video className="h-5 w-5 text-[#0D9488]" />
                <p className="mt-3 text-3xl font-light text-slate-900">
                  {data.upcomingSessions.length}
                </p>
                <p className="text-xs text-slate-500">Live Classes</p>
              </div>
              <div className="clx-glass rounded-2xl p-5">
                <Award className="h-5 w-5 text-[#D97706]" />
                <p className="mt-3 text-3xl font-light text-slate-900">
                  {data.certificates.length}
                </p>
                <p className="text-xs text-slate-500">Verified Certificates</p>
              </div>
              <div className="clx-glass rounded-2xl p-5">
                <CreditCard className="h-5 w-5 text-[#6D4AFF]" />
                <p className="mt-3 text-3xl font-light text-slate-900">
                  {data.payments.filter((p) => p.status === "CAPTURED").length}
                </p>
                <p className="text-xs text-slate-500">Completed Payments</p>
              </div>
            </div>

            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-700">
                {error}
              </div>
            )}

            {joinInfo && (
              <div className="clx-glass rounded-2xl border border-teal-300 p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#0D9488] uppercase">
                    <ShieldCheck className="h-4 w-4" />
                    Authorized {joinInfo.platform} Classroom Ready
                  </div>
                  <a
                    href={toSafeExternalUrl(joinInfo.joinUrl) ?? "#"}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="clx-pill-btn inline-flex items-center gap-1.5 px-5 py-2"
                  >
                    Launch Class <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              </div>
            )}

            {/* Enrollments + Live Classes */}
            <div className="grid gap-6 lg:grid-cols-2">
              <div className="clx-glass space-y-4 rounded-2xl p-6">
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-semibold tracking-[0.18em] text-[#6D4AFF] uppercase">
                    My Enrollments &amp; Passes
                  </h2>
                  <Link href="/material" className="text-xs font-semibold text-[#0D9488] underline">
                    Open Material →
                  </Link>
                </div>

                {data.enrollments.length === 0 ? (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-5 text-xs text-slate-600">
                    No active enrollments yet. Purchase a Live Class Pass or Course to unlock classes and material.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {data.enrollments.map((enr) => (
                      <div
                        key={enr.id}
                        className="rounded-xl border border-slate-200 bg-white p-4 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900">{enr.courseTitle}</span>
                          <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-[10px] font-semibold text-[#0D9488] uppercase">
                            {enr.status}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] text-slate-500">
                          {enr.batchName}
                          {enr.expiresAt
                            ? ` · Valid until ${new Date(enr.expiresAt).toLocaleString()}`
                            : ""}
                        </p>
                        <div className="mt-3 flex items-center justify-between gap-3">
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                            <div
                              className="h-full bg-[#6D4AFF]"
                              style={{ width: `${enr.progressPct}%` }}
                            />
                          </div>
                          <Link
                            href={`/learn/${enr.courseSlug}`}
                            className="inline-flex items-center gap-1 font-semibold text-[#6D4AFF] hover:underline"
                          >
                            <Play className="h-3 w-3" />
                            Resume ({enr.progressPct}%)
                          </Link>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="clx-glass space-y-4 rounded-2xl p-6">
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-semibold tracking-[0.18em] text-[#D97706] uppercase">
                    Live Classes
                  </h2>
                  <Link href="/live" className="text-xs font-semibold text-[#6D4AFF] underline">
                    View All →
                  </Link>
                </div>

                {data.upcomingSessions.length === 0 ? (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-5 text-xs text-slate-600">
                    No live sessions scheduled right now.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {data.upcomingSessions.map((s) => (
                      <div
                        key={s.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 text-xs"
                      >
                        <div>
                          <p className="text-[10px] font-semibold text-[#0D9488] uppercase">
                            <Calendar className="mr-1 inline h-3 w-3" />
                            {s.platform.replace("_", " ")} · {new Date(s.startsAt).toLocaleString()}
                          </p>
                          <p className="mt-0.5 font-semibold text-slate-900">{s.title}</p>
                        </div>
                        {s.unlocked ? (
                          <button
                            type="button"
                            onClick={() => handleJoinSession(s.id)}
                            className="clx-pill-btn px-4 py-1.5"
                          >
                            Join Now
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setCheckoutOpen(true)}
                            className="rounded-full border border-[#6D4AFF]/40 px-3.5 py-1.5 font-semibold text-[#6D4AFF] hover:bg-[#6D4AFF]/10"
                          >
                            Unlock
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Certificates + Invoices */}
            <div className="grid gap-6 lg:grid-cols-2">
              <div className="clx-glass space-y-3 rounded-2xl p-6">
                <h2 className="text-xs font-semibold tracking-[0.18em] text-[#0D9488] uppercase">
                  Certificates
                </h2>
                {data.certificates.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    Complete a course quiz to earn your verified certificate.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {data.certificates.map((cert) => (
                      <div
                        key={cert.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3.5 text-xs"
                      >
                        <div>
                          <p className="font-semibold text-slate-900">{cert.courseTitle}</p>
                          <p className="font-mono text-[11px] text-[#D97706]">{cert.code}</p>
                        </div>
                        <div className="flex gap-3">
                          <Link
                            href={`/verify/${encodeURIComponent(cert.code)}`}
                            className="font-semibold text-[#0D9488] underline"
                          >
                            Verify
                          </Link>
                          <a
                            href={`/api/certificates/${encodeURIComponent(cert.code)}?format=pdf`}
                            className="inline-flex items-center gap-1 font-semibold text-[#6D4AFF] underline"
                          >
                            <Download className="h-3 w-3" />
                            PDF
                          </a>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="clx-glass space-y-3 rounded-2xl p-6">
                <h2 className="text-xs font-semibold tracking-[0.18em] text-[#D97706] uppercase">
                  Payment History &amp; GST Invoices
                </h2>
                {data.payments.length === 0 ? (
                  <p className="text-xs text-slate-500">No payments recorded yet.</p>
                ) : (
                  <div className="space-y-2.5">
                    {data.payments.map((p) => (
                      <div
                        key={p.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3.5 text-xs"
                      >
                        <div>
                          <p className="font-semibold text-slate-900">
                            ₹{(p.amountInr / 100).toLocaleString("en-IN")} · {p.status}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {p.invoiceNumber || p.courseSlug} ·{" "}
                            {new Date(p.createdAt).toLocaleDateString()}
                          </p>
                        </div>
                        {p.status === "CAPTURED" && (
                          <a
                            href={`/api/payments/invoice/${encodeURIComponent(p.id)}`}
                            className="inline-flex items-center gap-1 font-semibold text-[#6D4AFF] underline"
                          >
                            <FileText className="h-3.5 w-3.5" />
                            Invoice PDF
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </main>

      <CheckoutModal
        open={checkoutOpen}
        onClose={() => {
          setCheckoutOpen(false);
          loadPortal();
        }}
        defaultCourseSlug="live-class"
        defaultPlanType="LIVE_24H"
      />
    </div>
  );
}
