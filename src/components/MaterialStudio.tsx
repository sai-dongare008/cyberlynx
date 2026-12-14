"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Download,
  FileText,
  Lock,
  Pause,
  Play,
  ShieldCheck,
  Video,
} from "lucide-react";
import { CyberLynxCanvas } from "@/components/three/CyberLynxCanvas";
import { CyberLynxNav } from "@/components/CyberLynxNav";

interface LearnResponse {
  course: {
    id: string;
    slug: string;
    title: string;
    subtitle: string;
    instructorName: string;
    instructorCerts: string[];
  };
  unlocked: boolean;
  watermarkEmail: string;
  videos: Array<{
    id: string;
    title: string;
    description: string;
    durationSec: number;
    chapters: Array<{ timeSec: number; label: string }>;
    isFreePreview?: boolean;
    locked: boolean;
    hasPlayableVideo?: boolean;
    playableUrl?: string | null;
    signedUrl: string | null;
    expiresAt: number | null;
    positionSec: number;
    completed: boolean;
  }>;
  materials: Array<{
    id: string;
    title: string;
    kind: string;
    fileSizeKb: number;
    locked: boolean;
    signedUrl: string | null;
  }>;
  quiz: {
    id: string;
    title: string;
    passingScore: number;
    questions: Array<{ id: string; prompt: string; options: string[] }>;
  } | null;
  certificate: { code: string; issuedAt: string } | null;
}

export function MaterialStudio({ slug = "live-class" }: { slug?: string }) {
  const [authChecked, setAuthChecked] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [data, setData] = useState<LearnResponse | null>(null);
  const [activeTab, setActiveTab] = useState<"lectures" | "materials">(
    "lectures"
  );
  const [activeVideoIdx, setActiveVideoIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [speed, setSpeed] = useState(1);
  const [watermarkPos, setWatermarkPos] = useState({ x: 18, y: 22 });
  const [nowSec, setNowSec] = useState<number>(0);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const videoElRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const updateNow = () => setNowSec(Math.floor(Date.now() / 1000));
    const t = setTimeout(updateNow, 0);
    const id = setInterval(updateNow, 1000);
    return () => {
      clearTimeout(t);
      clearInterval(id);
    };
  }, []);

  useEffect(() => {
    let active = true;
    const syncAuth = () => {
      fetch("/api/auth/me", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((me) => {
          if (!active) return;
          const ok = Boolean(me?.user);
          setIsAuthenticated(ok);
          setAuthChecked(true);
          if (ok) {
            fetch(`/api/learn/${slug}`)
              .then((r) => (r.ok ? r.json() : null))
              .then((d: LearnResponse | null) => {
                if (!active) return;
                setData(d);
                if (d?.videos?.[0]) setCurrentTime(d.videos[0].positionSec || 0);
              })
              .catch(() => {});
          } else {
            setData(null);
          }
        })
        .catch(() => {
          if (active) setAuthChecked(true);
        });
    };
    syncAuth();
    window.addEventListener("clx-auth-changed", syncAuth);
    return () => {
      active = false;
      window.removeEventListener("clx-auth-changed", syncAuth);
    };
  }, [slug]);

  useEffect(() => {
    const id = setInterval(() => {
      setWatermarkPos({
        x: 12 + Math.floor(Math.random() * 58),
        y: 14 + Math.floor(Math.random() * 64),
      });
    }, 3500);
    return () => clearInterval(id);
  }, []);

  const currentVideo = data?.videos[activeVideoIdx];

  useEffect(() => {
    if (!playing || !currentVideo || currentVideo.hasPlayableVideo) return;
    timerRef.current = setInterval(() => {
      setCurrentTime((prev) =>
        prev + speed >= currentVideo.durationSec
          ? currentVideo.durationSec
          : Math.floor(prev + speed)
      );
    }, 1000);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [playing, speed, currentVideo]);

  useEffect(() => {
    const vid = videoElRef.current;
    if (!vid) return;
    vid.playbackRate = speed;
  }, [speed, activeVideoIdx]);

  async function saveProgress(markComplete = false) {
    if (!currentVideo || !data?.unlocked) return;
    const res = await fetch(`/api/learn/${slug}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        videoId: currentVideo.id,
        positionSec: currentTime,
        completed: markComplete,
      }),
    });
    if (res.ok) {
      setData((prev) =>
        prev
          ? {
              ...prev,
              videos: prev.videos.map((v, i) =>
                i === activeVideoIdx
                  ? { ...v, positionSec: currentTime, completed: markComplete || v.completed }
                  : v
              ),
            }
          : prev
      );
    }
  }

  function formatTime(sec: number) {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }

  return (
    <div className="relative min-h-screen bg-[#F8FAFC] text-slate-900 dark:bg-[#05040A] dark:text-white">
      <CyberLynxCanvas dimmed />
      <CyberLynxNav />

      <main className="relative z-10 mx-auto max-w-[1280px] px-6 pt-28 pb-20 sm:px-10">
        {!authChecked ? (
          <div className="clx-glass rounded-2xl p-10 text-center text-slate-600">
            Checking session...
          </div>
        ) : !isAuthenticated ? (
          <div className="clx-glass mx-auto max-w-lg rounded-2xl p-8 text-center">
            <Lock className="mx-auto mb-3 h-10 w-10 text-[#6D4AFF]" />
            <h1 className="text-2xl font-light text-slate-900">
              Sign in required for Material
            </h1>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              Sign in or register your CyberLynx account to access recorded lectures and study material.
            </p>
            <Link
              href="/login?next=/material"
              className="clx-pill-btn mt-5 inline-flex items-center gap-2 px-6 py-2.5"
            >
              Sign In / Register
            </Link>
          </div>
        ) : !data ? (
          <div className="clx-glass rounded-2xl p-10 text-center text-slate-600">
            Loading CyberLynx Material Studio...
          </div>
        ) : (
          <div className="space-y-8">
            <div className="flex justify-center">
              <div className="inline-flex gap-2 rounded-full border border-slate-200 bg-white p-1 text-xs shadow-sm dark:border-white/10 dark:bg-white/5">
                {(["lectures", "materials"] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setActiveTab(tab)}
                    className={`rounded-full px-5 py-2 font-medium uppercase transition ${
                      activeTab === tab
                        ? "bg-[#6D4AFF] text-white"
                        : "text-slate-600 dark:text-white/60"
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>
            </div>

            {activeTab === "lectures" && !currentVideo && (
              <div className="clx-glass rounded-2xl p-10 text-center">
                <Video className="mx-auto mb-3 h-9 w-9 text-[#6D4AFF] dark:text-[#2EE6C5]" />
                <h2 className="text-xl font-light text-slate-900 dark:text-white">
                  No recorded lectures uploaded yet
                </h2>
                <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-slate-600 dark:text-white/65">
                  Recorded live sessions published from the Admin Console will appear here automatically. Join active sessions on the Live Class schedule.
                </p>
                <Link href="/live" className="clx-pill-btn mt-5 inline-flex items-center gap-2 px-6 py-2.5">
                  <Video className="h-3.5 w-3.5" />
                  Open Live Class
                </Link>
              </div>
            )}

            {activeTab === "lectures" && currentVideo && (
              <div className="grid gap-6 lg:grid-cols-12">
                <div className="clx-glass overflow-hidden rounded-2xl lg:col-span-8">
                  <div className="relative flex aspect-video w-full flex-col justify-between bg-gradient-to-br from-[#0F172A] via-[#05040A] to-[#1E1B4B] p-6 text-white">
                    {currentVideo.locked ? (
                      <div className="m-auto max-w-sm space-y-3 text-center">
                        <Lock className="mx-auto h-10 w-10 text-[#F2B84B]" />
                        <p className="text-lg font-light">Recording Locked</p>
                        <p className="text-xs text-white/65">
                          Unlock a Monthly or Annual Live Class Pass to watch full recorded lectures.
                        </p>
                        <Link href="/live" className="clx-pill-btn inline-block px-5 py-2">
                          View Live Class Passes
                        </Link>
                      </div>
                    ) : (
                      <>
                        <div
                          style={{
                            left: `${watermarkPos.x}%`,
                            top: `${watermarkPos.y}%`,
                          }}
                          className="pointer-events-none absolute z-20 rounded bg-white/[0.06] px-2 py-0.5 font-mono text-[11px] text-white/45 transition-all duration-1000 select-none"
                        >
                          {data.watermarkEmail} · CyberLynx
                        </div>

                        <div className="flex items-center justify-between text-[10px] font-mono text-[#2EE6C5]">
                          <span className="flex items-center gap-1.5">
                            <ShieldCheck className="h-3.5 w-3.5" />
                            Signed Expiring URL Active
                          </span>
                          <span>
                            {currentVideo.expiresAt && nowSec
                              ? `TTL: ${Math.max(0, currentVideo.expiresAt - nowSec)}s`
                              : ""}
                          </span>
                        </div>

                        <div className="my-auto text-center">
                          {currentVideo.hasPlayableVideo && currentVideo.playableUrl ? (
                            <video
                              ref={videoElRef}
                              src={currentVideo.playableUrl}
                              controls
                              playsInline
                              onTimeUpdate={(e) =>
                                setCurrentTime(Math.floor(e.currentTarget.currentTime))
                              }
                              onPlay={() => setPlaying(true)}
                              onPause={() => setPlaying(false)}
                              className="mx-auto max-h-[340px] w-full rounded-xl border border-white/10 bg-black"
                            />
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => setPlaying((p) => !p)}
                                className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#7B5CFA] text-white shadow-[0_0_30px_rgba(123,92,250,0.6)] transition hover:scale-105"
                              >
                                {playing ? (
                                  <Pause className="h-6 w-6" />
                                ) : (
                                  <Play className="ml-0.5 h-6 w-6" />
                                )}
                              </button>
                              <p className="mt-3 text-sm font-medium text-white">
                                {currentVideo.title}
                              </p>
                              <p className="mt-1 text-xs text-white/55">
                                {currentVideo.description}
                              </p>
                            </>
                          )}
                        </div>

                        <div className="space-y-2 border-t border-white/10 pt-3">
                          <input
                            type="range"
                            min={0}
                            max={currentVideo.durationSec}
                            value={currentTime}
                            onChange={(e) => setCurrentTime(Number(e.target.value))}
                            className="w-full accent-[#7B5CFA]"
                          />
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="font-mono text-white/70">
                              {formatTime(currentTime)} / {formatTime(currentVideo.durationSec)}
                            </span>
                            <div className="flex items-center gap-2">
                              {[0.75, 1, 1.25, 1.5, 2].map((spd) => (
                                <button
                                  key={spd}
                                  type="button"
                                  onClick={() => setSpeed(spd)}
                                  className={`rounded px-2 py-0.5 font-mono text-[11px] ${
                                    speed === spd
                                      ? "bg-[#7B5CFA] text-white"
                                      : "bg-white/10 text-white/60"
                                  }`}
                                >
                                  {spd}x
                                </button>
                              ))}
                              {data.unlocked && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => saveProgress(false)}
                                    className="rounded-full border border-white/15 px-3 py-1 text-[10px] uppercase hover:bg-white/10"
                                  >
                                    Save Resume
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => saveProgress(true)}
                                    className="inline-flex items-center gap-1 rounded-full bg-[#2EE6C5] px-3 py-1 text-[10px] font-semibold text-[#05040A] uppercase"
                                  >
                                    <CheckCircle2 className="h-3 w-3" />
                                    {currentVideo.completed ? "Completed" : "Mark Complete"}
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                </div>

                <div className="clx-glass space-y-5 rounded-2xl p-5 lg:col-span-4">
                  <div>
                    <h2 className="text-xs font-semibold tracking-[0.18em] text-[#D97706] uppercase dark:text-[#F2B84B]">
                      Recorded Sessions
                    </h2>
                    <div className="mt-3 space-y-2">
                      {data.videos.map((v, i) => (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() => {
                            setActiveVideoIdx(i);
                            setCurrentTime(v.positionSec || 0);
                            setPlaying(false);
                          }}
                          className={`flex w-full items-center justify-between rounded-xl border p-3 text-left text-xs transition ${
                            i === activeVideoIdx
                              ? "border-[#6D4AFF] bg-[#6D4AFF]/10 dark:border-[#7B5CFA] dark:bg-[#7B5CFA]/15"
                              : "border-slate-200 bg-slate-50 dark:border-white/10 dark:bg-white/[0.02]"
                          }`}
                        >
                          <span className="font-medium text-slate-900 dark:text-white">{v.title}</span>
                          {v.locked ? (
                            <Lock className="h-3.5 w-3.5 shrink-0 text-slate-400 dark:text-white/40" />
                          ) : v.completed ? (
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#0D9488] dark:text-[#2EE6C5]" />
                          ) : null}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <h2 className="text-xs font-semibold tracking-[0.18em] text-[#0D9488] uppercase dark:text-[#2EE6C5]">
                      Jump to Chapter
                    </h2>
                    <div className="mt-3 space-y-1.5">
                      {currentVideo.chapters.map((ch) => (
                        <button
                          key={ch.label}
                          type="button"
                          disabled={currentVideo.locked}
                          onClick={() => {
                            setCurrentTime(ch.timeSec);
                            if (videoElRef.current) {
                              videoElRef.current.currentTime = ch.timeSec;
                              videoElRef.current.play().catch(() => {});
                            }
                            setPlaying(true);
                          }}
                          className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs text-slate-700 transition hover:bg-slate-100 disabled:opacity-40 dark:text-white/75 dark:hover:bg-white/10"
                        >
                          <span>{ch.label}</span>
                          <span className="font-mono text-[11px] text-[#D97706] dark:text-[#F2B84B]">
                            {formatTime(ch.timeSec)}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === "materials" && (
              data.materials.length === 0 ? (
                <div className="clx-glass rounded-2xl p-10 text-center">
                  <FileText className="mx-auto mb-3 h-9 w-9 text-[#D97706] dark:text-[#F2B84B]" />
                  <h2 className="text-xl font-light text-slate-900 dark:text-white">
                    No study material uploaded yet
                  </h2>
                  <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-slate-600 dark:text-white/65">
                    PDF playbooks, slides, and lab guides uploaded by instructors will appear here.
                  </p>
                </div>
              ) : (
                <div className="grid gap-4 md:grid-cols-2">
                  {data.materials.map((m) => (
                    <div key={m.id} className="clx-glass flex items-center justify-between rounded-2xl p-5">
                      <div className="flex items-center gap-3">
                        <FileText className="h-6 w-6 text-[#D97706] dark:text-[#F2B84B]" />
                        <div>
                          <p className="text-[10px] font-semibold tracking-wider text-[#0D9488] uppercase dark:text-[#2EE6C5]">
                            {m.kind} · {m.fileSizeKb} KB
                          </p>
                          <p className="text-sm font-medium text-slate-900 dark:text-white">{m.title}</p>
                        </div>
                      </div>
                      {m.locked || !m.signedUrl ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-100 px-3 py-1.5 text-[11px] text-slate-500 dark:border-white/15 dark:bg-transparent dark:text-white/45">
                          <Lock className="h-3 w-3" /> Active Pass Only
                        </span>
                      ) : (
                        <a
                          href={m.signedUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="clx-pill-btn inline-flex items-center gap-1.5 px-4 py-2"
                        >
                          <Download className="h-3.5 w-3.5" />
                          Open Signed PDF
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              )
            )}
          </div>
        )}
      </main>
    </div>
  );
}
