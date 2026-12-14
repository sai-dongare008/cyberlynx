"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ShieldCheck,
  Mail,
  Lock,
  KeyRound,
  Loader2,
  CheckCircle2,
  Phone,
  User,
} from "lucide-react";
import { CyberLynxCanvas } from "@/components/three/CyberLynxCanvas";
import { CyberLynxNav } from "@/components/CyberLynxNav";

type AuthMode = "login" | "register" | "otp" | "forgot";

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<AuthMode>("login");
  const [name, setName] = useState("");
  const [mobileNumber, setMobileNumber] = useState("");
  const [email, setEmail] = useState("");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [totpCode, setTotpCode] = useState("");
  const [needs2FA, setNeeds2FA] = useState(false);
  const [resetStep, setResetStep] = useState<"request" | "confirm">("request");
  const [devHint, setDevHint] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const errParam = new URLSearchParams(window.location.search).get("error");
    if (!errParam) return;
    let active = true;
    Promise.resolve().then(() => {
      if (active) setError(errParam);
    });
    return () => {
      active = false;
    };
  }, []);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identifier: identifier.trim(),
          password,
          totpCode: totpCode || undefined,
        }),
      });
      const data = await res.json();
      if (data.requires2FA) {
        setNeeds2FA(true);
        setMessage(data.message || "Enter your 6-digit Admin TOTP code.");
        return;
      }
      if (!res.ok || !data.approved) {
        setError(data.error || "Sign in denied");
        return;
      }
      setMessage("Login details verified and approved. Redirecting...");
      router.push(data.user?.role === "ADMIN" ? "/admin" : "/dashboard");
    } catch {
      setError("Network error during login");
    } finally {
      setLoading(false);
    }
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          mobileNumber,
          email,
          password,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Registration failed");
        return;
      }
      if (data.devOtpHint) setDevHint(data.devOtpHint);

      if (data.requiresOtpVerification) {
        setMessage("Account saved to database! Enter the verification OTP sent to your email.");
        setMode("otp");
      } else {
        setIdentifier(data.user?.mobileNumber || email);
        setPassword("");
        setMessage(
          "Account registered & stored in database! Enter your mobile number (or email) and password below to verify and sign in."
        );
        setMode("login");
      }
    } catch {
      setError("Network error during registration");
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, code: otpCode }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Invalid OTP code");
        return;
      }
      router.push("/dashboard");
    } catch {
      setError("OTP verification failed");
    } finally {
      setLoading(false);
    }
  }

  async function handleForgot(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (resetStep === "request") {
        const res = await fetch("/api/auth/forgot-password", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email }),
        });
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || "Reset failed");
          return;
        }
        if (data.devOtpHint) setDevHint(data.devOtpHint);
        setMessage(data.message);
        setResetStep("confirm");
      } else {
        const res = await fetch("/api/auth/forgot-password", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, code: otpCode, newPassword: password }),
        });
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || "Could not update password");
          return;
        }
        setMessage(data.message);
        setMode("login");
        setResetStep("request");
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="relative min-h-screen bg-[#F8FAFC] text-slate-900 dark:bg-[#05040A] dark:text-white">
      <CyberLynxCanvas dimmed />
      <CyberLynxNav />

      <main className="relative z-10 mx-auto flex min-h-screen max-w-[1100px] items-center justify-center px-6 pt-24 pb-16">
        <div className="clx-glass w-full max-w-md rounded-2xl p-7 sm:p-9">
          <div className="mb-6 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-semibold tracking-[0.2em] text-[#D97706] uppercase dark:text-[#F2B84B]">
                CYBERLYNX ACCESS PORTAL
              </p>
              <h1 className="mt-1 text-3xl font-light tracking-tight text-slate-900 dark:text-white">
                {mode === "login"
                  ? "Sign in"
                  : mode === "register"
                  ? "Create account"
                  : mode === "otp"
                  ? "Verify OTP"
                  : "Reset password"}
              </h1>
            </div>
            <ShieldCheck className="h-7 w-7 text-[#0D9488] dark:text-[#2EE6C5]" />
          </div>

          {/* Mode tabs */}
          <div className="mb-6 flex gap-2 rounded-full border border-slate-200 bg-slate-100 p-1 text-xs dark:border-white/10 dark:bg-black/40">
            <button
              type="button"
              onClick={() => {
                setMode("login");
                setError(null);
              }}
              className={`flex-1 rounded-full py-1.5 font-medium transition ${
                mode === "login"
                  ? "bg-[#6D4AFF] text-white shadow-sm"
                  : "text-slate-600 dark:text-white/60"
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("register");
                setError(null);
              }}
              className={`flex-1 rounded-full py-1.5 font-medium transition ${
                mode === "register"
                  ? "bg-[#6D4AFF] text-white shadow-sm"
                  : "text-slate-600 dark:text-white/60"
              }`}
            >
              Sign Up
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("forgot");
                setError(null);
              }}
              className={`flex-1 rounded-full py-1.5 font-medium transition ${
                mode === "forgot"
                  ? "bg-[#6D4AFF] text-white shadow-sm"
                  : "text-slate-600 dark:text-white/60"
              }`}
            >
              Forgot
            </button>
          </div>

          {message && (
            <div className="mb-4 flex items-center gap-2 rounded-lg border border-teal-200 bg-teal-50 p-3 text-xs text-teal-800 dark:border-[#2EE6C5]/40 dark:bg-[#2EE6C5]/10 dark:text-[#2EE6C5]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{message}</span>
            </div>
          )}

          {devHint && (
            <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-2.5 font-mono text-[11px] text-amber-800 dark:border-[#F2B84B]/40 dark:bg-[#F2B84B]/10 dark:text-[#F2B84B]">
              Dev OTP Hint: <strong>{devHint}</strong>
            </div>
          )}

          {error && (
            <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700 dark:border-red-500/40 dark:bg-red-500/10 dark:text-red-200">
              {error}
            </div>
          )}

          {mode === "login" && (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="mb-1 block text-[11px] font-medium tracking-wider text-slate-600 uppercase dark:text-white/60">
                  Mobile Number, Email or Username
                </label>
                <div className="relative">
                  <Phone className="absolute top-2.5 left-3 h-4 w-4 text-slate-400 dark:text-white/40" />
                  <input
                    type="text"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="9876543210, you@domain.com, or username"
                    className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 dark:border-white/15 dark:bg-black/50 dark:text-white dark:placeholder:text-white/30"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium tracking-wider text-slate-600 uppercase dark:text-white/60">
                  Password
                </label>
                <div className="relative">
                  <Lock className="absolute top-2.5 left-3 h-4 w-4 text-slate-400 dark:text-white/40" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 dark:border-white/15 dark:bg-black/50 dark:text-white dark:placeholder:text-white/30"
                  />
                </div>
              </div>
              {needs2FA && (
                <div>
                  <label className="mb-1 block text-[11px] font-medium tracking-wider text-[#D97706] uppercase dark:text-[#F2B84B]">
                    Admin 2FA Code
                  </label>
                  <input
                    type="text"
                    required
                    value={totpCode}
                    onChange={(e) => setTotpCode(e.target.value)}
                    placeholder="6-digit TOTP"
                    className="w-full rounded-lg border border-amber-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 dark:border-[#F2B84B]/40 dark:bg-black/50 dark:text-white"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="clx-pill-btn flex w-full items-center justify-center gap-2 py-3 disabled:opacity-60"
              >
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                Verify Details &amp; Sign In
              </button>

              <p className="text-center text-[11px] text-slate-500 dark:text-white/50">
                Credentials are verified against the CyberLynx database before login approval.
              </p>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-[11px] text-slate-600 dark:border-white/10 dark:bg-black/40 dark:text-white/60">
                <p className="mb-1 font-semibold text-slate-800 dark:text-white/80">Student Demo Account:</p>
                <button
                  type="button"
                  onClick={() => {
                    setIdentifier("student@cyberlynx.com");
                    setPassword("CyberLynx@2026!");
                  }}
                  className="font-medium text-[#6D4AFF] underline dark:text-[#2EE6C5]"
                >
                  Fill Demo Student
                </button>
              </div>
            </form>
          )}

          {mode === "register" && (
            <form onSubmit={handleRegister} className="space-y-4">
              <div>
                <label className="mb-1 block text-[11px] font-medium tracking-wider text-slate-600 uppercase dark:text-white/60">
                  Full Name
                </label>
                <div className="relative">
                  <User className="absolute top-2.5 left-3 h-4 w-4 text-slate-400 dark:text-white/40" />
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Aria Sharma"
                    className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 dark:border-white/15 dark:bg-black/50 dark:text-white dark:placeholder:text-white/30"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium tracking-wider text-slate-600 uppercase dark:text-white/60">
                  Mobile Number
                </label>
                <div className="relative">
                  <Phone className="absolute top-2.5 left-3 h-4 w-4 text-slate-400 dark:text-white/40" />
                  <input
                    type="tel"
                    required
                    minLength={10}
                    maxLength={20}
                    value={mobileNumber}
                    onChange={(e) => setMobileNumber(e.target.value)}
                    placeholder="+91 9876543210"
                    className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-9 font-mono text-sm text-slate-900 placeholder:text-slate-400 dark:border-white/15 dark:bg-black/50 dark:text-white dark:placeholder:text-white/30"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium tracking-wider text-slate-600 uppercase dark:text-white/60">
                  Email
                </label>
                <div className="relative">
                  <Mail className="absolute top-2.5 left-3 h-4 w-4 text-slate-400 dark:text-white/40" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@domain.com"
                    className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 dark:border-white/15 dark:bg-black/50 dark:text-white dark:placeholder:text-white/30"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium tracking-wider text-slate-600 uppercase dark:text-white/60">
                  Password (min 8 chars)
                </label>
                <div className="relative">
                  <Lock className="absolute top-2.5 left-3 h-4 w-4 text-slate-400 dark:text-white/40" />
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Strong passphrase"
                    className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 dark:border-white/15 dark:bg-black/50 dark:text-white dark:placeholder:text-white/30"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={loading}
                className="clx-pill-btn flex w-full items-center justify-center gap-2 py-3 disabled:opacity-60"
              >
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                {loading ? "Saving to Database..." : "Sign Up & Save Login Details"}
              </button>
            </form>
          )}

          {mode === "otp" && (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              <p className="text-xs text-slate-600 dark:text-white/70">
                Enter the 6-digit OTP sent to <span className="font-medium text-[#0D9488] dark:text-[#2EE6C5]">{email}</span>.
              </p>
              <div className="relative">
                <KeyRound className="absolute top-2.5 left-3 h-4 w-4 text-slate-400 dark:text-white/40" />
                <input
                  type="text"
                  required
                  maxLength={6}
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                  placeholder="123456"
                  className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-9 font-mono text-base tracking-[0.35em] text-slate-900 dark:border-white/15 dark:bg-black/50 dark:text-white"
                />
              </div>
              <button type="submit" disabled={loading} className="clx-pill-btn w-full py-3">
                Verify Email &amp; Enter Dashboard
              </button>
            </form>
          )}

          {mode === "forgot" && (
            <form onSubmit={handleForgot} className="space-y-4">
              <div>
                <label className="mb-1 block text-[11px] font-medium tracking-wider text-slate-600 uppercase dark:text-white/60">
                  Account Email
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-white/15 dark:bg-black/50 dark:text-white"
                />
              </div>
              {resetStep === "confirm" && (
                <>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium tracking-wider text-slate-600 uppercase dark:text-white/60">
                      6-Digit Reset OTP
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={6}
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 dark:border-white/15 dark:bg-black/50 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium tracking-wider text-slate-600 uppercase dark:text-white/60">
                      New Password
                    </label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-white/15 dark:bg-black/50 dark:text-white"
                    />
                  </div>
                </>
              )}
              <button type="submit" disabled={loading} className="clx-pill-btn w-full py-3">
                {resetStep === "request" ? "Send Reset OTP" : "Update Password"}
              </button>
            </form>
          )}

          <p className="mt-6 text-center text-[11px] text-slate-500 dark:text-white/45">
            <Link href="/" className="hover:text-slate-900 dark:hover:text-white">
              ← Return to cyberlynx.com
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
