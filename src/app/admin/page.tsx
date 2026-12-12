"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ShieldAlert,
  Users,
  IndianRupee,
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
} from "lucide-react";
import { CyberLynxCanvas } from "@/components/three/CyberLynxCanvas";
import { CyberLynxNav } from "@/components/CyberLynxNav";

type AdminTab = "overview" | "lectures" | "live" | "courses" | "users" | "payments";

interface AdminPayload {
  supabaseConnected?: boolean;
  metrics: {
    totalUsers: number;
    activeEnrollments: number;
    totalRevenueInr: number;
    pendingRefunds: number;
    pendingUpiProofs: number;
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
  upiProofs: Array<{
    id: string;
    studentName: string;
    studentEmail: string;
    courseSlug: string;
    amountInr: number;
    utrNumber: string;
    qrReference?: string | null;
    imageSha256?: string | null;
    screenshotLink: string | null;
    storedFileName: string | null;
    status: string;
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
  const [data, setData] = useState<AdminPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<AdminTab>("overview");
  const [notice, setNotice] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Recorded lecture upload form
  const [vidCourse, setVidCourse] = useState("ethical-hacking");
  const [vidTitle, setVidTitle] = useState("");
  const [vidDesc, setVidDesc] = useState("");
  const [vidDuration, setVidDuration] = useState(25);
  const [vidPreview, setVidPreview] = useState(false);
  const [vidUrl, setVidUrl] = useState("");
  const [vidFile, setVidFile] = useState<File | null>(null);
  const [uploadingVid, setUploadingVid] = useState(false);

  // Live session form (Zoom & Google Meet link share)
  const [liveCourse, setLiveCourse] = useState("ethical-hacking");
  const [liveTitle, setLiveTitle] = useState("");
  const [liveDesc, setLiveDesc] = useState("");
  const [livePlatform, setLivePlatform] = useState<"ZOOM" | "GOOGLE_MEET">("ZOOM");
  const [liveUrl, setLiveUrl] = useState("");
  const [livePasscode, setLivePasscode] = useState("");
  const [liveDate, setLiveDate] = useState("");

  // Study material form
  const [matCourse, setMatCourse] = useState("ethical-hacking");
  const [matTitle, setMatTitle] = useState("");
  const [matKind, setMatKind] = useState<"PDF" | "SLIDES" | "CHEATSHEET" | "LAB_GUIDE">("PDF");
  const [matUrl, setMatUrl] = useState("");

  // Grant enrollment form
  const [grantEmail, setGrantEmail] = useState("");
  const [grantCourse, setGrantCourse] = useState("ethical-hacking");
  const [grantPlan, setGrantPlan] = useState<"ONE_TIME" | "LIVE_24H" | "MONTHLY" | "YEARLY">(
    "ONE_TIME"
  );

  // Coupon & 2FA state
  const [couponCode, setCouponCode] = useState("");
  const [couponPct, setCouponPct] = useState(20);
  const [totpSetup, setTotpSetup] = useState<{ secret: string; otpAuthUrl: string } | null>(null);
  const [totpVerifyCode, setTotpVerifyCode] = useState("");

  const fetchAdminData = async () => {
    const res = await fetch("/api/admin");
    if (!res.ok) {
      setError("Admin privileges required. Sign in with your Admin credentials.");
      return;
    }
    setData(await res.json());
  };

  useEffect(() => {
    let active = true;
    fetch("/api/admin")
      .then(async (res) => {
        if (!active) return;
        if (!res.ok) {
          setError("Admin privileges required. Sign in with your Admin credentials.");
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
  }, []);

  async function runAction(payload: Record<string, unknown>, msg: string) {
    setError(null);
    const res = await fetch("/api/admin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    if (!res.ok) {
      setNotice(json.error || "Action failed");
      return;
    }
    setNotice(msg);
    await fetchAdminData();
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

      const res = await fetch("/api/admin/upload-video", { method: "POST", body: fd });
      const json = await res.json();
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
    const res = await fetch("/api/auth/me", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "setup-2fa" }),
    });
    const json = await res.json();
    if (res.ok) setTotpSetup(json);
  }

  async function enable2FA() {
    const res = await fetch("/api/auth/me", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "enable-2fa", code: totpVerifyCode }),
    });
    if (res.ok) {
      setNotice("Admin TOTP 2FA enabled!");
      setTotpSetup(null);
    }
  }

  return (
    <div className="relative min-h-screen bg-[#05040A] text-white">
      <CyberLynxCanvas dimmed />
      <CyberLynxNav />

      <main className="relative z-10 mx-auto max-w-[1320px] px-6 pt-28 pb-20 sm:px-10">
        {error ? (
          <div className="clx-glass mx-auto max-w-lg rounded-2xl p-8 text-center">
            <ShieldAlert className="mx-auto mb-3 h-10 w-10 text-[#F2B84B]" />
            <h1 className="text-2xl font-light">{error}</h1>
            <Link href="/login" className="clx-pill-btn mt-5 inline-block px-6 py-2.5">
              Sign In as Admin
            </Link>
          </div>
        ) : !data ? (
          <div className="clx-glass rounded-2xl p-10 text-center text-white/65">
            Loading CyberLynx Full-Site Admin Console...
          </div>
        ) : (
          <div className="space-y-8">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-[11px] font-semibold tracking-[0.22em] text-[#F2B84B] uppercase">
                  CYBERLYNX MASTER ADMIN CONSOLE ·{" "}
                  <span className={data.supabaseConnected ? "text-[#2EE6C5]" : "text-amber-300"}>
                    {data.supabaseConnected
                      ? "SUPABASE POSTGRES & STORAGE LIVE"
                      : "SUPABASE SCHEMA READY (ADD SERVICE ROLE KEY TO .ENV)"}
                  </span>
                </p>
                <h1 className="mt-1 text-4xl font-light">Full Website Control</h1>
              </div>
              <button
                type="button"
                onClick={start2FASetup}
                className="inline-flex items-center gap-2 rounded-full border border-[#F2B84B]/50 px-4 py-2 text-xs font-semibold text-[#F2B84B] uppercase hover:bg-[#F2B84B]/10"
              >
                <KeyRound className="h-3.5 w-3.5" />
                Configure Admin 2FA
              </button>
            </div>

            {/* Admin Tabs */}
            <div className="flex flex-wrap gap-2 rounded-2xl border border-white/10 bg-black/50 p-1.5 text-xs">
              {(
                [
                  ["overview", "Overview"],
                  ["lectures", "Upload Recorded Lectures"],
                  ["live", "Zoom & Google Meet Links"],
                  ["courses", "Courses & Material"],
                  ["users", "Users & Access"],
                  ["payments", "Payments, Proofs & Audit"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setTab(key)}
                  className={`rounded-xl px-4 py-2 font-medium transition ${
                    tab === key ? "bg-[#7B5CFA] text-white" : "text-white/65 hover:text-white"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {notice && (
              <div className="rounded-xl border border-[#2EE6C5]/40 bg-[#2EE6C5]/10 p-3 text-xs text-[#2EE6C5]">
                {notice}
              </div>
            )}

            {totpSetup && (
              <div className="clx-glass space-y-3 rounded-2xl border border-[#F2B84B]/40 p-5 text-xs">
                <p className="font-semibold text-[#F2B84B]">
                  Add this Base32 TOTP secret to your authenticator app:
                </p>
                <p className="font-mono text-sm text-white">{totpSetup.secret}</p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={totpVerifyCode}
                    onChange={(e) => setTotpVerifyCode(e.target.value)}
                    placeholder="Enter 6-digit TOTP"
                    className="rounded-lg border border-white/15 bg-black/50 px-3 py-1.5 font-mono text-white"
                  />
                  <button type="button" onClick={enable2FA} className="clx-pill-btn px-4 py-1.5">
                    Activate 2FA
                  </button>
                </div>
              </div>
            )}

            {tab === "overview" && (
              <div className="space-y-6">
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="clx-glass rounded-2xl p-5">
                    <IndianRupee className="h-5 w-5 text-[#F2B84B]" />
                    <p className="mt-3 text-3xl font-light">
                      ₹{data.metrics.totalRevenueInr.toLocaleString("en-IN")}
                    </p>
                    <p className="text-xs text-white/55">Captured Revenue</p>
                  </div>
                  <div className="clx-glass rounded-2xl p-5">
                    <Users className="h-5 w-5 text-[#2EE6C5]" />
                    <p className="mt-3 text-3xl font-light">{data.metrics.totalUsers}</p>
                    <p className="text-xs text-white/55">
                      Users · {data.metrics.activeEnrollments} Active Enrollments
                    </p>
                  </div>
                  <div className="clx-glass rounded-2xl p-5">
                    <Video className="h-5 w-5 text-[#7B5CFA]" />
                    <p className="mt-3 text-3xl font-light">
                      {data.metrics.totalVideos} / {data.metrics.totalLiveSessions}
                    </p>
                    <p className="text-xs text-white/55">Recorded Videos / Live Classes</p>
                  </div>
                  <div className="clx-glass rounded-2xl p-5">
                    <RefreshCcw className="h-5 w-5 text-red-400" />
                    <p className="mt-3 text-3xl font-light">
                      {data.metrics.pendingUpiProofs} / {data.metrics.pendingRefunds}
                    </p>
                    <p className="text-xs text-white/55">Pending QR Proofs / Refunds</p>
                  </div>
                </div>

                <div className="grid gap-4 md:grid-cols-3">
                  <button
                    type="button"
                    onClick={() => setTab("lectures")}
                    className="clx-glass rounded-2xl p-5 text-left transition hover:border-[#7B5CFA]"
                  >
                    <UploadCloud className="h-5 w-5 text-[#2EE6C5]" />
                    <p className="mt-2 text-base font-medium">Upload Recorded Lecture</p>
                    <p className="mt-1 text-xs text-white/60">
                      Publish MP4/WebM videos or stream links directly to courses.
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab("live")}
                    className="clx-glass rounded-2xl p-5 text-left transition hover:border-[#7B5CFA]"
                  >
                    <Video className="h-5 w-5 text-[#F2B84B]" />
                    <p className="mt-2 text-base font-medium">Share Zoom &amp; Meet Links</p>
                    <p className="mt-1 text-xs text-white/60">
                      Schedule live sessions and copy shareable join links.
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab("payments")}
                    className="clx-glass rounded-2xl p-5 text-left transition hover:border-[#7B5CFA]"
                  >
                    <Activity className="h-5 w-5 text-[#7B5CFA]" />
                    <p className="mt-2 text-base font-medium">Verify QR Screenshots</p>
                    <p className="mt-1 text-xs text-white/60">
                      Approve uploaded payment proofs and inspect security logs.
                    </p>
                  </button>
                </div>
              </div>
            )}

            {/* TAB 2: UPLOAD RECORDED LECTURES */}
            {tab === "lectures" && (
              <div className="grid gap-6 lg:grid-cols-12">
                <form
                  onSubmit={handleUploadVideo}
                  className="clx-glass space-y-4 rounded-2xl p-6 lg:col-span-5"
                >
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#2EE6C5] uppercase">
                    <UploadCloud className="h-4 w-4" />
                    Upload Recorded Lecture
                  </div>

                  <div>
                    <label className="mb-1 block text-[10px] tracking-wider text-white/60 uppercase">
                      Target Course
                    </label>
                    <select
                      value={vidCourse}
                      onChange={(e) => setVidCourse(e.target.value)}
                      className="w-full rounded-lg border border-white/15 bg-black/60 px-3 py-2 text-xs text-white"
                    >
                      {data.courses.map((c) => (
                        <option key={c.slug} value={c.slug}>
                          {c.title}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-[10px] tracking-wider text-white/60 uppercase">
                      Lecture Title
                    </label>
                    <input
                      type="text"
                      required
                      value={vidTitle}
                      onChange={(e) => setVidTitle(e.target.value)}
                      placeholder="e.g. Lab 02: ADCS ESC8 Relay Exploitation"
                      className="w-full rounded-lg border border-white/15 bg-black/60 px-3 py-2 text-xs text-white"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-[10px] tracking-wider text-white/60 uppercase">
                      Description
                    </label>
                    <textarea
                      rows={2}
                      value={vidDesc}
                      onChange={(e) => setVidDesc(e.target.value)}
                      placeholder="What students will learn in this recorded session..."
                      className="w-full rounded-lg border border-white/15 bg-black/60 px-3 py-2 text-xs text-white"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block text-[10px] tracking-wider text-white/60 uppercase">
                        Duration (min)
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={vidDuration}
                        onChange={(e) => setVidDuration(Number(e.target.value))}
                        className="w-full rounded-lg border border-white/15 bg-black/60 px-3 py-2 text-xs text-white"
                      />
                    </div>
                    <label className="flex items-center gap-2 pt-5 text-xs text-white/80">
                      <input
                        type="checkbox"
                        checked={vidPreview}
                        onChange={(e) => setVidPreview(e.target.checked)}
                        className="accent-[#7B5CFA]"
                      />
                      Free Preview
                    </label>
                  </div>

                  <div>
                    <label className="mb-1 block text-[10px] tracking-wider text-white/60 uppercase">
                      Upload Video File (MP4 / WebM / MOV · Max 250 MB)
                    </label>
                    <input
                      type="file"
                      accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
                      onChange={(e) => setVidFile(e.target.files?.[0] ?? null)}
                      className="w-full rounded-lg border border-white/15 bg-black/60 px-3 py-2 text-xs text-white"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-[10px] tracking-wider text-white/60 uppercase">
                      Or External Video / Stream URL
                    </label>
                    <input
                      type="url"
                      value={vidUrl}
                      onChange={(e) => setVidUrl(e.target.value)}
                      placeholder="https://cdn.cyberlynx.com/..."
                      className="w-full rounded-lg border border-white/15 bg-black/60 px-3 py-2 text-xs text-white"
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
                  <h2 className="text-xs font-semibold tracking-[0.18em] text-[#F2B84B] uppercase">
                    Published Recorded Lectures ({data.videos.length})
                  </h2>
                  <div className="space-y-2.5">
                    {data.videos.map((v) => (
                      <div
                        key={v.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-black/40 p-4 text-xs"
                      >
                        <div>
                          <p className="text-[10px] font-semibold text-[#2EE6C5] uppercase">
                            {v.courseSlug} · {Math.round(v.durationSec / 60)}m{" "}
                            {v.uploadedFileName ? "· Uploaded MP4/WebM" : v.externalUrl ? "· Stream URL" : ""}
                          </p>
                          <p className="mt-0.5 font-medium text-white">{v.title}</p>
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
                            className={`rounded-full border px-3 py-1 text-[10px] uppercase ${
                              v.isFreePreview
                                ? "border-[#2EE6C5]/50 text-[#2EE6C5]"
                                : "border-white/15 text-white/55"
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
                            className="rounded-full border border-red-400/30 p-1.5 text-red-300 hover:bg-red-500/10"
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
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#F2B84B] uppercase">
                    <Video className="h-4 w-4" />
                    Add &amp; Share Zoom / Google Meet Link
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block text-[10px] tracking-wider text-white/60 uppercase">
                        Course
                      </label>
                      <select
                        value={liveCourse}
                        onChange={(e) => setLiveCourse(e.target.value)}
                        className="w-full rounded-lg border border-white/15 bg-black/60 px-3 py-2 text-xs text-white"
                      >
                        {data.courses.map((c) => (
                          <option key={c.slug} value={c.slug}>
                            {c.title}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-[10px] tracking-wider text-white/60 uppercase">
                        Platform
                      </label>
                      <select
                        value={livePlatform}
                        onChange={(e) =>
                          setLivePlatform(e.target.value as "ZOOM" | "GOOGLE_MEET")
                        }
                        className="w-full rounded-lg border border-white/15 bg-black/60 px-3 py-2 text-xs text-white"
                      >
                        <option value="ZOOM">Zoom Meeting</option>
                        <option value="GOOGLE_MEET">Google Meet</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-[10px] tracking-wider text-white/60 uppercase">
                      Session Title
                    </label>
                    <input
                      type="text"
                      required
                      value={liveTitle}
                      onChange={(e) => setLiveTitle(e.target.value)}
                      placeholder="Live Attack Lab: Kerberoasting & OAuth2"
                      className="w-full rounded-lg border border-white/15 bg-black/60 px-3 py-2 text-xs text-white"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-[10px] tracking-wider text-white/60 uppercase">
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
                      className="w-full rounded-lg border border-white/15 bg-black/60 px-3 py-2 font-mono text-xs text-white"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block text-[10px] tracking-wider text-white/60 uppercase">
                        Schedule Date &amp; Time
                      </label>
                      <input
                        type="datetime-local"
                        value={liveDate}
                        onChange={(e) => setLiveDate(e.target.value)}
                        className="w-full rounded-lg border border-white/15 bg-black/60 px-3 py-2 text-xs text-white"
                      />
                    </div>
                    {livePlatform === "ZOOM" && (
                      <div>
                        <label className="mb-1 block text-[10px] tracking-wider text-white/60 uppercase">
                          Passcode (Optional)
                        </label>
                        <input
                          type="text"
                          value={livePasscode}
                          onChange={(e) => setLivePasscode(e.target.value)}
                          placeholder="clx2026"
                          className="w-full rounded-lg border border-white/15 bg-black/60 px-3 py-2 font-mono text-xs text-white"
                        />
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="mb-1 block text-[10px] tracking-wider text-white/60 uppercase">
                      Session Notes
                    </label>
                    <input
                      type="text"
                      value={liveDesc}
                      onChange={(e) => setLiveDesc(e.target.value)}
                      placeholder="Bring Burp Suite / Kali lab VM ready."
                      className="w-full rounded-lg border border-white/15 bg-black/60 px-3 py-2 text-xs text-white"
                    />
                  </div>

                  <button type="submit" className="clx-pill-btn w-full py-3">
                    Publish &amp; Share Live Link
                  </button>
                </form>

                <div className="clx-glass space-y-3 rounded-2xl p-6 lg:col-span-7">
                  <h2 className="text-xs font-semibold tracking-[0.18em] text-[#2EE6C5] uppercase">
                    Scheduled Zoom &amp; Google Meet Sessions ({data.liveSessions.length})
                  </h2>
                  <div className="space-y-3">
                    {data.liveSessions.map((s) => (
                      <div
                        key={s.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-black/40 p-4 text-xs"
                      >
                        <div className="max-w-md">
                          <p className="text-[10px] font-semibold text-[#F2B84B] uppercase">
                            {s.platform.replace("_", " ")} · {s.courseTitle} ·{" "}
                            {new Date(s.startsAt).toLocaleString()}
                          </p>
                          <p className="mt-0.5 font-medium text-white">{s.title}</p>
                          <p className="mt-1 truncate font-mono text-[11px] text-[#2EE6C5]">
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
                            className="inline-flex items-center gap-1 rounded-full border border-[#2EE6C5]/40 bg-[#2EE6C5]/10 px-3 py-1.5 text-[11px] font-semibold text-[#2EE6C5]"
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
                            className="rounded-full border border-red-400/30 p-1.5 text-red-300"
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

            {/* TAB 4: COURSES & STUDY MATERIAL */}
            {tab === "courses" && (
              <div className="grid gap-6 lg:grid-cols-2">
                <div className="clx-glass space-y-4 rounded-2xl p-6">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#F2B84B] uppercase">
                    <BookOpen className="h-4 w-4" />
                    Manage Courses &amp; Pricing
                  </div>
                  {data.courses.map((c) => (
                    <div
                      key={c.slug}
                      className="space-y-2 rounded-xl border border-white/10 bg-black/40 p-4 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-medium text-white">{c.title}</span>
                        <span className="font-mono text-[#2EE6C5]">₹{c.priceInr}</span>
                      </div>
                      <p className="text-white/60">
                        {c.batchName} · {c.scheduleText}
                      </p>
                      <div className="flex flex-wrap gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            const nextPrice = window.prompt(
                              `New INR price for ${c.title}:`,
                              String(c.priceInr)
                            );
                            if (nextPrice) {
                              runAction(
                                {
                                  action: "update-course",
                                  courseSlug: c.slug,
                                  priceInr: Number(nextPrice),
                                },
                                `Updated ${c.title} price to ₹${nextPrice}`
                              );
                            }
                          }}
                          className="rounded-full border border-white/15 px-3 py-1 text-[11px] hover:bg-white/10"
                        >
                          Edit Price
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const nextBatch = window.prompt(
                              `New batch name for ${c.title}:`,
                              c.batchName
                            );
                            if (nextBatch) {
                              runAction(
                                {
                                  action: "update-course",
                                  courseSlug: c.slug,
                                  batchName: nextBatch,
                                },
                                `Updated ${c.title} batch to ${nextBatch}`
                              );
                            }
                          }}
                          className="rounded-full border border-white/15 px-3 py-1 text-[11px] hover:bg-white/10"
                        >
                          Edit Batch
                        </button>
                        <Link
                          href={`/learn/${c.slug}`}
                          className="inline-flex items-center gap-1 text-[#2EE6C5] underline"
                        >
                          Open Studio <ExternalLink className="h-3 w-3" />
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="clx-glass space-y-4 rounded-2xl p-6">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#2EE6C5] uppercase">
                    <FileText className="h-4 w-4" />
                    Add Study Material (PDF / Slides / Lab Guides)
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <select
                      value={matCourse}
                      onChange={(e) => setMatCourse(e.target.value)}
                      className="rounded-lg border border-white/15 bg-black/60 px-3 py-2 text-xs text-white"
                    >
                      {data.courses.map((c) => (
                        <option key={c.slug} value={c.slug}>
                          {c.title}
                        </option>
                      ))}
                    </select>
                    <select
                      value={matKind}
                      onChange={(e) =>
                        setMatKind(
                          e.target.value as "PDF" | "SLIDES" | "CHEATSHEET" | "LAB_GUIDE"
                        )
                      }
                      className="rounded-lg border border-white/15 bg-black/60 px-3 py-2 text-xs text-white"
                    >
                      <option value="PDF">PDF Playbook</option>
                      <option value="SLIDES">Slides</option>
                      <option value="CHEATSHEET">Cheat Sheet</option>
                      <option value="LAB_GUIDE">Lab Guide</option>
                    </select>
                  </div>
                  <input
                    type="text"
                    value={matTitle}
                    onChange={(e) => setMatTitle(e.target.value)}
                    placeholder="Material title (e.g. Kerberoasting Lab Guide)"
                    className="w-full rounded-lg border border-white/15 bg-black/60 px-3 py-2 text-xs text-white"
                  />
                  <div className="flex gap-2">
                    <input
                      type="url"
                      value={matUrl}
                      onChange={(e) => setMatUrl(e.target.value)}
                      placeholder="Optional external PDF URL"
                      className="flex-1 rounded-lg border border-white/15 bg-black/60 px-3 py-2 text-xs text-white"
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
                        className="flex items-center justify-between rounded-lg border border-white/10 bg-black/40 px-3 py-2 text-xs"
                      >
                        <span>
                          <strong className="text-[#F2B84B]">{m.kind}</strong> · {m.title} ({m.courseSlug})
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            runAction(
                              { action: "delete-material", materialId: m.id },
                              "Removed study material."
                            )
                          }
                          className="text-red-300 hover:text-red-200"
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
                  <h2 className="text-xs font-semibold tracking-[0.18em] text-[#2EE6C5] uppercase">
                    Grant Course / 24h Live Pass Access Manually
                  </h2>
                  <div className="grid gap-3 sm:grid-cols-4">
                    <input
                      type="email"
                      value={grantEmail}
                      onChange={(e) => setGrantEmail(e.target.value)}
                      placeholder="student@cyberlynx.com"
                      className="rounded-lg border border-white/15 bg-black/60 px-3 py-2 text-xs text-white"
                    />
                    <select
                      value={grantCourse}
                      onChange={(e) => setGrantCourse(e.target.value)}
                      className="rounded-lg border border-white/15 bg-black/60 px-3 py-2 text-xs text-white"
                    >
                      {data.courses.map((c) => (
                        <option key={c.slug} value={c.slug}>
                          {c.title}
                        </option>
                      ))}
                    </select>
                    <select
                      value={grantPlan}
                      onChange={(e) =>
                        setGrantPlan(
                          e.target.value as "ONE_TIME" | "LIVE_24H" | "MONTHLY" | "YEARLY"
                        )
                      }
                      className="rounded-lg border border-white/15 bg-black/60 px-3 py-2 text-xs text-white"
                    >
                      <option value="ONE_TIME">Course Seat (₹999)</option>
                      <option value="LIVE_24H">Live 24h Pass (₹10)</option>
                      <option value="MONTHLY">Monthly (₹2,999)</option>
                      <option value="YEARLY">Annual Pro (₹9,999)</option>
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

                <div className="clx-glass overflow-x-auto rounded-2xl p-6">
                  <h2 className="mb-4 text-xs font-semibold tracking-[0.18em] text-[#F2B84B] uppercase">
                    Registered Users ({data.users.length})
                  </h2>
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-white/10 text-[10px] text-white/55 uppercase">
                      <tr>
                        <th className="py-2">Name</th>
                        <th className="py-2">Mobile / Email / Username</th>
                        <th className="py-2">Role</th>
                        <th className="py-2">Login Status</th>
                        <th className="py-2">Change Role</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/10">
                      {data.users.map((u) => (
                        <tr key={u.id}>
                          <td className="py-2.5 text-white">{u.name}</td>
                          <td className="py-2.5 font-mono text-white/75">
                            {u.mobileNumber ? `${u.mobileNumber} · ` : ""}
                            {u.email} {u.username ? `(@${u.username})` : ""}
                          </td>
                          <td className="py-2.5 text-[#2EE6C5]">{u.role}</td>
                          <td className="py-2.5">
                            {u.role === "ADMIN" ? (
                              <span className="text-[#F2B84B]">Approved</span>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  runAction(
                                    { action: "toggle-user-approval", userId: u.id },
                                    `Updated login approval for ${u.email}`
                                  )
                                }
                                className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                                  u.accountApproved !== false
                                    ? "bg-[#2EE6C5]/15 text-[#2EE6C5]"
                                    : "bg-red-500/20 text-red-300"
                                }`}
                              >
                                {u.accountApproved !== false ? "Approved" : "Suspended"}
                              </button>
                            )}
                          </td>
                          <td className="py-2.5">
                            <select
                              value={u.role}
                              onChange={(e) =>
                                runAction(
                                  {
                                    action: "update-user-role",
                                    userId: u.id,
                                    role: e.target.value,
                                  },
                                  `Updated ${u.email} to ${e.target.value}`
                                )
                              }
                              className="rounded border border-white/15 bg-black/60 px-2 py-1 text-[11px]"
                            >
                              <option value="STUDENT">STUDENT</option>
                              <option value="INSTRUCTOR">INSTRUCTOR</option>
                              <option value="ADMIN">ADMIN</option>
                            </select>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* TAB 6: PAYMENTS, QR PROOFS, COUPONS, REFUNDS & AUDIT */}
            {tab === "payments" && (
              <div className="space-y-6">
                <div className="clx-glass rounded-2xl p-6">
                  <h2 className="mb-4 text-xs font-semibold tracking-[0.18em] text-[#F2B84B] uppercase">
                    QR Payment Screenshot Queue
                  </h2>
                  {data.upiProofs.length === 0 ? (
                    <p className="text-xs text-white/55">No QR payment screenshots uploaded yet.</p>
                  ) : (
                    <div className="space-y-3">
                      {data.upiProofs.map((p) => (
                        <div
                          key={p.id}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-black/40 p-4 text-xs"
                        >
                          <div>
                            <p className="font-mono text-white">
                              {p.studentName} ({p.studentEmail}) · {p.courseSlug} · ₹{p.amountInr} ·{" "}
                              {p.status}
                            </p>
                            <p className="text-white/60">
                              UTR: {p.utrNumber}
                              {p.qrReference ? ` · Ref: ${p.qrReference}` : ""}
                              {p.imageSha256 ? ` · SHA-256: ${p.imageSha256.slice(0, 12)}…` : ""}
                            </p>
                            <div className="mt-1 flex gap-3">
                              {p.storedFileName && (
                                <a
                                  href={`/api/payments/upi-proof?id=${p.id}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-[#2EE6C5] underline"
                                >
                                  View Screenshot
                                </a>
                              )}
                              {p.screenshotLink && (
                                <a
                                  href={p.screenshotLink}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-[#F2B84B] underline"
                                >
                                  Open Link
                                </a>
                              )}
                            </div>
                          </div>
                          {p.status === "PENDING" && (
                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  runAction(
                                    { action: "review-upi-proof", proofId: p.id, decision: "APPROVE" },
                                    "Payment verified & access activated."
                                  )
                                }
                                className="rounded-full bg-[#2EE6C5] px-3.5 py-1.5 font-semibold text-[#05040A]"
                              >
                                Verify &amp; Activate
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  runAction(
                                    { action: "review-upi-proof", proofId: p.id, decision: "REJECT" },
                                    "Payment proof rejected."
                                  )
                                }
                                className="rounded-full border border-red-400/40 px-3.5 py-1.5 text-red-300"
                              >
                                Reject
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="grid gap-6 lg:grid-cols-2">
                  <div className="clx-glass space-y-4 rounded-2xl p-6">
                    <div className="flex items-center gap-2 text-xs font-semibold text-[#F2B84B] uppercase">
                      <Ticket className="h-4 w-4" />
                      Promo Coupons
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={couponCode}
                        onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                        placeholder="HACK30"
                        className="flex-1 rounded-lg border border-white/15 bg-black/50 px-3 py-2 text-sm"
                      />
                      <input
                        type="number"
                        value={couponPct}
                        onChange={(e) => setCouponPct(Number(e.target.value))}
                        className="w-20 rounded-lg border border-white/15 bg-black/50 px-3 py-2 text-sm"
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
                              ? "border-[#2EE6C5]/40 text-white"
                              : "border-white/10 text-white/40 line-through"
                          }`}
                        >
                          {c.code} ({c.discountPct}% · {c.usedCount} used)
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="clx-glass space-y-3 rounded-2xl p-6">
                    <h2 className="text-xs font-semibold tracking-[0.18em] text-[#F2B84B] uppercase">
                      Refund Queue
                    </h2>
                    {data.refunds.length === 0 ? (
                      <p className="text-xs text-white/55">No refund requests.</p>
                    ) : (
                      data.refunds.map((r) => (
                        <div
                          key={r.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/40 p-3 text-xs"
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
                                className="rounded-full bg-[#2EE6C5] px-3 py-1 font-semibold text-[#05040A]"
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
                                className="rounded-full border border-red-400/40 px-3 py-1 text-red-300"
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
                  <div className="mb-4 flex items-center gap-2 text-xs font-semibold tracking-[0.18em] text-[#2EE6C5] uppercase">
                    <Activity className="h-4 w-4" />
                    Security &amp; Payment Audit Log
                  </div>
                  <div className="max-h-72 space-y-2 overflow-y-auto font-mono text-[11px]">
                    {data.auditLogs.map((log) => (
                      <div
                        key={log.id}
                        className="flex flex-wrap justify-between gap-2 rounded-lg border border-white/5 bg-black/40 px-3 py-2"
                      >
                        <span className="text-[#F2B84B]">{log.action}</span>
                        <span className="text-white/80">{log.details}</span>
                        <span className="text-white/45">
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
