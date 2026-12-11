"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, Loader2, ShieldCheck } from "lucide-react";
import { CyberLynxCanvas } from "@/components/three/CyberLynxCanvas";
import { CyberLynxNav } from "@/components/CyberLynxNav";
import { getSupabaseBrowserClient } from "@/lib/supabase-browser";

export default function OAuthCallbackPage() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function completeGoogleSignIn() {
      const search = new URLSearchParams(window.location.search);
      const oauthError = search.get("error_description") || search.get("error");
      if (oauthError) {
        if (active) setError(oauthError);
        return;
      }

      const supa = getSupabaseBrowserClient();
      if (!supa) {
        if (active) setError("Supabase client is not configured on this deployment.");
        return;
      }

      const code = search.get("code");
      if (code) {
        const { error: exErr } = await supa.auth.exchangeCodeForSession(code);
        if (exErr) {
          if (active) setError(exErr.message);
          return;
        }
      }

      const { data: sessionData, error: sessErr } = await supa.auth.getSession();
      const accessToken = sessionData?.session?.access_token;
      if (sessErr || !accessToken) {
        if (active) {
          setError(sessErr?.message || "Could not verify Google OAuth session.");
        }
        return;
      }

      const res = await fetch("/api/auth/google", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accessToken }),
      });
      const json = await res.json();
      if (!res.ok) {
        if (active) setError(json.error || "Google account verification failed.");
        return;
      }

      await supa.auth.signOut({ scope: "local" }).catch(() => {});
      if (active) {
        router.replace(json.user?.role === "ADMIN" ? "/admin" : "/dashboard");
      }
    }

    completeGoogleSignIn().catch(() => {
      if (active) setError("Unexpected error completing Google sign-in.");
    });

    return () => {
      active = false;
    };
  }, [router]);

  return (
    <div className="relative min-h-screen bg-[#05040A] text-white">
      <CyberLynxCanvas dimmed />
      <CyberLynxNav />

      <main className="relative z-10 mx-auto flex min-h-screen max-w-[600px] items-center justify-center px-6 pt-24 pb-16">
        <div className="clx-glass w-full rounded-2xl border border-white/15 p-8 text-center">
          {error ? (
            <div className="space-y-4">
              <AlertTriangle className="mx-auto h-10 w-10 text-red-400" />
              <h1 className="text-2xl font-light text-white">Google Sign-In Failed</h1>
              <p className="text-sm text-red-200/90">{error}</p>
              <Link
                href="/login"
                className="clx-pill-btn mt-2 inline-block px-6 py-2.5"
              >
                Back to Login Portal
              </Link>
            </div>
          ) : (
            <div className="space-y-4">
              <ShieldCheck className="mx-auto h-10 w-10 text-[#2EE6C5]" />
              <h1 className="text-2xl font-light text-white">
                Verifying Google Identity...
              </h1>
              <p className="text-xs text-white/65">
                Issuing your encrypted CyberLynx JWT session cookies.
              </p>
              <Loader2 className="mx-auto h-6 w-6 animate-spin text-[#7B5CFA]" />
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
