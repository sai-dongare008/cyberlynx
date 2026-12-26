"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import {
  BookOpen,
  FileText,
  Play,
  ShieldCheck,
  User,
  Video,
} from "lucide-react";
import {
  CyberLynxCanvas,
  MorphSceneState,
} from "@/components/three/CyberLynxCanvas";
import { CyberLynxNav, CyberLynxLogoMark } from "@/components/CyberLynxNav";
import { fetchWithAuthRefresh } from "@/lib/client-auth";

gsap.registerPlugin(ScrollTrigger);

export default function CyberLynxLanding() {
  const [signedInUser, setSignedInUser] = useState<{
    id: string;
    name: string;
    role: string;
  } | null>(null);
  const sceneStateRef = useRef<MorphSceneState>({
    morphIndex: 0,
    dispersion: 0,
    offsetX: 1.95,
    offsetY: 0.05,
    scale: 1.05,
    spinSpeed: 0.16,
  });

  useEffect(() => {
    let active = true;
    const syncAuth = () => {
      fetchWithAuthRefresh("/api/auth/me")
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (!active) return;
          setSignedInUser(data?.user ?? null);
        })
        .catch(() => {});
    };
    syncAuth();
    window.addEventListener("clx-auth-changed", syncAuth);
    return () => {
      active = false;
      window.removeEventListener("clx-auth-changed", syncAuth);
    };
  }, []);

  useEffect(() => {
    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) return;

    const lenis = new Lenis({
      duration: 1.15,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
    });

    lenis.on("scroll", ScrollTrigger.update);
    const tick = (time: number) => {
      lenis.raf(time * 1000);
    };
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);

    const ctx = gsap.context(() => {
      const state = sceneStateRef.current;

      const transitions: Array<{
        trigger: string;
        morphIndex: number;
        dispersion: number;
        offsetX: number;
        offsetY: number;
        scale: number;
        spinSpeed: number;
      }> = [
        { trigger: "#home", morphIndex: 0, dispersion: 0, offsetX: 1.95, offsetY: 0.05, scale: 1.05, spinSpeed: 0.16 },
        { trigger: "#courses", morphIndex: 2, dispersion: 0, offsetX: -1.95, offsetY: 0.03, scale: 1.04, spinSpeed: 0.15 },
        { trigger: "#live-class", morphIndex: 3, dispersion: 0, offsetX: 1.95, offsetY: 0.02, scale: 1.04, spinSpeed: 0.15 },
        { trigger: "#material", morphIndex: 1, dispersion: 0, offsetX: -1.95, offsetY: 0.0, scale: 1.04, spinSpeed: 0.15 },
        { trigger: "#login-portal", morphIndex: 5, dispersion: 0, offsetX: 0.0, offsetY: 0.0, scale: 1.1, spinSpeed: 0.2 },
      ];

      transitions.forEach((step) => {
        if (!document.querySelector(step.trigger)) return;
        ScrollTrigger.create({
          trigger: step.trigger,
          start: "top 65%",
          end: "bottom 35%",
          onEnter: () => gsap.to(state, { ...step, duration: 1.25, ease: "power3.out", overwrite: "auto" }),
          onEnterBack: () => gsap.to(state, { ...step, duration: 1.25, ease: "power3.out", overwrite: "auto" }),
        });
      });

      gsap.utils.toArray<HTMLElement>(".clx-reveal").forEach((el) => {
        gsap.fromTo(
          el,
          { opacity: 0, y: 36 },
          {
            opacity: 1,
            y: 0,
            duration: 0.9,
            ease: "power3.out",
            scrollTrigger: {
              trigger: el,
              start: "top 82%",
              once: true,
            },
          }
        );
      });
    });

    ScrollTrigger.refresh();

    return () => {
      ctx.revert();
      gsap.ticker.remove(tick);
      lenis.destroy();
    };
  }, [signedInUser]);

  return (
    <div className="relative min-h-screen bg-[#F8FAFC] text-slate-900">
      <CyberLynxCanvas sceneStateRef={sceneStateRef} />

      <CyberLynxNav />

      <main id="main-content" className="relative z-10">
        {/* 0. HOME SECTION — 3D SHIELD */}
        <section
          id="home"
          className="mx-auto flex min-h-screen max-w-[1320px] items-center px-6 pt-24 pb-16 sm:px-10"
        >
          <div className="max-w-[580px] space-y-6">
            <p className="text-[11px] font-semibold tracking-[0.22em] text-[#D97706] uppercase dark:text-[#F2B84B]">
              LEARNKOT · LIVE CYBERSECURITY TRAINING
            </p>
            <h1
              style={{ fontFamily: "var(--font-syne), var(--font-inter), sans-serif" }}
              className="text-[46px] leading-[1.03] font-bold tracking-[-0.03em] text-slate-900 sm:text-[64px] lg:text-[72px]"
            >
              Unlock your
              <br />
              <span className="bg-gradient-to-r from-[#6D4AFF] via-[#4F46E5] to-[#0D9488] bg-clip-text text-transparent">
                cyber defence.
              </span>
            </h1>

            <p className="max-w-[480px] text-[15px] leading-relaxed font-normal text-slate-600 sm:text-base">
              Hands-on live cybersecurity batches, recorded lecture replays, and
              practical lab playbooks built for real-world defenders.
            </p>

            <div className="flex flex-wrap items-center gap-4 pt-2">
              {signedInUser ? (
                <>
                  <Link
                    href="/courses"
                    className="clx-pill-btn inline-flex items-center gap-2 px-6 py-3"
                  >
                    <BookOpen className="h-4 w-4" />
                    EXPLORE COURSES
                  </Link>
                  <Link
                    href="/live"
                    className="rounded-full border border-slate-300 bg-white/90 px-5 py-2.5 text-[11px] font-semibold tracking-[0.16em] text-slate-700 uppercase shadow-sm transition hover:border-[#6D4AFF] hover:text-[#6D4AFF]"
                  >
                    LIVE CLASS
                  </Link>
                  <Link
                    href="/material"
                    className="rounded-full border border-slate-300 bg-white/90 px-5 py-2.5 text-[11px] font-semibold tracking-[0.16em] text-slate-700 uppercase shadow-sm transition hover:border-[#6D4AFF] hover:text-[#6D4AFF]"
                  >
                    STUDY MATERIAL
                  </Link>
                </>
              ) : (
                <Link
                  href="/login?next=/"
                  className="clx-pill-btn inline-flex items-center gap-2 px-6 py-3"
                >
                  <User className="h-4 w-4" />
                  SIGN IN TO PORTAL
                </Link>
              )}
            </div>
          </div>
        </section>

        {signedInUser && (
          <>
            {/* 1. COURSES SECTION */}
        <section
          id="courses"
          className="mx-auto flex min-h-[92vh] max-w-[1320px] items-center px-6 py-24 sm:px-10"
        >
          <div className="clx-reveal ml-auto max-w-[540px] space-y-5">
            <p className="text-[11px] font-semibold tracking-[0.22em] text-[#D97706] uppercase dark:text-[#F2B84B]">
              STRUCTURED TRACKS · HANDS-ON LABS
            </p>
            <h2
              style={{ fontFamily: "var(--font-syne), var(--font-inter), sans-serif" }}
              className="text-4xl leading-[1.08] font-bold tracking-[-0.03em] text-slate-900 sm:text-5xl lg:text-6xl"
            >
              Cybersecurity
              <br />
              <span className="bg-gradient-to-r from-[#6D4AFF] via-[#4F46E5] to-[#0D9488] bg-clip-text text-transparent">
                courses.
              </span>
            </h2>
            <p className="text-[15px] leading-relaxed text-slate-600">
              Explore structured training cohorts, practical labs, and guided
              curriculum tracks published on Learnkot.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link
                href="/courses"
                className="clx-pill-btn inline-flex items-center gap-2 px-6 py-3"
              >
                <BookOpen className="h-4 w-4" />
                EXPLORE COURSES
              </Link>
              <Link
                href="/live"
                className="rounded-full border border-slate-300 bg-white/90 px-5 py-2.5 text-[11px] font-semibold tracking-[0.16em] text-slate-700 uppercase shadow-sm transition hover:border-[#6D4AFF] hover:text-[#6D4AFF]"
              >
                LIVE CLASS
              </Link>
            </div>
          </div>
        </section>

        {/* 2. LIVE CLASS SECTION */}
        <section
          id="live-class"
          className="mx-auto flex min-h-[92vh] max-w-[1320px] items-center px-6 py-24 sm:px-10"
        >
          <div className="clx-reveal max-w-[540px] space-y-6">
            <p className="text-[11px] font-semibold tracking-[0.22em] text-[#D97706] uppercase dark:text-[#F2B84B]">
              LIVE CLASSES · ZOOM &amp; GOOGLE MEET
            </p>
            <h2
              style={{ fontFamily: "var(--font-syne), var(--font-inter), sans-serif" }}
              className="text-4xl leading-[1.08] font-bold tracking-[-0.03em] text-slate-900 sm:text-5xl lg:text-6xl"
            >
              Learn from
              <br />
              <span className="bg-gradient-to-r from-[#6D4AFF] via-[#4F46E5] to-[#0D9488] bg-clip-text text-transparent">
                live cyber
              </span>
              <br />
              attacks.
            </h2>

            <p className="max-w-[460px] text-[15px] leading-relaxed font-normal text-slate-600 sm:text-base">
              Join live classes via{" "}
              <span className="font-medium text-[#0D9488]">Zoom</span> and{" "}
              <span className="font-medium text-[#0D9488]">Google Meet</span>{" "}
              and build active cyber defence skills.
            </p>

            <div className="flex flex-wrap items-center gap-4 pt-2">
              <Link
                href="/live"
                className="clx-pill-btn inline-flex items-center gap-2 px-6 py-3"
              >
                <Video className="h-4 w-4" />
                OPEN LIVE CLASS
              </Link>
              <Link
                href="/material"
                className="rounded-full border border-slate-300 bg-white/90 px-5 py-2.5 text-[11px] font-semibold tracking-[0.16em] text-slate-700 uppercase shadow-sm transition hover:border-[#6D4AFF] hover:text-[#6D4AFF]"
              >
                MATERIAL
              </Link>
            </div>
          </div>
        </section>

        {/* 2. MATERIAL SECTION — 3D PADLOCK */}
        <section
          id="material"
          className="mx-auto flex min-h-[92vh] max-w-[1320px] items-center px-6 py-24 sm:px-10"
        >
          <div className="clx-reveal ml-auto max-w-[540px] space-y-5">
            <p className="text-[11px] font-semibold tracking-[0.22em] text-[#D97706] uppercase dark:text-[#F2B84B]">
              STUDY MATERIAL · RECORDED LECTURES · LAB GUIDES
            </p>
            <h2
              style={{ fontFamily: "var(--font-syne), var(--font-inter), sans-serif" }}
              className="text-4xl leading-[1.08] font-bold tracking-[-0.03em] text-slate-900 sm:text-5xl lg:text-6xl"
            >
              Recorded lectures
              <br />
              <span className="bg-gradient-to-r from-[#6D4AFF] via-[#4F46E5] to-[#0D9488] bg-clip-text text-transparent">
                &amp; study material
              </span>
            </h2>
            <p className="text-[15px] leading-relaxed text-slate-600">
              Stream recorded lectures and unlock PDF cheat sheets, slide decks,
              and lab guides anytime.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link
                href="/material"
                className="clx-pill-btn inline-flex items-center gap-2 px-6 py-3"
              >
                <Play className="h-3.5 w-3.5" />
                OPEN STUDY MATERIAL
              </Link>
              <Link
                href="/live"
                className="inline-flex items-center gap-2 rounded-full border border-slate-300 bg-white/90 px-5 py-3 text-[11px] font-semibold tracking-[0.14em] text-slate-700 uppercase shadow-sm hover:border-[#6D4AFF] dark:border-white/15 dark:bg-transparent dark:text-white/80 dark:hover:border-white/40"
              >
                <FileText className="h-3.5 w-3.5 text-[#D97706] dark:text-[#F2B84B]" />
                LIVE CLASS PASS
              </Link>
            </div>
          </div>
        </section>
          </>
        )}

        {/* 3. LOGIN SECTION — Swirling 3D NEBULA */}
        <section
          id="login-portal"
          className="mx-auto flex min-h-[72vh] max-w-[920px] flex-col items-center justify-center px-6 py-20 text-center"
        >
          <div className="clx-reveal space-y-6">
            <h2
              style={{ fontFamily: "var(--font-syne), var(--font-inter), sans-serif" }}
              className="text-4xl leading-[1.12] font-bold tracking-[-0.03em] text-slate-900 sm:text-6xl"
            >
              Verified access to
              <br />
              <span className="bg-gradient-to-r from-[#6D4AFF] via-[#4F46E5] to-[#0D9488] bg-clip-text text-transparent">
                Learnkot Portal.
              </span>
            </h2>
            <p className="mx-auto max-w-[500px] text-[15px] text-slate-600">
              {signedInUser
                ? `Welcome back, ${signedInUser.name}.`
                : "Sign in with Google to unlock Courses, Live Class, and Material."}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-4 pt-2">
              {signedInUser ? (
                <>
                  <Link
                    href="/courses"
                    className="rounded-full border border-slate-300 bg-white/90 px-6 py-3 text-[11px] font-semibold tracking-[0.16em] text-slate-700 uppercase shadow-sm transition hover:border-[#6D4AFF] hover:text-[#6D4AFF]"
                  >
                    <BookOpen className="mr-1.5 inline h-4 w-4" />
                    COURSES
                  </Link>
                  <Link
                    href="/live"
                    className="clx-pill-btn inline-flex items-center gap-2 px-7 py-3"
                  >
                    <Video className="h-4 w-4" />
                    OPEN LIVE CLASS
                  </Link>
                  <Link
                    href="/material"
                    className="rounded-full border border-slate-300 bg-white/90 px-6 py-3 text-[11px] font-semibold tracking-[0.16em] text-slate-700 uppercase shadow-sm transition hover:border-[#6D4AFF] hover:text-[#6D4AFF]"
                  >
                    OPEN MATERIAL
                  </Link>
                  <Link
                    href="/student"
                    className="rounded-full border border-[#6D4AFF]/30 bg-[#6D4AFF]/10 px-6 py-3 text-[11px] font-semibold tracking-[0.16em] text-[#6D4AFF] uppercase transition hover:bg-[#6D4AFF]/15"
                  >
                    <ShieldCheck className="mr-1.5 inline h-4 w-4" />
                    STUDENT PORTAL
                  </Link>
                </>
              ) : (
                <Link
                  href="/login?next=/"
                  className="clx-pill-btn inline-flex items-center gap-2 px-7 py-3"
                >
                  <User className="h-4 w-4" />
                  SIGN IN WITH GOOGLE
                </Link>
              )}
            </div>
          </div>
        </section>
      </main>

      {/* Clean White Footer */}
      <footer className="relative z-10 border-t border-slate-200 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1320px] flex-col items-center justify-between gap-4 px-6 py-5 text-[11px] text-slate-500 sm:flex-row sm:px-10">
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <CyberLynxLogoMark size={18} />
            <span className="font-semibold tracking-tight text-slate-800">
              Learn<span className="text-[#6D4AFF]">kot</span>
            </span>
            <span className="text-slate-300">·</span>
            <a
              href="https://www.instagram.com/sai_dongare22?cnvx=NGxjNGE5YmFhMHh2"
              target="_blank"
              rel="noopener noreferrer"
              style={{ fontFamily: "var(--font-playfair), var(--font-syne), Georgia, serif" }}
              className="bg-gradient-to-r from-[#6D4AFF] via-[#4F46E5] to-[#0D9488] bg-clip-text text-[13px] font-semibold italic tracking-[0.03em] text-transparent transition-opacity hover:opacity-80"
            >
              Sai Dongare
            </a>
            <span className="text-slate-300">·</span>
            <p className="text-[11px] text-slate-500">
              © {new Date().getFullYear()} All rights reserved.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-6 tracking-[0.16em] uppercase">
            <Link href="/" className="hover:text-slate-900">
              Home
            </Link>
            <Link href="/courses" className="hover:text-slate-900">
              Courses
            </Link>
            <Link href="/live" className="hover:text-slate-900">
              Live Class
            </Link>
            <Link href="/material" className="hover:text-slate-900">
              Material
            </Link>
            <Link href="/login" className="hover:text-slate-900">
              Login
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
