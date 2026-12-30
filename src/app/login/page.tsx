"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  getRedirectResult,
  signInWithPopup,
  signInWithRedirect,
} from "firebase/auth";
import { ShieldCheck, Loader2, CheckCircle2 } from "lucide-react";
import { CyberLynxCanvas } from "@/components/three/CyberLynxCanvas";
import { CyberLynxNav } from "@/components/CyberLynxNav";
import { createGoogleAuthProvider, getFirebaseAuth } from "@/lib/firebase";

function GoogleGlyph() {
  return (
    <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.44a5.51 5.51 0 0 1-2.39 3.62v3.01h3.87c2.26-2.08 3.57-5.15 3.57-8.87Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.94-2.9l-3.87-3.01c-1.07.72-2.45 1.15-4.07 1.15-3.13 0-5.78-2.11-6.73-4.96H1.27v3.1A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.28A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.56.37-2.28V6.62H1.27A12 12 0 0 0 0 12c0 1.94.46 3.77 1.27 5.38l4-3.1Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.76c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.27 6.62l4 3.1c.95-2.85 3.6-4.96 6.73-4.96Z"
      />
    </svg>
  );
}

export default function LoginPage() {
  const [nextUrl, setNextUrl] = useState("/student");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lockoutSec, setLockoutSec] = useState(0);
  const [failedTries, setFailedTries] = useState(0);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (lockoutSec <= 0) return;
    const id = setInterval(() => {
      setLockoutSec((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(id);
  }, [lockoutSec]);

  const completeBackendSession = useCallback(
    async (idToken: string, redirectTo: string) => {
      const res = await fetch("/api/auth/google", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 429 && typeof data.retryAfterSec === "number") {
        setLockoutSec(Math.max(1, data.retryAfterSec));
        setError(data.error || "Too many sign-in attempts. Please wait before trying again.");
        return;
      }
      if (!res.ok || !data.approved) {
        setFailedTries((n) => n + 1);
        setError(data.error || "Google sign-in denied");
        return;
      }
      setFailedTries(0);
      try {
        sessionStorage.removeItem("clx_redirect_started");
      } catch {
        // ignore
      }
      setMessage("Signed in with Google. Redirecting...");
      window.dispatchEvent(new Event("clx-auth-changed"));
      window.location.assign(redirectTo);
    },
    []
  );

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const errParam = params.get("error");
    const safeErrorMap: Record<string, string> = {
      session_expired: "Your session expired. Please sign in again.",
      unauthorized: "Please sign in with Google to continue.",
      access_denied: "Google sign-in was cancelled or denied.",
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
        setError(safeErrorMap[errParam] || "Please sign in with Google to continue.");
      }
      setNextUrl(safeNext);
    });

    const auth = getFirebaseAuth();
    getRedirectResult(auth)
      .then(async (result) => {
        if (!active) return;
        if (result) {
          setLoading(true);
          try {
            const idToken = await result.user.getIdToken();
            await completeBackendSession(idToken, safeNext);
          } finally {
            if (active) setLoading(false);
          }
          return;
        }

        let wasRedirecting = false;
        try {
          wasRedirecting = sessionStorage.getItem("clx_redirect_started") === "1";
          if (wasRedirecting) sessionStorage.removeItem("clx_redirect_started");
        } catch {
          // ignore
        }

        const meRes = await fetch("/api/auth/me", {
          credentials: "same-origin",
          cache: "no-store",
        });
        const meData = meRes.ok ? await meRes.json().catch(() => null) : null;
        if (active && meData?.user) {
          window.location.replace(safeNext);
          return;
        }
        if (active && wasRedirecting) {
          setError(
            "Browser blocked cross-site redirect login. Please tap Continue with Google and allow the sign-in popup."
          );
        }
      })
      .catch((err) => {
        if (!active) return;
        const code = typeof err?.code === "string" ? err.code : "";
        if (code && code !== "auth/popup-closed-by-user") {
          setError(`Could not complete Google redirect sign-in (${code}).`);
        }
      });

    return () => {
      active = false;
    };
  }, [completeBackendSession]);

  async function handleGoogleSignIn() {
    if (lockoutSec > 0) return;
    if (failedTries >= 5) {
      setLockoutSec(60);
      setFailedTries(0);
      setError("Too many failed sign-in attempts. Please wait 1 minute before retrying.");
      return;
    }
    setError(null);
    setMessage(null);
    setLoading(true);
    try {
      const auth = getFirebaseAuth();
      const provider = createGoogleAuthProvider();
      const credential = await signInWithPopup(auth, provider);
      const idToken = await credential.user.getIdToken();
      await completeBackendSession(idToken, nextUrl);
    } catch (err: unknown) {
      const code =
        typeof err === "object" && err !== null && "code" in err
          ? String((err as { code?: unknown }).code)
          : "";
      if (code === "auth/popup-blocked") {
        try {
          try {
            sessionStorage.setItem("clx_redirect_started", "1");
          } catch {
            // ignore
          }
          const auth = getFirebaseAuth();
          const provider = createGoogleAuthProvider();
          await signInWithRedirect(auth, provider);
          return;
        } catch {
          setError("Popup was blocked. Please allow popups for this site and try again.");
        }
      } else if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") {
        setError("Google sign-in window was closed before completing authentication.");
      } else if (code === "auth/unauthorized-domain") {
        setError(
          "This domain is not authorized in Firebase Authentication settings. Add it in Firebase Console → Authentication → Settings → Authorized domains."
        );
      } else if (code === "auth/network-request-failed") {
        setError("Network error connecting to Google Sign-In. Check your connection and retry.");
      } else if (code === "auth/account-exists-with-different-credential") {
        setError("An account already exists with this email under another sign-in provider.");
      } else if (code === "auth/user-disabled") {
        setError("This Google account has been disabled.");
      } else if (code === "auth/operation-not-allowed") {
        setError("Google Sign-In provider is not enabled in Firebase Authentication.");
      } else {
        setError(
          code
            ? `Google sign-in failed (${code}). Please try again.`
            : "Google sign-in failed. Please try again."
        );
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
                LEARNKOT ACCESS PORTAL
              </p>
              <h1 className="mt-1 text-3xl font-light tracking-tight text-slate-900 dark:text-white">
                Sign in
              </h1>
            </div>
            <ShieldCheck className="h-7 w-7 text-[#0D9488] dark:text-[#2EE6C5]" />
          </div>

          <p className="mb-6 text-xs leading-relaxed text-slate-600 dark:text-white/70">
            Continue with your Google account to access live sessions, study materials, and your student portal.
          </p>

          {message && (
            <div className="mb-4 flex items-center gap-2 rounded-lg border border-teal-200 bg-teal-50 p-3 text-xs text-teal-800">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{message}</span>
            </div>
          )}

          {error && (
            <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700 dark:border-red-500/40 dark:bg-red-500/10 dark:text-red-200">
              <div>{error}</div>
              {lockoutSec > 0 && (
                <div className="mt-1 font-mono text-[11px] font-semibold">
                  Retry in {String(Math.floor(lockoutSec / 60)).padStart(2, "0")}:
                  {String(lockoutSec % 60).padStart(2, "0")}
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={loading || lockoutSec > 0}
            className="flex w-full items-center justify-center gap-3 rounded-full border border-slate-300 bg-white px-5 py-3.5 text-sm font-semibold text-slate-800 shadow-sm transition hover:border-[#6D4AFF]/50 hover:bg-slate-50 disabled:opacity-60 dark:border-white/20 dark:bg-white/10 dark:text-white dark:hover:bg-white/15"
          >
            {loading ? <Loader2 className="h-5 w-5 animate-spin text-[#6D4AFF]" /> : <GoogleGlyph />}
            {lockoutSec > 0
              ? `Wait ${String(Math.floor(lockoutSec / 60)).padStart(2, "0")}:${String(
                  lockoutSec % 60
                ).padStart(2, "0")}`
              : loading
              ? "Signing in with Google..."
              : "Continue with Google"}
          </button>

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
