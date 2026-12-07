"use client";

import { useEffect, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { User, MapPin, Calendar } from "lucide-react";
import SectionHeading from "@/components/SectionHeading";
import { LEARNING_TIMELINE, SITE_PROFILE } from "@/data/portfolio";
import { useDeviceCapabilities } from "@/hooks/useDeviceCapabilities";

export default function AboutSection() {
  const sectionRef = useRef<HTMLElement>(null);
  const { prefersReducedMotion } = useDeviceCapabilities();

  useEffect(() => {
    if (prefersReducedMotion || !sectionRef.current) return;

    gsap.registerPlugin(ScrollTrigger);
    const ctx = gsap.context(() => {
      gsap.from(".about-timeline-card", {
        opacity: 0,
        y: 28,
        duration: 0.65,
        stagger: 0.12,
        ease: "power2.out",
        scrollTrigger: {
          trigger: ".about-timeline-list",
          start: "top 82%",
          once: true,
        },
      });
    }, sectionRef);

    return () => ctx.revert();
  }, [prefersReducedMotion]);

  return (
    <section
      ref={sectionRef}
      id="about"
      className="relative py-24 sm:py-32"
    >
      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        <SectionHeading
          eyebrow="01 // About"
          title="Securing systems from packets to production."
          subtitle="Background, mindset, and continuous learning path."
          accent="orange"
        />

        <div className="grid gap-10 lg:grid-cols-12 lg:items-start">
          {/* Portrait Placeholder + Story */}
          <div className="glass-panel iridescent-border rounded-3xl p-6 sm:p-8 lg:col-span-5">
            <div className="relative mx-auto flex aspect-[4/4] max-w-xs flex-col items-center justify-center overflow-hidden rounded-2xl border border-white/15 bg-gradient-to-br from-[#FF7A45]/15 via-black to-[#5B6CFF]/20 p-6 text-center">
              <div className="flex h-24 w-24 items-center justify-center rounded-full border border-white/20 bg-white/5 shadow-[0_0_40px_rgba(91,108,255,0.28)]">
                <User className="h-11 w-11 text-white/80" />
              </div>
              <p className="mt-4 font-heading text-sm font-semibold tracking-wider text-white uppercase">
                Photo Placeholder
              </p>
              <p className="mt-1 font-mono text-[11px] text-zinc-400">
                Add portrait at /public/images/sai-portrait.jpg
              </p>
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-3 text-xs text-zinc-300">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1">
                <MapPin className="h-3.5 w-3.5 text-[#FF7A45]" />
                {SITE_PROFILE.location}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1 font-mono">
                BLUE + RED TEAM LEARNER
              </span>
            </div>

            <div className="mt-6 space-y-4 text-sm leading-relaxed text-zinc-300 sm:text-base">
              {SITE_PROFILE.aboutStory.map((paragraph, idx) => (
                <p key={idx}>{paragraph}</p>
              ))}
            </div>
          </div>

          {/* Learning Timeline */}
          <div className="about-timeline-list space-y-5 lg:col-span-7">
            <h3 className="font-heading text-xl font-semibold text-white">
              Learning Timeline
            </h3>
            <div className="relative space-y-5 before:absolute before:top-2 before:bottom-2 before:left-4 before:w-px before:bg-gradient-to-b before:from-[#FF7A45] before:via-[#5B6CFF] before:to-transparent sm:before:left-5">
              {LEARNING_TIMELINE.map((item) => (
                <article
                  key={item.id}
                  className="about-timeline-card glass-panel relative ml-10 rounded-3xl p-5 sm:ml-12 sm:p-6"
                >
                  <span
                    aria-hidden="true"
                    className="absolute top-6 -left-[30px] h-3 w-3 rounded-full border-2 border-black bg-[#FF7A45] shadow-[0_0_12px_#FF7A45] sm:-left-[34px]"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-mono text-xs text-[#5B6CFF]">
                      <Calendar className="h-3.5 w-3.5" />
                      {item.period}
                    </span>
                    {item.isPlaceholder && (
                      <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5 font-mono text-[10px] text-zinc-400">
                        EDITABLE PLACEHOLDER
                      </span>
                    )}
                  </div>
                  <h4 className="mt-2 font-heading text-lg font-semibold text-white">
                    {item.title}
                  </h4>
                  <p className="mt-2 text-sm leading-relaxed text-zinc-300">
                    {item.description}
                  </p>
                </article>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
