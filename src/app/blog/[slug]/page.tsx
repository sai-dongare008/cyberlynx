import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Calendar, Clock } from "lucide-react";
import { getAllBlogPosts, getBlogPostBySlug } from "@/lib/blog";
import MarkdownRenderer from "@/components/MarkdownRenderer";

export function generateStaticParams() {
  return getAllBlogPosts().map((post) => ({ slug: post.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const post = getBlogPostBySlug(slug);
  if (!post) {
    return { title: "Article Not Found" };
  }
  return {
    title: post.title,
    description: post.excerpt,
  };
}

export default async function BlogArticlePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const post = getBlogPostBySlug(slug);
  if (!post) notFound();

  return (
    <main id="main-content" className="min-h-screen bg-black px-5 py-16 sm:px-8">
      <article className="mx-auto max-w-3xl">
        <Link
          href="/#blog"
          className="glass-pill inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-medium text-zinc-200 transition hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5 text-[#FF7A45]" />
          Back to Portfolio
        </Link>

        <header className="mt-8 border-b border-white/10 pb-6">
          <div className="flex flex-wrap items-center gap-3 font-mono text-xs text-[#5B6CFF]">
            <span>{post.category}</span>
            <span>·</span>
            <span className="inline-flex items-center gap-1 text-zinc-400">
              <Calendar className="h-3.5 w-3.5" />
              {post.date}
            </span>
            <span>·</span>
            <span className="inline-flex items-center gap-1 text-zinc-400">
              <Clock className="h-3.5 w-3.5" />
              {post.readTime}
            </span>
          </div>

          <h1 className="mt-4 font-heading text-3xl font-bold text-white sm:text-5xl">
            {post.title}
          </h1>

          <div className="mt-4 flex flex-wrap gap-2">
            {post.tags.map((tag) => (
              <span
                key={tag}
                className="rounded-full border border-white/10 bg-white/5 px-3 py-1 font-mono text-[11px] text-zinc-300"
              >
                #{tag}
              </span>
            ))}
          </div>
        </header>

        <div className="mt-8">
          <MarkdownRenderer content={post.content} />
        </div>
      </article>
    </main>
  );
}
