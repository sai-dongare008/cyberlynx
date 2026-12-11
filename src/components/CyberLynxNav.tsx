"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Menu, X, ShieldCheck, LogOut, User } from "lucide-react";

interface NavUser {
  id: string;
  name: string;
  email: string;
  role: "STUDENT" | "INSTRUCTOR" | "ADMIN";
}

export function CyberLynxLogo() {
  return (
    <Link href="/" className="group flex items-center gap-2.5 focus:outline-none">
      {/* Glowing triangle-shield prism mark matching reference video logo */}
      <svg
        width="26"
        height="26"
        viewBox="0 0 28 28"
        fill="none"
        aria-hidden="true"
        className="transition-transform duration-300 group-hover:scale-105"
      >
        <defs>
          <linearGradient id="clxLogoGrad" x1="2" y1="2" x2="26" y2="26" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#F2B84B" />
            <stop offset="50%" stopColor="#7B5CFA" />
            <stop offset="100%" stopColor="#2EE6C5" />
          </linearGradient>
        </defs>
        <path
          d="M14 2.5L24.5 6.8V13.8C24.5 19.6 20 24.4 14 26C8 24.4 3.5 19.6 3.5 13.8V6.8L14 2.5Z"
          stroke="url(#clxLogoGrad)"
          strokeWidth="1.9"
          fill="rgba(123, 92, 250, 0.14)"
        />
        <path
          d="M14 7.5L19.5 17.5H8.5L14 7.5Z"
          stroke="#FFFFFF"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
      </svg>
      <span className="text-[17px] font-medium tracking-[-0.02em] text-white">
        Cyber<span className="text-[#2EE6C5]">Lynx</span>
      </span>
    </Link>
  );
}

export function CyberLynxNav({ onEnrolClick }: { onEnrolClick?: () => void }) {
  const router = useRouter();
  const [user, setUser] = useState<NavUser | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/me")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data?.user) setUser(data.user);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    router.push("/");
  }

  return (
    <header className="fixed top-0 left-0 right-0 z-50 border-b border-white/[0.04] bg-[#05040A]/65 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[1320px] items-center justify-between px-5 sm:px-8">
        <CyberLynxLogo />

        <nav
          aria-label="Primary Navigation"
          className="hidden items-center gap-7 md:flex"
        >
          <Link
            href="/#courses"
            className="text-[11px] font-medium tracking-[0.18em] text-white/70 uppercase transition-colors hover:text-white"
          >
            COURSES
          </Link>
          <Link
            href="/live"
            className="text-[11px] font-medium tracking-[0.18em] text-white/70 uppercase transition-colors hover:text-white"
          >
            LIVE CLASSES
          </Link>
          <Link
            href="/learn/ethical-hacking"
            className="text-[11px] font-medium tracking-[0.18em] text-white/70 uppercase transition-colors hover:text-white"
          >
            MATERIAL
          </Link>
          <Link
            href="/#pricing"
            className="text-[11px] font-medium tracking-[0.18em] text-white/70 uppercase transition-colors hover:text-white"
          >
            PRICING
          </Link>

          {user ? (
            <div className="flex items-center gap-3">
              <Link
                href={user.role === "ADMIN" ? "/admin" : "/dashboard"}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 text-[11px] font-medium tracking-[0.12em] text-[#2EE6C5] uppercase transition hover:border-[#2EE6C5]/50"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                {user.role === "ADMIN" ? "ADMIN" : "DASHBOARD"}
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                title="Sign out"
                className="rounded-full p-1.5 text-white/60 transition hover:bg-white/10 hover:text-white"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-4">
              <Link
                href="/login"
                className="inline-flex items-center gap-1.5 text-[11px] font-medium tracking-[0.18em] text-white/80 uppercase transition hover:text-white"
              >
                <User className="h-3.5 w-3.5 text-[#F2B84B]" />
                LOGIN
              </Link>
              {onEnrolClick ? (
                <button
                  type="button"
                  onClick={onEnrolClick}
                  className="clx-pill-btn px-4 py-2"
                >
                  JOIN A BATCH
                </button>
              ) : (
                <Link href="/#pricing" className="clx-pill-btn px-4 py-2">
                  JOIN A BATCH
                </Link>
              )}
            </div>
          )}
        </nav>

        <button
          type="button"
          aria-label="Toggle Menu"
          onClick={() => setMobileOpen((v) => !v)}
          className="rounded-lg border border-white/15 p-2 text-white md:hidden"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="border-t border-white/10 bg-[#05040A]/95 px-6 py-5 backdrop-blur-xl md:hidden">
          <div className="flex flex-col gap-4">
            <Link href="/#courses" onClick={() => setMobileOpen(false)} className="text-xs tracking-[0.18em] text-white/80 uppercase">
              Courses
            </Link>
            <Link href="/live" onClick={() => setMobileOpen(false)} className="text-xs tracking-[0.18em] text-white/80 uppercase">
              Live Classes
            </Link>
            <Link href="/learn/ethical-hacking" onClick={() => setMobileOpen(false)} className="text-xs tracking-[0.18em] text-white/80 uppercase">
              Study Material
            </Link>
            <Link href="/#pricing" onClick={() => setMobileOpen(false)} className="text-xs tracking-[0.18em] text-white/80 uppercase">
              Pricing
            </Link>
            {user ? (
              <Link
                href={user.role === "ADMIN" ? "/admin" : "/dashboard"}
                onClick={() => setMobileOpen(false)}
                className="clx-pill-btn py-2.5 text-center"
              >
                Open {user.role === "ADMIN" ? "Admin Panel" : "Dashboard"}
              </Link>
            ) : (
              <div className="flex gap-3 pt-2">
                <Link
                  href="/login"
                  onClick={() => setMobileOpen(false)}
                  className="flex-1 rounded-full border border-white/20 py-2.5 text-center text-xs font-semibold tracking-widest uppercase"
                >
                  Login
                </Link>
                <Link
                  href="/#pricing"
                  onClick={() => setMobileOpen(false)}
                  className="clx-pill-btn flex-1 py-2.5 text-center"
                >
                  Join a Batch
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
