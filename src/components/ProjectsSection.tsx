"use client";

import { useState, type MouseEvent } from "react";
import { Github, ArrowUpRight, Layers } from "lucide-react";
import SectionHeading from "@/components/SectionHeading";
import { PROJECTS_DATA, type ProjectItem } from "@/data/portfolio";
import { useDeviceCapabilities } from "@/hooks/useDeviceCapabilities";

function ProjectTiltCard({
  project,
  enableTilt,
}: {
  project: ProjectItem;
  enableTilt: boolean;
}) {
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 50 });

  const handleMouseMove = (e: MouseEvent<HTMLElement>) => {
    if (!enableTilt) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;
    setTilt({
      rx: (0.5 - y) * 11,
      ry: (x - 0.5) * 11,
      gx: Math.round(x * 100),
      gy: Math.round(y * 100),
    });
  };

  const resetTilt = () => setTilt({ rx: 0, ry: 0, gx: 50, gy: 50 });

  return (
    <article
      onMouseMove={handleMouseMove}
      onMouseLeave={resetTilt}
      style={
        enableTilt
          ? {
              transform: `perspective(1000px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
              transition: "transform 160ms ease-out",
            }
          : undefined
      }
      className="glass-panel iridescent-border group relative flex flex-col justify-between overflow-hidden rounded-3xl p-6 sm:p-7"
    >
      {/* Dynamic cursor glow */}
      {enableTilt && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
          style={{
            background: `radial-gradient(circle at ${tilt.gx}% ${tilt.gy}%, rgba(255,122,69,0.14), rgba(91,108,255,0.08) 40%, transparent 72%)`,
          }}
        />
      )}

      <div className="relative z-10">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-mono text-xs text-[#5B6CFF]">
            <Layers className="h-3.5 w-3.5" />
            {project.tag}
          </span>
          {project.isPlaceholder && (
            <span className="rounded-full border border-[#FF7A45]/35 bg-[#FF7A45]/10 px-2.5 py-0.5 font-mono text-[10px] text-[#FF7A45]">
              PLACEHOLDER
            </span>
          )}
        </div>

        <h3 className="mt-3 font-heading text-xl font-bold text-white sm:text-2xl">
          {project.title}
        </h3>

        <dl className="mt-5 space-y-3 text-sm leading-relaxed">
          <div>
            <dt className="font-mono text-[11px] tracking-wider text-[#FF7A45] uppercase">
              Problem
            </dt>
            <dd className="mt-0.5 text-zinc-300">{project.problem}</dd>
          </div>
          <div>
            <dt className="font-mono text-[11px] tracking-wider text-[#5B6CFF] uppercase">
              Approach
            </dt>
            <dd className="mt-0.5 text-zinc-300">{project.approach}</dd>
          </div>
          <div>
            <dt className="font-mono text-[11px] tracking-wider text-zinc-400 uppercase">
              Result
            </dt>
            <dd className="mt-0.5 text-zinc-200">{project.result}</dd>
          </div>
        </dl>
      </div>

      <div className="relative z-10 mt-6 border-t border-white/10 pt-5">
        <div className="mb-4 flex flex-wrap gap-2">
          {project.stack.map((tech) => (
            <span
              key={tech}
              className="rounded-full border border-white/10 bg-white/5 px-3 py-1 font-mono text-[11px] text-zinc-300"
            >
              {tech}
            </span>
          ))}
        </div>

        <a
          href={project.githubUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-white transition hover:border-[#FF7A45]/60 hover:bg-[#FF7A45]/15"
        >
          <Github className="h-4 w-4" />
          View on GitHub
          <ArrowUpRight className="h-3.5 w-3.5" />
        </a>
      </div>
    </article>
  );
}

export default function ProjectsSection() {
  const { isMobile, prefersReducedMotion, mounted } = useDeviceCapabilities();
  const enableTilt = mounted && !isMobile && !prefersReducedMotion;

  return (
    <section id="projects" className="relative py-24 sm:py-32">
      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        <SectionHeading
          eyebrow="04 // Projects"
          title="Security builds & defensive engineering."
          subtitle="Structured by Problem, Approach, and Result. Sample placeholders are marked so you can swap in your real repositories."
          accent="orange"
        />

        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {PROJECTS_DATA.map((project) => (
            <ProjectTiltCard
              key={project.id}
              project={project}
              enableTilt={enableTilt}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
