"use client";

import { useEffect, useState, useCallback } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ShieldCheck, FastForward } from "lucide-react";

const BOOT_LINES = [
  "BIOS::SECURE_BOOT_VERIFIED [SHA-256 OK]",
  "POLICY::CSP_HEADERS_ENFORCED [STRICT]",
  "KERNEL::MOUNTING_3D_IRIDESCENT_SHADERS...",
  "LAB::CRYPTO_SUBTLE_SANDBOX READY",
  "WELCOME // SAI DONGARE PORTFOLIO ONLINE",
];

const SESSION_KEY = "sai_dongare_boot_seen";

export default function SecureBootOverlay() {
  const [visible, setVisible] = useState(false);
  const [lineIndex, setLineIndex] = useState(0);

  const dismiss = useCallback(() => {
    setVisible(false);
    try {
      sessionStorage.setItem(SESSION_KEY, "1");
    } catch {
      // Ignore storage failures in restricted contexts
    }
  }, []);

  useEffect(() => {
    const prefersReduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    if (prefersReduced) {
      return;
    }

    let alreadySeen = false;
    try {
      alreadySeen = sessionStorage.getItem(SESSION_KEY) === "1";
    } catch {
      alreadySeen = false;
    }

    if (alreadySeen) return;

    const showTimer = window.setTimeout(() => {
      setVisible(true);
    }, 0);

    const stepInterval = window.setInterval(() => {
      setLineIndex((prev) =>
        prev < BOOT_LINES.length - 1 ? prev + 1 : prev
      );
    }, 240);

    const finishTimer = window.setTimeout(() => {
      dismiss();
    }, 1450);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === "Enter" || e.key === " ") {
        dismiss();
      }
    };
    window.addEventListener("keydown", onKeyDown);

    return () => {
      window.clearTimeout(showTimer);
      window.clearInterval(stepInterval);
      window.clearTimeout(finishTimer);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [dismiss]);

  const progress = Math.round(((lineIndex + 1) / BOOT_LINES.length) * 100);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Secure Boot Sequence"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.35, ease: "easeOut" } }}
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black px-6"
        >
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_30%,rgba(91,108,255,0.16),transparent_45%),radial-gradient(circle_at_70%_70%,rgba(255,122,69,0.16),transparent_45%)]" />

          <div className="glass-panel iridescent-border relative w-full max-w-lg rounded-3xl p-7 sm:p-9">
            <div className="mb-6 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FF7A45]/15 text-[#FF7A45]">
                  <ShieldCheck className="h-5 w-5" />
                </span>
                <div>
                  <p className="font-heading text-xs font-semibold tracking-[0.22em] text-zinc-400">
                    SECURE BOOT
                  </p>
                  <p className="font-heading text-sm font-bold tracking-wider text-white">
                    SAI DONGARE // OS
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={dismiss}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-[#FF7A45]/60 hover:bg-[#FF7A45]/15 hover:text-white"
              >
                <FastForward className="h-3.5 w-3.5" />
                Skip Boot <span className="hidden sm:inline text-zinc-400">[ESC]</span>
              </button>
            </div>

            <div className="space-y-2 rounded-2xl border border-white/10 bg-black/70 p-4 font-mono text-xs">
              {BOOT_LINES.slice(0, lineIndex + 1).map((line, idx) => (
                <div
                  key={line}
                  className={
                    idx === lineIndex ? "text-[#FF7A45]" : "text-zinc-400"
                  }
                >
                  <span className="mr-2 text-[#5B6CFF]">&gt;</span>
                  {line}
                </div>
              ))}
            </div>

            <div className="mt-5">
              <div className="mb-1.5 flex justify-between font-mono text-[11px] text-zinc-400">
                <span>INTEGRITY CHECK</span>
                <span>{progress}%</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                <motion.div
                  className="h-full rounded-full bg-gradient-to-r from-[#FF7A45] to-[#5B6CFF]"
                  initial={{ width: "15%" }}
                  animate={{ width: `${progress}%` }}
                  transition={{ duration: 0.22 }}
                />
              </div>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
