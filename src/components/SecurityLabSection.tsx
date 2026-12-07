"use client";

import { useState, useMemo } from "react";
import {
  KeyRound,
  ShieldCheck,
  ShieldAlert,
  Hash,
  MailWarning,
  Eye,
  EyeOff,
  Copy,
  Check,
  Search,
  RotateCcw,
} from "lucide-react";
import SectionHeading from "@/components/SectionHeading";
import { analyzePasswordStrength } from "@/lib/security";
import { PHISHING_SCENARIOS } from "@/data/portfolio";

type LabTab = "password" | "hibp" | "sha256" | "phishing";

async function digestHex(
  algorithm: "SHA-1" | "SHA-256",
  input: string
): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const hashBuffer = await crypto.subtle.digest(algorithm, bytes);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export default function SecurityLabSection() {
  const [activeTab, setActiveTab] = useState<LabTab>("password");

  // 1. Password strength state (never leaves browser)
  const [pwdInput, setPwdInput] = useState("");
  const [showPwd, setShowPwd] = useState(false);
  const pwdAnalysis = useMemo(
    () => analyzePasswordStrength(pwdInput),
    [pwdInput]
  );

  // 2. HIBP k-anonymity check state
  const [hibpInput, setHibpInput] = useState("");
  const [showHibpPwd, setShowHibpPwd] = useState(false);
  const [hibpStatus, setHibpStatus] = useState<
    | { state: "idle" }
    | { state: "loading" }
    | { state: "safe"; prefix: string }
    | { state: "pwned"; count: number; prefix: string }
    | { state: "error"; message: string }
  >({ state: "idle" });

  // 3. SHA-256 generator state
  const [hashInput, setHashInput] = useState("");
  const [hashOutput, setHashOutput] = useState("");
  const [uppercaseHash, setUppercaseHash] = useState(false);
  const [copiedHash, setCopiedHash] = useState(false);

  // 4. Phishing quiz state
  const [quizIndex, setQuizIndex] = useState(0);
  const [quizAnswers, setQuizAnswers] = useState<Record<string, boolean>>({});

  const currentScenario = PHISHING_SCENARIOS[quizIndex];
  const selectedAnswer = quizAnswers[currentScenario.id];
  const hasAnsweredCurrent = selectedAnswer !== undefined;

  const quizScore = useMemo(() => {
    return PHISHING_SCENARIOS.reduce((acc, item) => {
      const ans = quizAnswers[item.id];
      return ans !== undefined && ans === item.isPhishing ? acc + 1 : acc;
    }, 0);
  }, [quizAnswers]);

  const handleHibpCheck = async () => {
    if (!hibpInput) return;
    setHibpStatus({ state: "loading" });

    try {
      const sha1 = (await digestHex("SHA-1", hibpInput)).toUpperCase();
      const prefix = sha1.slice(0, 5);
      const suffix = sha1.slice(5);

      const response = await fetch(
        `https://api.pwnedpasswords.com/range/${prefix}`,
        {
          headers: { "Add-Padding": "true" },
        }
      );

      if (!response.ok) {
        throw new Error(`HIBP API responded with HTTP ${response.status}`);
      }

      const body = await response.text();
      const lines = body.split("\n");
      let breachCount = 0;

      for (const line of lines) {
        const [hashSuffix, countStr] = line.trim().split(":");
        if (hashSuffix === suffix) {
          breachCount = Number.parseInt(countStr ?? "0", 10) || 0;
          break;
        }
      }

      if (breachCount > 0) {
        setHibpStatus({ state: "pwned", count: breachCount, prefix });
      } else {
        setHibpStatus({ state: "safe", prefix });
      }
    } catch (err) {
      setHibpStatus({
        state: "error",
        message:
          err instanceof Error
            ? err.message
            : "Could not reach Have I Been Pwned API.",
      });
    }
  };

  const handleHashChange = async (value: string) => {
    setHashInput(value);
    if (!value) {
      setHashOutput("");
      return;
    }
    const hex = await digestHex("SHA-256", value);
    setHashOutput(hex);
  };

  const displayedHash = uppercaseHash
    ? hashOutput.toUpperCase()
    : hashOutput.toLowerCase();

  const copyHash = async () => {
    if (!displayedHash) return;
    try {
      await navigator.clipboard.writeText(displayedHash);
      setCopiedHash(true);
      window.setTimeout(() => setCopiedHash(false), 1800);
    } catch {
      // Clipboard blocked
    }
  };

  const tabs: { id: LabTab; label: string; icon: typeof KeyRound }[] = [
    { id: "password", label: "Password Strength", icon: KeyRound },
    { id: "hibp", label: "Breach Check (HIBP)", icon: ShieldAlert },
    { id: "sha256", label: "SHA-256 Generator", icon: Hash },
    { id: "phishing", label: "Spot the Phishing", icon: MailWarning },
  ];

  return (
    <section id="lab" className="relative py-24 sm:py-32">
      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        <SectionHeading
          eyebrow="06 // Security Lab"
          title="Interactive browser-side security tools."
          subtitle="Hands-on utilities built with Web Crypto and k-anonymity—your secrets never leave your device."
          accent="blue"
        />

        {/* Lab Tab Switcher */}
        <div
          role="tablist"
          aria-label="Security Lab Modules"
          className="mb-8 flex flex-wrap gap-2.5"
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 rounded-full border px-4 py-2.5 font-heading text-xs font-semibold tracking-wider transition sm:text-sm ${
                  active
                    ? "border-[#5B6CFF] bg-[#5B6CFF]/20 text-white shadow-[0_0_24px_rgba(91,108,255,0.35)]"
                    : "border-white/15 bg-white/5 text-zinc-300 hover:border-white/30 hover:text-white"
                }`}
              >
                <Icon className="h-4 w-4 text-[#FF7A45]" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Panel Container */}
        <div className="glass-panel iridescent-border rounded-3xl p-6 sm:p-8">
          {/* TAB 1: PASSWORD STRENGTH */}
          {activeTab === "password" && (
            <div className="grid gap-8 lg:grid-cols-12">
              <div className="lg:col-span-7">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-heading text-xl font-bold text-white">
                    Local Password Strength Analyzer
                  </h3>
                  <span className="rounded-full border border-emerald-400/30 bg-emerald-400/10 px-3 py-1 font-mono text-[11px] text-emerald-300">
                    100% IN-BROWSER · ZERO NETWORK CALLS
                  </span>
                </div>

                <label
                  htmlFor="lab-password-input"
                  className="mt-4 block text-sm text-zinc-300"
                >
                  Test a candidate password or passphrase:
                </label>

                <div className="relative mt-2">
                  <input
                    id="lab-password-input"
                    type={showPwd ? "text" : "password"}
                    value={pwdInput}
                    onChange={(e) => setPwdInput(e.target.value)}
                    placeholder="Type a test passphrase..."
                    autoComplete="off"
                    className="w-full rounded-2xl border border-white/15 bg-black/70 px-4 py-3.5 pr-12 font-mono text-sm text-white placeholder:text-zinc-500 focus:border-[#FF7A45] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPwd((v) => !v)}
                    aria-label={showPwd ? "Hide password" : "Show password"}
                    className="absolute top-1/2 right-3 -translate-y-1/2 rounded-lg p-1.5 text-zinc-400 hover:text-white"
                  >
                    {showPwd ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>

                {/* Progress Bar */}
                <div className="mt-5">
                  <div className="mb-2 flex items-center justify-between font-mono text-xs">
                    <span className="text-zinc-300">
                      Rating:{" "}
                      <strong className="text-white">
                        {pwdAnalysis.label}
                      </strong>
                    </span>
                    <span className="text-[#FF7A45]">
                      {pwdAnalysis.entropyBits} bits · Est. GPU crack:{" "}
                      {pwdAnalysis.crackTimeEstimate}
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#FF7A45] to-[#5B6CFF] transition-all duration-300"
                      style={{ width: `${pwdAnalysis.score}%` }}
                    />
                  </div>
                </div>

                {pwdAnalysis.suggestions.length > 0 && (
                  <ul className="mt-5 space-y-1.5 text-xs text-zinc-300">
                    {pwdAnalysis.suggestions.map((tip) => (
                      <li key={tip} className="flex items-start gap-2">
                        <span className="text-[#FF7A45]">•</span>
                        <span>{tip}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="rounded-2xl border border-white/10 bg-black/50 p-5 lg:col-span-5">
                <p className="font-mono text-xs tracking-wider text-zinc-400 uppercase">
                  Policy Checklist
                </p>
                <ul className="mt-4 space-y-2.5 text-sm">
                  {[
                    ["12+ characters", pwdAnalysis.checks.length12],
                    ["16+ characters (recommended)", pwdAnalysis.checks.length16],
                    ["Uppercase letters", pwdAnalysis.checks.uppercase],
                    ["Lowercase letters", pwdAnalysis.checks.lowercase],
                    ["Numeric digits", pwdAnalysis.checks.numbers],
                    ["Special symbols", pwdAnalysis.checks.symbols],
                    ["No common dictionary patterns", pwdAnalysis.checks.noCommonPattern],
                  ].map(([label, ok]) => (
                    <li
                      key={String(label)}
                      className={`flex items-center justify-between ${
                        ok ? "text-emerald-300" : "text-zinc-500"
                      }`}
                    >
                      <span>{label}</span>
                      <span className="font-mono text-xs">
                        {ok ? "PASS" : "WAIT"}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {/* TAB 2: HIBP K-ANONYMITY */}
          {activeTab === "hibp" && (
            <div className="max-w-2xl">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-heading text-xl font-bold text-white">
                  Breached Password Check (HIBP k-Anonymity)
                </h3>
                <span className="rounded-full border border-[#5B6CFF]/40 bg-[#5B6CFF]/15 px-3 py-1 font-mono text-[11px] text-[#5B6CFF]">
                  ONLY 5-CHAR SHA-1 PREFIX SENT
                </span>
              </div>

              <p className="mt-3 text-sm leading-relaxed text-zinc-300">
                Your password is hashed locally using{" "}
                <code className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-xs">
                  crypto.subtle.digest(&quot;SHA-1&quot;)
                </code>
                . Only the first 5 hex characters are queried against{" "}
                <code className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-xs">
                  api.pwnedpasswords.com
                </code>
                , and the suffix match happens right here in your browser.
              </p>

              <div className="mt-5 flex flex-col gap-3 sm:flex-row">
                <div className="relative flex-1">
                  <input
                    type={showHibpPwd ? "text" : "password"}
                    value={hibpInput}
                    onChange={(e) => setHibpInput(e.target.value)}
                    placeholder="Enter password to check against breaches..."
                    autoComplete="off"
                    aria-label="Password to check for breaches"
                    className="w-full rounded-2xl border border-white/15 bg-black/70 px-4 py-3 pr-11 font-mono text-sm text-white placeholder:text-zinc-500 focus:border-[#5B6CFF] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowHibpPwd((v) => !v)}
                    aria-label={showHibpPwd ? "Hide password" : "Show password"}
                    className="absolute top-1/2 right-3 -translate-y-1/2 text-zinc-400 hover:text-white"
                  >
                    {showHibpPwd ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleHibpCheck}
                  disabled={!hibpInput || hibpStatus.state === "loading"}
                  className="inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#FF7A45] to-[#5B6CFF] px-6 py-3 font-heading text-sm font-semibold text-white transition hover:opacity-95 disabled:opacity-45"
                >
                  <Search className="h-4 w-4" />
                  {hibpStatus.state === "loading" ? "Checking..." : "Check Prefix"}
                </button>
              </div>

              {hibpStatus.state === "pwned" && (
                <div className="mt-5 rounded-2xl border border-[#FF7A45]/50 bg-[#FF7A45]/10 p-4 text-sm text-white">
                  <p className="font-heading font-bold text-[#FF7A45]">
                    Breach Match Found ({hibpStatus.count.toLocaleString()} times)
                  </p>
                  <p className="mt-1 text-zinc-300">
                    SHA-1 prefix <code className="font-mono">{hibpStatus.prefix}</code>{" "}
                    returned a matching suffix in public breach corpuses. Do not
                    use this password anywhere.
                  </p>
                </div>
              )}

              {hibpStatus.state === "safe" && (
                <div className="mt-5 rounded-2xl border border-emerald-400/40 bg-emerald-400/10 p-4 text-sm text-white">
                  <p className="flex items-center gap-2 font-heading font-bold text-emerald-300">
                    <ShieldCheck className="h-4 w-4" />
                    No Match in HIBP Range (Prefix {hibpStatus.prefix})
                  </p>
                  <p className="mt-1 text-zinc-300">
                    Not found in known Pwned Passwords datasets. Still pair with
                    a unique 16+ char passphrase and MFA.
                  </p>
                </div>
              )}

              {hibpStatus.state === "error" && (
                <div className="mt-5 rounded-2xl border border-red-400/40 bg-red-500/10 p-4 text-sm text-red-200">
                  {hibpStatus.message}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: SHA-256 HASH GENERATOR */}
          {activeTab === "sha256" && (
            <div className="max-w-3xl">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-heading text-xl font-bold text-white">
                  Client-Side SHA-256 Hash Generator
                </h3>
                <label className="inline-flex items-center gap-2 font-mono text-xs text-zinc-300">
                  <input
                    type="checkbox"
                    checked={uppercaseHash}
                    onChange={(e) => setUppercaseHash(e.target.checked)}
                    className="accent-[#FF7A45]"
                  />
                  UPPERCASE HEX
                </label>
              </div>

              <textarea
                rows={4}
                value={hashInput}
                onChange={(e) => void handleHashChange(e.target.value)}
                placeholder="Enter text, config snippet, or indicator to compute its SHA-256 digest..."
                aria-label="Input text for SHA-256 hashing"
                className="mt-4 w-full rounded-2xl border border-white/15 bg-black/70 p-4 font-mono text-sm text-white placeholder:text-zinc-500 focus:border-[#FF7A45] focus:outline-none"
              />

              <div className="mt-4 rounded-2xl border border-white/10 bg-black/70 p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] text-zinc-400 uppercase">
                    SHA-256 Digest (256-bit)
                  </span>
                  <button
                    type="button"
                    onClick={copyHash}
                    disabled={!displayedHash}
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1 font-mono text-xs text-zinc-200 hover:border-[#FF7A45]/60 disabled:opacity-40"
                  >
                    {copiedHash ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copy
                      </>
                    )}
                  </button>
                </div>
                <p className="mt-2 min-h-[24px] break-all font-mono text-xs text-[#FF7A45] sm:text-sm">
                  {displayedHash || "Digest will appear here instantaneously..."}
                </p>
              </div>
            </div>
          )}

          {/* TAB 4: SPOT THE PHISHING QUIZ */}
          {activeTab === "phishing" && (
            <div>
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-heading text-xl font-bold text-white">
                    Spot the Phishing Challenge
                  </h3>
                  <p className="text-xs text-zinc-400">
                    Scenario {quizIndex + 1} of {PHISHING_SCENARIOS.length} ·
                    Score: {quizScore}/{PHISHING_SCENARIOS.length}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setQuizAnswers({});
                    setQuizIndex(0);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 font-mono text-xs text-zinc-300 hover:text-white"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset Quiz
                </button>
              </div>

              {/* Simulated Email Card */}
              <div className="rounded-2xl border border-white/15 bg-black/75 p-5 sm:p-6">
                <div className="space-y-1 border-b border-white/10 pb-4 font-mono text-xs">
                  <p className="text-zinc-400">
                    From:{" "}
                    <span className="text-white">
                      {currentScenario.senderName} &lt;{currentScenario.senderEmail}&gt;
                    </span>
                  </p>
                  <p className="text-zinc-400">
                    Subject:{" "}
                    <span className="font-semibold text-white">
                      {currentScenario.subject}
                    </span>
                  </p>
                </div>

                <p className="mt-4 text-sm leading-relaxed text-zinc-200">
                  {currentScenario.previewBody}
                </p>

                <div className="mt-4 inline-block rounded-xl border border-white/15 bg-white/5 px-4 py-2.5">
                  <p className="font-heading text-xs font-semibold text-[#5B6CFF]">
                    Button: {currentScenario.ctaText}
                  </p>
                  <p className="mt-0.5 break-all font-mono text-[11px] text-zinc-400">
                    Target URL: {currentScenario.ctaUrl}
                  </p>
                </div>
              </div>

              {/* Decision Buttons */}
              <div className="mt-5 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() =>
                    setQuizAnswers((prev) => ({
                      ...prev,
                      [currentScenario.id]: true,
                    }))
                  }
                  className={`rounded-full border px-5 py-2.5 font-heading text-sm font-semibold transition ${
                    selectedAnswer === true
                      ? "border-[#FF7A45] bg-[#FF7A45]/25 text-white"
                      : "border-white/15 bg-white/5 text-zinc-200 hover:border-[#FF7A45]/60"
                  }`}
                >
                  Flag as Phishing
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setQuizAnswers((prev) => ({
                      ...prev,
                      [currentScenario.id]: false,
                    }))
                  }
                  className={`rounded-full border px-5 py-2.5 font-heading text-sm font-semibold transition ${
                    selectedAnswer === false
                      ? "border-[#5B6CFF] bg-[#5B6CFF]/25 text-white"
                      : "border-white/15 bg-white/5 text-zinc-200 hover:border-[#5B6CFF]/60"
                  }`}
                >
                  Looks Legitimate
                </button>

                <div className="ml-auto flex gap-2">
                  <button
                    type="button"
                    disabled={quizIndex === 0}
                    onClick={() => setQuizIndex((i) => Math.max(0, i - 1))}
                    className="rounded-full border border-white/15 px-4 py-2 text-xs text-zinc-300 disabled:opacity-35"
                  >
                    Prev
                  </button>
                  <button
                    type="button"
                    disabled={quizIndex === PHISHING_SCENARIOS.length - 1}
                    onClick={() =>
                      setQuizIndex((i) =>
                        Math.min(PHISHING_SCENARIOS.length - 1, i + 1)
                      )
                    }
                    className="rounded-full border border-white/15 bg-white/10 px-4 py-2 text-xs font-semibold text-white disabled:opacity-35"
                  >
                    Next Scenario
                  </button>
                </div>
              </div>

              {hasAnsweredCurrent && (
                <div
                  className={`mt-5 rounded-2xl border p-4 text-sm ${
                    selectedAnswer === currentScenario.isPhishing
                      ? "border-emerald-400/40 bg-emerald-400/10"
                      : "border-[#FF7A45]/45 bg-[#FF7A45]/10"
                  }`}
                >
                  <p className="font-heading font-bold text-white">
                    {selectedAnswer === currentScenario.isPhishing
                      ? "Correct Assessment!"
                      : "Careful — Review the Indicators:"}
                  </p>
                  <p className="mt-1 text-zinc-200">
                    {currentScenario.explanation}
                  </p>
                  {currentScenario.redFlags.length > 0 && (
                    <ul className="mt-3 space-y-1 text-xs text-zinc-300">
                      {currentScenario.redFlags.map((flag) => (
                        <li key={flag} className="flex items-start gap-2">
                          <span className="text-[#FF7A45]">⚑</span>
                          <span>{flag}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
