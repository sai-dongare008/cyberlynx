"use client";

import { useState, useRef, useEffect, type KeyboardEvent } from "react";
import { Terminal as TerminalIcon, X } from "lucide-react";
import {
  DAILY_CYBER_TIPS,
  PROJECTS_DATA,
  SITE_PROFILE,
  SKILLS_DATA,
} from "@/data/portfolio";

interface TerminalLine {
  id: string;
  type: "input" | "output";
  text: string;
}

const COMMANDS = [
  "help",
  "about",
  "skills",
  "projects",
  "lab",
  "blog",
  "tip",
  "contact",
  "whoami",
  "clear",
  "exit",
];

interface InteractiveTerminalProps {
  open: boolean;
  onClose: () => void;
  onOpen: () => void;
}

export default function InteractiveTerminal({
  open,
  onClose,
  onOpen,
}: InteractiveTerminalProps) {
  const [lines, setLines] = useState<TerminalLine[]>([
    {
      id: "welcome-1",
      type: "output",
      text: "SAI DONGARE // INTERACTIVE SECURITY SHELL v1.0",
    },
    {
      id: "welcome-2",
      type: "output",
      text: "Type 'help' to see available commands. Press Esc to close.",
    },
  ]);
  const [input, setInput] = useState("");
  const [history, setHistory] = useState<string[]>([]);
  const [historyIdx, setHistoryIdx] = useState(-1);

  const inputRef = useRef<HTMLInputElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (open) onClose();
        else onOpen();
      } else if (e.key === "Escape" && open) {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose, onOpen]);

  useEffect(() => {
    if (open) {
      window.setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [open]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [lines]);

  const jumpToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: "smooth" });
    }
  };

  const runCommand = (rawCmd: string) => {
    const cmd = rawCmd.trim().toLowerCase();
    if (!cmd) return;

    const inputEntry: TerminalLine = {
      id: `${Date.now()}-in`,
      type: "input",
      text: `guest@saidongare:~$ ${rawCmd}`,
    };

    if (cmd === "clear") {
      setLines([]);
      return;
    }

    if (cmd === "exit") {
      onClose();
      return;
    }

    let outputText = "";

    switch (cmd) {
      case "help":
        outputText = [
          "Available commands:",
          "  about     - View bio & navigate to #about",
          "  skills    - List security domains & jump to #skills",
          "  projects  - List portfolio builds & jump to #projects",
          "  lab       - Jump to interactive Security Lab",
          "  blog      - Jump to Markdown CTF & security write-ups",
          "  tip       - Print a cybersecurity best-practice tip",
          "  contact   - Show contact details & jump to #contact",
          "  whoami    - Print current session context",
          "  clear     - Clear terminal output",
          "  exit      - Close terminal",
        ].join("\n");
        break;
      case "whoami":
        outputText = `${SITE_PROFILE.displayName} | Cybersecurity ${SITE_PROFILE.role}`;
        break;
      case "about":
        jumpToSection("about");
        outputText = `${SITE_PROFILE.aboutStory[0]}\n\n[Navigated to #about]`;
        break;
      case "skills":
        jumpToSection("skills");
        outputText =
          "Core Domains:\n" +
          SKILLS_DATA.map((s) => `  • ${s.name} (${s.category})`).join("\n") +
          "\n\n[Navigated to #skills]";
        break;
      case "projects":
        jumpToSection("projects");
        outputText =
          "Projects:\n" +
          PROJECTS_DATA.map((p) => `  • ${p.title} [${p.tag}]`).join("\n") +
          "\n\n[Navigated to #projects]";
        break;
      case "lab":
        jumpToSection("lab");
        outputText =
          "Modules: Password Strength (Local) | HIBP k-Anonymity | SHA-256 | Phishing Quiz\n[Navigated to #lab]";
        break;
      case "blog":
        jumpToSection("blog");
        outputText = "[Navigated to #blog — Markdown write-ups loaded]";
        break;
      case "tip": {
        const tip =
          DAILY_CYBER_TIPS[Math.floor(Math.random() * DAILY_CYBER_TIPS.length)];
        outputText = `[${tip.tag}] ${tip.title}\n${tip.detail}`;
        break;
      }
      case "contact":
        jumpToSection("contact");
        outputText = [
          `Email:    ${SITE_PROFILE.email}`,
          `LinkedIn: ${SITE_PROFILE.linkedinUrl}`,
          `GitHub:   ${SITE_PROFILE.githubUrl}`,
          "[Navigated to #contact]",
        ].join("\n");
        break;
      default:
        outputText = `Command not found: '${cmd}'. Type 'help' for supported commands.`;
    }

    const outputEntry: TerminalLine = {
      id: `${Date.now()}-out`,
      type: "output",
      text: outputText,
    };

    setLines((prev) => [...prev, inputEntry, outputEntry]);
    setHistory((prev) => [rawCmd, ...prev].slice(0, 25));
    setHistoryIdx(-1);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      runCommand(input);
      setInput("");
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (history.length === 0) return;
      const nextIdx = Math.min(history.length - 1, historyIdx + 1);
      setHistoryIdx(nextIdx);
      setInput(history[nextIdx] ?? "");
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      if (historyIdx <= 0) {
        setHistoryIdx(-1);
        setInput("");
      } else {
        const nextIdx = historyIdx - 1;
        setHistoryIdx(nextIdx);
        setInput(history[nextIdx] ?? "");
      }
    } else if (e.key === "Tab") {
      e.preventDefault();
      const match = COMMANDS.find((c) =>
        c.startsWith(input.trim().toLowerCase())
      );
      if (match) setInput(match);
    }
  };

  return (
    <>
      {/* Floating quick launcher */}
      {!open && (
        <button
          type="button"
          onClick={onOpen}
          aria-label="Open interactive terminal"
          className="glass-pill iridescent-border fixed right-5 bottom-5 z-40 inline-flex items-center gap-2 rounded-full px-4 py-2.5 font-mono text-xs text-white shadow-[0_0_30px_rgba(91,108,255,0.4)] transition hover:scale-105"
        >
          <TerminalIcon className="h-4 w-4 text-[#FF7A45]" />
          <span>Terminal</span>
          <span className="hidden rounded border border-white/15 px-1.5 py-0.5 text-[10px] text-zinc-400 sm:inline">
            Ctrl+K
          </span>
        </button>
      )}

      {/* Terminal Dialog */}
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Interactive Cybersecurity Terminal"
          className="fixed inset-0 z-[75] flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
          onClick={onClose}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="glass-panel iridescent-border flex h-[480px] w-full max-w-2xl flex-col overflow-hidden rounded-3xl bg-black/90"
          >
            <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
              <div className="flex items-center gap-2.5 font-mono text-xs text-zinc-300">
                <span className="h-2.5 w-2.5 rounded-full bg-[#FF7A45]" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#5B6CFF]" />
                <span>sai-dongare-shell — bash</span>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close terminal"
                className="rounded-full p-1 text-zinc-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div
              className="flex-1 space-y-3 overflow-y-auto p-5 font-mono text-xs leading-relaxed sm:text-sm"
              onClick={() => inputRef.current?.focus()}
            >
              {lines.map((line) => (
                <pre
                  key={line.id}
                  className={`whitespace-pre-wrap font-mono ${
                    line.type === "input" ? "text-[#FF7A45]" : "text-zinc-200"
                  }`}
                >
                  {line.text}
                </pre>
              ))}
              <div ref={bottomRef} />
            </div>

            <div className="border-t border-white/10 bg-black/80 px-5 py-3">
              <div className="flex items-center gap-2 font-mono text-xs sm:text-sm">
                <span className="shrink-0 text-[#5B6CFF]">
                  guest@saidongare:~$
                </span>
                <input
                  ref={inputRef}
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="help | about | projects | contact"
                  aria-label="Terminal command input"
                  className="w-full bg-transparent text-white placeholder:text-zinc-600 focus:outline-none"
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
