"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Menu, X, ShieldCheck, LogOut, User, Sun, Moon, LayoutDashboard } from "lucide-react";
import { useTheme } from "@/components/ThemeProvider";

interface NavUser {
  id: string;
  name: string;
  email: string;
  role: "STUDENT" | "INSTRUCTOR" | "ADMIN";
}

export function CyberLynxLogo() {
  return (
    <Link href="/" className="group flex items-center gap-2.5 focus:outline-none">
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
            <stop offset="0%" stopColor="#D97706" />
            <stop offset="50%" stopColor="#6D4AFF" />
            <stop offset="100%" stopColor="#0D9488" />
          </linearGradient>
        </defs>
        <path
          d="M14 2.5L24.5 6.8V13.8C24.5 19.6 20 24.4 14 26C8 24.4 3.5 19.6 3.5 13.8V6.8L14 2.5Z"
          stroke="url(#clxLogoGrad)"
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
      <span className="text-[17px] font-semibold tracking-[-0.02em] text-slate-900 dark:text-white">
        Cyber<span className="text-[#6D4AFF] dark:text-[#2EE6C5]">Lynx</span>
      </span>
    </Link>
  );
}

export function CyberLynxNav(props: { onEnrolClick?: () => void }) {
  void props.onEnrolClick;
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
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
    <header className="fixed top-0 left-0 right-0 z-50 border-b border-slate-200/80 bg-white/85 backdrop-blur-md dark:border-white/[0.06] dark:bg-[#05040A]/75">
      <div className="mx-auto flex h-16 max-w-[1320px] items-center justify-between px-5 sm:px-8">
        <CyberLynxLogo />

        <nav
          aria-label="Primary Navigation"
          className="hidden items-center gap-6 md:flex"
        >
          <Link
            href="/live"
            className="text-[11px] font-semibold tracking-[0.16em] text-slate-600 uppercase transition-colors hover:text-slate-950 dark:text-white/75 dark:hover:text-white"
          >
            LIVE CLASS
          </Link>
          <Link
            href="/learn/ethical-hacking"
            className="text-[11px] font-semibold tracking-[0.16em] text-slate-600 uppercase transition-colors hover:text-slate-950 dark:text-white/75 dark:hover:text-white"
          >
            MATERIAL
          </Link>
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.16em] text-slate-600 uppercase transition-colors hover:text-slate-950 dark:text-white/75 dark:hover:text-white"
          >
            <LayoutDashboard className="h-3.5 w-3.5 text-[#6D4AFF] dark:text-[#2EE6C5]" />
            DASHBOARD
          </Link>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === "light" ? "Switch to dark theme" : "Switch to white theme"}
            title={theme === "light" ? "Dark Mode" : "White Theme"}
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-slate-100 text-slate-700 transition hover:bg-slate-200 dark:border-white/15 dark:bg-white/5 dark:text-white/80 dark:hover:bg-white/10"
          >
            {theme === "light" ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5 text-[#F2B84B]" />}
          </button>

          {user ? (
            <div className="flex items-center gap-2.5">
              <Link
                href={user.role === "ADMIN" ? "/admin" : "/dashboard"}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#6D4AFF]/25 bg-[#6D4AFF]/10 px-3.5 py-1.5 text-[11px] font-semibold tracking-[0.12em] text-[#6D4AFF] uppercase transition hover:bg-[#6D4AFF]/15 dark:border-[#2EE6C5]/30 dark:bg-white/5 dark:text-[#2EE6C5]"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                {user.role === "ADMIN" ? "ADMIN" : "PORTAL"}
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
            onClick={toggleTheme}
            aria-label="Toggle theme"
            className="rounded-lg border border-slate-200 bg-white p-2 text-slate-700 dark:border-white/15 dark:bg-transparent dark:text-white"
          >
            {theme === "light" ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4 text-[#F2B84B]" />}
          </button>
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
        <div className="border-t border-slate-200 bg-white/95 px-6 py-5 backdrop-blur-xl dark:border-white/10 dark:bg-[#05040A]/95 md:hidden">
          <div className="flex flex-col gap-4">
            <Link
              href="/live"
              onClick={() => setMobileOpen(false)}
              className="text-xs font-semibold tracking-[0.16em] text-slate-700 uppercase dark:text-white/80"
            >
              Live Class
            </Link>
            <Link
              href="/learn/ethical-hacking"
              onClick={() => setMobileOpen(false)}
              className="text-xs font-semibold tracking-[0.16em] text-slate-700 uppercase dark:text-white/80"
            >
              Material
            </Link>
            <Link
              href="/dashboard"
              onClick={() => setMobileOpen(false)}
              className="text-xs font-semibold tracking-[0.16em] text-slate-700 uppercase dark:text-white/80"
            >
              Dashboard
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
