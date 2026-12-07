import { Award, ShieldAlert } from "lucide-react";
import SectionHeading from "@/components/SectionHeading";
import { CERTIFICATIONS_DATA } from "@/data/portfolio";

export default function CertificationsSection() {
  return (
    <section id="certifications" className="relative py-24 sm:py-32">
      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        <SectionHeading
          eyebrow="05 // Certifications & Achievements"
          title="Verified credentials & milestones."
          subtitle="Zero invented metrics—cards below are clearly marked placeholders ready for your verified certificates and CTF achievements."
          accent="blue"
        />

        <div className="grid gap-6 md:grid-cols-3">
          {CERTIFICATIONS_DATA.map((cert) => (
            <article
              key={cert.id}
              className="glass-panel iridescent-border flex flex-col justify-between rounded-3xl p-6"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#5B6CFF]/15 text-[#5B6CFF]">
                    <Award className="h-5 w-5" />
                  </span>
                  {cert.isPlaceholder && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#FF7A45]/35 bg-[#FF7A45]/10 px-2.5 py-0.5 font-mono text-[10px] text-[#FF7A45]">
                      <ShieldAlert className="h-3 w-3" />
                      PLACEHOLDER
                    </span>
                  )}
                </div>

                <h3 className="mt-4 font-heading text-lg font-bold text-white">
                  {cert.title}
                </h3>
                <p className="mt-1 font-mono text-xs text-[#5B6CFF]">
                  {cert.issuer}
                </p>
                <p className="mt-3 text-sm leading-relaxed text-zinc-300">
                  {cert.credentialNote}
                </p>
              </div>

              <div className="mt-5 border-t border-white/10 pt-4 font-mono text-xs text-zinc-400">
                {cert.status}
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
