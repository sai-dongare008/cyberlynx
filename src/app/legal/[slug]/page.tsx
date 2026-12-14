import Link from "next/link";
import { notFound } from "next/navigation";
import { CyberLynxNav } from "@/components/CyberLynxNav";

const LEGAL_PAGES: Record<string, { title: string; body: string[] }> = {
  privacy: {
    title: "Privacy Policy",
    body: [
      "CyberLynx Security Labs Pvt. Ltd. collects only the minimum account and telemetry data required to deliver live classes, watermarked recorded lectures, GST invoices, and verified certificates.",
      "Passwords are hashed with memory-hard Argon2id. Payment card numbers are never processed or stored by CyberLynx servers; all card/UPI flows are handled directly by PCI-DSS Level 1 gateways (Razorpay & Stripe).",
      "Video streams and study material PDFs use short-lived cryptographic signed URLs tied to your verified enrollment record.",
    ],
  },
  terms: {
    title: "Terms of Training & Acceptable Use",
    body: [
      "All offensive security techniques, payloads, and lab guides taught on CyberLynx are strictly for authorized penetration testing, defensive threat hunting, and educational lab environments.",
      "Account sharing, scraping, or redistribution of watermarked lectures or locked lab guides violates your student license and results in immediate enrollment revocation.",
    ],
  },
  "refund-policy": {
    title: "Refund & Cancellation Policy",
    body: [
      "Students may request a full refund within 7 calendar days of purchase provided less than 20% of recorded modules have been completed and no certificate has been issued.",
      "Approved refunds are issued back to the original Razorpay/Stripe payment source within 5-7 business days, and corresponding cohort access is revoked automatically via signed webhook.",
    ],
  },
};

export default async function LegalPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const doc = LEGAL_PAGES[slug];
  if (!doc) notFound();

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 dark:bg-[#05040A] dark:text-white">
      <CyberLynxNav />
      <main className="mx-auto max-w-3xl px-6 pt-28 pb-20">
        <p className="text-[11px] font-semibold tracking-[0.22em] text-[#D97706] uppercase dark:text-[#F2B84B]">
          CYBERLYNX.COM · LEGAL
        </p>
        <h1 className="mt-2 text-4xl font-light">{doc.title}</h1>
        <div className="mt-8 space-y-5 text-sm leading-relaxed text-slate-600 dark:font-light dark:text-white/75">
          {doc.body.map((p) => (
            <p key={p}>{p}</p>
          ))}
        </div>
        <Link href="/" className="mt-10 inline-block text-xs font-semibold text-[#6D4AFF] underline dark:text-[#2EE6C5]">
          ← Back to CyberLynx
        </Link>
      </main>
    </div>
  );
}
