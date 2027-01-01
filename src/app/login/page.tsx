"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  ShieldCheck,
  User,
} from "lucide-react";
import { CyberLynxCanvas } from "@/components/three/CyberLynxCanvas";
import { CyberLynxNav } from "@/components/CyberLynxNav";

export default function LoginPage() {
  const [nextUrl, setNextUrl] = useState("/student");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [remainingAttempts, setRemainingAttempts] = useState<number | null>(null);
  const [lockoutSec, setLockoutSec] = useState(0);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (lockoutSec <= 0) return;
    const id = setInterval(() => {
      setLockoutSec((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(id);
  }, [lockoutSec]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const errParam = params.get("error");
    const safeErrorMap: Record<string, string> = {
      session_expired: "Your session expired. Please login again.",
      unauthorized: "Please login to continue.",
      access_denied: "Access denied. Please login with an approved account.",
    };
    const nextParam = params.get("next");
    let safeNext = "/student";
    if (
      nextParam &&
      nextParam.startsWith("/") &&
      !nextParam.startsWith("//") &&
      !nextParam.includes("\\") &&
      !/[\r\n]/.test(nextParam)
    ) {
      try {
        const parsedNext = new URL(nextParam, "https://learnkot.invalid");
        if (parsedNext.origin === "https://learnkot.invalid") {
          safeNext = `${parsedNext.pathname}${parsedNext.search}${parsedNext.hash}`;
        }
      } catch {
        safeNext = "/student";
      }
    }

    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      if (errParam) {
        setError(safeErrorMap[errParam] || "Please login to continue.");
      }
      setNextUrl(safeNext);
    });

    fetch("/api/auth/me", { credentials: "same-origin", cache: "no-store" })
      .then((res) => (res.ok ? res.json().catch(() => null) : null))
      .then((data) => {
        if (active && data?.user) {
          window.location.replace(safeNext);
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    if (lockoutSec > 0) return;
    setError(null);
    setMessage(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identifier: identifier.trim(),
          password,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 429 && typeof data.retryAfterSec === "number") {
        setLockoutSec(Math.max(1, data.retryAfterSec));
        setRemainingAttempts(0);
        setError(
          data.error || "Too many failed login attempts. Please wait before retrying."
        );
        return;
      }
      if (!res.ok || !data.approved) {
        if (typeof data.remainingAttempts === "number") {
          setRemainingAttempts(data.remainingAttempts);
        }
        setError(data.error || "Invalid login credentials");
        return;
      }
      setRemainingAttempts(null);
      setMessage("Login verified. Redirecting...");
      window.dispatchEvent(new Event("clx-auth-changed"));
      window.location.assign(nextUrl);
    } catch {
      setError("Network error while logging in. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="relative min-h-screen bg-[#F8FAFC] text-slate-900">
      <CyberLynxCanvas dimmed />
      <CyberLynxNav />

      <main className="relative z-10 mx-auto flex min-h-screen max-w-[1100px] items-center justify-center px-6 pt-24 pb-16">
        <div className="clx-glass w-full max-w-md rounded-2xl p-7 sm:p-9">
          <div className="mb-6 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-semibold tracking-[0.2em] text-[#D97706] uppercase">
                LEARNKOT ACCESS PORTAL
              </p>
              <h1 className="mt-1 text-3xl font-light tracking-tight text-slate-900">
                Login
              </h1>
            </div>
            <ShieldCheck className="h-7 w-7 text-[#0D9488]" />
          </div>

          <p className="mb-6 text-xs leading-relaxed text-slate-600">
            Enter your approved mobile number or email and password to access live classes, study materials, and your portal.
          </p>

          {message && (
            <div className="mb-4 flex items-center gap-2 rounded-lg border border-teal-200 bg-teal-50 p-3 text-xs text-teal-800">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{message}</span>
            </div>
          )}

          {error && (
            <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
              <div>{error}</div>
              {lockoutSec > 0 ? (
                <div className="mt-1 font-mono text-[11px] font-semibold">
                  Locked · Retry in {String(Math.floor(lockoutSec / 60)).padStart(2, "0")}:
                  {String(lockoutSec % 60).padStart(2, "0")}
                </div>
              ) : remainingAttempts !== null ? (
                <div className="mt-1 font-mono text-[11px]">
                  {remainingAttempts} attempt{remainingAttempts === 1 ? "" : "s"} remaining before 15-min lockout
                </div>
              ) : null}
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-[11px] font-semibold tracking-[0.14em] text-slate-600 uppercase">
                Mobile Number or Email
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  required
                  autoComplete="username"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="10-digit mobile or email"
                  className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-4 pl-10 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#6D4AFF]"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-[11px] font-semibold tracking-[0.14em] text-slate-600 uppercase">
                Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-slate-400" />
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-10 pl-10 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#6D4AFF]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute top-2.5 right-3 text-slate-400 hover:text-slate-700"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading || lockoutSec > 0}
              className="clx-pill-btn flex w-full items-center justify-center gap-2 py-3 text-center disabled:opacity-60"
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              {lockoutSec > 0
                ? `Wait ${String(Math.floor(lockoutSec / 60)).padStart(2, "0")}:${String(
                    lockoutSec % 60
                  ).padStart(2, "0")}`
                : loading
                ? "Logging in..."
                : "Login"}
            </button>
          </form>

          <div className="mt-6 text-center">
            <Link
              href="/"
              className="text-xs font-medium text-slate-500 transition hover:text-slate-900"
            >
              ← Back to Home
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
