"use client";

import { useState, useRef, useEffect, type FormEvent } from "react";
import { Mail, Linkedin, Github, Send, ShieldCheck } from "lucide-react";
import SectionHeading from "@/components/SectionHeading";
import { SITE_PROFILE } from "@/data/portfolio";

export default function ContactSection() {
  const formStartedAtRef = useRef<number>(0);

  useEffect(() => {
    formStartedAtRef.current = Date.now();
  }, []);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [companyWebsite, setCompanyWebsite] = useState(""); // Honeypot
  const [status, setStatus] = useState<{
    type: "idle" | "submitting" | "success" | "error";
    text?: string;
  }>({ type: "idle" });

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setStatus({ type: "submitting" });

    try {
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          subject,
          message,
          companyWebsite,
          formStartedAt: formStartedAtRef.current,
        }),
      });

      const result = (await response.json()) as {
        error?: string;
        message?: string;
      };

      if (!response.ok) {
        setStatus({
          type: "error",
          text: result.error || "Unable to send message.",
        });
        return;
      }

      setStatus({
        type: "success",
        text: result.message || "Message sent!",
      });
      setName("");
      setEmail("");
      setSubject("");
      setMessage("");
      formStartedAtRef.current = Date.now();
    } catch {
      setStatus({
        type: "error",
        text: "Network error while sending message.",
      });
    }
  };

  return (
    <section id="contact" className="relative pt-24 pb-20 sm:pt-32">
      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        <SectionHeading
          eyebrow="08 // Contact"
          title="Initiate a secure connection."
          subtitle="Protected by Zod input validation, honeypot trap, timing check, and server-side rate limiting."
          accent="blue"
        />

        <div className="grid gap-8 lg:grid-cols-12">
          {/* Contact Form */}
          <form
            onSubmit={handleSubmit}
            className="glass-panel iridescent-border space-y-5 rounded-3xl p-6 sm:p-8 lg:col-span-7"
          >
            {/* Hidden Honeypot against spam bots */}
            <div className="sr-only" aria-hidden="true">
              <label htmlFor="company-website">Company Website</label>
              <input
                id="company-website"
                name="companyWebsite"
                type="text"
                tabIndex={-1}
                autoComplete="off"
                value={companyWebsite}
                onChange={(e) => setCompanyWebsite(e.target.value)}
              />
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="contact-name"
                  className="mb-1.5 block font-mono text-xs text-zinc-300"
                >
                  Name
                </label>
                <input
                  id="contact-name"
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your name"
                  className="w-full rounded-2xl border border-white/15 bg-black/70 px-4 py-3 text-sm text-white placeholder:text-zinc-500 focus:border-[#FF7A45] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="contact-email"
                  className="mb-1.5 block font-mono text-xs text-zinc-300"
                >
                  Email
                </label>
                <input
                  id="contact-email"
                  type="email"
                  required
                  maxLength={120}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@domain.com"
                  className="w-full rounded-2xl border border-white/15 bg-black/70 px-4 py-3 text-sm text-white placeholder:text-zinc-500 focus:border-[#FF7A45] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="contact-subject"
                className="mb-1.5 block font-mono text-xs text-zinc-300"
              >
                Subject
              </label>
              <input
                id="contact-subject"
                type="text"
                required
                minLength={3}
                maxLength={120}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Role opportunity, collaboration, or security inquiry"
                className="w-full rounded-2xl border border-white/15 bg-black/70 px-4 py-3 text-sm text-white placeholder:text-zinc-500 focus:border-[#5B6CFF] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="contact-message"
                className="mb-1.5 block font-mono text-xs text-zinc-300"
              >
                Message
              </label>
              <textarea
                id="contact-message"
                rows={5}
                required
                minLength={10}
                maxLength={2000}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Share details about your inquiry..."
                className="w-full rounded-2xl border border-white/15 bg-black/70 p-4 text-sm text-white placeholder:text-zinc-500 focus:border-[#5B6CFF] focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4">
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-zinc-400">
                <ShieldCheck className="h-4 w-4 text-emerald-400" />
                Rate-limited &amp; spam-protected
              </span>

              <button
                type="submit"
                disabled={status.type === "submitting"}
                className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#FF7A45] to-[#5B6CFF] px-6 py-3 font-heading text-sm font-semibold tracking-wider text-white shadow-[0_0_24px_rgba(255,122,69,0.4)] transition hover:scale-[1.02] disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
                {status.type === "submitting" ? "Sending..." : "Send Message"}
              </button>
            </div>

            {status.type === "success" && (
              <p
                role="status"
                className="rounded-2xl border border-emerald-400/40 bg-emerald-400/10 p-3.5 text-sm text-emerald-200"
              >
                {status.text}
              </p>
            )}
            {status.type === "error" && (
              <p
                role="alert"
                className="rounded-2xl border border-red-400/40 bg-red-500/10 p-3.5 text-sm text-red-200"
              >
                {status.text}
              </p>
            )}
          </form>

          {/* Direct Channels */}
          <div className="space-y-4 lg:col-span-5">
            <a
              href={`mailto:${SITE_PROFILE.email}`}
              className="glass-panel iridescent-border flex items-center gap-4 rounded-3xl p-6 transition hover:border-[#FF7A45]/50"
            >
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#FF7A45]/15 text-[#FF7A45]">
                <Mail className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="font-mono text-xs text-zinc-400 uppercase">
                  Email (Placeholder)
                </p>
                <p className="truncate font-heading text-lg font-semibold text-white">
                  {SITE_PROFILE.email}
                </p>
              </div>
            </a>

            <a
              href={SITE_PROFILE.linkedinUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="glass-panel iridescent-border flex items-center gap-4 rounded-3xl p-6 transition hover:border-[#5B6CFF]/50"
            >
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#5B6CFF]/15 text-[#5B6CFF]">
                <Linkedin className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="font-mono text-xs text-zinc-400 uppercase">
                  LinkedIn (Placeholder)
                </p>
                <p className="truncate font-heading text-lg font-semibold text-white">
                  Connect on LinkedIn
                </p>
              </div>
            </a>

            <a
              href={SITE_PROFILE.githubUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="glass-panel iridescent-border flex items-center gap-4 rounded-3xl p-6 transition hover:border-white/40"
            >
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/10 text-white">
                <Github className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="font-mono text-xs text-zinc-400 uppercase">
                  GitHub (Placeholder)
                </p>
                <p className="truncate font-heading text-lg font-semibold text-white">
                  Explore Security Repos
                </p>
              </div>
            </a>
          </div>
        </div>

        <footer className="mt-20 border-t border-white/10 pt-8 text-center font-mono text-xs text-zinc-500">
          <p>
            © {new Date().getFullYear()} SAI DONGARE · Built with Next.js,
            Three.js &amp; Strict Security Headers.
          </p>
        </footer>
      </div>
    </section>
  );
}
