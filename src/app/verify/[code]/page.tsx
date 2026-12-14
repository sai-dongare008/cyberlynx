"use client";

import React, { use, useEffect, useState } from "react";
import Link from "next/link";
import { Award, CheckCircle2, Download, ShieldAlert } from "lucide-react";
import { CyberLynxCanvas } from "@/components/three/CyberLynxCanvas";
import { CyberLynxNav } from "@/components/CyberLynxNav";

interface VerifyData {
  valid: boolean;
  certificate?: {
    code: string;
    userName: string;
    courseTitle: string;
    issuedAt: string;
  };
}

export default function VerifyCertificatePage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = use(params);
  const [data, setData] = useState<VerifyData | null>(null);

  useEffect(() => {
    fetch(`/api/certificates/${encodeURIComponent(code)}?format=json`)
      .then((r) => r.json())
      .then((d) => setData(d))
      .catch(() => setData({ valid: false }));
  }, [code]);

  return (
    <div className="relative min-h-screen bg-[#F8FAFC] text-slate-900 dark:bg-[#05040A] dark:text-white">
      <CyberLynxCanvas dimmed />
      <CyberLynxNav />

      <main className="relative z-10 mx-auto flex min-h-screen max-w-[780px] items-center justify-center px-6 pt-24 pb-16">
        <div className="clx-glass w-full rounded-2xl p-8 text-center">
          {!data ? (
            <p className="text-sm text-slate-600 dark:text-white/70">Verifying credential signature...</p>
          ) : data.valid && data.certificate ? (
            <div className="space-y-4">
              <CheckCircle2 className="mx-auto h-12 w-12 text-[#0D9488] dark:text-[#2EE6C5]" />
              <p className="text-[11px] font-semibold tracking-[0.22em] text-[#D97706] uppercase dark:text-[#F2B84B]">
                VERIFIED CYBERLYNX CREDENTIAL
              </p>
              <h1 className="text-3xl font-medium text-slate-900 dark:font-light dark:text-white">
                {data.certificate.userName}
              </h1>
              <p className="text-sm text-slate-600 dark:text-white/75">
                Successfully completed{" "}
                <span className="font-semibold text-[#0D9488] dark:text-[#2EE6C5]">
                  {data.certificate.courseTitle}
                </span>
              </p>
              <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-100 px-4 py-1.5 font-mono text-xs text-[#D97706] dark:border-white/15 dark:bg-black/40 dark:text-[#F2B84B]">
                <Award className="h-4 w-4" />
                {data.certificate.code} · Issued{" "}
                {new Date(data.certificate.issuedAt).toLocaleDateString()}
              </div>
              <div className="pt-3">
                <a
                  href={`/api/certificates/${encodeURIComponent(data.certificate.code)}?format=pdf`}
                  className="clx-pill-btn inline-flex items-center gap-2 px-6 py-2.5"
                >
                  <Download className="h-4 w-4" />
                  Download Signed PDF Certificate
                </a>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <ShieldAlert className="mx-auto h-12 w-12 text-red-500 dark:text-red-400" />
              <h1 className="text-2xl font-medium dark:font-light">Credential Not Found</h1>
              <p className="text-xs text-slate-500 dark:text-white/60">
                No verified CyberLynx certificate matches ID <span className="font-mono">{code}</span>.
              </p>
              <Link href="/" className="clx-pill-btn inline-block px-5 py-2">
                Return Home
              </Link>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
