"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BookOpen, Clock, Layers, Lock, Play, ShieldCheck } from "lucide-react";
import { CyberLynxCanvas } from "@/components/three/CyberLynxCanvas";
import { CyberLynxNav } from "@/components/CyberLynxNav";
import { CheckoutModal } from "@/components/CheckoutModal";
import { fetchWithAuthRefresh } from "@/lib/client-auth";

interface CourseView {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  description: string;
  level: string;
  durationWeeks: number;
  priceInr: number;
  category: string;
  batchName: string;
  scheduleText: string;
  unlocked: boolean;
}

export default function CoursesPage() {
  const router = useRouter();
  const [courses, setCourses] = useState<CourseView[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [selectedSlug, setSelectedSlug] = useState<string | null>(null);

  const loadCourses = useCallback(() => {
    fetchWithAuthRefresh("/api/courses")
      .then((res) => {
        if (res.status === 401) {
          router.replace("/login?next=/courses");
          return null;
        }
        return res.ok ? res.json() : { courses: [] };
      })
      .then((data) => {
        if (!data) return;
        setCourses(data.courses || []);
        setLoaded(true);
      })
      .catch(() => setLoaded(true));
  }, [router]);

  useEffect(() => {
    loadCourses();
    const onAuthChange = () => loadCourses();
    window.addEventListener("clx-auth-changed", onAuthChange);
    return () => window.removeEventListener("clx-auth-changed", onAuthChange);
  }, [loadCourses]);

  return (
    <div className="relative min-h-screen bg-[#F8FAFC] text-slate-900">
      <CyberLynxCanvas dimmed />
      <CyberLynxNav />

      <main className="relative z-10 mx-auto max-w-[1160px] px-6 pt-28 pb-20 sm:px-10">
        <div className="mb-10 space-y-2">
          <p className="text-[11px] font-semibold tracking-[0.22em] text-[#D97706] uppercase">
            LEARNKOT · COURSES
          </p>
          <h1
            style={{ fontFamily: "var(--font-syne), var(--font-inter), sans-serif" }}
            className="text-4xl leading-[1.08] font-bold tracking-[-0.03em] text-slate-900 sm:text-5xl lg:text-[54px]"
          >
            Training{" "}
            <span className="bg-gradient-to-r from-[#6D4AFF] via-[#4F46E5] to-[#0D9488] bg-clip-text text-transparent">
              Courses
            </span>
          </h1>
        </div>

        {!loaded ? (
          <div className="min-h-[30vh]" />
        ) : courses.length === 0 ? (
          <div className="clx-glass mx-auto max-w-lg rounded-2xl p-10 text-center">
            <BookOpen className="mx-auto mb-3 h-9 w-9 text-[#6D4AFF]" />
            <h2 className="text-xl font-light text-slate-900">No courses published yet</h2>
            <p className="mt-2 text-xs text-slate-600">
              Join our live classes or explore study material while new courses are prepared.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <Link href="/live" className="clx-pill-btn inline-flex items-center gap-2 px-6 py-2.5">
                Open Live Class
              </Link>
              <Link
                href="/material"
                className="rounded-full border border-slate-300 bg-white px-5 py-2.5 text-[11px] font-semibold tracking-[0.14em] text-slate-700 uppercase hover:border-[#6D4AFF] hover:text-[#6D4AFF]"
              >
                Material
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid gap-6 md:grid-cols-2">
            {courses.map((course) => (
              <div key={course.id} className="clx-glass flex flex-col justify-between rounded-2xl p-6">
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold tracking-wider uppercase">
                    <span className="text-[#0D9488]">{course.level}</span>
                    <span className="rounded-full bg-[#6D4AFF]/10 px-3 py-1 font-mono text-[#6D4AFF]">
                      ₹{course.priceInr.toLocaleString("en-IN")}
                    </span>
                  </div>

                  <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
                    {course.title}
                  </h2>
                  {course.subtitle && (
                    <p className="text-xs font-medium text-[#D97706]">{course.subtitle}</p>
                  )}
                  <p className="text-sm leading-relaxed text-slate-600">{course.description}</p>

                  <div className="flex flex-wrap gap-4 pt-1 text-[11px] text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 text-[#0D9488]" />
                      {course.durationWeeks} weeks
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Layers className="h-3.5 w-3.5 text-[#6D4AFF]" />
                      {course.scheduleText}
                    </span>
                  </div>
                </div>

                <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
                  {course.unlocked ? (
                    <>
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0D9488]">
                        <ShieldCheck className="h-4 w-4" />
                        Enrolled
                      </span>
                      <Link
                        href={`/learn/${course.slug}`}
                        className="clx-pill-btn inline-flex items-center gap-2 px-5 py-2.5"
                      >
                        <Play className="h-3.5 w-3.5" />
                        Open Course
                      </Link>
                    </>
                  ) : (
                    <>
                      <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                        <Lock className="h-3.5 w-3.5 text-[#D97706]" />
                        Enrollment required
                      </span>
                      <button
                        type="button"
                        onClick={() => setSelectedSlug(course.slug)}
                        className="clx-pill-btn px-5 py-2.5"
                      >
                        Enroll · ₹{course.priceInr.toLocaleString("en-IN")}
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      <CheckoutModal
        open={Boolean(selectedSlug)}
        onClose={() => {
          setSelectedSlug(null);
          loadCourses();
        }}
        defaultCourseSlug={selectedSlug || "live-class"}
        defaultPlanType="ONE_TIME"
        defaultPriceInr={courses.find((c) => c.slug === selectedSlug)?.priceInr}
      />
    </div>
  );
}
