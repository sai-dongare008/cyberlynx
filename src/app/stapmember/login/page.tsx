"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ShieldCheck, User, Lock, KeyRound, Loader2 } from "lucide-react";
import { CyberLynxCanvas } from "@/components/three/CyberLynxCanvas";
import { CyberLynxLogoMark } from "@/components/CyberLynxNav";

export default function StaffLoginPage() {
  const router = useRouter();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [totpCode, setTotpCode] = useState("");
  const [needs2FA, setNeeds2FA] = useState(false);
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
    let active = true;
    fetch("/api/auth/me", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (
          active &&
          (data?.user?.role === "INSTRUCTOR" || data?.user?.role === "ADMIN")
        ) {
          router.replace("/stapmember");
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [router]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/staff/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identifier: identifier.trim(),
          password,
          totpCode: totpCode || undefined,
        }),
      });
      const data = await res.json();
      if (res.status === 429 && typeof data.retryAfterSec === "number") {
        setLockoutSec(Math.max(1, data.retryAfterSec));
        setRemainingAttempts(0);
        setError(data.error || "Too many failed staff login attempts. Temporarily locked.");
        return;
      }
      if (data.requires2FA) {
        setNeeds2FA(true);
        if (typeof data.remainingAttempts === "number") {
          setRemainingAttempts(data.remainingAttempts);
        }
        setError(data.message || "Enter your 6-digit authenticator code.");
        return;
      }
      if (!res.ok || !data.approved) {
        if (typeof data.remainingAttempts === "number") {
          setRemainingAttempts(data.remainingAttempts);
        }
        setError(data.error || "Invalid staff credentials");
        return;
      }
      setRemainingAttempts(null);
      window.dispatchEvent(new Event("clx-auth-changed"));
      router.push("/stapmember");
    } catch {
      setError("Network error during staff sign in");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="relative min-h-screen bg-[#F8FAFC] text-slate-900">
      <CyberLynxCanvas dimmed />

      <header className="fixed top-0 left-0 right-0 z-50 border-b border-slate-200/80 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1320px] items-center justify-between px-5 sm:px-8">
          <div className="flex items-center gap-3">
            <Link href="/" className="group flex items-center gap-2.5 focus:outline-none">
              <CyberLynxLogoMark size={24} />
              <span className="text-[17px] font-semibold tracking-[-0.02em] text-slate-900">
                Learn<span className="text-[#6D4AFF]">kot</span>
              </span>
            </Link>
            <span className="rounded-full border border-teal-400/50 bg-teal-50 px-2.5 py-0.5 text-[10px] font-semibold tracking-[0.14em] text-[#0D9488] uppercase">
              Staff Login
            </span>
          </div>
          <Link
            href="/"
            className="text-[11px] font-semibold tracking-[0.14em] text-slate-600 uppercase transition hover:text-slate-950"
          >
            Portal
          </Link>
        </div>
      </header>

      <main className="relative z-10 mx-auto flex min-h-screen max-w-[1100px] items-center justify-center px-6 pt-24 pb-16">
        <div className="clx-glass w-full max-w-md rounded-2xl p-7 sm:p-9">
          <div className="mb-6 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-semibold tracking-[0.2em] text-[#0D9488] uppercase">
                LEARNKOT STAFF PORTAL
              </p>
              <h1 className="mt-1 text-3xl font-light tracking-tight text-slate-900">
                Staff Sign In
              </h1>
            </div>
            <ShieldCheck className="h-7 w-7 text-[#0D9488]" />
          </div>

          {error && (
            <div className="mb-4 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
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

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-[11px] font-semibold tracking-[0.14em] text-slate-600 uppercase">
                Staff Email or Username
              </label>
              <div className="relative">
                <User className="absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="staff@learnkot.com or username"
                  className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#6D4AFF]"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-[11px] font-semibold tracking-[0.14em] text-slate-600 uppercase">
                Password
              </label>
              <div className="relative">
                <Lock className="absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#6D4AFF]"
                />
              </div>
            </div>

            {needs2FA && (
              <div>
                <label className="mb-1.5 block text-[11px] font-semibold tracking-[0.14em] text-[#D97706] uppercase">
                  2FA Code
                </label>
                <div className="relative">
                  <KeyRound className="absolute top-2.5 left-3 h-4 w-4 text-amber-500" />
                  <input
                    type="text"
                    required
                    maxLength={6}
                    value={totpCode}
                    onChange={(e) => setTotpCode(e.target.value)}
                    placeholder="6-digit TOTP"
                    className="w-full rounded-xl border border-amber-300 bg-amber-50 py-2.5 pr-3 pl-9 font-mono text-sm text-slate-900 outline-none focus:border-amber-500"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={loading || lockoutSec > 0}
              className="clx-pill-btn flex w-full items-center justify-center gap-2 py-3 disabled:opacity-60"
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              {lockoutSec > 0
                ? `Locked (${String(Math.floor(lockoutSec / 60)).padStart(2, "0")}:${String(
                    lockoutSec % 60
                  ).padStart(2, "0")})`
                : "Open Staff Portal"}
            </button>
          </form>

          <p className="mt-6 text-center text-[11px] text-slate-500">
            <Link href="/" className="hover:text-slate-900">
              ← Back to Home
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
