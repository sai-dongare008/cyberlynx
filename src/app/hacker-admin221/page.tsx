"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ShieldAlert,
  Users,
  Ticket,
  Video,
  RefreshCcw,
  KeyRound,
  Activity,
  UploadCloud,
  Trash2,
  Copy,
  Check,
  BookOpen,
  FileText,
  ExternalLink,
  Loader2,
  LogOut,
} from "lucide-react";
import { CyberLynxCanvas } from "@/components/three/CyberLynxCanvas";
import { CyberLynxLogoMark } from "@/components/CyberLynxNav";
import { clearCachedCsrfToken, fetchWithAuthRefresh } from "@/lib/client-auth";

type AdminTab = "overview" | "courses" | "lectures" | "live" | "materials" | "users" | "payments";

interface AdminPayload {
  firebaseConnected?: boolean;
  metrics: {
    totalUsers: number;
    activeEnrollments: number;
    totalRevenueInr: number;
    pendingRefunds: number;
    totalAttendance: number;
    totalVideos: number;
    totalLiveSessions: number;
  };
  courses: Array<{
    id: string;
    slug: string;
    title: string;
    subtitle: string;
    priceInr: number;
    batchName: string;
    scheduleText: string;
    seatsLeft: number;
    published: boolean;
  }>;
  videos: Array<{
    id: string;
    courseSlug: string;
    title: string;
    description: string;
    durationSec: number;
    isFreePreview: boolean;
    uploadedFileName?: string | null;
    externalUrl?: string | null;
  }>;
  materials: Array<{
    id: string;
    courseSlug: string;
    title: string;
    kind: string;
    fileSizeKb: number;
  }>;
  users: Array<{
    id: string;
    name: string;
    email: string;
    username: string | null;
    mobileNumber?: string | null;
    role: string;
    emailVerified: boolean;
    accountApproved?: boolean;
  }>;
  enrollments: Array<{
    id: string;
    userId: string;
    courseSlug: string;
    status: string;
    planType: string;
    expiresAt: string | null;
  }>;
  liveSessions: Array<{
    id: string;
    courseSlug: string;
    courseTitle: string;
    title: string;
    description: string;
    startsAt: string;
    durationMin: number;
    platform: "ZOOM" | "GOOGLE_MEET";
    zoomMeetingId?: string;
    zoomPasscode?: string;
    zoomJoinUrl?: string;
    meetCode?: string;
    meetUrl?: string;
  }>;
  coupons: Array<{
    id: string;
    code: string;
    discountPct: number;
    usedCount: number;
    active: boolean;
  }>;
  refunds: Array<{
    id: string;
    paymentId: string;
    amountInr: number;
    reason: string;
    status: string;
    requestedBy: string;
  }>;
  payments?: Array<{
    id: string;
    gatewayOrderId: string;
    status: string;
    invoiceNumber: string | null;
  }>;
  upiProofs?: Array<{
    id: string;
    studentName: string;
    studentEmail: string;
    courseSlug: string;
    amountInr: number;
    utrNumber: string;
    qrReference?: string | null;
    status: "PENDING" | "APPROVED" | "REJECTED";
    createdAt: string;
  }>;
  auditLogs: Array<{
    id: string;
    action: string;
    actorEmail: string | null;
    details: string;
    createdAt: string;
  }>;
}

export default function AdminPanelPage() {
  const router = useRouter();
  const [data, setData] = useState<AdminPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<AdminTab>("overview");
  const [notice, setNotice] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Course upload form
  const [courseTitle, setCourseTitle] = useState("");
  const [courseSubtitle, setCourseSubtitle] = useState("");
  const [courseDesc, setCourseDesc] = useState("");
  const [courseLevel, setCourseLevel] = useState<"Foundation" | "Intermediate" | "Advanced">("Intermediate");
  const [courseDuration, setCourseDuration] = useState(8);
  const [coursePrice, setCoursePrice] = useState(999);
  const [courseSchedule, setCourseSchedule] = useState("Live & Recorded");
  const [uploadingCourse, setUploadingCourse] = useState(false);

  // Recorded lecture upload form
  const [vidCourse] = useState("live-class");
  const [vidTitle, setVidTitle] = useState("");
  const [vidDesc, setVidDesc] = useState("");
  const [vidDuration, setVidDuration] = useState(25);
  const [vidPreview, setVidPreview] = useState(false);
  const [vidUrl, setVidUrl] = useState("");
  const [vidFile, setVidFile] = useState<File | null>(null);
  const [uploadingVid, setUploadingVid] = useState(false);

  // Live session form (Zoom & Google Meet link share)
  const [liveCourse] = useState("live-class");
  const [liveTitle, setLiveTitle] = useState("");
  const [liveDesc, setLiveDesc] = useState("");
  const [livePlatform, setLivePlatform] = useState<"ZOOM" | "GOOGLE_MEET">("ZOOM");
  const [liveUrl, setLiveUrl] = useState("");
  const [livePasscode, setLivePasscode] = useState("");
  const [liveDate, setLiveDate] = useState("");

  // Study material form
  const [matCourse] = useState("live-class");
  const [matTitle, setMatTitle] = useState("");
  const [matKind, setMatKind] = useState<"PDF" | "SLIDES" | "CHEATSHEET" | "LAB_GUIDE">("PDF");
  const [matUrl, setMatUrl] = useState("");

  // Grant enrollment form
  const [grantEmail, setGrantEmail] = useState("");
  const [grantCourse] = useState("live-class");
  const [grantPlan, setGrantPlan] = useState<"ONE_TIME" | "LIVE_24H" | "MONTHLY" | "YEARLY">(
    "LIVE_24H"
  );

  // Create user login ID & password form
  const [studentLoginId, setStudentLoginId] = useState("");
  const [studentPassword, setStudentPassword] = useState("");
  const [studentName, setStudentName] = useState("");
  const [resetUserId, setResetUserId] = useState<string | null>(null);
  const [resetPasswordVal, setResetPasswordVal] = useState("");

  // Create staff form
  const [staffName, setStaffName] = useState("");
  const [staffEmail, setStaffEmail] = useState("");
  const [staffUsername, setStaffUsername] = useState("");
  const [staffPassword, setStaffPassword] = useState("");

  // Coupon & 2FA state
  const [couponCode, setCouponCode] = useState("");
  const [couponPct, setCouponPct] = useState(20);
  const [totpSetup, setTotpSetup] = useState<{ secret: string; otpAuthUrl: string } | null>(null);
  const [totpVerifyCode, setTotpVerifyCode] = useState("");

  const fetchAdminData = async () => {
    const res = await fetchWithAuthRefresh("/api/admin");
    if (!res.ok) {
      setError("Admin sign in required");
      router.replace("/hacker-admin221/login");
      return;
    }
    setError(null);
    setData(await res.json());
  };

  async function handleAdminLogout() {
    await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" }).catch(() => {});
    clearCachedCsrfToken();
    setData(null);
    window.dispatchEvent(new Event("clx-auth-changed"));
    router.replace("/hacker-admin221/login");
  }

  useEffect(() => {
    let active = true;
    fetchWithAuthRefresh("/api/admin")
      .then(async (res) => {
        if (!active) return;
        if (!res.ok) {
          setError("Admin sign in required");
          router.replace("/hacker-admin221/login");
          return;
        }
        setData(await res.json());
      })
      .catch(() => {
        if (active) setError("Failed to load admin console.");
      });
    return () => {
      active = false;
    };
  }, [router]);

  async function runAction(payload: Record<string, unknown>, msg: string): Promise<boolean> {
    setError(null);
    const res = await fetchWithAuthRefresh("/api/admin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setNotice(json.error || "Action failed");
      return false;
    }
    setNotice(msg);
    await fetchAdminData();
    return true;
  }

  async function handleUploadVideo(e: React.FormEvent) {
    e.preventDefault();
    setUploadingVid(true);
    setNotice(null);
    try {
      const fd = new FormData();
      fd.append("courseSlug", vidCourse);
      fd.append("title", vidTitle);
      fd.append("description", vidDesc);
      fd.append("durationMin", String(vidDuration));
      fd.append("isFreePreview", String(vidPreview));
      if (vidUrl.trim()) fd.append("externalUrl", vidUrl.trim());
      if (vidFile) fd.append("videoFile", vidFile);

      const res = await fetchWithAuthRefresh("/api/admin/upload-video", { method: "POST", body: fd });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setNotice(json.error || "Failed to upload recorded lecture");
        return;
      }
      setNotice(`Uploaded recorded lecture "${json.video.title}"!`);
      setVidTitle("");
      setVidDesc("");
      setVidUrl("");
      setVidFile(null);
      await fetchAdminData();
    } finally {
      setUploadingVid(false);
    }
  }

  function copyLiveShareLink(session: AdminPayload["liveSessions"][number]) {
    const shareUrl =
      session.zoomJoinUrl ||
      session.meetUrl ||
      (session.platform === "ZOOM"
        ? `https://zoom.us/j/${session.zoomMeetingId || "84291047712"}`
        : `https://meet.google.com/${session.meetCode || "clx-live-room"}`);
    navigator.clipboard?.writeText(shareUrl);
    setCopiedId(session.id);
    setNotice(`Copied shareable ${session.platform} link: ${shareUrl}`);
    setTimeout(() => setCopiedId(null), 2000);
  }

  async function start2FASetup() {
    setNotice(null);
    const res = await fetchWithAuthRefresh("/api/auth/me", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "setup-2fa" }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setNotice(json.error || "Failed to initialize 2FA setup");
      return;
    }
    setTotpSetup(json);
  }

  async function enable2FA() {
    setNotice(null);
    const res = await fetchWithAuthRefresh("/api/auth/me", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "enable-2fa", code: totpVerifyCode }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setNotice(json.error || "Invalid 2FA verification code");
      return;
    }
    setNotice("Admin TOTP 2FA enabled!");
    setTotpVerifyCode("");
    setTotpSetup(null);
    await fetchAdminData();
  }

  return (
    <div className="relative min-h-screen bg-[#F8FAFC] text-slate-900 dark:bg-[#05040A] dark:text-white">
      <CyberLynxCanvas dimmed />
      <header className="fixed top-0 left-0 right-0 z-50 border-b border-slate-200/80 bg-white/85 backdrop-blur-md dark:border-white/[0.06] dark:bg-[#05040A]/75">
        <div className="mx-auto flex h-16 max-w-[1320px] items-center justify-between px-5 sm:px-8">
          <div className="flex items-center gap-3">
            <Link href="/" className="group flex items-center gap-2.5 focus:outline-none">
              <CyberLynxLogoMark size={24} />
              <span className="text-[17px] font-semibold tracking-[-0.02em] text-slate-900 dark:text-white">
                Learn<span className="text-[#6D4AFF]">kot</span>
              </span>
            </Link>
            <span className="rounded-full border border-amber-400/50 bg-amber-50 px-2.5 py-0.5 text-[10px] font-semibold tracking-[0.14em] text-[#D97706] uppercase dark:bg-amber-500/10 dark:text-[#F2B84B]">
              Admin Panel
            </span>
          </div>
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="text-[11px] font-semibold tracking-[0.14em] text-slate-600 uppercase transition hover:text-slate-950 dark:text-white/70 dark:hover:text-white"
            >
              Portal
            </Link>
            {data && (
              <button
                type="button"
                onClick={handleAdminLogout}
                title="Sign out"
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-semibold tracking-[0.1em] text-slate-700 uppercase transition hover:bg-slate-100 dark:border-white/15 dark:bg-white/5 dark:text-white/80 dark:hover:bg-white/10"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-[1320px] px-6 pt-28 pb-20 sm:px-10">
        {error ? (
          <div className="clx-glass mx-auto max-w-md rounded-2xl p-8 text-center">
            <ShieldAlert className="mx-auto mb-3 h-10 w-10 text-[#D97706] dark:text-[#F2B84B]" />
            <h1 className="text-2xl font-light text-slate-900 dark:text-white">{error}</h1>
            <Link
              href="/hacker-admin221/login"
              className="clx-pill-btn mt-5 inline-block px-6 py-2.5"
            >
              Go to Admin Login
            </Link>
          </div>
        ) : !data ? (
          <div className="clx-glass rounded-2xl p-10 text-center text-slate-600 dark:text-white/65">
            Loading Learnkot Full-Site Admin Console...
          </div>
        ) : (
          <div className="space-y-8">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-[11px] font-semibold tracking-[0.22em] text-[#D97706] uppercase">
                  LEARNKOT ADMIN
                </p>
                <h1 className="mt-1 text-4xl font-light text-slate-900 dark:text-white">
                  Full Website Control
                </h1>
              </div>
              <button
                type="button"
                onClick={start2FASetup}
                className="inline-flex items-center gap-2 rounded-full border border-amber-400/70 bg-amber-50 px-4 py-2 text-xs font-semibold text-[#D97706] uppercase hover:bg-amber-100 dark:border-[#F2B84B]/50 dark:bg-transparent dark:text-[#F2B84B] dark:hover:bg-[#F2B84B]/10"
              >
                <KeyRound className="h-3.5 w-3.5" />
                Configure Admin 2FA
              </button>
            </div>

            {/* Admin Tabs */}
            <div className="flex flex-wrap gap-2 rounded-2xl border border-slate-200 bg-white/90 p-1.5 text-xs shadow-sm dark:border-white/10 dark:bg-black/50 dark:shadow-none">
              {(
                [
                  ["overview", "Overview"],
                  ["courses", "Upload Courses"],
                  ["lectures", "Upload Recorded Lectures"],
                  ["live", "Zoom & Google Meet Links"],
                  ["materials", "Study Material"],
                  ["users", "Users & Access"],
                  ["payments", "Payments, Coupons & Audit"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setTab(key)}
                  className={`rounded-xl px-4 py-2 font-medium transition ${
                    tab === key
                      ? "bg-[#6D4AFF] text-white"
                      : "text-slate-600 hover:text-slate-900 dark:text-white/65 dark:hover:text-white"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {notice && (
              <div className="rounded-xl border border-teal-300 bg-teal-50 p-3 text-xs font-medium text-teal-900 dark:border-[#2EE6C5]/40 dark:bg-[#2EE6C5]/10 dark:text-[#2EE6C5]">
                {notice}
              </div>
            )}

            {totpSetup && (
              <div className="clx-glass space-y-3 rounded-2xl border border-amber-300 p-5 text-xs dark:border-[#F2B84B]/40">
                <p className="font-semibold text-[#D97706] dark:text-[#F2B84B]">
                  Add this Base32 TOTP secret to your authenticator app:
                </p>
                <p className="font-mono text-sm text-slate-900 dark:text-white">{totpSetup.secret}</p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={totpVerifyCode}
                    onChange={(e) => setTotpVerifyCode(e.target.value)}
                    placeholder="Enter 6-digit TOTP"
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-slate-900 outline-none focus:border-[#6D4AFF] dark:border-white/15 dark:bg-black/50 dark:text-white"
                  />
                  <button type="button" onClick={enable2FA} className="clx-pill-btn px-4 py-1.5">
                    Activate 2FA
                  </button>
                </div>
              </div>
            )}

            {tab === "overview" && (
              <div className="space-y-6">
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <div className="clx-glass rounded-2xl p-5">
                    <Users className="h-5 w-5 text-[#0D9488] dark:text-[#2EE6C5]" />
                    <p className="mt-3 text-3xl font-light text-slate-900 dark:text-white">
                      {data.metrics.totalUsers}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-white/55">
                      Users · {data.metrics.activeEnrollments} Active Enrollments
                    </p>
                  </div>
                  <div className="clx-glass rounded-2xl p-5">
                    <Video className="h-5 w-5 text-[#6D4AFF] dark:text-[#7B5CFA]" />
                    <p className="mt-3 text-3xl font-light text-slate-900 dark:text-white">
                      {data.metrics.totalVideos} / {data.metrics.totalLiveSessions}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-white/55">
                      Recorded Videos / Live Classes
                    </p>
                  </div>
                  <div className="clx-glass rounded-2xl p-5">
                    <RefreshCcw className="h-5 w-5 text-red-500 dark:text-red-400" />
                    <p className="mt-3 text-3xl font-light text-slate-900 dark:text-white">
                      {data.metrics.pendingRefunds}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-white/55">
                      Pending Refunds
                    </p>
                  </div>
                </div>

                <div className="grid gap-4 md:grid-cols-4">
                  <button
                    type="button"
                    onClick={() => setTab("courses")}
                    className="clx-glass rounded-2xl p-5 text-left transition hover:border-[#6D4AFF]"
                  >
                    <BookOpen className="h-5 w-5 text-[#6D4AFF] dark:text-[#7B5CFA]" />
                    <p className="mt-2 text-base font-medium text-slate-900 dark:text-white">
                      Upload Course
                    </p>
                    <p className="mt-1 text-xs text-slate-600 dark:text-white/60">
                      Publish a new course directly to the Courses page.
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab("lectures")}
                    className="clx-glass rounded-2xl p-5 text-left transition hover:border-[#6D4AFF]"
                  >
                    <UploadCloud className="h-5 w-5 text-[#0D9488] dark:text-[#2EE6C5]" />
                    <p className="mt-2 text-base font-medium text-slate-900 dark:text-white">
                      Upload Recorded Lecture
                    </p>
                    <p className="mt-1 text-xs text-slate-600 dark:text-white/60">
                      Publish MP4/WebM recorded live class replays to Study Material.
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab("live")}
                    className="clx-glass rounded-2xl p-5 text-left transition hover:border-[#6D4AFF]"
                  >
                    <Video className="h-5 w-5 text-[#D97706] dark:text-[#F2B84B]" />
                    <p className="mt-2 text-base font-medium text-slate-900 dark:text-white">
                      Share Zoom &amp; Meet Links
                    </p>
                    <p className="mt-1 text-xs text-slate-600 dark:text-white/60">
                      Schedule live sessions and copy shareable join links.
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab("payments")}
                    className="clx-glass rounded-2xl p-5 text-left transition hover:border-[#6D4AFF]"
                  >
                    <Activity className="h-5 w-5 text-[#6D4AFF] dark:text-[#7B5CFA]" />
                    <p className="mt-2 text-base font-medium text-slate-900 dark:text-white">
                      Payments &amp; Refunds
                    </p>
                    <p className="mt-1 text-xs text-slate-600 dark:text-white/60">
                      Manage promo coupons, refunds, and inspect security logs.
                    </p>
                  </button>
                </div>
              </div>
            )}

            {/* TAB 2: UPLOAD COURSES (form only, no course list shown in admin) */}
            {tab === "courses" && (
              <div className="mx-auto max-w-xl">
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setUploadingCourse(true);
                    try {
                      await runAction(
                        {
                          action: "create-course",
                          title: courseTitle,
                          subtitle: courseSubtitle,
                          description: courseDesc,
                          level: courseLevel,
                          durationWeeks: courseDuration,
                          priceInr: coursePrice,
                          scheduleText: courseSchedule,
                        },
                        `Published course "${courseTitle}" to the Courses section!`
                      );
                      setCourseTitle("");
                      setCourseSubtitle("");
                      setCourseDesc("");
                    } finally {
                      setUploadingCourse(false);
                    }
                  }}
                  className="clx-glass space-y-4 rounded-2xl p-6"
                >
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#6D4AFF] uppercase">
                    <BookOpen className="h-4 w-4" />
                    Upload Course
                  </div>

                  <div>
                    <label className="mb-1 block text-[10px] font-semibold tracking-wider text-slate-500 uppercase dark:text-white/60">
                      Course Title
                    </label>
                    <input
                      type="text"
                      required
                      value={courseTitle}
                      onChange={(e) => setCourseTitle(e.target.value)}
                      placeholder="e.g. Network Defense & Packet Analysis"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#6D4AFF] dark:border-white/15 dark:bg-black/60 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-[10px] font-semibold tracking-wider text-slate-500 uppercase dark:text-white/60">
                      Subtitle
                    </label>
                    <input
                      type="text"
                      value={courseSubtitle}
                      onChange={(e) => setCourseSubtitle(e.target.value)}
                      placeholder="Short one-line summary for students"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#6D4AFF] dark:border-white/15 dark:bg-black/60 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-[10px] font-semibold tracking-wider text-slate-500 uppercase dark:text-white/60">
                      Description
                    </label>
                    <textarea
                      rows={3}
                      value={courseDesc}
                      onChange={(e) => setCourseDesc(e.target.value)}
                      placeholder="What students will learn in this course..."
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#6D4AFF] dark:border-white/15 dark:bg-black/60 dark:text-white"
                    />
                  </div>

                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="mb-1 block text-[10px] font-semibold tracking-wider text-slate-500 uppercase dark:text-white/60">
                        Level
                      </label>
                      <select
                        value={courseLevel}
                        onChange={(e) =>
                          setCourseLevel(e.target.value as "Foundation" | "Intermediate" | "Advanced")
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#6D4AFF] dark:border-white/15 dark:bg-black/60 dark:text-white"
                      >
                        <option value="Foundation">Foundation</option>
                        <option value="Intermediate">Intermediate</option>
                        <option value="Advanced">Advanced</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-[10px] font-semibold tracking-wider text-slate-500 uppercase dark:text-white/60">
                        Duration (weeks)
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={courseDuration}
                        onChange={(e) => setCourseDuration(Number(e.target.value))}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#6D4AFF] dark:border-white/15 dark:bg-black/60 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[10px] font-semibold tracking-wider text-slate-500 uppercase dark:text-white/60">
                        Price (₹)
                      </label>
                      <input
                        type="number"
                        min={10}
                        value={coursePrice}
                        onChange={(e) => setCoursePrice(Number(e.target.value))}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#6D4AFF] dark:border-white/15 dark:bg-black/60 dark:text-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-[10px] font-semibold tracking-wider text-slate-500 uppercase dark:text-white/60">
                      Schedule
                    </label>
                    <input
                      type="text"
                      value={courseSchedule}
                      onChange={(e) => setCourseSchedule(e.target.value)}
                      placeholder="e.g. Mon, Wed & Sat · 8:00 PM IST"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#6D4AFF] dark:border-white/15 dark:bg-black/60 dark:text-white"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={uploadingCourse}
                    className="clx-pill-btn flex w-full items-center justify-center gap-2 py-3 disabled:opacity-60"
                  >
                    {uploadingCourse && <Loader2 className="h-4 w-4 animate-spin" />}
                    Publish Course
                  </button>
                </form>
              </div>
            )}

            {/* TAB 3: UPLOAD RECORDED LECTURES */}
            {tab === "lectures" && (
              <div className="grid gap-6 lg:grid-cols-12">
                <form
                  onSubmit={handleUploadVideo}
                  className="clx-glass space-y-4 rounded-2xl p-6 lg:col-span-5"
                >
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#0D9488] uppercase dark:text-[#2EE6C5]">
                    <UploadCloud className="h-4 w-4" />
                    Upload Recorded Lecture
                  </div>

                  <div>
                    <label className="mb-1 block text-[10px] font-semibold tracking-wider text-slate-500 uppercase dark:text-white/60">
                      Lecture Title
                    </label>
                    <input
                      type="text"
                      required
                      value={vidTitle}
                      onChange={(e) => setVidTitle(e.target.value)}
                      placeholder="e.g. Lab 02: ADCS ESC8 Relay Exploitation"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#6D4AFF] dark:border-white/15 dark:bg-black/60 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-[10px] font-semibold tracking-wider text-slate-500 uppercase dark:text-white/60">
                      Description
                    </label>
                    <textarea
                      rows={2}
                      value={vidDesc}
                      onChange={(e) => setVidDesc(e.target.value)}
                      placeholder="What students will learn in this recorded session..."
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#6D4AFF] dark:border-white/15 dark:bg-black/60 dark:text-white"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block text-[10px] font-semibold tracking-wider text-slate-500 uppercase dark:text-white/60">
                        Duration (min)
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={vidDuration}
                        onChange={(e) => setVidDuration(Number(e.target.value))}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#6D4AFF] dark:border-white/15 dark:bg-black/60 dark:text-white"
                      />
                    </div>
                    <label className="flex items-center gap-2 pt-5 text-xs text-slate-700 dark:text-white/80">
                      <input
                        type="checkbox"
                        checked={vidPreview}
                        onChange={(e) => setVidPreview(e.target.checked)}
                        className="accent-[#6D4AFF]"
                      />
                      Free Preview
                    </label>
                  </div>

                  <div>
                    <label className="mb-1 block text-[10px] font-semibold tracking-wider text-slate-500 uppercase dark:text-white/60">
                      Upload Video File (MP4 / WebM / MOV · Max 250 MB)
                    </label>
                    <input
                      type="file"
                      accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
                      onChange={(e) => setVidFile(e.target.files?.[0] ?? null)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-white/15 dark:bg-black/60 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-[10px] font-semibold tracking-wider text-slate-500 uppercase dark:text-white/60">
                      Or External Video / Stream URL
                    </label>
                    <input
                      type="url"
                      value={vidUrl}
                      onChange={(e) => setVidUrl(e.target.value)}
                      placeholder="https://cdn.learnkot.com/..."
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#6D4AFF] dark:border-white/15 dark:bg-black/60 dark:text-white"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={uploadingVid}
                    className="clx-pill-btn flex w-full items-center justify-center gap-2 py-3"
                  >
                    {uploadingVid && <Loader2 className="h-4 w-4 animate-spin" />}
                    Publish Recorded Lecture
                  </button>
                </form>

                <div className="clx-glass space-y-3 rounded-2xl p-6 lg:col-span-7">
                  <h2 className="text-xs font-semibold tracking-[0.18em] text-[#D97706] uppercase dark:text-[#F2B84B]">
                    Published Recorded Lectures ({data.videos.length})
                  </h2>
                  <div className="space-y-2.5">
                    {data.videos.map((v) => (
                      <div
                        key={v.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs dark:border-white/10 dark:bg-black/40"
                      >
                        <div>
                          <p className="text-[10px] font-semibold text-[#0D9488] uppercase dark:text-[#2EE6C5]">
                            {v.courseSlug} · {Math.round(v.durationSec / 60)}m{" "}
                            {v.uploadedFileName ? "· Uploaded MP4/WebM" : v.externalUrl ? "· Stream URL" : ""}
                          </p>
                          <p className="mt-0.5 font-medium text-slate-900 dark:text-white">{v.title}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              runAction(
                                { action: "toggle-video-preview", videoId: v.id },
                                "Updated free preview setting."
                              )
                            }
                            className={`rounded-full border px-3 py-1 text-[10px] font-medium uppercase ${
                              v.isFreePreview
                                ? "border-[#0D9488]/50 text-[#0D9488] dark:border-[#2EE6C5]/50 dark:text-[#2EE6C5]"
                                : "border-slate-300 text-slate-600 dark:border-white/15 dark:text-white/55"
                            }`}
                          >
                            {v.isFreePreview ? "Free Preview" : "Enrolled Only"}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              runAction(
                                { action: "delete-video", videoId: v.id },
                                "Deleted recorded lecture."
                              )
                            }
                            className="rounded-full border border-red-300 p-1.5 text-red-600 hover:bg-red-50 dark:border-red-400/30 dark:text-red-300 dark:hover:bg-red-500/10"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 3: ZOOM MEETING & GOOGLE MEET LINK SHARE */}
            {tab === "live" && (
              <div className="grid gap-6 lg:grid-cols-12">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    runAction(
                      {
                        action: "create-live-session",
                        courseSlug: liveCourse,
                        title: liveTitle,
                        description: liveDesc,
                        platform: livePlatform,
                        meetingLink: liveUrl,
                        zoomPasscode: livePasscode,
                        startsAt: liveDate ? new Date(liveDate).toISOString() : undefined,
                      },
                      `Shared ${livePlatform} live class link!`
                    );
                    setLiveTitle("");
                    setLiveDesc("");
                    setLiveUrl("");
                    setLivePasscode("");
                  }}
                  className="clx-glass space-y-4 rounded-2xl p-6 lg:col-span-5"
                >
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#D97706] uppercase dark:text-[#F2B84B]">
                    <Video className="h-4 w-4" />
                    Add &amp; Share Zoom / Google Meet Link
                  </div>

                  <div>
                    <label className="mb-1 block text-[10px] font-semibold tracking-wider text-slate-500 uppercase dark:text-white/60">
                      Platform
                    </label>
                    <select
                      value={livePlatform}
                      onChange={(e) =>
                        setLivePlatform(e.target.value as "ZOOM" | "GOOGLE_MEET")
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#6D4AFF] dark:border-white/15 dark:bg-black/60 dark:text-white"
                    >
                      <option value="ZOOM">Zoom Meeting</option>
                      <option value="GOOGLE_MEET">Google Meet</option>
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-[10px] font-semibold tracking-wider text-slate-500 uppercase dark:text-white/60">
                      Session Title
                    </label>
                    <input
                      type="text"
                      required
                      value={liveTitle}
                      onChange={(e) => setLiveTitle(e.target.value)}
                      placeholder="Live Attack Lab: Kerberoasting & OAuth2"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#6D4AFF] dark:border-white/15 dark:bg-black/60 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-[10px] font-semibold tracking-wider text-slate-500 uppercase dark:text-white/60">
                      {livePlatform === "ZOOM" ? "Zoom Meeting URL" : "Google Meet URL"}
                    </label>
                    <input
                      type="url"
                      value={liveUrl}
                      onChange={(e) => setLiveUrl(e.target.value)}
                      placeholder={
                        livePlatform === "ZOOM"
                          ? "https://zoom.us/j/84291047712?pwd=..."
                          : "https://meet.google.com/abc-defg-hij"
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 outline-none focus:border-[#6D4AFF] dark:border-white/15 dark:bg-black/60 dark:text-white"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block text-[10px] font-semibold tracking-wider text-slate-500 uppercase dark:text-white/60">
                        Schedule Date &amp; Time
                      </label>
                      <input
                        type="datetime-local"
                        value={liveDate}
                        onChange={(e) => setLiveDate(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#6D4AFF] dark:border-white/15 dark:bg-black/60 dark:text-white"
                      />
                    </div>
                    {livePlatform === "ZOOM" && (
                      <div>
                        <label className="mb-1 block text-[10px] font-semibold tracking-wider text-slate-500 uppercase dark:text-white/60">
                          Passcode (Optional)
                        </label>
                        <input
                          type="text"
                          value={livePasscode}
                          onChange={(e) => setLivePasscode(e.target.value)}
                          placeholder="clx2026"
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 outline-none focus:border-[#6D4AFF] dark:border-white/15 dark:bg-black/60 dark:text-white"
                        />
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="mb-1 block text-[10px] font-semibold tracking-wider text-slate-500 uppercase dark:text-white/60">
                      Session Notes
                    </label>
                    <input
                      type="text"
                      value={liveDesc}
                      onChange={(e) => setLiveDesc(e.target.value)}
                      placeholder="Bring Burp Suite / Kali lab VM ready."
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#6D4AFF] dark:border-white/15 dark:bg-black/60 dark:text-white"
                    />
                  </div>

                  <button type="submit" className="clx-pill-btn w-full py-3">
                    Publish &amp; Share Live Link
                  </button>
                </form>

                <div className="clx-glass space-y-3 rounded-2xl p-6 lg:col-span-7">
                  <h2 className="text-xs font-semibold tracking-[0.18em] text-[#0D9488] uppercase dark:text-[#2EE6C5]">
                    Scheduled Zoom &amp; Google Meet Sessions ({data.liveSessions.length})
                  </h2>
                  <div className="space-y-3">
                    {data.liveSessions.map((s) => (
                      <div
                        key={s.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs dark:border-white/10 dark:bg-black/40"
                      >
                        <div className="max-w-md">
                          <p className="text-[10px] font-semibold text-[#D97706] uppercase dark:text-[#F2B84B]">
                            {s.platform.replace("_", " ")} · {s.courseTitle} ·{" "}
                            {new Date(s.startsAt).toLocaleString()}
                          </p>
                          <p className="mt-0.5 font-medium text-slate-900 dark:text-white">{s.title}</p>
                          <p className="mt-1 truncate font-mono text-[11px] text-[#0D9488] dark:text-[#2EE6C5]">
                            {s.zoomJoinUrl ||
                              s.meetUrl ||
                              (s.platform === "ZOOM"
                                ? `https://zoom.us/wc/join/${s.zoomMeetingId || "84291047712"}`
                                : `https://meet.google.com/${s.meetCode || "clx-room"}`)}
                          </p>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => copyLiveShareLink(s)}
                            className="inline-flex items-center gap-1 rounded-full border border-teal-300 bg-teal-50 px-3 py-1.5 text-[11px] font-semibold text-[#0D9488] dark:border-[#2EE6C5]/40 dark:bg-[#2EE6C5]/10 dark:text-[#2EE6C5]"
                          >
                            {copiedId === s.id ? (
                              <Check className="h-3.5 w-3.5" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                            Share Link
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              runAction(
                                { action: "delete-live-session", sessionId: s.id },
                                "Deleted live session."
                              )
                            }
                            className="rounded-full border border-red-300 p-1.5 text-red-600 dark:border-red-400/30 dark:text-red-300"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 5: STUDY MATERIAL */}
            {tab === "materials" && (
              <div className="grid gap-6 lg:grid-cols-12">
                <div className="clx-glass space-y-4 rounded-2xl p-6 lg:col-span-5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#D97706] uppercase dark:text-[#F2B84B]">
                    <BookOpen className="h-4 w-4" />
                    Live Class &amp; Material Studio
                  </div>
                  <p className="text-xs leading-relaxed text-slate-600 dark:text-white/65">
                    All uploaded recorded lectures, PDF playbooks, slides, and lab guides publish directly into the unified Material Studio and unlock for active Live Class pass holders.
                  </p>
                  <div className="flex flex-wrap gap-3 pt-1">
                    <Link href="/live" className="clx-pill-btn px-4 py-2">
                      Open Live Classes
                    </Link>
                    <Link
                      href="/material"
                      className="inline-flex items-center gap-1 rounded-full border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-white/15 dark:bg-transparent dark:text-white"
                    >
                      Open Material Studio <ExternalLink className="h-3 w-3" />
                    </Link>
                  </div>
                </div>

                <div className="clx-glass space-y-4 rounded-2xl p-6 lg:col-span-7">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#0D9488] uppercase dark:text-[#2EE6C5]">
                    <FileText className="h-4 w-4" />
                    Add Study Material (PDF / Slides / Lab Guides)
                  </div>
                  <select
                    value={matKind}
                    onChange={(e) =>
                      setMatKind(
                        e.target.value as "PDF" | "SLIDES" | "CHEATSHEET" | "LAB_GUIDE"
                      )
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-white/15 dark:bg-black/60 dark:text-white"
                  >
                    <option value="PDF">PDF Playbook</option>
                    <option value="SLIDES">Slides</option>
                    <option value="CHEATSHEET">Cheat Sheet</option>
                    <option value="LAB_GUIDE">Lab Guide</option>
                  </select>
                  <input
                    type="text"
                    value={matTitle}
                    onChange={(e) => setMatTitle(e.target.value)}
                    placeholder="Material title (e.g. Kerberoasting Lab Guide)"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#6D4AFF] dark:border-white/15 dark:bg-black/60 dark:text-white"
                  />
                  <div className="flex gap-2">
                    <input
                      type="url"
                      value={matUrl}
                      onChange={(e) => setMatUrl(e.target.value)}
                      placeholder="Optional external PDF URL"
                      className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#6D4AFF] dark:border-white/15 dark:bg-black/60 dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        runAction(
                          {
                            action: "create-material",
                            courseSlug: matCourse,
                            title: matTitle,
                            kind: matKind,
                            externalUrl: matUrl,
                          },
                          "Added study material!"
                        );
                        setMatTitle("");
                        setMatUrl("");
                      }}
                      className="clx-pill-btn px-4 py-2"
                    >
                      Add
                    </button>
                  </div>

                  <div className="space-y-2 pt-2">
                    {data.materials.map((m) => (
                      <div
                        key={m.id}
                        className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700 dark:border-white/10 dark:bg-black/40 dark:text-white"
                      >
                        <span>
                          <strong className="text-[#D97706] dark:text-[#F2B84B]">{m.kind}</strong> · {m.title} ({m.courseSlug})
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            runAction(
                              { action: "delete-material", materialId: m.id },
                              "Removed study material."
                            )
                          }
                          className="text-red-600 hover:text-red-500 dark:text-red-300 dark:hover:text-red-200"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 5: USERS & ACCESS */}
            {tab === "users" && (
              <div className="space-y-6">
                <div className="clx-glass space-y-4 rounded-2xl p-6">
                  <h2 className="text-xs font-semibold tracking-[0.18em] text-[#0D9488] uppercase dark:text-[#2EE6C5]">
                    Grant Live Class Pass Manually
                  </h2>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <input
                      type="email"
                      value={grantEmail}
                      onChange={(e) => setGrantEmail(e.target.value)}
                      placeholder="student@learnkot.com"
                      className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-white/15 dark:bg-black/60 dark:text-white"
                    />
                    <select
                      value={grantPlan}
                      onChange={(e) =>
                        setGrantPlan(
                          e.target.value as "ONE_TIME" | "LIVE_24H" | "MONTHLY" | "YEARLY"
                        )
                      }
                      className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-white/15 dark:bg-black/60 dark:text-white"
                    >
                      <option value="LIVE_24H">Live Class Pass (₹29)</option>
                      <option value="MONTHLY">Monthly Live Pass (₹2,999)</option>
                      <option value="YEARLY">Annual Live Pro (₹9,999)</option>
                    </select>
                    <button
                      type="button"
                      onClick={() =>
                        runAction(
                          {
                            action: "grant-enrollment",
                            email: grantEmail,
                            courseSlug: grantCourse,
                            planType: grantPlan,
                          },
                          `Granted ${grantPlan} access to ${grantEmail}`
                        )
                      }
                      className="clx-pill-btn py-2"
                    >
                      Grant Access
                    </button>
                  </div>
                </div>

                <div className="clx-glass space-y-4 rounded-2xl p-6">
                  <h2 className="text-xs font-semibold tracking-[0.18em] text-[#0D9488] uppercase">
                    Create User Login ID &amp; Password (/login · Free 24h Live Class)
                  </h2>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <input
                      type="text"
                      value={studentLoginId}
                      onChange={(e) => setStudentLoginId(e.target.value)}
                      placeholder="Login ID (e.g. user101)"
                      className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-white/15 dark:bg-black/60 dark:text-white"
                    />
                    <input
                      type="password"
                      value={studentPassword}
                      onChange={(e) => setStudentPassword(e.target.value)}
                      placeholder="Password (6+ chars)"
                      className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-white/15 dark:bg-black/60 dark:text-white"
                    />
                    <input
                      type="text"
                      value={studentName}
                      onChange={(e) => setStudentName(e.target.value)}
                      placeholder="Display Name (optional)"
                      className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-white/15 dark:bg-black/60 dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await runAction(
                          {
                            action: "create-student",
                            loginId: studentLoginId.trim(),
                            password: studentPassword,
                            name: studentName.trim(),
                          },
                          `Created Login ID "${studentLoginId.trim()}" with 24h Free Live Class access`
                        );
                        if (ok) {
                          setStudentLoginId("");
                          setStudentPassword("");
                          setStudentName("");
                        }
                      }}
                      className="clx-pill-btn py-2"
                    >
                      Create Login ID
                    </button>
                  </div>
                </div>

                <div className="clx-glass space-y-4 rounded-2xl p-6">
                  <h2 className="text-xs font-semibold tracking-[0.18em] text-[#6D4AFF] uppercase">
                    Add Staff Member (/stapmember)
                  </h2>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                    <input
                      type="text"
                      value={staffName}
                      onChange={(e) => setStaffName(e.target.value)}
                      placeholder="Full Name"
                      className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-white/15 dark:bg-black/60 dark:text-white"
                    />
                    <input
                      type="email"
                      value={staffEmail}
                      onChange={(e) => setStaffEmail(e.target.value)}
                      placeholder="staff@learnkot.com"
                      className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-white/15 dark:bg-black/60 dark:text-white"
                    />
                    <input
                      type="text"
                      value={staffUsername}
                      onChange={(e) => setStaffUsername(e.target.value)}
                      placeholder="Username (optional)"
                      className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-white/15 dark:bg-black/60 dark:text-white"
                    />
                    <input
                      type="password"
                      value={staffPassword}
                      onChange={(e) => setStaffPassword(e.target.value)}
                      placeholder="Password (8+ chars)"
                      className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-white/15 dark:bg-black/60 dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        runAction(
                          {
                            action: "create-staff",
                            name: staffName,
                            email: staffEmail,
                            username: staffUsername,
                            password: staffPassword,
                          },
                          `Created staff member ${staffEmail}`
                        );
                        setStaffName("");
                        setStaffEmail("");
                        setStaffUsername("");
                        setStaffPassword("");
                      }}
                      className="clx-pill-btn py-2"
                    >
                      Create Staff
                    </button>
                  </div>
                </div>

                <div className="clx-glass overflow-x-auto rounded-2xl p-6">
                  <h2 className="mb-4 text-xs font-semibold tracking-[0.18em] text-[#D97706] uppercase dark:text-[#F2B84B]">
                    Registered Users ({data.users.length})
                  </h2>
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 text-[10px] text-slate-500 uppercase dark:border-white/10 dark:text-white/55">
                      <tr>
                        <th className="py-2">Name</th>
                        <th className="py-2">Login ID</th>
                        <th className="py-2">Role</th>
                        <th className="py-2">Login Status</th>
                        <th className="py-2">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-white/10">
                      {data.users.map((u) => (
                        <tr key={u.id}>
                          <td className="py-2.5 font-medium text-slate-900 dark:text-white">{u.name}</td>
                          <td className="py-2.5 font-mono text-slate-600 dark:text-white/75">
                            {u.username ? (
                              <span className="font-semibold text-[#6D4AFF]">{u.username}</span>
                            ) : (
                              u.email
                            )}
                            {u.mobileNumber ? ` · ${u.mobileNumber}` : ""}
                          </td>
                          <td className="py-2.5 font-semibold text-[#0D9488] dark:text-[#2EE6C5]">{u.role}</td>
                          <td className="py-2.5">
                            {u.role === "ADMIN" ? (
                              <span className="font-semibold text-[#D97706] dark:text-[#F2B84B]">Approved</span>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  runAction(
                                    { action: "toggle-user-approval", userId: u.id },
                                    `Updated login approval for ${u.username || u.email}`
                                  )
                                }
                                className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                                  u.accountApproved !== false
                                    ? "bg-teal-50 text-[#0D9488] dark:bg-[#2EE6C5]/15 dark:text-[#2EE6C5]"
                                    : "bg-red-50 text-red-700 dark:bg-red-500/20 dark:text-red-300"
                                }`}
                              >
                                {u.accountApproved !== false ? "Approved" : "Suspended"}
                              </button>
                            )}
                          </td>
                          <td className="py-2.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <select
                                value={u.role}
                                onChange={(e) =>
                                  runAction(
                                    {
                                      action: "update-user-role",
                                      userId: u.id,
                                      role: e.target.value,
                                    },
                                    `Updated ${u.username || u.email} to ${e.target.value}`
                                  )
                                }
                                className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-900 dark:border-white/15 dark:bg-black/60 dark:text-white"
                              >
                                <option value="STUDENT">STUDENT</option>
                                <option value="INSTRUCTOR">INSTRUCTOR</option>
                                <option value="ADMIN">ADMIN</option>
                              </select>
                              {u.role !== "ADMIN" && (
                                <>
                                  {resetUserId === u.id ? (
                                    <div className="flex items-center gap-1">
                                      <input
                                        type="password"
                                        value={resetPasswordVal}
                                        onChange={(e) => setResetPasswordVal(e.target.value)}
                                        placeholder="New pass (6+)"
                                        className="w-28 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-900"
                                      />
                                      <button
                                        type="button"
                                        onClick={async () => {
                                          const ok = await runAction(
                                            {
                                              action: "reset-user-password",
                                              userId: u.id,
                                              password: resetPasswordVal,
                                            },
                                            `Updated password for ${u.username || u.email}`
                                          );
                                          if (ok) {
                                            setResetUserId(null);
                                            setResetPasswordVal("");
                                          }
                                        }}
                                        className="rounded bg-[#6D4AFF] px-2 py-1 text-[10px] font-semibold text-white"
                                      >
                                        Save
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setResetUserId(null);
                                          setResetPasswordVal("");
                                        }}
                                        className="rounded border border-slate-300 px-2 py-1 text-[10px] text-slate-600"
                                      >
                                        Cancel
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setResetUserId(u.id);
                                        setResetPasswordVal("");
                                      }}
                                      className="rounded border border-slate-300 px-2 py-1 text-[10px] font-medium text-slate-700 hover:border-[#6D4AFF] hover:text-[#6D4AFF]"
                                    >
                                      Change Pass
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() =>
                                      runAction(
                                        { action: "delete-user", userId: u.id },
                                        `Deleted user ${u.username || u.email}`
                                      )
                                    }
                                    aria-label={`Delete ${u.username || u.email}`}
                                    className="rounded p-1 text-red-500 hover:bg-red-50"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* TAB 6: PAYMENTS, COUPONS, REFUNDS & AUDIT */}
            {tab === "payments" && (
              <div className="space-y-6">
                <div className="grid gap-6 lg:grid-cols-2">
                  <div className="clx-glass space-y-4 rounded-2xl p-6">
                    <div className="flex items-center gap-2 text-xs font-semibold text-[#D97706] uppercase dark:text-[#F2B84B]">
                      <Ticket className="h-4 w-4" />
                      Promo Coupons
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={couponCode}
                        onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                        placeholder="HACK30"
                        className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-white/15 dark:bg-black/50 dark:text-white"
                      />
                      <input
                        type="number"
                        value={couponPct}
                        onChange={(e) => setCouponPct(Number(e.target.value))}
                        className="w-20 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-white/15 dark:bg-black/50 dark:text-white"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          runAction(
                            { action: "create-coupon", code: couponCode, discountPct: couponPct },
                            `Created coupon ${couponCode}`
                          )
                        }
                        className="clx-pill-btn px-4 py-2"
                      >
                        Create
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-2 text-xs">
                      {data.coupons.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() =>
                            runAction(
                              { action: "toggle-coupon", couponId: c.id },
                              `Toggled coupon ${c.code}`
                            )
                          }
                          className={`rounded-full border px-3 py-1 font-mono ${
                            c.active
                              ? "border-[#0D9488]/50 text-slate-900 dark:border-[#2EE6C5]/40 dark:text-white"
                              : "border-slate-200 text-slate-400 line-through dark:border-white/10 dark:text-white/40"
                          }`}
                        >
                          {c.code} ({c.discountPct}% · {c.usedCount} used)
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="clx-glass space-y-3 rounded-2xl p-6">
                    <h2 className="text-xs font-semibold tracking-[0.18em] text-[#D97706] uppercase dark:text-[#F2B84B]">
                      UPIPay UTR Verification Queue
                    </h2>
                    {!data.upiProofs || data.upiProofs.length === 0 ? (
                      <p className="text-xs text-slate-500 dark:text-white/55">
                        No manual UPI UTR submissions pending review.
                      </p>
                    ) : (
                      data.upiProofs.map((up) => {
                        const matchedPayment = data.payments?.find(
                          (p) => p.gatewayOrderId === up.qrReference && p.status === "CAPTURED"
                        );
                        return (
                        <div
                          key={up.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700 dark:border-white/10 dark:bg-black/40 dark:text-white"
                        >
                          <div>
                            <div className="font-semibold">
                              {up.studentEmail} · ₹{(up.amountInr / 100).toLocaleString("en-IN")}
                            </div>
                            <div className="font-mono text-[11px] text-slate-500 dark:text-white/60">
                              UTR: {up.utrNumber} · Course: {up.courseSlug} · Status: {up.status}
                              {matchedPayment?.invoiceNumber ? ` · Invoice: ${matchedPayment.invoiceNumber}` : ""}
                            </div>
                          </div>
                          {up.status === "PENDING" ? (
                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  runAction(
                                    { action: "review-upi-proof", proofId: up.id, decision: "APPROVE" },
                                    `Approved UTR ${up.utrNumber}, activated enrollment & generated GST invoice.`
                                  )
                                }
                                className="rounded-full bg-[#0D9488] px-3 py-1 font-semibold text-white dark:bg-[#2EE6C5] dark:text-[#05040A]"
                              >
                                Approve &amp; Unlock
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  runAction(
                                    { action: "review-upi-proof", proofId: up.id, decision: "REJECT" },
                                    `Rejected UTR ${up.utrNumber}.`
                                  )
                                }
                                className="rounded-full border border-red-300 px-3 py-1 text-red-600 dark:border-red-400/40 dark:text-red-300"
                              >
                                Reject
                              </button>
                            </div>
                          ) : matchedPayment ? (
                            <a
                              href={`/api/payments/invoice/${encodeURIComponent(matchedPayment.id)}`}
                              className="rounded-full border border-[#6D4AFF]/40 bg-[#6D4AFF]/10 px-3 py-1 font-semibold text-[#6D4AFF] hover:bg-[#6D4AFF]/20"
                            >
                              Invoice PDF
                            </a>
                          ) : null}
                        </div>
                        );
                      })
                    )}
                  </div>

                  <div className="clx-glass space-y-3 rounded-2xl p-6">
                    <h2 className="text-xs font-semibold tracking-[0.18em] text-[#D97706] uppercase dark:text-[#F2B84B]">
                      Refund Queue
                    </h2>
                    {data.refunds.length === 0 ? (
                      <p className="text-xs text-slate-500 dark:text-white/55">No refund requests.</p>
                    ) : (
                      data.refunds.map((r) => (
                        <div
                          key={r.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700 dark:border-white/10 dark:bg-black/40 dark:text-white"
                        >
                          <span>
                            {r.requestedBy} · ₹{(r.amountInr / 100).toLocaleString("en-IN")} · {r.status}
                          </span>
                          {r.status === "REQUESTED" && (
                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  runAction(
                                    { action: "process-refund", refundId: r.id, decision: "APPROVE" },
                                    "Refund processed."
                                  )
                                }
                                className="rounded-full bg-[#0D9488] px-3 py-1 font-semibold text-white dark:bg-[#2EE6C5] dark:text-[#05040A]"
                              >
                                Approve
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  runAction(
                                    { action: "process-refund", refundId: r.id, decision: "REJECT" },
                                    "Refund rejected."
                                  )
                                }
                                className="rounded-full border border-red-300 px-3 py-1 text-red-600 dark:border-red-400/40 dark:text-red-300"
                              >
                                Reject
                              </button>
                            </div>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div className="clx-glass rounded-2xl p-6">
                  <div className="mb-4 flex items-center gap-2 text-xs font-semibold tracking-[0.18em] text-[#0D9488] uppercase dark:text-[#2EE6C5]">
                    <Activity className="h-4 w-4" />
                    Security &amp; Payment Audit Log
                  </div>
                  <div className="max-h-72 space-y-2 overflow-y-auto font-mono text-[11px]">
                    {data.auditLogs.map((log) => (
                      <div
                        key={log.id}
                        className="flex flex-wrap justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 dark:border-white/5 dark:bg-black/40"
                      >
                        <span className="font-semibold text-[#D97706] dark:text-[#F2B84B]">{log.action}</span>
                        <span className="text-slate-700 dark:text-white/80">{log.details}</span>
                        <span className="text-slate-500 dark:text-white/45">
                          {log.actorEmail || "system"} ·{" "}
                          {new Date(log.createdAt).toLocaleTimeString()}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
