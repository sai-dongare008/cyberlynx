"use client";

import React, { useEffect, useRef } from "react";
import Link from "next/link";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import {
  FileText,
  Lock,
  Play,
  ShieldCheck,
  User,
  Video,
} from "lucide-react";
import {
  CyberLynxCanvas,
  MorphSceneState,
} from "@/components/three/CyberLynxCanvas";
import { CyberLynxNav } from "@/components/CyberLynxNav";

gsap.registerPlugin(ScrollTrigger);

export default function CyberLynxLanding() {
  const sceneStateRef = useRef<MorphSceneState>({
    morphIndex: 0,
    dispersion: 0,
    offsetX: 1.95,
    offsetY: 0.05,
    scale: 1.05,
    spinSpeed: 0.16,
  });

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
        { trigger: "#live-class", morphIndex: 0, dispersion: 0, offsetX: 1.95, offsetY: 0.05, scale: 1.05, spinSpeed: 0.16 },
        { trigger: "#material", morphIndex: 1, dispersion: 0, offsetX: -1.95, offsetY: 0.0, scale: 1.04, spinSpeed: 0.15 },
        { trigger: "#login-portal", morphIndex: 2, dispersion: 0, offsetX: 0.0, offsetY: 0.0, scale: 1.1, spinSpeed: 0.2 },
      ];

      transitions.forEach((step) => {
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

    return () => {
      ctx.revert();
      gsap.ticker.remove(tick);
      lenis.destroy();
    };
  }, []);

  return (
    <div className="relative min-h-screen bg-[#05040A] text-white">
      {/* Fixed Full-Screen Morphing WebGL Particle Canvas */}
      <CyberLynxCanvas sceneStateRef={sceneStateRef} />

      {/* Top Navbar — Live Class, Material, Login only */}
      <CyberLynxNav />

      <main id="main-content" className="relative z-10">
        {/* 1. LIVE CLASS SECTION — Glowing 3D SHIELD */}
        <section
          id="live-class"
          className="mx-auto flex min-h-screen max-w-[1320px] items-center px-6 pt-24 pb-16 sm:px-10"
        >
          <div className="max-w-[560px] space-y-6">
            <p className="text-[11px] font-semibold tracking-[0.22em] text-[#F2B84B] uppercase">
              LIVE CLASSES · ZOOM &amp; GOOGLE MEET
            </p>
            <h1 className="text-[46px] leading-[1.03] font-light tracking-[-0.03em] text-white sm:text-[64px] lg:text-[72px]">
              Learn from
              <br />
              live cyber
              <br />
              attacks.
            </h1>

            <p className="max-w-[460px] text-[15px] leading-relaxed font-light text-white/75 sm:text-base">
              Join instructor-led live classes via server-authenticated{" "}
              <span className="text-[#2EE6C5]">Zoom</span> and{" "}
              <span className="text-[#2EE6C5]">Google Meet</span> sessions. Watch
              real-time attack labs unfold and build active defence skills.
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
                href="/login"
                className="rounded-full border border-white/15 px-5 py-2.5 text-[11px] font-medium tracking-[0.16em] text-white/80 uppercase transition hover:border-[#2EE6C5]/60 hover:text-[#2EE6C5]"
              >
                LOGIN TO JOIN
              </Link>
            </div>
          </div>
        </section>

        {/* 2. MATERIAL SECTION — Glowing 3D PADLOCK */}
        <section
          id="material"
          className="mx-auto flex min-h-[92vh] max-w-[1320px] items-center px-6 py-24 sm:px-10"
        >
          <div className="clx-reveal ml-auto max-w-[540px] space-y-5">
            <p className="text-[11px] font-semibold tracking-[0.22em] text-[#F2B84B] uppercase">
              STUDY MATERIAL · RECORDED LECTURES · LAB GUIDES
            </p>
            <h2 className="text-4xl leading-[1.08] font-light tracking-[-0.03em] text-white sm:text-5xl lg:text-6xl">
              Recorded lectures
              <br />
              &amp; study material
            </h2>
            <p className="text-[15px] leading-relaxed font-light text-white/75">
              Stream chapter-indexed HD recordings with speed controls, resume
              tracking, and dynamic watermarks, plus unlock protected PDF cheat
              sheets, slide decks, and lab guides anytime.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link
                href="/learn/ethical-hacking"
                className="clx-pill-btn inline-flex items-center gap-2 px-5 py-2.5"
              >
                <Play className="h-3.5 w-3.5" />
                Open Ethical Hacking Material
              </Link>
              <Link
                href="/learn/web-app-pentesting"
                className="inline-flex items-center gap-2 rounded-full border border-white/15 px-4 py-2.5 text-[11px] font-medium tracking-[0.14em] text-white/80 uppercase hover:border-white/40"
              >
                <FileText className="h-3.5 w-3.5 text-[#F2B84B]" />
                Web App Pentesting
              </Link>
            </div>
          </div>
        </section>

        {/* 3. LOGIN SECTION — Glowing 3D KEY */}
        <section
          id="login-portal"
          className="mx-auto flex min-h-[84vh] max-w-[920px] flex-col items-center justify-center px-6 py-28 text-center"
        >
          <div className="clx-reveal space-y-6">
            <p className="text-[11px] font-semibold tracking-[0.22em] text-[#F2B84B] uppercase">
              MOBILE NUMBER · EMAIL · PASSWORD AUTHENTICATION
            </p>
            <h2 className="text-4xl leading-[1.12] font-light tracking-[-0.03em] text-white sm:text-6xl">
              Verified access to
              <br />
              CyberLynx Portal.
            </h2>
            <p className="mx-auto max-w-[500px] text-[15px] font-light text-white/70">
              Sign up with your mobile number, email, and password or verify your
              stored database login details to unlock your live classes and
              study material.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-4 pt-2">
              <Link
                href="/login"
                className="clx-pill-btn inline-flex items-center gap-2 px-7 py-3"
              >
                <User className="h-4 w-4" />
                SIGN IN / REGISTER
              </Link>
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-2 rounded-full border border-white/15 px-5 py-3 text-[11px] font-medium tracking-[0.16em] text-white/80 uppercase hover:border-[#2EE6C5]/60 hover:text-[#2EE6C5]"
              >
                <ShieldCheck className="h-4 w-4 text-[#2EE6C5]" />
                STUDENT DASHBOARD
              </Link>
            </div>
            <div className="pt-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] text-white/45">
                <Lock className="h-3.5 w-3.5 text-[#F2B84B]" />
                Database-verified sessions · Argon2id + HttpOnly JWT
              </span>
            </div>
          </div>
        </section>
      </main>

      {/* Minimal Footer */}
      <footer className="relative z-10 border-t border-white/[0.06] bg-[#05040A]/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1320px] flex-col items-center justify-between gap-4 px-6 py-6 text-[11px] text-white/50 sm:flex-row sm:px-10">
          <p>© {new Date().getFullYear()} CyberLynx Security Labs Pvt. Ltd.</p>
          <div className="flex flex-wrap items-center justify-center gap-6 tracking-[0.16em] uppercase">
            <Link href="/live" className="hover:text-white">
              Live Class
            </Link>
            <Link href="/learn/ethical-hacking" className="hover:text-white">
              Material
            </Link>
            <Link href="/login" className="hover:text-white">
              Login
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
