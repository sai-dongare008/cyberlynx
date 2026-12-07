"use client";

import { useState } from "react";
import Link from "next/link";
import { BookOpen, ArrowUpRight, X, Calendar, Clock } from "lucide-react";
import SectionHeading from "@/components/SectionHeading";
import MarkdownRenderer from "@/components/MarkdownRenderer";
import type { BlogPost } from "@/lib/blog";

export default function BlogSection({ posts }: { posts: BlogPost[] }) {
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [activePost, setActivePost] = useState<BlogPost | null>(null);

  const categories = [
    "All",
    ...Array.from(new Set(posts.map((post) => post.category))),
  ];

  const filteredPosts =
    selectedCategory === "All"
      ? posts
      : posts.filter((post) => post.category === selectedCategory);

  return (
    <section id="blog" className="relative py-24 sm:py-32">
      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <SectionHeading
            eyebrow="07 // Blog & CTF Write-Ups"
            title="Markdown security notes."
            subtitle="Articles and Capture The Flag walkthroughs sourced from Markdown files in src/content/blog/."
            accent="orange"
          />

          <div className="mb-12 flex flex-wrap gap-2">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`rounded-full border px-4 py-1.5 font-mono text-xs transition ${
                  selectedCategory === cat
                    ? "border-[#FF7A45] bg-[#FF7A45]/20 text-white"
                    : "border-white/15 bg-white/5 text-zinc-300 hover:border-white/30"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-6 md:grid-cols-3">
          {filteredPosts.map((post) => (
            <article
              key={post.slug}
              className="glass-panel iridescent-border flex flex-col justify-between rounded-3xl p-6"
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-xs text-[#5B6CFF]">
                    {post.category}
                  </span>
                  {post.isSample && (
                    <span className="rounded-full border border-white/15 bg-white/5 px-2.5 py-0.5 font-mono text-[10px] text-zinc-400">
                      SAMPLE MD
                    </span>
                  )}
                </div>

                <h3 className="mt-3 font-heading text-xl font-bold text-white">
                  {post.title}
                </h3>

                <div className="mt-2 flex items-center gap-4 font-mono text-[11px] text-zinc-400">
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="h-3 w-3" />
                    {post.date}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    {post.readTime}
                  </span>
                </div>

                <p className="mt-3 text-sm leading-relaxed text-zinc-300">
                  {post.excerpt}
                </p>
              </div>

              <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
                <button
                  type="button"
                  onClick={() => setActivePost(post)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:border-[#FF7A45]/60 hover:bg-[#FF7A45]/15"
                >
                  <BookOpen className="h-3.5 w-3.5 text-[#FF7A45]" />
                  Quick Read
                </button>

                <Link
                  href={`/blog/${post.slug}`}
                  className="inline-flex items-center gap-1 font-mono text-xs text-[#5B6CFF] hover:text-white"
                >
                  Full Page
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </article>
          ))}
        </div>
      </div>

      {/* Modal Reader */}
      {activePost && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={activePost.title}
          className="fixed inset-0 z-[75] flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
          onClick={() => setActivePost(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="glass-panel iridescent-border relative max-h-[85vh] w-full max-w-3xl overflow-y-auto rounded-3xl p-6 sm:p-9"
          >
            <div className="mb-6 flex items-start justify-between gap-4 border-b border-white/10 pb-4">
              <div>
                <span className="font-mono text-xs text-[#FF7A45]">
                  {activePost.category} · {activePost.date} ·{" "}
                  {activePost.readTime}
                </span>
                <h3 className="mt-1 font-heading text-2xl font-bold text-white">
                  {activePost.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActivePost(null)}
                aria-label="Close article reader"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/5 text-zinc-200 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <MarkdownRenderer content={activePost.content} />
          </div>
        </div>
      )}
    </section>
  );
}
