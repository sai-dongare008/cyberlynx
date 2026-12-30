"use client";

import React, { useEffect, useId, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signOut } from "firebase/auth";
import { Menu, X, ShieldCheck, LogOut, User } from "lucide-react";
import { clearCachedCsrfToken, fetchWithAuthRefresh } from "@/lib/client-auth";
import { getFirebaseAuth } from "@/lib/firebase";

interface NavUser {
  id: string;
  name: string;
  email: string;
  role: "STUDENT" | "INSTRUCTOR" | "ADMIN";
}

export function CyberLynxLogoMark({ size = 26 }: { size?: number }) {
  const gradId = useId();
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 28 28"
      fill="none"
      aria-hidden="true"
      className="shrink-0 transition-transform duration-300 group-hover:scale-105"
    >
      <defs>
        <linearGradient id={gradId} x1="2" y1="2" x2="26" y2="26" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#D97706" />
          <stop offset="50%" stopColor="#6D4AFF" />
          <stop offset="100%" stopColor="#0D9488" />
        </linearGradient>
      </defs>
      <path
        d="M14 2.5L24.5 6.8V13.8C24.5 19.6 20 24.4 14 26C8 24.4 3.5 19.6 3.5 13.8V6.8L14 2.5Z"
        stroke={`url(#${gradId})`}
        strokeWidth="1.9"
        fill="rgba(109, 74, 255, 0.14)"
      />
      <path
        d="M14 7.5L19.5 17.5H8.5L14 7.5Z"
        className="stroke-slate-900 dark:stroke-white"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function CyberLynxLogo() {
  return (
    <div className="group flex items-center gap-2.5">
      <Link href="/" className="focus:outline-none" aria-label="Learnkot Home">
        <CyberLynxLogoMark size={28} />
      </Link>
      <div className="flex flex-col">
        <Link
          href="/"
          className="text-[16px] leading-tight font-semibold tracking-[-0.02em] text-slate-900 focus:outline-none"
        >
          Learn<span className="text-[#6D4AFF]">kot</span>
        </Link>
        <a
          href="https://www.instagram.com/sai_dongare22?cnvx=NGxjNGE5YmFhMHh2"
          target="_blank"
          rel="noopener noreferrer"
          style={{ fontFamily: "var(--font-playfair), var(--font-syne), Georgia, serif" }}
          className="-mt-0.5 bg-gradient-to-r from-[#6D4AFF] via-[#4F46E5] to-[#0D9488] bg-clip-text text-[9px] leading-none font-semibold italic tracking-[0.04em] text-transparent transition-opacity hover:opacity-80"
        >
          Sai Dongare
        </a>
      </div>
    </div>
  );
}

export function CyberLynxNav(props: { onEnrolClick?: () => void }) {
  void props.onEnrolClick;
  const router = useRouter();
  const [user, setUser] = useState<NavUser | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    let active = true;
    const syncMe = () => {
      fetchWithAuthRefresh("/api/auth/me")
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (active) setUser(data?.user ?? null);
        })
        .catch(() => {});
    };
    syncMe();
    window.addEventListener("clx-auth-changed", syncMe);
    return () => {
      active = false;
      window.removeEventListener("clx-auth-changed", syncMe);
    };
  }, []);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" }).catch(() => {});
    clearCachedCsrfToken();
    await signOut(getFirebaseAuth()).catch(() => {});
    setUser(null);
    window.dispatchEvent(new Event("clx-auth-changed"));
    router.push("/");
  }

  return (
    <header className="fixed top-0 left-0 right-0 z-50 border-b border-slate-200/80 bg-white/85 backdrop-blur-md dark:border-white/[0.06] dark:bg-[#05040A]/75">
      <div className="mx-auto flex h-16 max-w-[1320px] items-center justify-between px-5 sm:px-8">
        <CyberLynxLogo />

        <nav
          aria-label="Primary Navigation"
          className="hidden items-center gap-6 md:flex"
        >
          <Link
            href="/"
            className="text-[11px] font-semibold tracking-[0.16em] text-slate-600 uppercase transition-colors hover:text-slate-950"
          >
            HOME
          </Link>
          {user && (
            <>
              <Link
                href="/courses"
                className="text-[11px] font-semibold tracking-[0.16em] text-slate-600 uppercase transition-colors hover:text-slate-950"
              >
                COURSES
              </Link>
              <Link
                href="/live"
                className="text-[11px] font-semibold tracking-[0.16em] text-slate-600 uppercase transition-colors hover:text-slate-950"
              >
                LIVE CLASS
              </Link>
              <Link
                href="/material"
                className="text-[11px] font-semibold tracking-[0.16em] text-slate-600 uppercase transition-colors hover:text-slate-950"
              >
                MATERIAL
              </Link>
            </>
          )}

          {user ? (
            <div className="flex items-center gap-2.5">
              <Link
                href="/student"
                className="inline-flex items-center gap-1.5 rounded-full border border-[#6D4AFF]/25 bg-[#6D4AFF]/10 px-3.5 py-1.5 text-[11px] font-semibold tracking-[0.12em] text-[#6D4AFF] uppercase transition hover:bg-[#6D4AFF]/15"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                PORTAL
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                title="Sign out"
                className="rounded-full p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:text-white/60 dark:hover:bg-white/10 dark:hover:text-white"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <Link
              href="/login"
              className="clx-pill-btn inline-flex items-center gap-1.5 px-5 py-2"
            >
              <User className="h-3.5 w-3.5" />
              LOGIN
            </Link>
          )}
        </nav>

        <div className="flex items-center gap-2 md:hidden">
          <button
            type="button"
            aria-label="Toggle Menu"
            onClick={() => setMobileOpen((v) => !v)}
            className="rounded-lg border border-slate-200 bg-white p-2 text-slate-800 dark:border-white/15 dark:bg-transparent dark:text-white"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="border-t border-slate-200 bg-white/95 px-6 py-5 backdrop-blur-xl md:hidden">
          <div className="flex flex-col gap-4">
            <Link
              href="/"
              onClick={() => setMobileOpen(false)}
              className="text-xs font-semibold tracking-[0.16em] text-slate-700 uppercase"
            >
              Home
            </Link>
            {user && (
              <>
                <Link
                  href="/courses"
                  onClick={() => setMobileOpen(false)}
                  className="text-xs font-semibold tracking-[0.16em] text-slate-700 uppercase"
                >
                  Courses
                </Link>
                <Link
                  href="/live"
                  onClick={() => setMobileOpen(false)}
                  className="text-xs font-semibold tracking-[0.16em] text-slate-700 uppercase"
                >
                  Live Class
                </Link>
                <Link
                  href="/material"
                  onClick={() => setMobileOpen(false)}
                  className="text-xs font-semibold tracking-[0.16em] text-slate-700 uppercase"
                >
                  Material
                </Link>
              </>
            )}
            {user ? (
              <>
                <Link
                  href="/student"
                  onClick={() => setMobileOpen(false)}
                  className="clx-pill-btn py-2.5 text-center"
                >
                  Student Portal
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    handleLogout();
                  }}
                  className="rounded-full border border-slate-300 py-2 text-xs font-semibold tracking-wider text-slate-700 uppercase hover:bg-slate-100"
                >
                  Sign Out
                </button>
              </>
            ) : (
              <Link
                href="/login"
                onClick={() => setMobileOpen(false)}
                className="clx-pill-btn py-2.5 text-center"
              >
                Login
              </Link>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
