"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { Compass, CheckCircle2 } from "lucide-react";
import SectionHeading from "@/components/SectionHeading";
import { SKILLS_DATA, type SkillNode } from "@/data/portfolio";
import { useDeviceCapabilities } from "@/hooks/useDeviceCapabilities";

const SkillSphereCanvas = dynamic(
  () => import("@/components/three/SkillSphereCanvas"),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[360px] items-center justify-center sm:h-[440px]">
        <div className="h-48 w-48 animate-pulse rounded-full border border-[#5B6CFF]/40 bg-[radial-gradient(circle,rgba(91,108,255,0.22),transparent_70%)]" />
      </div>
    ),
  }
);

export default function SkillsSection() {
  const [selectedSkill, setSelectedSkill] = useState<SkillNode>(SKILLS_DATA[0]);
  const { isMobile, prefersReducedMotion, mounted } = useDeviceCapabilities();

  return (
    <section id="skills" className="relative py-24 sm:py-32">
      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        <SectionHeading
          eyebrow="02 // Skills"
          title="Interactive 3D Skill Sphere."
          subtitle="Drag to rotate the sphere or select any security domain to inspect focus areas."
          accent="blue"
        />

        <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
          {/* 3D Interactive Sphere */}
          <div className="glass-panel iridescent-border relative overflow-hidden rounded-3xl p-4 lg:col-span-7">
            <div className="mb-2 flex items-center justify-between px-3 pt-2 font-mono text-[11px] text-zinc-400">
              <span className="inline-flex items-center gap-1.5">
                <Compass className="h-3.5 w-3.5 text-[#5B6CFF]" />
                DRAG TO ORBIT · CLICK NODE
              </span>
              <span>{SKILLS_DATA.length} CORE DOMAINS</span>
            </div>

            {mounted && !prefersReducedMotion ? (
              <SkillSphereCanvas
                selectedId={selectedSkill.id}
                onSelect={setSelectedSkill}
                isMobile={isMobile}
                prefersReducedMotion={prefersReducedMotion}
              />
            ) : (
              <div className="flex h-[260px] items-center justify-center rounded-2xl border border-white/10 bg-black/40 p-6 text-center">
                <p className="font-mono text-xs text-zinc-400">
                  3D sphere simplified for reduced-motion preference. Use the
                  domain buttons on the right to explore each skill.
                </p>
              </div>
            )}
          </div>

          {/* Accessible Selector + Active Skill Details */}
          <div className="space-y-6 lg:col-span-5">
            <div
              role="tablist"
              aria-label="Cybersecurity skill domains"
              className="flex flex-wrap gap-2"
            >
              {SKILLS_DATA.map((skill) => {
                const active = skill.id === selectedSkill.id;
                return (
                  <button
                    key={skill.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setSelectedSkill(skill)}
                    className={`rounded-full border px-4 py-2 font-heading text-xs font-semibold tracking-wider transition sm:text-sm ${
                      active
                        ? "border-[#FF7A45] bg-[#FF7A45]/20 text-white shadow-[0_0_20px_rgba(255,122,69,0.3)]"
                        : "border-white/15 bg-white/5 text-zinc-300 hover:border-white/30 hover:text-white"
                    }`}
                  >
                    {skill.name}
                  </button>
                );
              })}
            </div>

            <div
              role="tabpanel"
              className="glass-panel iridescent-border rounded-3xl p-6 sm:p-7"
            >
              <span
                className={`font-mono text-xs uppercase ${
                  selectedSkill.accent === "orange"
                    ? "text-[#FF7A45]"
                    : "text-[#5B6CFF]"
                }`}
              >
                {selectedSkill.category}
              </span>
              <h3 className="mt-2 font-heading text-2xl font-bold text-white">
                {selectedSkill.name}
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-zinc-300 sm:text-base">
                {selectedSkill.summary}
              </p>

              <ul className="mt-5 space-y-2.5">
                {selectedSkill.focusAreas.map((area) => (
                  <li
                    key={area}
                    className="flex items-center gap-2.5 text-sm text-zinc-200"
                  >
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-[#5B6CFF]" />
                    <span>{area}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
