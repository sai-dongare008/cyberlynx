/**
 * Core CyberLynx Academy domain catalog, pricing plans,
 * trusted partner companies, and initial seed datasets.
 */

export interface CourseSyllabusModule {
  module: string;
  topics: string[];
}

export interface VideoChapter {
  timeSec: number;
  label: string;
}

export interface CourseVideoSeed {
  id: string;
  moduleIndex: number;
  lessonIndex: number;
  title: string;
  description: string;
  durationSec: number;
  storageKey: string;
  chapters: VideoChapter[];
  isFreePreview?: boolean;
}

export interface CourseMaterialSeed {
  id: string;
  title: string;
  kind: "PDF" | "SLIDES" | "CHEATSHEET" | "LAB_GUIDE";
  fileSizeKb: number;
  storageKey: string;
}

export interface QuizQuestion {
  id: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface CourseItem {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  description: string;
  level: "Foundation" | "Intermediate" | "Advanced";
  durationWeeks: number;
  priceInr: number;
  priceUsd: number;
  category: string;
  accent: string;
  instructorName: string;
  instructorCerts: string[];
  batchName: string;
  batchStart: string;
  scheduleText: string;
  seatsLeft: number;
  syllabus: CourseSyllabusModule[];
  videos: CourseVideoSeed[];
  materials: CourseMaterialSeed[];
  quiz: {
    id: string;
    title: string;
    passingScore: number;
    questions: QuizQuestion[];
  };
}

export interface InstructorItem {
  id: string;
  name: string;
  role: string;
  bio: string;
  certifications: string[];
  avatarGradient: string;
  initials: string;
  linkedin: string;
  github: string;
  twitter: string;
}

export interface TrustedCompany {
  name: string;
  subtitle?: string;
  color: "gold" | "teal" | "violet" | "white";
  x: number;
  y: number;
  size: "sm" | "md" | "lg";
}

export interface LiveSessionSeed {
  id: string;
  courseSlug: string;
  courseTitle: string;
  title: string;
  description: string;
  startsAt: string;
  durationMin: number;
  platform: "ZOOM" | "GOOGLE_MEET";
  hostName: string;
  zoomMeetingId?: string;
  meetCode?: string;
}

export const COURSES_CATALOG: CourseItem[] = [
  {
    id: "course-ethical-hacking",
    slug: "ethical-hacking",
    title: "Ethical Hacking",
    subtitle: "Full-spectrum offensive tradecraft from recon to AD domain dominance",
    description:
      "Execute real-world enumeration, privilege escalation, Active Directory Kerberos attacks, and write executive-grade pentest reports.",
    level: "Intermediate",
    durationWeeks: 10,
    priceInr: 999,
    priceUsd: 12,
    category: "Offensive Security",
    accent: "#7B5CFA",
    instructorName: "CyberLynx Faculty",
    instructorCerts: ["OSCP", "OSEP", "CRTO"],
    batchName: "Batch CLX-OFF-14",
    batchStart: "2027-01-18",
    scheduleText: "Mon, Wed & Sat · 8:30 PM IST",
    seatsLeft: 7,
    syllabus: [
      {
        module: "01. Enumeration & Initial Foothold",
        topics: ["Subdomain & service fingerprinting", "Weaponizing misconfigured services", "Custom reverse shells"],
      },
      {
        module: "02. Active Directory Exploitation",
        topics: ["BloodHound attack paths", "ADCS ESC1-ESC8", "Golden & Silver Ticket defence"],
      },
    ],
    videos: [
      {
        id: "vid-eh-1",
        moduleIndex: 1,
        lessonIndex: 1,
        title: "Mapping Active Directory Attack Paths with BloodHound",
        description: "Turn SharpHound telemetry into actionable privilege-escalation chains.",
        durationSec: 2420,
        storageKey: "courses/ethical-hacking/m1-bloodhound.mp4",
        isFreePreview: true,
        chapters: [
          { timeSec: 0, label: "Safe Collection Tradecraft" },
          { timeSec: 510, label: "ACL & GenericAll Abuse" },
          { timeSec: 1320, label: "Kerberoasting Service Accounts" },
          { timeSec: 1980, label: "Remediation & Hardening" },
        ],
      },
    ],
    materials: [
      { id: "mat-eh-1", title: "Linux & Windows PrivEsc Playbook", kind: "PDF", fileSizeKb: 2450, storageKey: "materials/eh-privesc-playbook.pdf" },
      { id: "mat-eh-2", title: "AD Attack & Mitigation Slides", kind: "SLIDES", fileSizeKb: 3120, storageKey: "materials/eh-ad-slides.pdf" },
    ],
    quiz: {
      id: "quiz-eh-1",
      title: "Offensive Enumeration & AD Security Quiz",
      passingScore: 70,
      questions: [
        {
          id: "q1",
          prompt: "Which Active Directory delegation privilege allows impersonating any user to a specific SPN?",
          options: ["Unconstrained Delegation", "Constrained Delegation (S4U2Proxy)", "Protected Users Group", "Read-Only Domain Controller"],
          correctIndex: 1,
          explanation: "Constrained delegation uses S4U2Self/S4U2Proxy to request service tickets on behalf of users to allowed SPNs.",
        },
        {
          id: "q2",
          prompt: "On Linux, which binary permission flag runs an executable with the file owner's effective UID?",
          options: ["Sticky bit (t)", "SUID (u+s)", "SGID (g+s)", "Immutable (+i)"],
          correctIndex: 1,
          explanation: "SUID executes the binary with the file owner's privileges (commonly root).",
        },
      ],
    },
  },
  {
    id: "course-web-app-pentesting",
    slug: "web-app-pentesting",
    title: "Web App Pentesting",
    subtitle: "OWASP Top 10, OAuth/JWT flaws, SSRF, race conditions & API hacking",
    description:
      "Go far beyond automated scanners. Exploit modern GraphQL, Next.js, OAuth2, and microservice auth bypasses inside live target apps.",
    level: "Intermediate",
    durationWeeks: 8,
    priceInr: 999,
    priceUsd: 12,
    category: "AppSec & Bug Bounty",
    accent: "#F2B84B",
    instructorName: "CyberLynx Faculty",
    instructorCerts: ["OSWE", "BSCP", "CEH"],
    batchName: "Batch CLX-WEB-11",
    batchStart: "2027-01-20",
    scheduleText: "Sat & Sun · 7:00 PM IST",
    seatsLeft: 9,
    syllabus: [
      {
        module: "01. Auth, JWT & OAuth2 Attacks",
        topics: ["Algorithm confusion & kid injection", "OAuth redirect_uri bypasses", "Session fixation & CSRF"],
      },
      {
        module: "02. Server-Side & Business Logic",
        topics: ["Blind SSRF to IMDSv2", "HTTP/2 single-packet race conditions", "SQLi & SSTI chains"],
      },
    ],
    videos: [
      {
        id: "vid-web-1",
        moduleIndex: 1,
        lessonIndex: 1,
        title: "Single-Packet Race Conditions in Payment & Coupon Endpoints",
        description: "Why naive sequential checks fail and how atomic DB constraints stop TOCTOU bugs.",
        durationSec: 1960,
        storageKey: "courses/web-app-pentesting/m1-race-conditions.mp4",
        isFreePreview: true,
        chapters: [
          { timeSec: 0, label: "TOCTOU Anatomy in Checkout Flows" },
          { timeSec: 480, label: "HTTP/2 Last-Byte Sync Technique" },
          { timeSec: 1200, label: "Fixing with Row Locks & Idempotency Keys" },
        ],
      },
    ],
    materials: [
      { id: "mat-web-1", title: "Burp Suite Pro & JWT Pentest Cheatsheet", kind: "CHEATSHEET", fileSizeKb: 640, storageKey: "materials/web-jwt-cheatsheet.pdf" },
    ],
    quiz: {
      id: "quiz-web-1",
      title: "Modern Web & API Exploitation Check",
      passingScore: 70,
      questions: [
        {
          id: "q1",
          prompt: "How do you definitively prevent race-condition double-redemption on a coupon endpoint?",
          options: ["Client-side button disable", "Atomic conditional DB update / unique constraint + transaction", "Adding a 200ms setTimeout", "Checking cookies only"],
          correctIndex: 1,
          explanation: "Database-level atomic constraints and serializable/row-locked transactions prevent concurrent TOCTOU races.",
        },
        {
          id: "q2",
          prompt: "Which header prevents a site from being embedded in an attacker-controlled iframe (clickjacking)?",
          options: ["X-Powered-By", "Content-Security-Policy: frame-ancestors 'none'", "Access-Control-Allow-Origin: *", "Accept-Encoding"],
          correctIndex: 1,
          explanation: "CSP frame-ancestors 'none' (and X-Frame-Options: DENY) blocks framing by unauthorized origins.",
        },
      ],
    },
  },
];

export const INSTRUCTORS_CATALOG: InstructorItem[] = [
  {
    id: "inst-cyberlynx-red",
    name: "CyberLynx Red Team",
    role: "OFFENSIVE SECURITY FACULTY",
    bio: "Practitioner-led red teamers and exploit researchers leading live attack labs.",
    certifications: ["OSCP", "OSEP", "CRTO"],
    avatarGradient: "from-[#7B5CFA]/40 via-[#151226] to-[#2EE6C5]/30",
    initials: "CL",
    linkedin: "https://linkedin.com",
    github: "https://github.com",
    twitter: "https://x.com",
  },
];

export const TRUSTED_COMPANIES: TrustedCompany[] = [
  { name: "CrowdStrike Alumni", color: "gold", x: 10, y: 12, size: "lg" },
  { name: "SentinelGrid", subtitle: "Enterprise SOC Partner", color: "teal", x: 34, y: 26, size: "md" },
  { name: "Razorpay Security", color: "gold", x: 8, y: 50, size: "md" },
  { name: "Vanguard Cyber", color: "violet", x: 24, y: 74, size: "lg" },
  { name: "Cloudflare Fellows", subtitle: "Zero-Trust Lab Sponsor", color: "teal", x: 56, y: 56, size: "md" },
  { name: "Palo Alto Networkers", color: "white", x: 46, y: 84, size: "sm" },
  { name: "HackTheBox Pro Labs", color: "violet", x: 64, y: 18, size: "md" },
];

export const LIVE_SESSIONS_SEED: LiveSessionSeed[] = [
  {
    id: "live-1",
    courseSlug: "ethical-hacking",
    courseTitle: "Ethical Hacking",
    title: "Live Attack Lab: Kerberoasting & ADCS ESC1 Exploitation",
    description: "Real-time purple-team lab. Watch the attack from Kali, then inspect the exact Windows Event Logs & Sigma alert.",
    startsAt: new Date(Date.now() + 1000 * 60 * 60 * 5).toISOString(),
    durationMin: 90,
    platform: "ZOOM",
    hostName: "CyberLynx Red Team Faculty (OSCP, OSEP)",
    zoomMeetingId: "84291047712",
  },
  {
    id: "live-2",
    courseSlug: "web-app-pentesting",
    courseTitle: "Web App Pentesting",
    title: "Live Clinic: Breaking JWT Kid Headers & OAuth2 State Checks",
    description: "Interactive Google Meet teardown of vulnerable fintech APIs with Burp Suite Intruder.",
    startsAt: new Date(Date.now() + 1000 * 60 * 60 * 26).toISOString(),
    durationMin: 75,
    platform: "GOOGLE_MEET",
    hostName: "CyberLynx AppSec Faculty (OSWE, CEH)",
    meetCode: "clx-oauth-lab",
  },
];

export interface PricingTier {
  id: string;
  name: string;
  badge: string;
  planType: "ONE_TIME" | "INSTALLMENT" | "MONTHLY" | "YEARLY" | "LIVE_24H";
  priceInr: number;
  priceUsd: number;
  cadence: string;
  description: string;
  features: string[];
  highlighted?: boolean;
}

export const PRICING_TIERS: PricingTier[] = [
  {
    id: "tier-live-24h",
    name: "Live Class 24h Pass",
    badge: "RESETS AFTER 24 HRS",
    planType: "LIVE_24H",
    priceInr: 10,
    priceUsd: 1,
    cadence: "/ 24 hours",
    description: "Join live instructor-led Zoom & Google Meet attack labs for 24 hours. Automatically resets after 24h.",
    features: [
      "Access to today's live Zoom & Meet attack labs",
      "Server-signed Zoom SDK & Google Meet join",
      "Active 24-hour session countdown timer",
      "Auto-resets after 24 hours — renew anytime for ₹10",
    ],
  },
  {
    id: "tier-monthly",
    name: "All-Access Monthly",
    badge: "FLEXIBLE",
    planType: "MONTHLY",
    priceInr: 2999,
    priceUsd: 39,
    cadence: "/ month",
    description: "Stream every recorded module, interactive lab guide, and all live Zoom & Meet clinics.",
    features: [
      "All recorded cybersecurity tracks",
      "Unlimited live Zoom & Meet classes",
      "Downloadable cheat sheets & lab guides",
      "Cancel anytime · Instant GST invoice",
    ],
  },
  {
    id: "tier-cohort",
    name: "Live Cohort Bootcamp",
    badge: "MOST POPULAR",
    planType: "ONE_TIME",
    priceInr: 999,
    priceUsd: 12,
    cadence: "per course (or 3x EMI)",
    description: "Full live cohort seat with 1-on-1 instructor feedback, graded quizzes, and QR-verified certificate.",
    features: [
      "Live instructor-led Zoom & Google Meet labs",
      "Lifetime access to updated recordings",
      "No-cost 3-month EMI / Installment option",
      "QR-verified PDF Certificate + Career review",
    ],
    highlighted: true,
  },
  {
    id: "tier-yearly",
    name: "Annual Pro Pass",
    badge: "SAVE 72%",
    planType: "YEARLY",
    priceInr: 9999,
    priceUsd: 119,
    cadence: "/ year",
    description: "Unrestricted access to every live cohort, recorded track, and new CVE briefings all year.",
    features: [
      "Unlimited access to all cohorts & future drops",
      "Priority 1:1 mock OSCP/CEH/CISSP interviews",
      "Private Discord & live attack war rooms",
      "QR Payment / Cards / EMI + Global Checkout",
    ],
  },
];

export const DEFAULT_COUPONS = [
  { code: "CYBER20", discountPct: 20, maxDiscountInr: 5000, active: true },
  { code: "EARLYBIRD15", discountPct: 15, maxDiscountInr: 4000, active: true },
  { code: "ZERO2HERO", discountPct: 25, maxDiscountInr: 6000, active: true },
];
