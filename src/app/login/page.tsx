"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ShieldCheck, Mail, Lock, KeyRound, Loader2, CheckCircle2 } from "lucide-react";
import { CyberLynxCanvas } from "@/components/three/CyberLynxCanvas";
import { CyberLynxNav } from "@/components/CyberLynxNav";
import { getSupabaseBrowserClient } from "@/lib/supabase-browser";

function GoogleIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}

type AuthMode = "login" | "register" | "otp" | "forgot";

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<AuthMode>("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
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
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identifier: email,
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
      if (!res.ok) {
        setError(data.error || "Sign in failed");
        return;
      }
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
    setLoading(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Registration failed");
        return;
      }
      if (data.devOtpHint) setDevHint(data.devOtpHint);
      setMessage("Verification code dispatched to your email.");
      setMode("otp");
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

  async function handleGoogleLogin() {
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/me", { method: "PATCH" });
      const data = await res.json();
      if (data.redirectUrl) {
        window.location.href = data.redirectUrl;
        return;
      }
      if (data.mode === "supabase_oauth") {
        const supa = getSupabaseBrowserClient();
        if (!supa) {
          setError("Supabase client is unavailable for Google sign-in.");
          return;
        }
        const { error: oauthErr } = await supa.auth.signInWithOAuth({
          provider: "google",
          options: {
            redirectTo: `${window.location.origin}/auth/callback`,
            queryParams: { prompt: "select_account" },
          },
        });
        if (oauthErr) {
          setError(
            oauthErr.message.includes("not enabled") || oauthErr.message.includes("Unsupported provider")
              ? "Enable Google OAuth in Supabase (Authentication → Providers → Google) or add GOOGLE_CLIENT_ID & GOOGLE_CLIENT_SECRET in Vercel env vars."
              : oauthErr.message
          );
        }
        return;
      }
      if (!res.ok) {
        setError(data.error || "Google sign-in unavailable");
        return;
      }
      router.push("/dashboard");
    } catch {
      setError("Failed to start Google sign-in flow");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="relative min-h-screen bg-[#05040A] text-white">
      {/* Keep the glowing triangle particle background */}
      <CyberLynxCanvas dimmed />
      <CyberLynxNav />

      <main className="relative z-10 mx-auto flex min-h-screen max-w-[1100px] items-center justify-center px-6 pt-24 pb-16">
        <div className="clx-glass w-full max-w-md rounded-2xl border border-white/15 p-7 sm:p-9">
          <div className="mb-6 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-semibold tracking-[0.2em] text-[#F2B84B] uppercase">
                CYBERLYNX ACCESS PORTAL
              </p>
              <h1 className="mt-1 text-3xl font-light tracking-tight text-white">
                {mode === "login"
                  ? "Sign in"
                  : mode === "register"
                  ? "Create account"
                  : mode === "otp"
                  ? "Verify OTP"
                  : "Reset password"}
              </h1>
            </div>
            <ShieldCheck className="h-7 w-7 text-[#2EE6C5]" />
          </div>

          {/* Mode tabs */}
          <div className="mb-6 flex gap-2 rounded-full border border-white/10 bg-black/40 p-1 text-xs">
            <button
              type="button"
              onClick={() => {
                setMode("login");
                setError(null);
              }}
              className={`flex-1 rounded-full py-1.5 font-medium transition ${
                mode === "login" ? "bg-[#7B5CFA] text-white" : "text-white/60"
              }`}
            >
              Login
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("register");
                setError(null);
              }}
              className={`flex-1 rounded-full py-1.5 font-medium transition ${
                mode === "register" ? "bg-[#7B5CFA] text-white" : "text-white/60"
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
                mode === "forgot" ? "bg-[#7B5CFA] text-white" : "text-white/60"
              }`}
            >
              Forgot
            </button>
          </div>

          {message && (
            <div className="mb-4 flex items-center gap-2 rounded-lg border border-[#2EE6C5]/40 bg-[#2EE6C5]/10 p-3 text-xs text-[#2EE6C5]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{message}</span>
            </div>
          )}

          {devHint && (
            <div className="mb-4 rounded-lg border border-[#F2B84B]/40 bg-[#F2B84B]/10 p-2.5 font-mono text-[11px] text-[#F2B84B]">
              Dev OTP Hint: <strong>{devHint}</strong>
            </div>
          )}

          {error && (
            <div className="mb-4 rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-200">
              {error}
            </div>
          )}

          {mode === "login" && (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="mb-1 block text-[11px] tracking-wider text-white/60 uppercase">
                  Email or Username
                </label>
                <div className="relative">
                  <Mail className="absolute top-2.5 left-3 h-4 w-4 text-white/40" />
                  <input
                    type="text"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@domain.com or username"
                    className="w-full rounded-lg border border-white/15 bg-black/50 py-2 pr-3 pl-9 text-sm text-white"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-[11px] tracking-wider text-white/60 uppercase">
                  Password
                </label>
                <div className="relative">
                  <Lock className="absolute top-2.5 left-3 h-4 w-4 text-white/40" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-lg border border-white/15 bg-black/50 py-2 pr-3 pl-9 text-sm text-white"
                  />
                </div>
              </div>
              {needs2FA && (
                <div>
                  <label className="mb-1 block text-[11px] tracking-wider text-[#F2B84B] uppercase">
                    Admin 2FA Code
                  </label>
                  <input
                    type="text"
                    required
                    value={totpCode}
                    onChange={(e) => setTotpCode(e.target.value)}
                    placeholder="6-digit TOTP"
                    className="w-full rounded-lg border border-[#F2B84B]/40 bg-black/50 px-3 py-2 font-mono text-sm text-white"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="clx-pill-btn flex w-full items-center justify-center gap-2 py-3"
              >
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                Sign In with Argon2 + JWT
              </button>

              <div className="flex items-center gap-3 py-1 text-[10px] tracking-[0.2em] text-white/35 uppercase">
                <span className="h-px flex-1 bg-white/10" />
                <span>or</span>
                <span className="h-px flex-1 bg-white/10" />
              </div>

              <button
                type="button"
                onClick={handleGoogleLogin}
                disabled={loading}
                className="flex w-full items-center justify-center gap-2.5 rounded-full border border-white/20 bg-white/[0.06] py-2.5 text-xs font-medium tracking-wider text-white uppercase transition hover:border-white/40 hover:bg-white/12 disabled:opacity-60"
              >
                <GoogleIcon />
                Continue with Google
              </button>

              <div className="rounded-xl border border-white/10 bg-black/40 p-3 text-[11px] text-white/60">
                <p className="mb-1 font-semibold text-white/80">Student Demo Account:</p>
                <button
                  type="button"
                  onClick={() => {
                    setEmail("student@cyberlynx.com");
                    setPassword("CyberLynx@2026!");
                  }}
                  className="text-[#2EE6C5] underline"
                >
                  Fill Demo Student
                </button>
              </div>
            </form>
          )}

          {mode === "register" && (
            <form onSubmit={handleRegister} className="space-y-4">
              <div>
                <label className="mb-1 block text-[11px] tracking-wider text-white/60 uppercase">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Aria Sharma"
                  className="w-full rounded-lg border border-white/15 bg-black/50 px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] tracking-wider text-white/60 uppercase">
                  Email
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@domain.com"
                  className="w-full rounded-lg border border-white/15 bg-black/50 px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] tracking-wider text-white/60 uppercase">
                  Password (min 8 chars)
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Strong passphrase"
                  className="w-full rounded-lg border border-white/15 bg-black/50 px-3 py-2 text-sm text-white"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="clx-pill-btn w-full py-3"
              >
                {loading ? "Creating Account..." : "Register & Send OTP"}
              </button>

              <div className="flex items-center gap-3 py-1 text-[10px] tracking-[0.2em] text-white/35 uppercase">
                <span className="h-px flex-1 bg-white/10" />
                <span>or</span>
                <span className="h-px flex-1 bg-white/10" />
              </div>

              <button
                type="button"
                onClick={handleGoogleLogin}
                disabled={loading}
                className="flex w-full items-center justify-center gap-2.5 rounded-full border border-white/20 bg-white/[0.06] py-2.5 text-xs font-medium tracking-wider text-white uppercase transition hover:border-white/40 hover:bg-white/12 disabled:opacity-60"
              >
                <GoogleIcon />
                Sign up with Google
              </button>
            </form>
          )}

          {mode === "otp" && (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              <p className="text-xs text-white/70">
                Enter the 6-digit OTP sent to <span className="text-[#2EE6C5]">{email}</span>.
              </p>
              <div className="relative">
                <KeyRound className="absolute top-2.5 left-3 h-4 w-4 text-white/40" />
                <input
                  type="text"
                  required
                  maxLength={6}
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                  placeholder="123456"
                  className="w-full rounded-lg border border-white/15 bg-black/50 py-2 pr-3 pl-9 font-mono text-base tracking-[0.35em] text-white"
                />
              </div>
              <button type="submit" disabled={loading} className="clx-pill-btn w-full py-3">
                Verify Email & Enter Dashboard
              </button>
            </form>
          )}

          {mode === "forgot" && (
            <form onSubmit={handleForgot} className="space-y-4">
              <div>
                <label className="mb-1 block text-[11px] tracking-wider text-white/60 uppercase">
                  Account Email
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-lg border border-white/15 bg-black/50 px-3 py-2 text-sm text-white"
                />
              </div>
              {resetStep === "confirm" && (
                <>
                  <div>
                    <label className="mb-1 block text-[11px] tracking-wider text-white/60 uppercase">
                      6-Digit Reset OTP
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={6}
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value)}
                      className="w-full rounded-lg border border-white/15 bg-black/50 px-3 py-2 font-mono text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] tracking-wider text-white/60 uppercase">
                      New Password
                    </label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full rounded-lg border border-white/15 bg-black/50 px-3 py-2 text-sm text-white"
                    />
                  </div>
                </>
              )}
              <button type="submit" disabled={loading} className="clx-pill-btn w-full py-3">
                {resetStep === "request" ? "Send Reset OTP" : "Update Password"}
              </button>
            </form>
          )}

          <p className="mt-6 text-center text-[11px] text-white/45">
            <Link href="/" className="hover:text-white">
              ← Return to cyberlynx.com
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
