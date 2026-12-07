"use client";

import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

export default function MarkdownRenderer({ content }: { content: string }) {
  return (
    <div className="space-y-4 text-sm leading-relaxed text-zinc-200 sm:text-base">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          h1: ({ children }) => (
            <h1 className="mt-6 font-heading text-2xl font-bold text-white sm:text-3xl">
              {children}
            </h1>
          ),
          h2: ({ children }) => (
            <h2 className="mt-6 font-heading text-xl font-bold text-white sm:text-2xl">
              {children}
            </h2>
          ),
          h3: ({ children }) => (
            <h3 className="mt-4 font-heading text-lg font-semibold text-white">
              {children}
            </h3>
          ),
          p: ({ children }) => <p className="text-zinc-300">{children}</p>,
          ul: ({ children }) => (
            <ul className="list-disc space-y-1.5 pl-5 text-zinc-300">
              {children}
            </ul>
          ),
          ol: ({ children }) => (
            <ol className="list-decimal space-y-1.5 pl-5 text-zinc-300">
              {children}
            </ol>
          ),
          blockquote: ({ children }) => (
            <blockquote className="rounded-r-2xl border-l-2 border-[#FF7A45] bg-[#FF7A45]/10 px-4 py-3 text-sm text-zinc-200">
              {children}
            </blockquote>
          ),
          code: ({ className, children }) => {
            const isBlock = Boolean(className?.includes("language-"));
            if (isBlock) {
              return (
                <code className="block overflow-x-auto rounded-2xl border border-white/10 bg-black/80 p-4 font-mono text-xs text-[#FF7A45]">
                  {children}
                </code>
              );
            }
            return (
              <code className="rounded-md border border-white/10 bg-white/10 px-1.5 py-0.5 font-mono text-xs text-[#FF7A45]">
                {children}
              </code>
            );
          },
          pre: ({ children }) => <pre className="my-3">{children}</pre>,
          a: ({ href, children }) => {
            const safeHref =
              href && (href.startsWith("https://") || href.startsWith("/"))
                ? href
                : "#";
            return (
              <a
                href={safeHref}
                target={safeHref.startsWith("https://") ? "_blank" : undefined}
                rel={
                  safeHref.startsWith("https://")
                    ? "noopener noreferrer"
                    : undefined
                }
                className="text-[#5B6CFF] underline decoration-[#5B6CFF]/40 underline-offset-4 hover:text-[#FF7A45]"
              >
                {children}
              </a>
            );
          },
          table: ({ children }) => (
            <div className="my-4 overflow-x-auto rounded-2xl border border-white/10">
              <table className="w-full text-left text-xs sm:text-sm">
                {children}
              </table>
            </div>
          ),
          th: ({ children }) => (
            <th className="border-b border-white/10 bg-white/5 px-4 py-2.5 font-heading font-semibold text-white">
              {children}
            </th>
          ),
          td: ({ children }) => (
            <td className="border-b border-white/5 px-4 py-2.5 text-zinc-300">
              {children}
            </td>
          ),
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
