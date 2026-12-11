# CyberLynx (`cyberlynx.com`)

Full-stack live and recorded cybersecurity training platform featuring a scroll-driven 3D WebGL particle-morphing experience, Zoom & Google Meet live classes, watermarked recorded lectures, locked study materials, auto-graded quizzes with QR-verified PDF certificates, and server-verified Razorpay & Stripe payments.

## Folder Structure

- `prisma/schema.prisma` — PostgreSQL schema (Users, RefreshTokens, OtpTokens, Courses, Batches, Enrollments, LiveSessions, Attendance, VideoLectures, VideoProgress, StudyMaterials, Quizzes, Certificates, Coupons, Payments, PaymentWebhookEvents, Refunds, AuditLogs)
- `prisma/seed.ts` — Seed script for instructors, 8 courses, batches, coupons, and demo accounts
- `server/src/index.ts` — Standalone Node.js + Express REST API server (Helmet, CORS, rate limiting, Argon2id, JWT, Razorpay webhooks, Zoom SDK JWT signatures)
- `src/components/three/shapeGenerators.ts` — Deterministic 3D particle target generators (`Shield`, `Padlock`, `Key`, `Network Globe`, `Cyber Skull`, `Swirling Nebula`)
- `src/components/three/CyberLynxCanvas.tsx` — React Three Fiber + custom GLSL SDF triangle particle shader + floating wireframe tetrahedra + cursor repulsion
- `src/components/CyberLynxLanding.tsx` — Lenis + GSAP ScrollTrigger 10-section marketing experience
- `src/app/api/*` — Full-stack Next.js REST API routes (`/auth/*`, `/dashboard`, `/payments/*`, `/live`, `/learn/[slug]`, `/media/stream`, `/quizzes/submit`, `/certificates/[code]`, `/admin`)
- `src/app/*` — Pages: `/`, `/login`, `/dashboard`, `/live`, `/courses/[slug]`, `/learn/[slug]`, `/admin`, `/verify/[code]`, `/legal/[slug]`

## Setup Steps

1. Copy `.env.example` to `.env` and configure `DATABASE_URL`, JWT secrets, Razorpay/Stripe keys, Zoom SDK, and Resend keys.
2. Install dependencies:
   ```bash
   npm install
   ```
3. Generate Prisma Client, push schema to PostgreSQL, and seed initial data:
   ```bash
   npx prisma generate
   npx prisma db push
   npm run db:seed
   ```
4. Run the Next.js full-stack app (and optionally the standalone Express API):
   ```bash
   npm run dev
   # Optional standalone Express API on :4000
   npm run api:dev
   ```
5. Demo student credentials for local development:
   - **Student**: `student@cyberlynx.com` / `CyberLynx@2026!`
   - **Admin**: sign in at `/login` with your configured Admin credentials.
