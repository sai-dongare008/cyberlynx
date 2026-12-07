"use client";

import { useState } from "react";
import { Menu, X, Terminal as TerminalIcon, ArrowUpRight } from "lucide-react";

interface NavbarProps {
  onOpenTerminal: () => void;
}

const NAV_LINKS = [
  { label: "About", href: "#about" },
  { label: "Skills", href: "#skills" },
  { label: "Projects", href: "#projects" },
  { label: "Lab", href: "#lab" },
  { label: "Blog", href: "#blog" },
  { label: "Contact", href: "#contact" },
];

export default function Navbar({ onOpenTerminal }: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="fixed inset-x-0 top-4 z-50 px-4 sm:px-6 lg:px-8">
      <nav
        aria-label="Primary Navigation"
        className="glass-pill iridescent-border mx-auto flex max-w-6xl items-center justify-between rounded-full px-4 py-2.5 sm:px-6"
      >
        {/* Original Brand Logo */}
        <a
          href="#"
          className="group flex items-center gap-2.5 rounded-full py-1 pr-2 focus-visible:outline-none"
        >
          <svg
            width="30"
            height="30"
            viewBox="0 0 36 36"
            fill="none"
            aria-hidden="true"
            className="transition-transform duration-300 group-hover:rotate-6"
          >
            <defs>
              <linearGradient id="sdBrandGrad" x1="0" y1="0" x2="36" y2="36">
                <stop offset="0%" stopColor="#FF7A45" />
                <stop offset="100%" stopColor="#5B6CFF" />
              </linearGradient>
            </defs>
            <path
              d="M18 3L31 8.5V17.5C31 25.1 25.4 31.1 18 33C10.6 31.1 5 25.1 5 17.5V8.5L18 3Z"
              stroke="url(#sdBrandGrad)"
              strokeWidth="2"
              fill="rgba(255,255,255,0.04)"
            />
            <path
              d="M13 15.5C13 13.8 14.5 12.5 18 12.5C21 12.5 22.5 13.5 22.5 15C22.5 18 13.5 17 13.5 20.5C13.5 22.2 15 23.5 18 23.5C21 23.5 23 22.3 23 20.8"
              stroke="#FFFFFF"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </svg>
          <span className="font-heading text-sm font-bold tracking-[0.2em] text-white sm:text-base">
            SAI DONGARE
          </span>
        </a>

        {/* Desktop Links */}
        <ul className="hidden items-center gap-1 lg:flex">
          {NAV_LINKS.map((item) => (
            <li key={item.href}>
              <a
                href={item.href}
                className="rounded-full px-3.5 py-1.5 text-sm font-medium text-zinc-300 transition hover:bg-white/10 hover:text-white"
              >
                {item.label}
              </a>
            </li>
          ))}
        </ul>

        {/* Action Buttons */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenTerminal}
            title="Open Interactive Terminal (Ctrl+K)"
            aria-label="Open Interactive Terminal"
            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1.5 font-mono text-xs text-zinc-200 transition hover:border-[#5B6CFF]/70 hover:bg-[#5B6CFF]/15 hover:text-white"
          >
            <TerminalIcon className="h-3.5 w-3.5 text-[#5B6CFF]" />
            <span className="hidden sm:inline">CLI</span>
          </button>

          <a
            href="#contact"
            className="hidden items-center gap-1.5 rounded-full bg-gradient-to-r from-[#FF7A45] to-[#5B6CFF] px-4 py-2 font-heading text-xs font-semibold tracking-wider text-white shadow-[0_0_24px_rgba(255,122,69,0.4)] transition hover:scale-[1.03] hover:shadow-[0_0_32px_rgba(91,108,255,0.55)] sm:inline-flex"
          >
            Hire Me
            <ArrowUpRight className="h-3.5 w-3.5" />
          </a>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white lg:hidden"
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </nav>

      {/* Mobile Dropdown */}
      {mobileOpen && (
        <div className="glass-panel iridescent-border mx-auto mt-3 max-w-6xl rounded-3xl p-4 lg:hidden">
          <ul className="grid grid-cols-2 gap-2">
            {NAV_LINKS.map((item) => (
              <li key={item.href}>
                <a
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className="block rounded-2xl border border-white/10 bg-white/5 px-4 py-2.5 text-center text-sm font-medium text-zinc-200 transition hover:border-[#FF7A45]/50 hover:text-white"
                >
                  {item.label}
                </a>
              </li>
            ))}
          </ul>
          <a
            href="#contact"
            onClick={() => setMobileOpen(false)}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#FF7A45] to-[#5B6CFF] py-2.5 font-heading text-sm font-semibold tracking-wider text-white"
          >
            Hire Me
            <ArrowUpRight className="h-4 w-4" />
          </a>
        </div>
      )}
    </header>
  );
}
