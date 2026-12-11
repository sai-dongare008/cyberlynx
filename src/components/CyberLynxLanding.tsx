"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ExternalLink,
  Github,
  Linkedin,
  Lock,
  Play,
  Shield,
  Video,
  FileText,
} from "lucide-react";
import {
  CyberLynxCanvas,
  MorphSceneState,
} from "@/components/three/CyberLynxCanvas";
import { CyberLynxNav } from "@/components/CyberLynxNav";
import { CheckoutModal } from "@/components/CheckoutModal";
import {
  COURSES_CATALOG,
  PRICING_TIERS,
} from "@/lib/cyberlynx-data";
import { PlanType } from "@/lib/db";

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

  const [courseIdx, setCourseIdx] = useState(0);
  const [currency, setCurrency] = useState<"INR" | "USD">("INR");
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [checkoutCourse, setCheckoutCourse] = useState("ethical-hacking");
  const [checkoutPlan, setCheckoutPlan] = useState<PlanType>("ONE_TIME");
  const courseCarouselRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) return;

    // Smooth scrolling via Lenis synced to GSAP ScrollTrigger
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

      // Helper to create smooth scroll-triggered morph transitions per section
      const transitions: Array<{
        trigger: string;
        morphIndex: number;
        dispersion: number;
        offsetX: number;
        offsetY: number;
        scale: number;
        spinSpeed: number;
      }> = [
        { trigger: "#hero", morphIndex: 0, dispersion: 0, offsetX: 1.95, offsetY: 0.05, scale: 1.05, spinSpeed: 0.16 },
        { trigger: "#live-attacks", morphIndex: 1, dispersion: 0, offsetX: -1.95, offsetY: 0.0, scale: 1.02, spinSpeed: 0.14 },
        { trigger: "#manifesto", morphIndex: 1.35, dispersion: 0.92, offsetX: 0.0, offsetY: 0.15, scale: 1.05, spinSpeed: 0.08 },
        { trigger: "#train-anytime", morphIndex: 2, dispersion: 0, offsetX: 1.9, offsetY: 0.0, scale: 1.05, spinSpeed: 0.2 },
        { trigger: "#courses", morphIndex: 3, dispersion: 0, offsetX: 1.85, offsetY: 0.08, scale: 1.08, spinSpeed: 0.15 },
        { trigger: "#pricing", morphIndex: 4.35, dispersion: 0.45, offsetX: 0.0, offsetY: -0.1, scale: 0.95, spinSpeed: 0.14 },
        { trigger: "#final-cta", morphIndex: 5, dispersion: 0, offsetX: 0.0, offsetY: 0.0, scale: 1.15, spinSpeed: 0.25 },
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

      // Fade and slide-in for section copy blocks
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

  function openCheckout(courseSlug: string, planType: PlanType = "ONE_TIME") {
    setCheckoutCourse(courseSlug);
    setCheckoutPlan(planType);
    setCheckoutOpen(true);
  }

  function stepCourse(dir: -1 | 1) {
    const next = (courseIdx + dir + COURSES_CATALOG.length) % COURSES_CATALOG.length;
    setCourseIdx(next);
    const track = courseCarouselRef.current;
    if (track) {
      const card = track.children[next] as HTMLElement | undefined;
      card?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
    }
  }

  return (
    <div className="relative min-h-screen bg-[#05040A] text-white">
      {/* Fixed Full-Screen Morphing WebGL Particle Canvas */}
      <CyberLynxCanvas sceneStateRef={sceneStateRef} />

      {/* Tiny Top Navbar */}
      <CyberLynxNav onEnrolClick={() => openCheckout("ethical-hacking", "ONE_TIME")} />

      <main id="main-content" className="relative z-10">
        {/* 1. HERO — Glowing 3D SHIELD on right, left-aligned typography */}
        <section
          id="hero"
          className="mx-auto flex min-h-screen max-w-[1320px] items-center px-6 pt-24 pb-16 sm:px-10"
        >
          <div className="max-w-[560px] space-y-6">
            <h1 className="text-[46px] leading-[1.03] font-light tracking-[-0.03em] text-white sm:text-[64px] lg:text-[74px]">
              Unlock
              <br />
              your cyber
              <br />
              defence.
            </h1>

            <p className="text-[11px] font-semibold tracking-[0.22em] text-[#F2B84B] uppercase">
              STOP READING ABOUT HACKS. START STOPPING THEM.
            </p>

            <p className="max-w-[460px] text-[15px] leading-relaxed font-light text-white/75 sm:text-base">
              Plug into live instructor-led attack labs on Zoom &amp; Google Meet,
              stream watermarked recorded deep-dives anytime, and earn
              QR-verified cybersecurity credentials built for active defence.
            </p>

            <div className="flex flex-wrap items-center gap-4 pt-2">
              <button
                type="button"
                onClick={() => openCheckout("ethical-hacking", "ONE_TIME")}
                className="clx-pill-btn px-6 py-3"
              >
                ENROL NOW
              </button>
              <Link
                href="/#courses"
                className="rounded-full border border-white/15 px-5 py-2.5 text-[11px] font-medium tracking-[0.16em] text-white/80 uppercase transition hover:border-[#2EE6C5]/60 hover:text-[#2EE6C5]"
              >
                EXPLORE COURSES
              </Link>
            </div>
          </div>
        </section>

        {/* 2. "Learn from live attacks" — 3D PADLOCK on left, text on right */}
        <section
          id="live-attacks"
          className="mx-auto flex min-h-[92vh] max-w-[1320px] items-center px-6 py-24 sm:px-10"
        >
          <div className="clx-reveal ml-auto max-w-[520px] space-y-5">
            <p className="text-[11px] font-semibold tracking-[0.22em] text-[#F2B84B] uppercase">
              WHY CYBERLYNX · LIVE BATTLEROOMS
            </p>
            <h2 className="text-4xl leading-[1.08] font-light tracking-[-0.03em] text-white sm:text-5xl lg:text-6xl">
              Learn from
              <br />
              live attacks
            </h2>
            <p className="text-[15px] leading-relaxed font-light text-white/75">
              Every cohort runs interactive live classes via server-authenticated{" "}
              <span className="text-[#2EE6C5]">Zoom Meeting SDK</span> and{" "}
              <span className="text-[#2EE6C5]">Google Meet</span> sessions.
              Watch real-time Active Directory Kerberoasting, OAuth2 token hijacks,
              and cloud IAM escalations unfold—then write the detection rule together.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link
                href="/live"
                className="clx-pill-btn inline-flex items-center gap-2 px-5 py-2.5"
              >
                <Video className="h-3.5 w-3.5" />
                Live Class Calendar
              </Link>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3.5 py-2 text-[11px] text-white/65">
                <Lock className="h-3.5 w-3.5 text-[#F2B84B]" />
                Verified Enrollment Gated
              </span>
            </div>
          </div>
        </section>

        {/* 3. Full-width Centred Text Moment (Dispersed Ambient Particles) */}
        <section
          id="manifesto"
          className="mx-auto flex min-h-[115vh] max-w-[820px] flex-col justify-center space-y-24 px-6 py-32 text-center sm:px-10"
        >
          <p className="clx-reveal text-2xl leading-[1.35] font-light tracking-[-0.02em] text-white/95 sm:text-4xl">
            Most cybersecurity courses are recorded once, packed with static
            slides, and already outdated before you finish module two.
          </p>
          <p className="clx-reveal text-xl leading-[1.45] font-light tracking-[-0.015em] text-white/80 sm:text-3xl">
            Adversaries rewrite playbooks weekly. Legacy platforms leave you
            memorizing textbook ports while cloud IAM, API race conditions, and
            live ransomware move past you.
          </p>
          <p className="clx-reveal text-xl leading-[1.45] font-light tracking-[-0.015em] text-[#2EE6C5] sm:text-3xl">
            CyberLynx updates labs every cohort—combining live instructor battle
            rooms with encrypted, continuously refreshed modules.
          </p>
        </section>

        {/* 4. "Train anytime" — 3D KEY on right, text on left */}
        <section
          id="train-anytime"
          className="mx-auto flex min-h-[92vh] max-w-[1320px] items-center px-6 py-24 sm:px-10"
        >
          <div className="clx-reveal max-w-[540px] space-y-5">
            <p className="text-[11px] font-semibold tracking-[0.22em] text-[#F2B84B] uppercase">
              RECORDED LABS · MATERIAL · QUIZZES
            </p>
            <h2 className="text-4xl leading-[1.08] font-light tracking-[-0.03em] text-white sm:text-5xl lg:text-6xl">
              Train anytime,
              <br />
              anywhere
            </h2>
            <p className="text-[15px] leading-relaxed font-light text-white/75">
              Missed a live session? Replay chapter-indexed HD lectures with
              variable speed control, timestamp resume, and dynamic student-email
              watermarks served over short-lived signed URLs. Unlock downloadable
              PDF cheat sheets, slide decks, lab guides, and auto-graded quizzes.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link
                href="/learn/ethical-hacking"
                className="clx-pill-btn inline-flex items-center gap-2 px-5 py-2.5"
              >
                <Play className="h-3.5 w-3.5" />
                Preview Course Player
              </Link>
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-2 rounded-full border border-white/15 px-4 py-2.5 text-[11px] font-medium tracking-[0.14em] text-white/80 uppercase hover:border-white/40"
              >
                <FileText className="h-3.5 w-3.5 text-[#F2B84B]" />
                Student Portal
              </Link>
            </div>
          </div>
        </section>

        {/* 5. COURSES — 3D NETWORK GLOBE + Horizontal 8-Course Carousel with Purple Circle Arrows */}
        <section
          id="courses"
          className="mx-auto min-h-screen max-w-[1320px] px-6 py-28 sm:px-10"
        >
          <div className="clx-reveal mb-12 flex flex-col justify-between gap-6 md:flex-row md:items-end">
            <div className="max-w-[540px] space-y-4">
              <p className="text-[11px] font-semibold tracking-[0.22em] text-[#F2B84B] uppercase">
                2 SPECIALIZED TRACKS · LIVE + RECORDED
              </p>
              <h2 className="text-4xl leading-[1.08] font-light tracking-[-0.03em] text-white sm:text-5xl lg:text-6xl">
                Build a sharper
                <br />
                security career
              </h2>
              <p className="text-[15px] font-light text-white/70">
                Master Ethical Hacking and Web App Pentesting with live attack
                labs, or unlock full access with our Monthly &amp; Annual passes.
              </p>
            </div>

            {/* Purple/Teal Circular Slider Controls matching video */}
            <div className="flex items-center gap-3">
              <button
                type="button"
                aria-label="Previous course"
                onClick={() => stepCourse(-1)}
                className="flex h-11 w-11 items-center justify-center rounded-full bg-[#7B5CFA] text-white transition hover:scale-105 hover:bg-[#8E72FF]"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Next course"
                onClick={() => stepCourse(1)}
                className="flex h-11 w-11 items-center justify-center rounded-full bg-[#2EE6C5] text-[#05040A] transition hover:scale-105 hover:bg-[#52F3D7]"
              >
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div
            ref={courseCarouselRef}
            className="flex snap-x snap-mandatory gap-5 overflow-x-auto pb-6 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {COURSES_CATALOG.map((course, idx) => (
              <article
                key={course.id}
                onClick={() => setCourseIdx(idx)}
                className={`clx-glass flex w-[310px] shrink-0 snap-center flex-col justify-between rounded-2xl p-6 transition-all duration-300 sm:w-[350px] ${
                  idx === courseIdx
                    ? "border-[#7B5CFA]/70 shadow-[0_0_40px_rgba(123,92,250,0.22)]"
                    : "border-white/10 opacity-85 hover:opacity-100"
                }`}
              >
                <div>
                  <div className="mb-4 flex items-center justify-between text-[10px] font-semibold tracking-[0.18em] uppercase">
                    <span style={{ color: course.accent }}>{course.category}</span>
                    <span className="rounded-full border border-white/10 px-2.5 py-0.5 text-white/60">
                      {course.level} · {course.durationWeeks}w
                    </span>
                  </div>
                  <h3 className="text-2xl font-light tracking-tight text-white">
                    {course.title}
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-white/65">
                    {course.subtitle}
                  </p>
                  <p className="mt-3 text-[13px] leading-relaxed font-light text-white/75">
                    {course.description}
                  </p>
                </div>

                <div className="mt-6 border-t border-white/10 pt-4">
                  <div className="mb-3 flex items-center justify-between text-xs text-white/65">
                    <span>{course.batchName}</span>
                    <span className="font-mono text-[#F2B84B]">
                      {currency === "INR"
                        ? `₹${course.priceInr.toLocaleString("en-IN")}`
                        : `$${course.priceUsd}`}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openCheckout(course.slug, "ONE_TIME");
                      }}
                      className="clx-pill-btn flex-1 py-2"
                    >
                      Enrol
                    </button>
                    <Link
                      href={`/courses/${course.slug}`}
                      onClick={(e) => e.stopPropagation()}
                      className="rounded-full border border-white/15 px-3.5 py-2 text-[11px] font-medium tracking-wider text-white/80 uppercase hover:border-white/40"
                    >
                      Syllabus
                    </Link>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* 6. PRICING & SECURE CHECKOUT */}
        <section
          id="pricing"
          className="mx-auto max-w-[1320px] px-6 py-28 sm:px-10"
        >
          <div className="clx-reveal mb-12 flex flex-col justify-between gap-6 md:flex-row md:items-end">
            <div className="space-y-3">
              <p className="text-[11px] font-semibold tracking-[0.22em] text-[#F2B84B] uppercase">
                INSTANT QR PAYMENT · CARDS · EMI · GLOBAL CHECKOUT
              </p>
              <h2 className="text-4xl font-light tracking-[-0.03em] text-white sm:text-5xl">
                Transparent pricing,
                <br />
                verified access
              </h2>
            </div>

            <div className="inline-flex items-center rounded-full border border-white/15 bg-white/5 p-1">
              <button
                type="button"
                onClick={() => setCurrency("INR")}
                className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                  currency === "INR" ? "bg-[#7B5CFA] text-white" : "text-white/65"
                }`}
              >
                INR (₹)
              </button>
              <button
                type="button"
                onClick={() => setCurrency("USD")}
                className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                  currency === "USD" ? "bg-[#2EE6C5] text-[#05040A]" : "text-white/65"
                }`}
              >
                USD ($)
              </button>
            </div>
          </div>

          <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-4">
            {PRICING_TIERS.map((tier) => (
              <div
                key={tier.id}
                className={`clx-glass flex flex-col justify-between rounded-2xl p-7 transition ${
                  tier.highlighted
                    ? "border-[#7B5CFA]/70 shadow-[0_0_50px_rgba(123,92,250,0.22)]"
                    : "border-white/10"
                }`}
              >
                <div>
                  <div className="mb-4 flex items-center justify-between">
                    <span className="text-[10px] font-semibold tracking-[0.2em] text-[#F2B84B] uppercase">
                      {tier.badge}
                    </span>
                    <Shield className="h-4 w-4 text-[#2EE6C5]" />
                  </div>
                  <h3 className="text-2xl font-light text-white">{tier.name}</h3>
                  <div className="mt-4 flex items-baseline gap-2">
                    <span className="text-4xl font-light tracking-tight text-white">
                      {currency === "INR"
                        ? `₹${tier.priceInr.toLocaleString("en-IN")}`
                        : `$${tier.priceUsd}`}
                    </span>
                    <span className="text-xs text-white/55">{tier.cadence}</span>
                  </div>
                  <p className="mt-3 text-sm font-light text-white/70">
                    {tier.description}
                  </p>

                  <ul className="mt-6 space-y-2.5 text-xs text-white/80">
                    {tier.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2">
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#2EE6C5]" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-8 space-y-2">
                  <button
                    type="button"
                    onClick={() => openCheckout("ethical-hacking", tier.planType)}
                    className="clx-pill-btn w-full py-3"
                  >
                    Checkout Securely
                  </button>
                  <p className="text-center text-[10px] text-white/45">
                    Use code <span className="font-mono text-[#F2B84B]">CYBER20</span> for 20% off · Auto GST Invoice PDF
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* 9. FINAL CALL TO ACTION — Centered over swirling Nebula */}
        <section
          id="final-cta"
          className="mx-auto flex min-h-[82vh] max-w-[920px] flex-col items-center justify-center px-6 py-28 text-center"
        >
          <div className="clx-reveal space-y-7">
            <h2 className="text-4xl leading-[1.12] font-light tracking-[-0.03em] text-white sm:text-6xl">
              Your career has an answer.
              <br />
              Start with CyberLynx.
            </h2>
            <div>
              <button
                type="button"
                onClick={() => openCheckout("ethical-hacking", "ONE_TIME")}
                className="clx-pill-btn px-8 py-3.5"
              >
                JOIN THE NEXT COHORT
              </button>
            </div>
          </div>
        </section>
      </main>

      {/* 10. FOOTER */}
      <footer className="relative z-10 border-t border-white/[0.06] bg-[#05040A]/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1320px] flex-col items-center justify-between gap-4 px-6 py-6 text-[11px] text-white/50 sm:flex-row sm:px-10">
          <p>© {new Date().getFullYear()} CyberLynx Security Labs Pvt. Ltd. All rights reserved.</p>

          <div className="flex flex-wrap items-center justify-center gap-6 tracking-[0.16em] uppercase">
            <Link href="/legal/privacy" className="hover:text-white">
              Privacy
            </Link>
            <Link href="/legal/terms" className="hover:text-white">
              Terms
            </Link>
            <Link href="/legal/refund-policy" className="hover:text-white">
              Refund Policy
            </Link>
            <Link href="/verify/CLX-2026-ETH-8841" className="text-[#2EE6C5] hover:underline">
              Verify Cert
            </Link>
          </div>

          <div className="flex items-center gap-4 text-white/60">
            <a href="https://linkedin.com" target="_blank" rel="noreferrer" aria-label="LinkedIn" className="hover:text-white">
              <Linkedin className="h-4 w-4" />
            </a>
            <a href="https://github.com" target="_blank" rel="noreferrer" aria-label="GitHub" className="hover:text-white">
              <Github className="h-4 w-4" />
            </a>
            <a href="https://x.com" target="_blank" rel="noreferrer" aria-label="Twitter" className="hover:text-white">
              <ExternalLink className="h-4 w-4" />
            </a>
          </div>
        </div>
      </footer>

      <CheckoutModal
        open={checkoutOpen}
        onClose={() => setCheckoutOpen(false)}
        defaultCourseSlug={checkoutCourse}
        defaultPlanType={checkoutPlan}
        defaultCurrency={currency}
      />
    </div>
  );
}
