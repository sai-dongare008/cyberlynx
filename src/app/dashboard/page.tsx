"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity,
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  Download,
  FileText,
  LayoutDashboard,
  Lock,
  LogOut,
  Play,
  Receipt,
  RefreshCcw,
  ShieldCheck,
  TrendingUp,
  Video,
} from "lucide-react";
import { CyberLynxCanvas } from "@/components/three/CyberLynxCanvas";
import { CyberLynxNav } from "@/components/CyberLynxNav";

type DashSection = "overview" | "courses" | "live" | "certificates" | "billing";

interface DashboardPayload {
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
    courseLevel: string;
    instructorName: string;
    scheduleText: string;
    batchName: string;
    status: string;
    planType: string;
    progressPct: number;
    expiresAt?: string | null;
  }>;
  upcomingSessions: Array<{
    id: string;
    courseTitle: string;
    title: string;
    startsAt: string;
    durationMin?: number;
    platform: string;
    hostName: string;
    unlocked: boolean;
  }>;
  payments: Array<{
    id: string;
    courseSlug: string;
    gateway: string;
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
  quizAttempts?: Array<{
    id: string;
    courseSlug: string;
    score: number;
    passed: boolean;
    attemptedAt: string;
  }>;
}

export default function DashboardPage() {
  const router = useRouter();
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [section, setSection] = useState<DashSection>("overview");
  const [refundMsg, setRefundMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/dashboard")
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!active) return;
        setData(json);
        setLoading(false);
      })
      .catch(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function requestRefund(paymentId: string) {
    const csrfRes = await fetch("/api/auth/csrf");
    const csrfJson = csrfRes.ok ? await csrfRes.json() : {};
    const res = await fetch("/api/payments/refund", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(csrfJson?.csrfToken ? { "x-clx-csrf": csrfJson.csrfToken } : {}),
      },
      body: JSON.stringify({
        paymentId,
        reason: "Student requested cohort refund review from dashboard.",
      }),
    });
    const json = await res.json();
    setRefundMsg(
      res.ok
        ? `Refund request ${json.refund.id} submitted to admin queue.`
        : json.error || "Refund request failed"
    );
  }

  async function handleSignOut() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
  }

  const activeCount =
    data?.enrollments.filter((e) => e.status === "ACTIVE").length ?? 0;
  const avgProgress =
    data && data.enrollments.length > 0
      ? Math.round(
          data.enrollments.reduce((acc, e) => acc + e.progressPct, 0) /
            data.enrollments.length
        )
      : 0;
  const unlockedLiveCount =
    data?.upcomingSessions.filter((s) => s.unlocked).length ?? 0;
  const initials =
    data?.user.name
      .split(" ")
      .map((part) => part[0])
      .join("")
      .slice(0, 2)
      .toUpperCase() || "CL";

  const navItems: Array<{ id: DashSection; label: string; icon: React.ReactNode }> = [
    { id: "overview", label: "Overview", icon: <LayoutDashboard className="h-4 w-4" /> },
    { id: "courses", label: "Material & Labs", icon: <BookOpen className="h-4 w-4" /> },
    { id: "live", label: "Live Classes", icon: <Video className="h-4 w-4" /> },
    { id: "certificates", label: "Certificates", icon: <Award className="h-4 w-4" /> },
    { id: "billing", label: "Billing & GST", icon: <Receipt className="h-4 w-4" /> },
  ];

  return (
    <div className="relative min-h-screen bg-[#F8FAFC] text-slate-900 dark:bg-[#05040A] dark:text-white">
      <CyberLynxCanvas dimmed />
      <CyberLynxNav />

      <main
        id="main-content"
        className="relative z-10 mx-auto max-w-[1320px] px-5 pt-24 pb-20 sm:px-8"
      >
        {loading ? (
          <div className="clx-glass rounded-2xl p-12 text-center text-sm text-slate-600 dark:text-white/70">
            Loading your CyberLynx command center...
          </div>
        ) : !data ? (
          <div className="mx-auto max-w-4xl space-y-6">
            <div className="clx-glass rounded-3xl p-8 sm:p-12">
              <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
                <div className="max-w-xl space-y-3">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[#6D4AFF]/20 bg-[#6D4AFF]/10 px-3 py-1 text-[10px] font-semibold tracking-[0.18em] text-[#6D4AFF] uppercase dark:border-[#2EE6C5]/30 dark:bg-[#2EE6C5]/10 dark:text-[#2EE6C5]">
                    <Lock className="h-3 w-3" />
                    EXECUTIVE TRAINING WORKSPACE
                  </span>
                  <h1 className="text-3xl font-light tracking-tight text-slate-900 sm:text-4xl dark:text-white">
                    Sign in to access your CyberLynx Dashboard
                  </h1>
                  <p className="text-sm leading-relaxed text-slate-600 dark:text-white/65">
                    Track recorded lecture progress, join live Zoom &amp; Google Meet attack labs, download GST invoices, and verify QR-signed cybersecurity credentials.
                  </p>
                </div>
                <div className="flex shrink-0 flex-col gap-3 sm:flex-row md:flex-col">
                  <Link href="/login" className="clx-pill-btn px-7 py-3 text-center">
                    Sign In / Register
                  </Link>
                  <Link
                    href="/live"
                    className="rounded-full border border-slate-300 bg-white px-6 py-2.5 text-center text-xs font-semibold tracking-wider text-slate-700 uppercase transition hover:bg-slate-50 dark:border-white/15 dark:bg-white/5 dark:text-white/80 dark:hover:bg-white/10"
                  >
                    View Live Schedule
                  </Link>
                </div>
              </div>

              <div className="mt-8 grid gap-4 border-t border-slate-200 pt-8 sm:grid-cols-3 dark:border-white/10">
                <div className="rounded-2xl border border-slate-200 bg-white/80 p-4 dark:border-white/10 dark:bg-black/30">
                  <Video className="h-5 w-5 text-[#6D4AFF] dark:text-[#2EE6C5]" />
                  <p className="mt-2.5 text-sm font-medium text-slate-900 dark:text-white">
                    Live Class Calendar
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-white/55">
                    One-click authenticated Zoom &amp; Google Meet sessions.
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white/80 p-4 dark:border-white/10 dark:bg-black/30">
                  <FileText className="h-5 w-5 text-[#D97706] dark:text-[#F2B84B]" />
                  <p className="mt-2.5 text-sm font-medium text-slate-900 dark:text-white">
                    Study Material &amp; Labs
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-white/55">
                    Chaptered HD streams, cheat sheets &amp; lab guides.
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white/80 p-4 dark:border-white/10 dark:bg-black/30">
                  <Award className="h-5 w-5 text-[#0D9488] dark:text-[#2EE6C5]" />
                  <p className="mt-2.5 text-sm font-medium text-slate-900 dark:text-white">
                    QR-Verified Certificates
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-white/55">
                    Auto-graded assessments with downloadable signed PDFs.
                  </p>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="grid gap-6 lg:grid-cols-12">
            {/* Left Executive Sidebar */}
            <aside className="lg:col-span-3">
              <div className="clx-glass sticky top-24 space-y-6 rounded-2xl p-5">
                <div className="flex items-center gap-3.5 border-b border-slate-200 pb-5 dark:border-white/10">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#6D4AFF] to-[#0D9488] text-sm font-semibold text-white shadow-sm">
                    {initials}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                      {data.user.name}
                    </p>
                    <p className="truncate font-mono text-[11px] text-slate-500 dark:text-white/55">
                      {data.user.email}
                    </p>
                    <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-[#2EE6C5]/15 dark:text-[#2EE6C5]">
                      <CheckCircle2 className="h-3 w-3" />
                      {data.user.role} · Verified
                    </span>
                  </div>
                </div>

                <nav aria-label="Dashboard Navigation" className="space-y-1">
                  {navItems.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSection(item.id)}
                      className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-xs font-medium transition ${
                        section === item.id
                          ? "bg-[#6D4AFF] text-white shadow-sm"
                          : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-white/70 dark:hover:bg-white/10 dark:hover:text-white"
                      }`}
                    >
                      {item.icon}
                      {item.label}
                    </button>
                  ))}
                </nav>

                <div className="space-y-2 border-t border-slate-200 pt-4 dark:border-white/10">
                  <Link
                    href="/live"
                    className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:border-white/10 dark:bg-white/5 dark:text-white/80 dark:hover:bg-white/10"
                  >
                    <span>Live Classroom</span>
                    <Video className="h-3.5 w-3.5 text-[#6D4AFF] dark:text-[#2EE6C5]" />
                  </Link>
                  <Link
                    href="/material"
                    className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:border-white/10 dark:bg-white/5 dark:text-white/80 dark:hover:bg-white/10"
                  >
                    <span>Study Material</span>
                    <Play className="h-3.5 w-3.5 text-[#0D9488] dark:text-[#2EE6C5]" />
                  </Link>
                  {data.user.role === "ADMIN" && (
                    <Link
                      href="/admin"
                      className="flex w-full items-center justify-between rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-800 transition hover:bg-amber-100 dark:border-[#F2B84B]/40 dark:bg-[#F2B84B]/10 dark:text-[#F2B84B]"
                    >
                      <span>Admin Command</span>
                      <ShieldCheck className="h-3.5 w-3.5" />
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="flex w-full items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-medium text-rose-600 transition hover:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-500/10"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Sign Out
                  </button>
                </div>
              </div>
            </aside>

            {/* Right Main Dashboard Workspace */}
            <div className="space-y-6 lg:col-span-9">
              {/* Top Executive Banner */}
              <div className="clx-glass flex flex-col justify-between gap-4 rounded-2xl p-6 sm:flex-row sm:items-center">
                <div>
                  <p className="text-[11px] font-semibold tracking-[0.2em] text-[#D97706] uppercase dark:text-[#F2B84B]">
                    CYBERLYNX COMMAND CENTER
                  </p>
                  <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
                    Welcome back, <span className="text-[#6D4AFF] dark:text-[#2EE6C5]">{data.user.name}</span>
                  </h1>
                </div>
                <div className="flex flex-wrap gap-2.5">
                  <Link href="/live" className="clx-pill-btn inline-flex items-center gap-1.5 px-5 py-2.5">
                    <Video className="h-3.5 w-3.5" />
                    Join Live Class
                  </Link>
                  <Link
                    href="/material"
                    className="rounded-full border border-slate-300 bg-white px-5 py-2.5 text-[11px] font-semibold tracking-wider text-slate-700 uppercase transition hover:bg-slate-50 dark:border-white/15 dark:bg-white/5 dark:text-white/85 dark:hover:bg-white/10"
                  >
                    Study Material
                  </Link>
                </div>
              </div>

              {refundMsg && (
                <div className="rounded-xl border border-teal-200 bg-teal-50 p-3.5 text-xs font-medium text-teal-800 dark:border-[#2EE6C5]/40 dark:bg-[#2EE6C5]/10 dark:text-[#2EE6C5]">
                  {refundMsg}
                </div>
              )}

              {/* 4 KPI Summary Cards */}
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <div className="clx-glass rounded-2xl p-5">
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-white/55">
                    <span>Live Passes</span>
                    <BookOpen className="h-4 w-4 text-[#6D4AFF]" />
                  </div>
                  <p className="mt-2 font-mono text-3xl font-semibold text-slate-900 dark:text-white">
                    {activeCount}
                  </p>
                  <p className="mt-1 text-[11px] text-emerald-600 dark:text-[#2EE6C5]">
                    {data.enrollments.length} active or past passes
                  </p>
                </div>

                <div className="clx-glass rounded-2xl p-5">
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-white/55">
                    <span>Completion Rate</span>
                    <TrendingUp className="h-4 w-4 text-[#0D9488] dark:text-[#2EE6C5]" />
                  </div>
                  <p className="mt-2 font-mono text-3xl font-semibold text-slate-900 dark:text-white">
                    {avgProgress}%
                  </p>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#6D4AFF] to-[#0D9488]"
                      style={{ width: `${avgProgress}%` }}
                    />
                  </div>
                </div>

                <div className="clx-glass rounded-2xl p-5">
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-white/55">
                    <span>Live Sessions</span>
                    <Calendar className="h-4 w-4 text-[#D97706] dark:text-[#F2B84B]" />
                  </div>
                  <p className="mt-2 font-mono text-3xl font-semibold text-slate-900 dark:text-white">
                    {unlockedLiveCount}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500 dark:text-white/55">
                    Unlocked Zoom / Meet rooms
                  </p>
                </div>

                <div className="clx-glass rounded-2xl p-5">
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-white/55">
                    <span>Credentials</span>
                    <Award className="h-4 w-4 text-[#6D4AFF] dark:text-[#F2B84B]" />
                  </div>
                  <p className="mt-2 font-mono text-3xl font-semibold text-slate-900 dark:text-white">
                    {data.certificates.length}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500 dark:text-white/55">
                    {data.quizAttempts?.length ?? 0} quiz attempts logged
                  </p>
                </div>
              </div>

              {/* Active Live Class Passes & Progress */}
              {(section === "overview" || section === "courses") && (
                <section className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-xs font-semibold tracking-[0.16em] text-slate-700 uppercase dark:text-white/75">
                      <Activity className="h-4 w-4 text-[#6D4AFF]" />
                      Live Class Access &amp; Study Progress
                    </div>
                  </div>
                  {data.enrollments.length === 0 ? (
                    <div className="clx-glass rounded-2xl p-6 text-sm text-slate-600 dark:text-white/65">
                      No active live class passes yet. Visit{" "}
                      <Link href="/live" className="font-semibold text-[#6D4AFF] underline dark:text-[#2EE6C5]">
                        Live Classes →
                      </Link>{" "}
                      or{" "}
                      <Link href="/material" className="font-semibold text-[#6D4AFF] underline dark:text-[#2EE6C5]">
                        Preview Material →
                      </Link>
                    </div>
                  ) : (
                    <div className="grid gap-5 md:grid-cols-2">
                      {data.enrollments.map((enr) => (
                        <div key={enr.id} className="clx-glass rounded-2xl p-6">
                          <div className="flex items-center justify-between text-[11px] uppercase">
                            <span className="font-semibold text-[#D97706] dark:text-[#F2B84B]">
                              LIVE CLASS ACCESS
                            </span>
                            <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 font-semibold text-emerald-700 dark:bg-[#2EE6C5]/15 dark:text-[#2EE6C5]">
                              {enr.status}
                            </span>
                          </div>
                          <h2 className="mt-2 text-xl font-semibold text-slate-900 dark:text-white">
                            {enr.courseTitle}
                          </h2>
                          <p className="mt-1 text-xs text-slate-500 dark:text-white/55">
                            {enr.instructorName} · {enr.scheduleText}
                          </p>
                          <div className="mt-4">
                            <div className="mb-1.5 flex justify-between text-xs text-slate-600 dark:text-white/65">
                              <span>Session Progress</span>
                              <span className="font-mono font-semibold">{enr.progressPct}%</span>
                            </div>
                            <div className="h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
                              <div
                                className="h-full rounded-full bg-gradient-to-r from-[#6D4AFF] to-[#0D9488]"
                                style={{ width: `${enr.progressPct}%` }}
                              />
                            </div>
                          </div>
                          <div className="mt-5 flex gap-3">
                            <Link
                              href="/material"
                              className="clx-pill-btn inline-flex items-center gap-1.5 px-4 py-2"
                            >
                              <Play className="h-3.5 w-3.5" />
                              Open Study Material
                            </Link>
                            <Link
                              href="/live"
                              className="rounded-full border border-slate-300 bg-white px-4 py-2 text-[11px] font-semibold text-slate-700 uppercase hover:bg-slate-50 dark:border-white/15 dark:bg-transparent dark:text-white"
                            >
                              Join Live
                            </Link>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              )}

              {/* Live Classes + Certificates */}
              {(section === "overview" || section === "live" || section === "certificates") && (
                <div className="grid gap-6 lg:grid-cols-2">
                  {(section === "overview" || section === "live") && (
                    <section className="space-y-4">
                      <div className="flex items-center gap-2 text-xs font-semibold tracking-[0.16em] text-slate-700 uppercase dark:text-white/75">
                        <Calendar className="h-4 w-4 text-[#0D9488] dark:text-[#2EE6C5]" />
                        Upcoming Live Classes
                      </div>
                      <div className="space-y-3">
                        {data.upcomingSessions.slice(0, 4).map((s) => (
                          <div
                            key={s.id}
                            className="clx-glass flex items-center justify-between gap-4 rounded-xl p-4"
                          >
                            <div>
                              <p className="text-[10px] font-semibold tracking-wider text-[#D97706] uppercase dark:text-[#F2B84B]">
                                {s.platform.replace("_", " ")} · {s.courseTitle}
                              </p>
                              <p className="mt-0.5 text-sm font-medium text-slate-900 dark:text-white">
                                {s.title}
                              </p>
                              <p className="mt-0.5 text-xs text-slate-500 dark:text-white/55">
                                {new Date(s.startsAt).toLocaleString()} · {s.hostName}
                              </p>
                            </div>
                            <Link
                              href="/live"
                              className={`shrink-0 rounded-full px-3.5 py-1.5 text-[11px] font-semibold uppercase ${
                                s.unlocked
                                  ? "bg-[#6D4AFF] text-white shadow-sm"
                                  : "border border-slate-200 bg-slate-100 text-slate-500 dark:border-white/15 dark:bg-transparent dark:text-white/50"
                              }`}
                            >
                              {s.unlocked ? "Join" : "Locked"}
                            </Link>
                          </div>
                        ))}
                      </div>
                    </section>
                  )}

                  {(section === "overview" || section === "certificates") && (
                    <section className="space-y-4">
                      <div className="flex items-center gap-2 text-xs font-semibold tracking-[0.16em] text-slate-700 uppercase dark:text-white/75">
                        <Award className="h-4 w-4 text-[#D97706] dark:text-[#F2B84B]" />
                        QR-Verified Certificates
                      </div>
                      <div className="space-y-3">
                        {data.certificates.length === 0 ? (
                          <div className="clx-glass rounded-xl p-5 text-xs text-slate-600 dark:text-white/60">
                            Complete a live class assessment (70%+) to unlock your signed PDF certificate.
                          </div>
                        ) : (
                          data.certificates.map((cert) => (
                            <div
                              key={cert.id}
                              className="clx-glass flex items-center justify-between gap-4 rounded-xl p-4"
                            >
                              <div>
                                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0D9488] dark:text-[#2EE6C5]">
                                  <ShieldCheck className="h-4 w-4" />
                                  {cert.code}
                                </div>
                                <p className="mt-1 text-sm font-medium text-slate-900 dark:text-white">
                                  {cert.courseTitle}
                                </p>
                              </div>
                              <div className="flex gap-2">
                                <Link
                                  href={`/verify/${cert.code}`}
                                  className="rounded-full border border-slate-300 bg-white px-3 py-1.5 text-[11px] font-medium text-slate-700 uppercase hover:bg-slate-50 dark:border-white/15 dark:bg-transparent dark:text-white dark:hover:bg-white/10"
                                >
                                  Verify
                                </Link>
                                <a
                                  href={`/api/certificates/${cert.code}?format=pdf`}
                                  className="clx-pill-btn inline-flex items-center gap-1 px-3.5 py-1.5"
                                >
                                  <Download className="h-3 w-3" />
                                  PDF
                                </a>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </section>
                  )}
                </div>
              )}

              {/* Payment History & GST Invoices */}
              {(section === "overview" || section === "billing") && (
                <section className="space-y-4">
                  <div className="flex items-center gap-2 text-xs font-semibold tracking-[0.16em] text-slate-700 uppercase dark:text-white/75">
                    <Receipt className="h-4 w-4 text-[#6D4AFF]" />
                    Payment History &amp; GST Invoices
                  </div>
                  <div className="clx-glass overflow-x-auto rounded-2xl">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-slate-200 bg-slate-50/80 text-[10px] tracking-wider text-slate-500 uppercase dark:border-white/10 dark:bg-white/[0.02] dark:text-white/55">
                        <tr>
                          <th className="px-5 py-3.5">Invoice</th>
                          <th className="px-5 py-3.5">Track</th>
                          <th className="px-5 py-3.5">Gateway</th>
                          <th className="px-5 py-3.5">Amount</th>
                          <th className="px-5 py-3.5">Status</th>
                          <th className="px-5 py-3.5">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-white/10">
                        {data.payments.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="px-5 py-6 text-center text-slate-500 dark:text-white/55">
                              No payment transactions recorded yet.
                            </td>
                          </tr>
                        ) : (
                          data.payments.map((p) => (
                            <tr key={p.id}>
                              <td className="px-5 py-3.5 font-mono font-medium text-[#D97706] dark:text-[#F2B84B]">
                                {p.invoiceNumber || "—"}
                              </td>
                              <td className="px-5 py-3.5 text-slate-900 dark:text-white">
                                {p.courseSlug}
                              </td>
                              <td className="px-5 py-3.5 text-slate-600 dark:text-white/70">
                                {p.gateway}
                              </td>
                              <td className="px-5 py-3.5 font-mono text-slate-900 dark:text-white">
                                ₹{(p.amountInr / 100).toLocaleString("en-IN")}
                              </td>
                              <td className="px-5 py-3.5">
                                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-semibold text-slate-700 dark:bg-white/10 dark:text-white">
                                  {p.status}
                                </span>
                              </td>
                              <td className="px-5 py-3.5">
                                {p.status === "CAPTURED" && (
                                  <div className="flex items-center gap-3">
                                    <a
                                      href={`/api/payments/invoice/${p.id}`}
                                      className="inline-flex items-center gap-1 font-medium text-[#0D9488] hover:underline dark:text-[#2EE6C5]"
                                    >
                                      <Download className="h-3.5 w-3.5" />
                                      GST PDF
                                    </a>
                                    <button
                                      type="button"
                                      onClick={() => requestRefund(p.id)}
                                      className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-900 dark:text-white/55 dark:hover:text-white"
                                    >
                                      <RefreshCcw className="h-3 w-3" />
                                      Refund
                                    </button>
                                  </div>
                                )}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
