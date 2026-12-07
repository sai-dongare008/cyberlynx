# SAI DONGARE — 3D Cybersecurity Portfolio & Security Lab

Built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **Three.js / React Three Fiber / Drei**, **GSAP ScrollTrigger**, and **Framer Motion**.

## Local Setup

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

## Quality & Build Checks

```bash
npm run typecheck
npm run lint
npm run build
```

## Customization Checklist (Placeholders)

1. **Profile & Links:** Update `SITE_PROFILE`, `LEARNING_TIMELINE`, `PROJECTS_DATA`, and `CERTIFICATIONS_DATA` in `src/data/portfolio.ts`.
2. **Portrait Photo:** Add your photo under `public/images/sai-portrait.jpg` and replace the placeholder box in `src/components/AboutSection.tsx`.
3. **Resume:** Replace `public/Sai-Dongare-Resume-Placeholder.txt` with your real PDF resume and update `SITE_PROFILE.resumePath`.
4. **Blog & CTF Write-ups:** Add or edit `.md` files inside `src/content/blog/`.

## Deploying to Vercel

1. Push this repository to GitHub/GitLab/Bitbucket.
2. Import the repository in the Vercel Dashboard.
3. Add environment variables in **Project Settings → Environment Variables**:
   - `NEXT_PUBLIC_SITE_URL`: your production domain (e.g., `https://saidongare.vercel.app`)
   - `CONTACT_WEBHOOK_URL` *(optional, server-only)*: webhook endpoint to forward validated contact form submissions
4. Click **Deploy** (Vercel automatically detects Next.js, sets HTTPS, and serves security headers configured in `next.config.ts`).
