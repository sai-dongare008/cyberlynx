"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Award,
  BookOpen,
  Calendar,
  Download,
  Lock,
  Play,
  Receipt,
  RefreshCcw,
  ShieldCheck,
} from "lucide-react";
import { CyberLynxCanvas } from "@/components/three/CyberLynxCanvas";
import { CyberLynxNav } from "@/components/CyberLynxNav";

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
    batchName: string;
    status: string;
    planType: string;
    progressPct: number;
  }>;
  upcomingSessions: Array<{
    id: string;
    courseTitle: string;
    title: string;
    startsAt: string;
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
}

export default function DashboardPage() {
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [refundMsg, setRefundMsg] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/dashboard")
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        setData(json);
        setLoading(false);
      })
      .catch(() => setLoading(false));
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

  return (
    <div className="relative min-h-screen bg-[#05040A] text-white">
      <CyberLynxCanvas dimmed />
      <CyberLynxNav />

      <main className="relative z-10 mx-auto max-w-[1280px] px-6 pt-28 pb-20 sm:px-10">
        {loading ? (
          <div className="clx-glass rounded-2xl p-10 text-center text-white/70">
            Loading your CyberLynx command center...
          </div>
        ) : !data ? (
          <div className="clx-glass mx-auto max-w-lg rounded-2xl p-10 text-center">
            <Lock className="mx-auto mb-4 h-10 w-10 text-[#F2B84B]" />
            <h1 className="text-2xl font-light">Sign in to view your Dashboard</h1>
            <p className="mt-2 text-sm text-white/65">
              Access enrolled tracks, live Zoom/Meet classes, GST invoices, and QR-verified certificates.
            </p>
            <Link href="/login" className="clx-pill-btn mt-6 inline-block px-6 py-3">
              Go to Login
            </Link>
          </div>
        ) : (
          <div className="space-y-10">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div>
                <p className="text-[11px] font-semibold tracking-[0.22em] text-[#F2B84B] uppercase">
                  STUDENT COMMAND CENTER · {data.user.role}
                </p>
                <h1 className="mt-1 text-4xl font-light tracking-tight">
                  Welcome back, <span className="text-[#2EE6C5]">{data.user.name}</span>
                </h1>
              </div>
              <div className="flex gap-3">
                <Link href="/live" className="clx-pill-btn px-5 py-2.5">
                  Live Class Calendar
                </Link>
                {data.user.role === "ADMIN" && (
                  <Link
                    href="/admin"
                    className="rounded-full border border-[#F2B84B]/50 px-5 py-2.5 text-xs font-semibold tracking-wider text-[#F2B84B] uppercase"
                  >
                    Admin Panel
                  </Link>
                )}
              </div>
            </div>

            {refundMsg && (
              <div className="rounded-xl border border-[#2EE6C5]/40 bg-[#2EE6C5]/10 p-3 text-xs text-[#2EE6C5]">
                {refundMsg}
              </div>
            )}

            {/* Enrolled Courses */}
            <section className="space-y-4">
              <div className="flex items-center gap-2 text-xs font-semibold tracking-[0.18em] text-white/70 uppercase">
                <BookOpen className="h-4 w-4 text-[#7B5CFA]" />
                Enrolled Courses &amp; Progress
              </div>
              {data.enrollments.length === 0 ? (
                <div className="clx-glass rounded-2xl p-6 text-sm text-white/65">
                  No active enrollments yet.{" "}
                  <Link href="/#pricing" className="text-[#2EE6C5] underline">
                    Browse cohorts →
                  </Link>
                </div>
              ) : (
                <div className="grid gap-5 md:grid-cols-2">
                  {data.enrollments.map((enr) => (
                    <div key={enr.id} className="clx-glass rounded-2xl p-6">
                      <div className="flex items-center justify-between text-[11px] uppercase">
                        <span className="text-[#F2B84B]">{enr.batchName}</span>
                        <span className="rounded-full bg-[#2EE6C5]/15 px-2.5 py-0.5 font-semibold text-[#2EE6C5]">
                          {enr.status}
                        </span>
                      </div>
                      <h2 className="mt-2 text-2xl font-light">{enr.courseTitle}</h2>
                      <div className="mt-4">
                        <div className="mb-1.5 flex justify-between text-xs text-white/65">
                          <span>Course Progress</span>
                          <span className="font-mono">{enr.progressPct}%</span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-white/10">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#7B5CFA] to-[#2EE6C5]"
                            style={{ width: `${enr.progressPct}%` }}
                          />
                        </div>
                      </div>
                      <div className="mt-5 flex gap-3">
                        <Link
                          href={`/learn/${enr.courseSlug}`}
                          className="clx-pill-btn inline-flex items-center gap-1.5 px-4 py-2"
                        >
                          <Play className="h-3.5 w-3.5" />
                          Resume Lectures &amp; Labs
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Upcoming Live Sessions + Certificates */}
            <div className="grid gap-8 lg:grid-cols-2">
              <section className="space-y-4">
                <div className="flex items-center gap-2 text-xs font-semibold tracking-[0.18em] text-white/70 uppercase">
                  <Calendar className="h-4 w-4 text-[#2EE6C5]" />
                  Upcoming Live Classes
                </div>
                <div className="space-y-3">
                  {data.upcomingSessions.slice(0, 4).map((s) => (
                    <div key={s.id} className="clx-glass flex items-center justify-between gap-4 rounded-xl p-4">
                      <div>
                        <p className="text-[10px] font-semibold tracking-wider text-[#F2B84B] uppercase">
                          {s.platform.replace("_", " ")} · {s.courseTitle}
                        </p>
                        <p className="mt-0.5 text-sm font-medium text-white">{s.title}</p>
                        <p className="mt-0.5 text-xs text-white/55">
                          {new Date(s.startsAt).toLocaleString()} · {s.hostName}
                        </p>
                      </div>
                      <Link
                        href="/live"
                        className={`shrink-0 rounded-full px-3.5 py-1.5 text-[11px] font-semibold uppercase ${
                          s.unlocked
                            ? "bg-[#7B5CFA] text-white"
                            : "border border-white/15 text-white/50"
                        }`}
                      >
                        {s.unlocked ? "Join" : "Locked"}
                      </Link>
                    </div>
                  ))}
                </div>
              </section>

              <section className="space-y-4">
                <div className="flex items-center gap-2 text-xs font-semibold tracking-[0.18em] text-white/70 uppercase">
                  <Award className="h-4 w-4 text-[#F2B84B]" />
                  QR-Verified Certificates
                </div>
                <div className="space-y-3">
                  {data.certificates.length === 0 ? (
                    <div className="clx-glass rounded-xl p-5 text-xs text-white/60">
                      Complete a course quiz (70%+) to unlock your signed PDF certificate.
                    </div>
                  ) : (
                    data.certificates.map((cert) => (
                      <div key={cert.id} className="clx-glass flex items-center justify-between gap-4 rounded-xl p-4">
                        <div>
                          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#2EE6C5]">
                            <ShieldCheck className="h-4 w-4" />
                            {cert.code}
                          </div>
                          <p className="mt-1 text-sm font-medium text-white">{cert.courseTitle}</p>
                        </div>
                        <div className="flex gap-2">
                          <Link
                            href={`/verify/${cert.code}`}
                            className="rounded-full border border-white/15 px-3 py-1.5 text-[11px] uppercase hover:bg-white/10"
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
            </div>

            {/* Payment History & Invoices */}
            <section className="space-y-4">
              <div className="flex items-center gap-2 text-xs font-semibold tracking-[0.18em] text-white/70 uppercase">
                <Receipt className="h-4 w-4 text-[#7B5CFA]" />
                Payment History &amp; GST Invoices
              </div>
              <div className="clx-glass overflow-x-auto rounded-2xl">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-white/10 text-[10px] tracking-wider text-white/55 uppercase">
                    <tr>
                      <th className="px-5 py-3.5">Invoice</th>
                      <th className="px-5 py-3.5">Track</th>
                      <th className="px-5 py-3.5">Gateway</th>
                      <th className="px-5 py-3.5">Amount</th>
                      <th className="px-5 py-3.5">Status</th>
                      <th className="px-5 py-3.5">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10">
                    {data.payments.map((p) => (
                      <tr key={p.id}>
                        <td className="px-5 py-3.5 font-mono text-[#F2B84B]">
                          {p.invoiceNumber || "—"}
                        </td>
                        <td className="px-5 py-3.5 text-white">{p.courseSlug}</td>
                        <td className="px-5 py-3.5 text-white/70">{p.gateway}</td>
                        <td className="px-5 py-3.5 font-mono">
                          ₹{(p.amountInr / 100).toLocaleString("en-IN")}
                        </td>
                        <td className="px-5 py-3.5">
                          <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[10px]">
                            {p.status}
                          </span>
                        </td>
                        <td className="px-5 py-3.5">
                          {p.status === "CAPTURED" && (
                            <div className="flex items-center gap-2">
                              <a
                                href={`/api/payments/invoice/${p.id}`}
                                className="inline-flex items-center gap-1 text-[#2EE6C5] hover:underline"
                              >
                                <Download className="h-3.5 w-3.5" />
                                GST PDF
                              </a>
                              <button
                                type="button"
                                onClick={() => requestRefund(p.id)}
                                className="inline-flex items-center gap-1 text-white/55 hover:text-white"
                              >
                                <RefreshCcw className="h-3 w-3" />
                                Refund
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
