"use client";

import React, { use, useState } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Check, Clock, Play, ShieldCheck } from "lucide-react";
import { CyberLynxCanvas } from "@/components/three/CyberLynxCanvas";
import { CyberLynxNav } from "@/components/CyberLynxNav";
import { CheckoutModal } from "@/components/CheckoutModal";
import { COURSES_CATALOG } from "@/lib/cyberlynx-data";

export default function CourseDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = use(params);
  const course = COURSES_CATALOG.find((c) => c.slug === slug);
  const [checkoutOpen, setCheckoutOpen] = useState(false);

  if (!course) notFound();

  return (
    <div className="relative min-h-screen bg-[#F8FAFC] text-slate-900 dark:bg-[#05040A] dark:text-white">
      <CyberLynxCanvas dimmed />
      <CyberLynxNav onEnrolClick={() => setCheckoutOpen(true)} />

      <main className="relative z-10 mx-auto max-w-[1140px] px-6 pt-28 pb-20 sm:px-10">
        <div className="mb-4 text-xs text-slate-500 dark:text-white/55">
          <Link href="/" className="hover:text-slate-900 dark:hover:text-white">
            ← Home
          </Link>
        </div>

        <div className="grid gap-10 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-7">
            <p className="text-[11px] font-semibold tracking-[0.22em] text-[#D97706] uppercase dark:text-[#F2B84B]">
              {course.category} · {course.level}
            </p>
            <h1 className="text-4xl font-light tracking-tight sm:text-6xl">
              {course.title}
            </h1>
            <p className="text-base text-slate-600 dark:font-light dark:text-white/75">
              {course.description}
            </p>

            <div className="flex flex-wrap gap-3 text-xs text-slate-700 dark:text-white/75">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 dark:border-white/15 dark:bg-white/5">
                <Clock className="h-3.5 w-3.5 text-[#0D9488] dark:text-[#2EE6C5]" />
                {course.durationWeeks} Weeks · {course.scheduleText}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 dark:border-white/15 dark:bg-white/5">
                <ShieldCheck className="h-3.5 w-3.5 text-[#D97706] dark:text-[#F2B84B]" />
                {course.instructorName} ({course.instructorCerts.join(", ")})
              </span>
            </div>

            <div className="space-y-4 pt-4">
              <h2 className="text-xl font-medium text-slate-900 dark:font-light dark:text-white">Cohort Syllabus</h2>
              {course.syllabus.map((mod) => (
                <div key={mod.module} className="clx-glass rounded-xl p-5">
                  <h3 className="text-sm font-semibold text-[#0D9488] dark:text-[#2EE6C5]">{mod.module}</h3>
                  <ul className="mt-3 space-y-2 text-xs text-slate-600 dark:text-white/75">
                    {mod.topics.map((t) => (
                      <li key={t} className="flex items-center gap-2">
                        <Check className="h-3.5 w-3.5 text-[#6D4AFF] dark:text-[#7B5CFA]" />
                        {t}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="clx-glass sticky top-24 space-y-5 rounded-2xl p-7">
              <p className="text-[10px] font-semibold tracking-[0.2em] text-[#D97706] uppercase dark:text-[#F2B84B]">
                NEXT COHORT: {course.batchName}
              </p>
              <div className="flex items-baseline gap-3">
                <span className="text-4xl font-light text-slate-900 dark:text-white">
                  ₹{course.priceInr.toLocaleString("en-IN")}
                </span>
                <span className="text-sm text-slate-500 dark:text-white/55">or ${course.priceUsd} USD</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-white/65">
                Starts {course.batchStart} · Only {course.seatsLeft} seats remaining.
              </p>

              <button
                type="button"
                onClick={() => setCheckoutOpen(true)}
                className="clx-pill-btn w-full py-3.5"
              >
                Enrol in {course.title}
              </button>

              <Link
                href={`/learn/${course.slug}`}
                className="flex w-full items-center justify-center gap-2 rounded-full border border-slate-300 bg-white py-2.5 text-xs font-medium tracking-wider text-slate-700 uppercase hover:bg-slate-50 dark:border-white/15 dark:bg-transparent dark:text-white/80 dark:hover:bg-white/10"
              >
                <Play className="h-3.5 w-3.5 text-[#0D9488] dark:text-[#2EE6C5]" />
                Watch Free Preview Module
              </Link>
            </div>
          </div>
        </div>
      </main>

      <CheckoutModal
        open={checkoutOpen}
        onClose={() => setCheckoutOpen(false)}
        defaultCourseSlug={course.slug}
      />
    </div>
  );
}
