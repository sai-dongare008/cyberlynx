"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Users,
  Video,
  UploadCloud,
  Trash2,
  Copy,
  Check,
  FileText,
  Loader2,
  LogOut,
  ShieldCheck,
  Calendar,
} from "lucide-react";
import { CyberLynxCanvas } from "@/components/three/CyberLynxCanvas";
import { CyberLynxLogoMark } from "@/components/CyberLynxNav";
import { clearCachedCsrfToken, fetchWithAuthRefresh } from "@/lib/client-auth";

type StaffTab = "overview" | "live" | "lectures" | "materials" | "students";

interface StaffPayload {
  staffUser: {
    id: string;
    name: string;
    email: string;
    role: string;
  };
  metrics: {
    totalStudents: number;
    activeEnrollments: number;
    totalVideos: number;
    totalLiveSessions: number;
    totalMaterials: number;
    totalAttendance: number;
  };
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
  students: Array<{
    id: string;
    name: string;
    email: string;
    mobileNumber: string | null;
    emailVerified: boolean;
    activeEnrollments: number;
  }>;
  attendance: Array<{
    sessionId: string;
    userId: string;
    joinedAt: string;
    provider: string;
    studentName: string;
    studentEmail: string;
    sessionTitle: string;
  }>;
}

export default function StaffPortalPage() {
  const router = useRouter();
  const [data, setData] = useState<StaffPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<StaffTab>("overview");
  const [notice, setNotice] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Live session form
  const [liveTitle, setLiveTitle] = useState("");
  const [liveDesc, setLiveDesc] = useState("");
  const [livePlatform, setLivePlatform] = useState<"ZOOM" | "GOOGLE_MEET">("ZOOM");
  const [liveUrl, setLiveUrl] = useState("");
  const [livePasscode, setLivePasscode] = useState("");
  const [liveDate, setLiveDate] = useState("");

  // Recorded lecture upload form
  const [vidTitle, setVidTitle] = useState("");
  const [vidDesc, setVidDesc] = useState("");
  const [vidDuration, setVidDuration] = useState(25);
  const [vidPreview, setVidPreview] = useState(false);
  const [vidUrl, setVidUrl] = useState("");
  const [vidFile, setVidFile] = useState<File | null>(null);
  const [uploadingVid, setUploadingVid] = useState(false);

  // Study material form
  const [matTitle, setMatTitle] = useState("");
  const [matKind, setMatKind] = useState<"PDF" | "SLIDES" | "CHEATSHEET" | "LAB_GUIDE">("PDF");
  const [matUrl, setMatUrl] = useState("");

  const fetchStaffData = async () => {
    const res = await fetchWithAuthRefresh("/api/staff", { cache: "no-store" });
    if (!res.ok) {
      setError("Staff sign in required");
      router.replace("/stapmember/login");
      return;
    }
    setError(null);
    setData(await res.json());
  };

  useEffect(() => {
    let active = true;
    fetchWithAuthRefresh("/api/staff", { cache: "no-store" })
      .then(async (res) => {
        if (!active) return;
        if (!res.ok) {
          setError("Staff sign in required");
          router.replace("/stapmember/login");
          return;
        }
        setData(await res.json());
      })
      .catch(() => {
        if (active) setError("Failed to load staff portal.");
      });
    return () => {
      active = false;
    };
  }, [router]);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" }).catch(() => {});
    clearCachedCsrfToken();
    setData(null);
    window.dispatchEvent(new Event("clx-auth-changed"));
    router.replace("/stapmember/login");
  }

  async function runAction(payload: Record<string, unknown>, msg: string) {
    setError(null);
    const res = await fetchWithAuthRefresh("/api/staff", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setNotice(json.error || "Action failed");
      return;
    }
    setNotice(msg);
    await fetchStaffData();
  }

  async function handleUploadVideo(e: React.FormEvent) {
    e.preventDefault();
    setUploadingVid(true);
    setNotice(null);
    try {
      const fd = new FormData();
      fd.append("courseSlug", "live-class");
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
      setNotice(`Published recorded lecture "${json.video.title}"!`);
      setVidTitle("");
      setVidDesc("");
      setVidUrl("");
      setVidFile(null);
      await fetchStaffData();
    } finally {
      setUploadingVid(false);
    }
  }

  function copyLiveShareLink(session: StaffPayload["liveSessions"][number]) {
    const shareUrl =
      session.zoomJoinUrl ||
      session.meetUrl ||
      (session.platform === "ZOOM"
        ? `https://zoom.us/j/${session.zoomMeetingId || "84291047712"}`
        : `https://meet.google.com/${session.meetCode || "clx-live-room"}`);
    navigator.clipboard?.writeText(shareUrl);
    setCopiedId(session.id);
    setNotice(`Copied ${session.platform} link: ${shareUrl}`);
    setTimeout(() => setCopiedId(null), 2000);
  }

  return (
    <div className="relative min-h-screen bg-[#F8FAFC] text-slate-900">
      <CyberLynxCanvas dimmed />

      <header className="fixed top-0 left-0 right-0 z-50 border-b border-slate-200/80 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1320px] items-center justify-between px-5 sm:px-8">
          <div className="flex items-center gap-3">
            <Link href="/" className="group flex items-center gap-2.5 focus:outline-none">
              <CyberLynxLogoMark size={24} />
              <span className="text-[17px] font-semibold tracking-[-0.02em] text-slate-900">
                Learn<span className="text-[#6D4AFF]">kot</span>
              </span>
            </Link>
            <span className="rounded-full border border-teal-400/50 bg-teal-50 px-2.5 py-0.5 text-[10px] font-semibold tracking-[0.14em] text-[#0D9488] uppercase">
              Staff Portal
            </span>
          </div>
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="text-[11px] font-semibold tracking-[0.14em] text-slate-600 uppercase transition hover:text-slate-950"
            >
              Portal
            </Link>
            {data && (
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-semibold tracking-[0.1em] text-slate-700 uppercase transition hover:bg-slate-100"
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
            <ShieldCheck className="mx-auto mb-3 h-10 w-10 text-[#0D9488]" />
            <h1 className="text-2xl font-light text-slate-900">{error}</h1>
            <Link
              href="/stapmember/login"
              className="clx-pill-btn mt-5 inline-block px-6 py-2.5"
            >
              Go to Staff Login
            </Link>
          </div>
        ) : !data ? (
          <div className="clx-glass rounded-2xl p-10 text-center text-slate-600">
            Loading Learnkot Staff Portal...
          </div>
        ) : (
          <div className="space-y-8">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-[11px] font-semibold tracking-[0.22em] text-[#0D9488] uppercase">
                  LEARNKOT STAFF WORKSPACE · {data.staffUser.name}
                </p>
                <h1 className="mt-1 text-4xl font-light text-slate-900">
                  Instructor &amp; Staff Portal
                </h1>
              </div>
              <div className="flex gap-2">
                <Link
                  href="/live"
                  className="rounded-full border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:border-[#6D4AFF] hover:text-[#6D4AFF]"
                >
                  View Live Classes
                </Link>
                <Link
                  href="/material"
                  className="rounded-full border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:border-[#6D4AFF] hover:text-[#6D4AFF]"
                >
                  View Material
                </Link>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 rounded-2xl border border-slate-200 bg-white/90 p-1.5 text-xs shadow-sm">
              {(
                [
                  ["overview", "Overview"],
                  ["live", "Live Classes"],
                  ["lectures", "Recorded Lectures"],
                  ["materials", "Study Material"],
                  ["students", "Students & Attendance"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setTab(key)}
                  className={`rounded-xl px-4 py-2 font-medium transition ${
                    tab === key ? "bg-[#6D4AFF] text-white" : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {notice && (
              <div className="rounded-xl border border-teal-300 bg-teal-50 p-3 text-xs font-medium text-teal-900">
                {notice}
              </div>
            )}

            {tab === "overview" && (
              <div className="space-y-6">
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="clx-glass rounded-2xl p-5">
                    <Users className="h-5 w-5 text-[#0D9488]" />
                    <p className="mt-3 text-3xl font-light text-slate-900">
                      {data.metrics.totalStudents}
                    </p>
                    <p className="text-xs text-slate-500">
                      Students · {data.metrics.activeEnrollments} Active Passes
                    </p>
                  </div>
                  <div className="clx-glass rounded-2xl p-5">
                    <Calendar className="h-5 w-5 text-[#D97706]" />
                    <p className="mt-3 text-3xl font-light text-slate-900">
                      {data.metrics.totalLiveSessions}
                    </p>
                    <p className="text-xs text-slate-500">Scheduled Live Sessions</p>
                  </div>
                  <div className="clx-glass rounded-2xl p-5">
                    <Video className="h-5 w-5 text-[#6D4AFF]" />
                    <p className="mt-3 text-3xl font-light text-slate-900">
                      {data.metrics.totalVideos}
                    </p>
                    <p className="text-xs text-slate-500">Recorded Lectures</p>
                  </div>
                  <div className="clx-glass rounded-2xl p-5">
                    <FileText className="h-5 w-5 text-[#0D9488]" />
                    <p className="mt-3 text-3xl font-light text-slate-900">
                      {data.metrics.totalMaterials} / {data.metrics.totalAttendance}
                    </p>
                    <p className="text-xs text-slate-500">Materials / Live Attendance</p>
                  </div>
                </div>

                <div className="grid gap-4 md:grid-cols-3">
                  <button
                    type="button"
                    onClick={() => setTab("live")}
                    className="clx-glass rounded-2xl p-5 text-left transition hover:border-[#6D4AFF]"
                  >
                    <Video className="h-5 w-5 text-[#D97706]" />
                    <p className="mt-2 text-base font-medium text-slate-900">
                      Schedule Live Class
                    </p>
                    <p className="mt-1 text-xs text-slate-600">
                      Publish Zoom or Google Meet sessions for enrolled students.
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab("lectures")}
                    className="clx-glass rounded-2xl p-5 text-left transition hover:border-[#6D4AFF]"
                  >
                    <UploadCloud className="h-5 w-5 text-[#0D9488]" />
                    <p className="mt-2 text-base font-medium text-slate-900">
                      Upload Recorded Lecture
                    </p>
                    <p className="mt-1 text-xs text-slate-600">
                      Upload MP4/WebM recordings or stream URLs to Material Studio.
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab("materials")}
                    className="clx-glass rounded-2xl p-5 text-left transition hover:border-[#6D4AFF]"
                  >
                    <FileText className="h-5 w-5 text-[#6D4AFF]" />
                    <p className="mt-2 text-base font-medium text-slate-900">
                      Add Study Material
                    </p>
                    <p className="mt-1 text-xs text-slate-600">
                      Publish PDF playbooks, slides, cheat sheets, and lab guides.
                    </p>
                  </button>
                </div>
              </div>
            )}

            {tab === "live" && (
              <div className="grid gap-6 lg:grid-cols-12">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    runAction(
                      {
                        action: "create-live-session",
                        courseSlug: "live-class",
                        title: liveTitle,
                        description: liveDesc,
                        platform: livePlatform,
                        meetingLink: liveUrl,
                        zoomPasscode: livePasscode,
                        startsAt: liveDate ? new Date(liveDate).toISOString() : undefined,
                      },
                      `Published ${livePlatform} live session!`
                    );
                    setLiveTitle("");
                    setLiveDesc("");
                    setLiveUrl("");
                    setLivePasscode("");
                  }}
                  className="clx-glass space-y-4 rounded-2xl p-6 lg:col-span-5"
                >
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#D97706] uppercase">
                    <Video className="h-4 w-4" />
                    Schedule Zoom / Google Meet Class
                  </div>
                  <select
                    value={livePlatform}
                    onChange={(e) => setLivePlatform(e.target.value as "ZOOM" | "GOOGLE_MEET")}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#6D4AFF]"
                  >
                    <option value="ZOOM">Zoom Meeting</option>
                    <option value="GOOGLE_MEET">Google Meet</option>
                  </select>
                  <input
                    type="text"
                    required
                    value={liveTitle}
                    onChange={(e) => setLiveTitle(e.target.value)}
                    placeholder="Session title"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#6D4AFF]"
                  />
                  <input
                    type="url"
                    value={liveUrl}
                    onChange={(e) => setLiveUrl(e.target.value)}
                    placeholder={
                      livePlatform === "ZOOM"
                        ? "https://zoom.us/j/..."
                        : "https://meet.google.com/..."
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 outline-none focus:border-[#6D4AFF]"
                  />
                  <div className="grid grid-cols-2 gap-3">
                    <input
                      type="datetime-local"
                      value={liveDate}
                      onChange={(e) => setLiveDate(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#6D4AFF]"
                    />
                    {livePlatform === "ZOOM" && (
                      <input
                        type="text"
                        value={livePasscode}
                        onChange={(e) => setLivePasscode(e.target.value)}
                        placeholder="Passcode (optional)"
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 outline-none focus:border-[#6D4AFF]"
                      />
                    )}
                  </div>
                  <input
                    type="text"
                    value={liveDesc}
                    onChange={(e) => setLiveDesc(e.target.value)}
                    placeholder="Session notes"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#6D4AFF]"
                  />
                  <button type="submit" className="clx-pill-btn w-full py-3">
                    Publish Live Session
                  </button>
                </form>

                <div className="clx-glass space-y-3 rounded-2xl p-6 lg:col-span-7">
                  <h2 className="text-xs font-semibold tracking-[0.18em] text-[#0D9488] uppercase">
                    Scheduled Sessions ({data.liveSessions.length})
                  </h2>
                  <div className="space-y-3">
                    {data.liveSessions.map((s) => (
                      <div
                        key={s.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs"
                      >
                        <div className="max-w-md">
                          <p className="text-[10px] font-semibold text-[#D97706] uppercase">
                            {s.platform.replace("_", " ")} · {new Date(s.startsAt).toLocaleString()}
                          </p>
                          <p className="mt-0.5 font-medium text-slate-900">{s.title}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => copyLiveShareLink(s)}
                            className="inline-flex items-center gap-1 rounded-full border border-teal-300 bg-teal-50 px-3 py-1.5 text-[11px] font-semibold text-[#0D9488]"
                          >
                            {copiedId === s.id ? (
                              <Check className="h-3.5 w-3.5" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                            Copy Link
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              runAction(
                                { action: "delete-live-session", sessionId: s.id },
                                "Deleted live session."
                              )
                            }
                            className="rounded-full border border-red-300 p-1.5 text-red-600"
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

            {tab === "lectures" && (
              <div className="grid gap-6 lg:grid-cols-12">
                <form
                  onSubmit={handleUploadVideo}
                  className="clx-glass space-y-4 rounded-2xl p-6 lg:col-span-5"
                >
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#0D9488] uppercase">
                    <UploadCloud className="h-4 w-4" />
                    Upload Recorded Lecture
                  </div>
                  <input
                    type="text"
                    required
                    value={vidTitle}
                    onChange={(e) => setVidTitle(e.target.value)}
                    placeholder="Lecture title"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#6D4AFF]"
                  />
                  <textarea
                    rows={2}
                    value={vidDesc}
                    onChange={(e) => setVidDesc(e.target.value)}
                    placeholder="Lecture description"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#6D4AFF]"
                  />
                  <div className="grid grid-cols-2 gap-3">
                    <input
                      type="number"
                      min={1}
                      value={vidDuration}
                      onChange={(e) => setVidDuration(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#6D4AFF]"
                    />
                    <label className="flex items-center gap-2 text-xs text-slate-700">
                      <input
                        type="checkbox"
                        checked={vidPreview}
                        onChange={(e) => setVidPreview(e.target.checked)}
                        className="accent-[#6D4AFF]"
                      />
                      Free Preview
                    </label>
                  </div>
                  <input
                    type="file"
                    accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
                    onChange={(e) => setVidFile(e.target.files?.[0] ?? null)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                  />
                  <input
                    type="url"
                    value={vidUrl}
                    onChange={(e) => setVidUrl(e.target.value)}
                    placeholder="Or external stream URL (https://...)"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#6D4AFF]"
                  />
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
                  <h2 className="text-xs font-semibold tracking-[0.18em] text-[#D97706] uppercase">
                    Recorded Lectures ({data.videos.length})
                  </h2>
                  <div className="space-y-2.5">
                    {data.videos.map((v) => (
                      <div
                        key={v.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs"
                      >
                        <div>
                          <p className="text-[10px] font-semibold text-[#0D9488] uppercase">
                            {v.courseSlug} · {Math.round(v.durationSec / 60)}m
                          </p>
                          <p className="mt-0.5 font-medium text-slate-900">{v.title}</p>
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
                            className="rounded-full border border-slate-300 px-3 py-1 text-[10px] font-medium text-slate-700 uppercase"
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
                            className="rounded-full border border-red-300 p-1.5 text-red-600"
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

            {tab === "materials" && (
              <div className="grid gap-6 lg:grid-cols-12">
                <div className="clx-glass space-y-4 rounded-2xl p-6 lg:col-span-5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#0D9488] uppercase">
                    <FileText className="h-4 w-4" />
                    Add Study Material
                  </div>
                  <select
                    value={matKind}
                    onChange={(e) =>
                      setMatKind(
                        e.target.value as "PDF" | "SLIDES" | "CHEATSHEET" | "LAB_GUIDE"
                      )
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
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
                    placeholder="Material title"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#6D4AFF]"
                  />
                  <input
                    type="url"
                    value={matUrl}
                    onChange={(e) => setMatUrl(e.target.value)}
                    placeholder="Optional external PDF URL"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#6D4AFF]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      runAction(
                        {
                          action: "create-material",
                          courseSlug: "live-class",
                          title: matTitle,
                          kind: matKind,
                          externalUrl: matUrl,
                        },
                        "Added study material!"
                      );
                      setMatTitle("");
                      setMatUrl("");
                    }}
                    className="clx-pill-btn w-full py-2.5"
                  >
                    Add Study Material
                  </button>
                </div>

                <div className="clx-glass space-y-3 rounded-2xl p-6 lg:col-span-7">
                  <h2 className="text-xs font-semibold tracking-[0.18em] text-[#D97706] uppercase">
                    Published Study Materials ({data.materials.length})
                  </h2>
                  <div className="space-y-2">
                    {data.materials.map((m) => (
                      <div
                        key={m.id}
                        className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700"
                      >
                        <span>
                          <strong className="text-[#D97706]">{m.kind}</strong> · {m.title}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            runAction(
                              { action: "delete-material", materialId: m.id },
                              "Removed study material."
                            )
                          }
                          className="text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {tab === "students" && (
              <div className="grid gap-6 lg:grid-cols-2">
                <div className="clx-glass overflow-x-auto rounded-2xl p-6">
                  <h2 className="mb-4 text-xs font-semibold tracking-[0.18em] text-[#0D9488] uppercase">
                    Registered Students ({data.students.length})
                  </h2>
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 text-[10px] text-slate-500 uppercase">
                      <tr>
                        <th className="py-2 pr-3">Name</th>
                        <th className="py-2 pr-3">Email</th>
                        <th className="py-2">Active Passes</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {data.students.map((s) => (
                        <tr key={s.id}>
                          <td className="py-2.5 pr-3 font-medium text-slate-900">{s.name}</td>
                          <td className="py-2.5 pr-3 font-mono text-slate-600">{s.email}</td>
                          <td className="py-2.5 font-mono text-[#6D4AFF]">{s.activeEnrollments}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="clx-glass space-y-3 rounded-2xl p-6">
                  <h2 className="text-xs font-semibold tracking-[0.18em] text-[#D97706] uppercase">
                    Recent Live Class Attendance ({data.attendance.length})
                  </h2>
                  <div className="space-y-2 text-xs">
                    {data.attendance.length === 0 ? (
                      <p className="text-slate-500">No live class attendance recorded yet.</p>
                    ) : (
                      data.attendance.map((a, idx) => (
                        <div
                          key={`${a.sessionId}-${a.userId}-${idx}`}
                          className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2"
                        >
                          <p className="font-medium text-slate-900">
                            {a.studentName} ({a.studentEmail})
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {a.sessionTitle} · {a.provider} · {new Date(a.joinedAt).toLocaleString()}
                          </p>
                        </div>
                      ))
                    )}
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
