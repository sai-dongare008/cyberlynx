"use client";

import React, { use, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Award,
  CheckCircle2,
  Download,
  FileText,
  Lock,
  Pause,
  Play,
  ShieldCheck,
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

export default function LearnCoursePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = use(params);
  const [data, setData] = useState<LearnResponse | null>(null);
  const [activeTab, setActiveTab] = useState<"lectures" | "materials" | "quiz">(
    "lectures"
  );
  const [activeVideoIdx, setActiveVideoIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [speed, setSpeed] = useState(1);
  const [watermarkPos, setWatermarkPos] = useState({ x: 18, y: 22 });
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [nowSec, setNowSec] = useState<number>(0);
  const [quizResult, setQuizResult] = useState<{
    score: number;
    passed: boolean;
    certificate?: { code: string } | null;
  } | null>(null);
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
    fetch(`/api/learn/${slug}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: LearnResponse | null) => {
        setData(d);
        if (d?.videos?.[0]) setCurrentTime(d.videos[0].positionSec || 0);
      })
      .catch(() => {});
  }, [slug]);

  // Moving student email watermark inside the video player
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

  // Simulated lecture playback clock when no MP4 file is attached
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

  async function handleSubmitQuiz(e: React.FormEvent) {
    e.preventDefault();
    if (!data?.quiz) return;
    const ordered = data.quiz.questions.map((_, i) => answers[i] ?? -1);
    const res = await fetch("/api/quizzes/submit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ courseSlug: slug, answers: ordered }),
    });
    const json = await res.json();
    if (res.ok) {
      setQuizResult(json);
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
        {!data ? (
          <div className="clx-glass rounded-2xl p-10 text-center text-slate-600 dark:text-white/70">
            Loading CyberLynx Learning Studio...
          </div>
        ) : (
          <div className="space-y-8">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div>
                <p className="text-[11px] font-semibold tracking-[0.22em] text-[#D97706] uppercase dark:text-[#F2B84B]">
                  SIGNED &amp; WATERMARKED STREAM · {data.course.instructorName}
                </p>
                <h1 className="mt-1 text-3xl font-light tracking-tight text-slate-900 sm:text-4xl dark:text-white">
                  {data.course.title}
                </h1>
              </div>

              <div className="flex gap-2 rounded-full border border-slate-200 bg-white p-1 text-xs shadow-sm dark:border-white/10 dark:bg-white/5">
                {(["lectures", "materials", "quiz"] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setActiveTab(tab)}
                    className={`rounded-full px-4 py-1.5 font-medium uppercase transition ${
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

            {activeTab === "lectures" && currentVideo && (
              <div className="grid gap-6 lg:grid-cols-12">
                {/* Video Player Viewport */}
                <div className="clx-glass overflow-hidden rounded-2xl lg:col-span-8">
                  <div className="relative flex aspect-video w-full flex-col justify-between bg-gradient-to-br from-[#0F172A] via-[#05040A] to-[#1E1B4B] p-6 text-white">
                    {currentVideo.locked ? (
                      <div className="m-auto max-w-sm space-y-3 text-center">
                        <Lock className="mx-auto h-10 w-10 text-[#F2B84B]" />
                        <p className="text-lg font-light">Lecture Locked</p>
                        <p className="text-xs text-white/65">
                          Only enrolled students receive signed expiring CloudFront/Stream URLs.
                        </p>
                        <Link href="/login" className="clx-pill-btn inline-block px-5 py-2">
                          Login to Unlock
                        </Link>
                      </div>
                    ) : (
                      <>
                        {/* Moving Student Email Watermark */}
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

                        {/* Scrubber + Speed Controls + Mark Complete */}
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

                {/* Chapters & Lessons Sidebar */}
                <div className="clx-glass space-y-5 rounded-2xl p-5 lg:col-span-4">
                  <div>
                    <h2 className="text-xs font-semibold tracking-[0.18em] text-[#D97706] uppercase dark:text-[#F2B84B]">
                      Lectures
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
                        <Lock className="h-3 w-3" /> Enrolled Only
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
            )}

            {activeTab === "quiz" && (
              <div className="clx-glass rounded-2xl p-6 sm:p-8">
                {!data.quiz ? (
                  <div className="text-center">
                    <Lock className="mx-auto mb-3 h-8 w-8 text-[#D97706] dark:text-[#F2B84B]" />
                    <p className="text-sm text-slate-600 dark:text-white/70">
                      Enrol in this track to take the auto-graded assessment and earn a QR-verified PDF Certificate.
                    </p>
                  </div>
                ) : (
                  <form onSubmit={handleSubmitQuiz} className="space-y-6">
                    <div className="flex items-center justify-between">
                      <h2 className="text-2xl font-light text-slate-900 dark:text-white">{data.quiz.title}</h2>
                      <span className="text-xs font-semibold text-[#D97706] dark:text-[#F2B84B]">
                        Pass: {data.quiz.passingScore}%
                      </span>
                    </div>

                    {data.quiz.questions.map((q, qIdx) => (
                      <div key={q.id} className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-white/10 dark:bg-black/40">
                        <p className="text-sm font-medium text-slate-900 dark:text-white">
                          {qIdx + 1}. {q.prompt}
                        </p>
                        <div className="grid gap-2 sm:grid-cols-2">
                          {q.options.map((opt, optIdx) => (
                            <label
                              key={opt}
                              className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-xs transition ${
                                answers[qIdx] === optIdx
                                  ? "border-[#6D4AFF] bg-[#6D4AFF]/15 text-slate-900 dark:border-[#7B5CFA] dark:bg-[#7B5CFA]/20 dark:text-white"
                                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:bg-transparent dark:text-white/70 dark:hover:bg-white/5"
                              }`}
                            >
                              <input
                                type="radio"
                                name={`q-${qIdx}`}
                                checked={answers[qIdx] === optIdx}
                                onChange={() => setAnswers((p) => ({ ...p, [qIdx]: optIdx }))}
                                className="accent-[#6D4AFF]"
                              />
                              <span>{opt}</span>
                            </label>
                          ))}
                        </div>
                      </div>
                    ))}

                    <button type="submit" className="clx-pill-btn px-6 py-3">
                      Submit &amp; Auto-Grade Quiz
                    </button>

                    {quizResult && (
                      <div className="rounded-xl border border-teal-200 bg-teal-50 p-5 dark:border-[#2EE6C5]/40 dark:bg-[#2EE6C5]/10">
                        <p className="text-lg font-medium text-slate-900 dark:text-white">
                          Score: {quizResult.score}% —{" "}
                          <span className={quizResult.passed ? "text-[#0D9488] dark:text-[#2EE6C5]" : "text-red-600 dark:text-red-300"}>
                            {quizResult.passed ? "PASSED!" : "Try again"}
                          </span>
                        </p>
                        {quizResult.certificate && (
                          <div className="mt-3 flex flex-wrap items-center gap-3">
                            <span className="inline-flex items-center gap-1.5 font-mono text-xs text-[#D97706] dark:text-[#F2B84B]">
                              <Award className="h-4 w-4" />
                              Certificate Issued: {quizResult.certificate.code}
                            </span>
                            <a
                              href={`/api/certificates/${quizResult.certificate.code}?format=pdf`}
                              className="clx-pill-btn px-4 py-1.5"
                            >
                              Download QR PDF
                            </a>
                            <Link
                              href={`/verify/${quizResult.certificate.code}`}
                              className="text-xs font-medium text-[#6D4AFF] underline dark:text-[#2EE6C5]"
                            >
                              Public Verification Link →
                            </Link>
                          </div>
                        )}
                      </div>
                    )}
                  </form>
                )}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
