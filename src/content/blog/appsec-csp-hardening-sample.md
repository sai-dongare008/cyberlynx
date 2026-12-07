---
title: "[Template] Hardening Next.js Apps with Strict Content Security Policy"
date: "2025-12-10"
category: "AppSec"
readTime: "4 min read"
excerpt: "Sample AppSec guide on shipping defense-in-depth HTTP headers, CSP directives, and input validation in modern web apps."
tags: ["AppSec", "CSP", "OWASP", "Next.js"]
isSample: true
---

> **Template Notice:** Sample AppSec article demonstrating Markdown formatting, code blocks, and tables. Edit or add `.md` files inside `src/content/blog/`.

## Why Headers Alone Aren't Enough (But Still Essential)

A strong Content Security Policy (`CSP`) creates a critical second line of defense against Cross-Site Scripting (XSS) and unauthorized data exfiltration by constraining where scripts, styles, frames, and `fetch()` calls can originate.

| Header | Purpose | Recommended Value |
| --- | --- | --- |
| `X-Content-Type-Options` | Prevent MIME sniffing | `nosniff` |
| `X-Frame-Options` | Prevent clickjacking | `DENY` |
| `Referrer-Policy` | Limit URL leakage | `strict-origin-when-cross-origin` |
| `Content-Security-Policy` | Restrict script & network origins | `default-src 'self'; ...` |

## Practical Verification

Always validate API inputs on the server using strict schemas (`zod`), enforce rate limiting on public endpoints, and audit `connect-src` so client browsers only reach explicitly trusted APIs.
