"use client";

import dynamic from "next/dynamic";
import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowDownRight,
  Download,
  Lightbulb,
  RefreshCw,
  Shield,
} from "lucide-react";
import { DAILY_CYBER_TIPS, SITE_PROFILE } from "@/data/portfolio";
import { useDeviceCapabilities } from "@/hooks/useDeviceCapabilities";

const LiquidBlobsCanvas = dynamic(
  () => import("@/components/three/LiquidBlobsCanvas"),
  {
    ssr: false,
    loading: () => (
      <div
        aria-hidden="true"
        className="absolute inset-0 flex items-center justify-center"
      >
        <div className="h-72 w-72 rounded-full bg-[radial-gradient(circle,rgba(91,108,255,0.35),rgba(255,122,69,0.28)_50%,transparent_72%)] blur-3xl" />
      </div>
    ),
  }
);

function getDaySeedIndex(): number {
  const now = new Date();
  const daysSinceEpoch = Math.floor(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) /
      86400000
  );
  return daysSinceEpoch % DAILY_CYBER_TIPS.length;
}

export default function HeroSection() {
  const { isMobile, prefersReducedMotion, mounted } = useDeviceCapabilities();
  const defaultTipIndex = useMemo(() => getDaySeedIndex(), []);
  const [tipOffset, setTipOffset] = useState(0);

  const activeTip =
    DAILY_CYBER_TIPS[(defaultTipIndex + tipOffset) % DAILY_CYBER_TIPS.length];

  return (
    <section
      id="hero"
      className="relative flex min-h-screen items-center overflow-hidden pt-28 pb-20 sm:pt-36"
    >
      {/* Ambient glowing radial backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_22%_28%,rgba(255,122,69,0.16),transparent_42%),radial-gradient(circle_at_78%_65%,rgba(91,108,255,0.18),transparent_45%)]"
      />

      {/* Lazy-loaded 3D Iridescent Liquid Blobs */}
      {mounted && (
        <LiquidBlobsCanvas
          isMobile={isMobile}
          prefersReducedMotion={prefersReducedMotion}
        />
      )}

      {/* Huge bold headline overlapping 3D blobs */}
      <div className="relative z-10 mx-auto w-full max-w-6xl px-5 sm:px-8">
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, ease: "easeOut" }}
          className="max-w-4xl"
        >
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/15 bg-black/55 px-4 py-1.5 backdrop-blur-md">
            <Shield className="h-3.5 w-3.5 text-[#FF7A45]" />
            <span className="font-mono text-xs tracking-[0.18em] text-zinc-200 uppercase">
              Cybersecurity Portfolio &amp; Interactive Lab
            </span>
          </div>

          <h1 className="font-heading text-5xl leading-[0.94] font-extrabold tracking-tight text-white drop-shadow-[0_10px_40px_rgba(0,0,0,0.85)] sm:text-7xl md:text-8xl lg:text-[7rem]">
            Protect{" "}
            <span className="text-glow-gradient block sm:inline">
              Your Data
            </span>
          </h1>

          <p className="mt-6 max-w-2xl text-lg leading-relaxed text-zinc-200 sm:text-xl">
            <span className="font-semibold text-white">
              {SITE_PROFILE.displayName}
            </span>
            , Cybersecurity{" "}
            <span className="rounded-md border border-[#FF7A45]/35 bg-[#FF7A45]/10 px-2 py-0.5 text-base font-medium text-[#FF7A45]">
              {SITE_PROFILE.role}
            </span>
          </p>

          <div className="mt-9 flex flex-wrap items-center gap-4">
            <a
              href="#projects"
              className="group inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#FF7A45] to-[#5B6CFF] px-7 py-3.5 font-heading text-sm font-semibold tracking-wider text-white shadow-[0_0_30px_rgba(255,122,69,0.4)] transition hover:scale-[1.03] hover:shadow-[0_0_40px_rgba(91,108,255,0.6)]"
            >
              View Projects
              <ArrowDownRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 group-hover:translate-y-0.5" />
            </a>

            <a
              href={SITE_PROFILE.resumePath}
              download="Sai-Dongare-Resume-Placeholder.txt"
              className="glass-pill inline-flex items-center gap-2 rounded-full px-7 py-3.5 font-heading text-sm font-semibold tracking-wider text-white transition hover:border-white/30 hover:bg-white/10"
            >
              <Download className="h-4 w-4 text-[#5B6CFF]" />
              Download Resume
            </a>
          </div>
        </motion.div>

        {/* Daily Cybersecurity Tip */}
        <motion.aside
          aria-label="Daily Cybersecurity Tip"
          initial={prefersReducedMotion ? false : { opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.75, delay: 0.15, ease: "easeOut" }}
          className="glass-panel iridescent-border mt-14 max-w-2xl rounded-3xl p-5 sm:p-6"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#5B6CFF]/15 text-[#5B6CFF]">
                <Lightbulb className="h-4 w-4" />
              </span>
              <div>
                <span className="font-mono text-[11px] tracking-[0.2em] text-[#FF7A45] uppercase">
                  Daily Cybersecurity Tip · {activeTip.tag}
                </span>
                <h2 className="font-heading text-base font-semibold text-white">
                  {activeTip.title}
                </h2>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setTipOffset((prev) => prev + 1)}
              aria-label="Cycle next security tip"
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1 font-mono text-[11px] text-zinc-300 transition hover:border-[#5B6CFF]/60 hover:text-white"
            >
              <RefreshCw className="h-3 w-3" />
              Next tip
            </button>
          </div>
          <p className="mt-2.5 text-sm leading-relaxed text-zinc-300">
            {activeTip.detail}
          </p>
        </motion.aside>
      </div>
    </section>
  );
}
