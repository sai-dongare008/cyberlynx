import { Activity, Radar, Bug, Database, Terminal } from "lucide-react";
import { TOOLS_DATA } from "@/data/portfolio";

function ToolIcon({ name }: { name: string }) {
  switch (name) {
    case "Wireshark":
      return <Activity className="h-5 w-5 text-[#5B6CFF]" />;
    case "Nmap":
      return <Radar className="h-5 w-5 text-[#FF7A45]" />;
    case "Burp Suite":
      return <Bug className="h-5 w-5 text-[#FF7A45]" />;
    case "Splunk":
      return <Database className="h-5 w-5 text-[#5B6CFF]" />;
    default:
      return <Terminal className="h-5 w-5 text-white" />;
  }
}

export default function ToolsMarquee() {
  const repeatedTools = [...TOOLS_DATA, ...TOOLS_DATA];

  return (
    <section
      aria-label="Cybersecurity Tools"
      className="relative overflow-hidden border-y border-white/10 bg-black/70 py-14"
    >
      <div className="mx-auto mb-7 max-w-6xl px-5 sm:px-8">
        <p className="font-mono text-xs tracking-[0.24em] text-zinc-400 uppercase">
          03 // Core Tooling Strip (Hover to Pause)
        </p>
      </div>

      <div className="relative overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 z-10 w-16 bg-gradient-to-r from-black to-transparent sm:w-28"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 z-10 w-16 bg-gradient-to-l from-black to-transparent sm:w-28"
        />

        <div className="animate-marquee gap-5 px-4">
          {repeatedTools.map((tool, index) => (
            <div
              key={`${tool.name}-${index}`}
              className="glass-panel flex min-w-[260px] items-center gap-4 rounded-2xl px-5 py-4 transition hover:border-[#FF7A45]/50"
            >
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/5">
                <ToolIcon name={tool.name} />
              </span>
              <div>
                <p className="font-heading text-base font-bold text-white">
                  {tool.name}
                </p>
                <p className="font-mono text-[11px] text-[#FF7A45]">
                  {tool.category}
                </p>
                <p className="mt-0.5 text-xs text-zinc-400">{tool.usage}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
