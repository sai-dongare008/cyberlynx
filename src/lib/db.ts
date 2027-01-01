import crypto from "crypto";
import fs from "fs";
import path from "path";
import { PrismaClient } from "@prisma/client";
import {
  COURSES_CATALOG,
  DEFAULT_COUPONS,
  INSTRUCTORS_CATALOG,
  LIVE_SESSIONS_SEED,
} from "@/lib/cyberlynx-data";
import { hashPassword } from "@/lib/security";
import { isFirebaseDbConfigured } from "@/lib/firebase-server";
import {
  fetchUsersFromFirebase,
  loadStoreFromFirebase,
  syncStoreToFirebase,
} from "@/lib/firebase-db";

/**
 * Unified CyberLynx Data Layer
 * Uses PostgreSQL via Prisma when DATABASE_URL is configured and reachable.
 * In local development without a running Postgres instance, falls back to a
 * disk-persisted JSON store (.cyberlynx-local-db.json) so all full-stack flows
 * (Auth, Enrollments, Razorpay/Stripe HMAC, Certificates, Admin) work out-of-the-box.
 */

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
  __clxLocalStore?: LocalStoreData;
  __clxSeedPromise?: Promise<void>;
  __clxSyncQueue?: Promise<void>;
};

export const prisma: PrismaClient | null = process.env.DATABASE_URL
  ? (globalForPrisma.prisma ??
    new PrismaClient({
      log: process.env.NODE_ENV === "development" ? ["error"] : ["error"],
    }))
  : null;

if (prisma && process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

export type Role = "STUDENT" | "INSTRUCTOR" | "ADMIN";
export type EnrollmentStatus = "PENDING" | "ACTIVE" | "EXPIRED" | "REFUNDED" | "REVOKED";
export type PlanType = "ONE_TIME" | "INSTALLMENT" | "MONTHLY" | "YEARLY" | "LIVE_24H";
export type PaymentGateway = "UPIPAY" | "RAZORPAY" | "STRIPE" | "UPI_QR";
export type PaymentStatus = "CREATED" | "CAPTURED" | "FAILED" | "REFUNDED" | "PARTIAL_REFUND";

export interface DbUser {
  id: string;
  email: string;
  username?: string | null;
  mobileNumber?: string | null;
  name: string;
  passwordHash: string | null;
  role: Role;
  emailVerified: boolean;
  accountApproved?: boolean;
  freeLivePassExpiresAt?: string | null;
  googleId: string | null;
  totpSecret: string | null;
  totpEnabled: boolean;
  certifications: string[];
  createdAt: string;
}

export function normalizeMobileNumber(raw: string): string | null {
  const digits = raw.replace(/\D/g, "");
  if (digits.length < 10 || digits.length > 15) return null;
  return digits;
}

export function doesMobileMatch(stored: string | null | undefined, input: string): boolean {
  if (!stored) return false;
  const a = stored.replace(/\D/g, "");
  const b = input.replace(/\D/g, "");
  if (!a || !b || b.length < 10) return false;
  if (a === b) return true;
  if (a.length === 12 && a.startsWith("91") && a.slice(2) === b) return true;
  if (b.length === 12 && b.startsWith("91") && b.slice(2) === a) return true;
  return false;
}

export function findUserByIdentifier(users: DbUser[], rawIdentifier: string): DbUser | undefined {
  const trimmed = rawIdentifier.trim();
  const lower = trimmed.toLowerCase();
  const byEmailOrUsername = users.find(
    (u) =>
      u.email.toLowerCase() === lower ||
      (u.username && u.username.toLowerCase() === lower)
  );
  if (byEmailOrUsername) return byEmailOrUsername;

  if (/^[\d+\s()-]{10,20}$/.test(trimmed)) {
    return users.find((u) => doesMobileMatch(u.mobileNumber, trimmed));
  }
  return undefined;
}

export interface DbRefreshToken {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: string;
  revokedAt: string | null;
  ipAddress: string | null;
  userAgent: string | null;
}

export interface DbOtpToken {
  id: string;
  email: string;
  userId: string | null;
  codeHash: string;
  purpose: "VERIFY_EMAIL" | "RESET_PASSWORD" | "ADMIN_2FA";
  expiresAt: string;
  usedAt: string | null;
}

export interface DbEnrollment {
  id: string;
  userId: string;
  courseId: string;
  courseSlug: string;
  batchName: string;
  paymentId: string | null;
  status: EnrollmentStatus;
  planType: PlanType;
  progressPct: number;
  enrolledAt: string;
  expiresAt: string | null;
}

export interface DbPayment {
  id: string;
  userId: string;
  courseId: string;
  courseSlug: string;
  gateway: PaymentGateway;
  gatewayOrderId: string;
  gatewayPaymentId: string | null;
  gatewaySignature: string | null;
  amountInr: number; // paise
  amountUsd: number; // cents
  currency: "INR" | "USD";
  gstAmountInr: number; // paise
  invoiceNumber: string | null;
  planType: PlanType;
  couponCode: string | null;
  status: PaymentStatus;
  failureReason: string | null;
  idempotencyKey: string;
  createdAt: string;
  updatedAt: string;
}

export interface DbWebhookEvent {
  id: string;
  gateway: PaymentGateway;
  eventId: string;
  eventType: string;
  processedAt: string;
}

export interface DbRefund {
  id: string;
  paymentId: string;
  gatewayRefundId: string | null;
  amountInr: number;
  reason: string;
  status: "REQUESTED" | "PROCESSED" | "FAILED";
  requestedBy: string;
  processedBy: string | null;
  createdAt: string;
}

export interface DbUpiProof {
  id: string;
  userId: string | null;
  studentName: string;
  studentEmail: string;
  courseSlug: string;
  amountInr: number;
  utrNumber: string;
  qrReference?: string | null;
  imageSha256?: string | null;
  screenshotLink: string | null;
  storedFileName: string | null;
  status: "PENDING" | "APPROVED" | "REJECTED";
  reviewedBy: string | null;
  createdAt: string;
}

export interface DbVideoProgress {
  userId: string;
  videoId: string;
  courseSlug: string;
  positionSec: number;
  completed: boolean;
  updatedAt: string;
}

export interface DbQuizAttempt {
  id: string;
  quizId: string;
  courseSlug: string;
  userId: string;
  score: number;
  passed: boolean;
  attemptedAt: string;
}

export interface DbCertificate {
  id: string;
  userId: string;
  userName: string;
  courseId: string;
  courseSlug: string;
  courseTitle: string;
  code: string;
  issuedAt: string;
}

export interface DbCoupon {
  id: string;
  code: string;
  discountPct: number;
  maxDiscountInr: number | null;
  usageLimit: number;
  usedCount: number;
  active: boolean;
}

export interface DbLiveSession {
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
  zoomPasscode?: string;
  zoomJoinUrl?: string;
  meetCode?: string;
  meetUrl?: string;
}

export interface DbVideoLecture {
  id: string;
  courseSlug: string;
  moduleIndex: number;
  lessonIndex: number;
  title: string;
  description: string;
  durationSec: number;
  storageKey: string;
  uploadedFileName?: string | null;
  externalUrl?: string | null;
  chapters: Array<{ timeSec: number; label: string }>;
  isFreePreview: boolean;
  createdAt: string;
}

export interface DbStudyMaterial {
  id: string;
  courseSlug: string;
  title: string;
  kind: "PDF" | "SLIDES" | "CHEATSHEET" | "LAB_GUIDE";
  fileSizeKb: number;
  storageKey: string;
  externalUrl?: string | null;
}

export interface DbAuditLog {
  id: string;
  actorId: string | null;
  actorEmail: string | null;
  action: string;
  resource: string;
  resourceId: string | null;
  ipAddress: string | null;
  details: string;
  createdAt: string;
}

export interface DbCourseRecord {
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
  published: boolean;
}

export interface LocalStoreData {
  users: DbUser[];
  refreshTokens: DbRefreshToken[];
  otpTokens: DbOtpToken[];
  courses: DbCourseRecord[];
  enrollments: DbEnrollment[];
  payments: DbPayment[];
  webhookEvents: DbWebhookEvent[];
  refunds: DbRefund[];
  upiProofs: DbUpiProof[];
  videoProgress: DbVideoProgress[];
  quizAttempts: DbQuizAttempt[];
  certificates: DbCertificate[];
  coupons: DbCoupon[];
  liveSessions: DbLiveSession[];
  videos: DbVideoLecture[];
  materials: DbStudyMaterial[];
  auditLogs: DbAuditLog[];
  attendance: Array<{ sessionId: string; userId: string; joinedAt: string; provider: string }>;
}

const isServerlessRuntime = Boolean(process.env.VERCEL || process.env.K_SERVICE);
const LOCAL_DB_PATH = isServerlessRuntime
  ? "/tmp/.cyberlynx-local-db.json"
  : path.join(process.cwd(), ".cyberlynx-local-db.json");

export const LEGACY_SEED_COURSE_IDS = new Set([
  "course-ethical-hacking",
  "course-web-app-pentesting",
]);

function createInitialStore(): LocalStoreData {
  return {
    users: [],
    refreshTokens: [],
    otpTokens: [],
    courses: [],
    enrollments: [],
    payments: [],
    webhookEvents: [],
    refunds: [],
    upiProofs: [],
    videoProgress: [],
    quizAttempts: [],
    certificates: [],
    coupons: DEFAULT_COUPONS.map((c, idx) => ({
      id: `coupon-${idx + 1}`,
      code: c.code,
      discountPct: c.discountPct,
      maxDiscountInr: c.maxDiscountInr,
      usageLimit: 500,
      usedCount: 0,
      active: c.active,
    })),
    liveSessions: LIVE_SESSIONS_SEED,
    videos: COURSES_CATALOG.flatMap((c) =>
      c.videos.map((v) => ({
        id: v.id,
        courseSlug: c.slug,
        moduleIndex: v.moduleIndex,
        lessonIndex: v.lessonIndex,
        title: v.title,
        description: v.description,
        durationSec: v.durationSec,
        storageKey: v.storageKey,
        uploadedFileName: null,
        externalUrl: null,
        chapters: v.chapters,
        isFreePreview: Boolean(v.isFreePreview),
        createdAt: new Date().toISOString(),
      }))
    ),
    materials: COURSES_CATALOG.flatMap((c) =>
      c.materials.map((m) => ({
        id: m.id,
        courseSlug: c.slug,
        title: m.title,
        kind: m.kind,
        fileSizeKb: m.fileSizeKb,
        storageKey: m.storageKey,
        externalUrl: null,
      }))
    ),
    auditLogs: [],
    attendance: [],
  };
}

export async function ensureStoreReady(): Promise<LocalStoreData> {
  if (!globalForPrisma.__clxLocalStore) {
    if (isFirebaseDbConfigured()) {
      const fbData = await loadStoreFromFirebase();
      if (fbData && fbData.users && fbData.users.length > 0) {
        const base = createInitialStore();
        globalForPrisma.__clxLocalStore = {
          ...base,
          ...fbData,
        };
      }
    }

    if (!globalForPrisma.__clxLocalStore) {
      try {
        if (fs.existsSync(LOCAL_DB_PATH)) {
          const raw = fs.readFileSync(LOCAL_DB_PATH, "utf8");
          globalForPrisma.__clxLocalStore = JSON.parse(raw) as LocalStoreData;
          if (!Array.isArray(globalForPrisma.__clxLocalStore.upiProofs)) {
            globalForPrisma.__clxLocalStore.upiProofs = [];
          }
          if (!Array.isArray(globalForPrisma.__clxLocalStore.videos)) {
            globalForPrisma.__clxLocalStore.videos = COURSES_CATALOG.flatMap((c) =>
              c.videos.map((v) => ({
                id: v.id,
                courseSlug: c.slug,
                moduleIndex: v.moduleIndex,
                lessonIndex: v.lessonIndex,
                title: v.title,
                description: v.description,
                durationSec: v.durationSec,
                storageKey: v.storageKey,
                uploadedFileName: null,
                externalUrl: null,
                chapters: v.chapters,
                isFreePreview: Boolean(v.isFreePreview),
                createdAt: new Date().toISOString(),
              }))
            );
          }
          if (!Array.isArray(globalForPrisma.__clxLocalStore.materials)) {
            globalForPrisma.__clxLocalStore.materials = COURSES_CATALOG.flatMap((c) =>
              c.materials.map((m) => ({
                id: m.id,
                courseSlug: c.slug,
                title: m.title,
                kind: m.kind,
                fileSizeKb: m.fileSizeKb,
                storageKey: m.storageKey,
                externalUrl: null,
              }))
            );
          }
          globalForPrisma.__clxLocalStore.courses = (
            globalForPrisma.__clxLocalStore.courses || []
          ).filter((c) => !LEGACY_SEED_COURSE_IDS.has(c.id));
        } else {
          globalForPrisma.__clxLocalStore = createInitialStore();
        }
      } catch {
        globalForPrisma.__clxLocalStore = createInitialStore();
      }
    }
  }

  const store = globalForPrisma.__clxLocalStore;
  const LEGACY_SEED_MATERIAL_IDS = new Set([
    "vid-eh-1",
    "vid-web-1",
    "mat-eh-1",
    "mat-eh-2",
    "mat-web-1",
  ]);
  const LEGACY_SEED_LIVE_IDS = new Set(["live-1", "live-2"]);
  store.courses = store.courses.filter((c) => !LEGACY_SEED_COURSE_IDS.has(c.id));
  store.videos = store.videos.filter((v) => !LEGACY_SEED_MATERIAL_IDS.has(v.id));
  store.materials = store.materials.filter((m) => !LEGACY_SEED_MATERIAL_IDS.has(m.id));
  store.liveSessions = store.liveSessions.filter((s) => !LEGACY_SEED_LIVE_IDS.has(s.id));

  if (!globalForPrisma.__clxSeedPromise) {
    globalForPrisma.__clxSeedPromise = (async () => {
      const isProdEnv = process.env.NODE_ENV === "production" || Boolean(process.env.VERCEL);
      const rawAdminUser = process.env.ADMIN_USERNAME || "PrimeUser_2027";
      const rawAdminEmail = process.env.ADMIN_EMAIL || "admin@cyberlynx.com";
      const envAdminHash = process.env.ADMIN_PASSWORD_HASH?.trim() || "";
      const resolvedAdminHash = envAdminHash.startsWith("$argon2")
        ? envAdminHash
        : process.env.ADMIN_INITIAL_PASSWORD
        ? await hashPassword(process.env.ADMIN_INITIAL_PASSWORD)
        : null;

      if (!resolvedAdminHash && isProdEnv) {
        console.warn(
          "[Learnkot Security] Neither ADMIN_PASSWORD_HASH nor ADMIN_INITIAL_PASSWORD is set; admin password login disabled until configured."
        );
      }

      if (store.users.length === 0) {
        const now = new Date().toISOString();
        const demoAdminId = "usr-admin-demo";

        store.users.push(
          {
            id: demoAdminId,
            email: rawAdminEmail,
            username: rawAdminUser,
            name: "Learnkot Admin",
            passwordHash: resolvedAdminHash,
            role: "ADMIN",
            emailVerified: true,
            googleId: null,
            totpSecret: null,
            totpEnabled: false,
            certifications: ["CISSP", "OSCP"],
            createdAt: now,
          },
          ...INSTRUCTORS_CATALOG.map((inst) => ({
            id: inst.id,
            email: `${inst.id}@cyberlynx.com`,
            username: null,
            name: inst.name,
            passwordHash: null,
            role: "INSTRUCTOR" as Role,
            emailVerified: true,
            googleId: null,
            totpSecret: null,
            totpEnabled: false,
            certifications: inst.certifications,
            createdAt: now,
          }))
        );

        // Seed demo student, payment & certificate ONLY in local non-production dev
        if (!isProdEnv) {
          const demoStudentId = "usr-student-demo";
          const studentHash = await hashPassword(crypto.randomBytes(24).toString("hex"));
          const payId = "pay-demo-001";

          store.users.push({
            id: demoStudentId,
            email: "student@cyberlynx.com",
            username: null,
            name: "Demo Student",
            passwordHash: studentHash,
            role: "STUDENT",
            emailVerified: true,
            googleId: null,
            totpSecret: null,
            totpEnabled: false,
            certifications: [],
            createdAt: now,
          });

          store.payments.push({
            id: payId,
            userId: demoStudentId,
            courseId: "course-ethical-hacking",
            courseSlug: "ethical-hacking",
            gateway: "RAZORPAY",
            gatewayOrderId: "order_clx_demo_001",
            gatewayPaymentId: "pay_clx_demo_001",
            gatewaySignature: "verified_seed_hmac",
            amountInr: 1599900,
            amountUsd: 19900,
            currency: "INR",
            gstAmountInr: Math.round((1599900 * 18) / 118),
            invoiceNumber: "CLX-INV-2026-0001",
            planType: "ONE_TIME",
            couponCode: null,
            status: "CAPTURED",
            failureReason: null,
            idempotencyKey: "seed-demo-payment-001",
            createdAt: now,
            updatedAt: now,
          });

          store.enrollments.push({
            id: "enr-demo-001",
            userId: demoStudentId,
            courseId: "course-ethical-hacking",
            courseSlug: "ethical-hacking",
            batchName: "Batch CLX-OFF-14",
            paymentId: payId,
            status: "ACTIVE",
            planType: "ONE_TIME",
            progressPct: 38,
            enrolledAt: now,
            expiresAt: null,
          });

          store.certificates.push({
            id: "cert-demo-001",
            userId: demoStudentId,
            userName: "Demo Student",
            courseId: "course-ethical-hacking",
            courseSlug: "ethical-hacking",
            courseTitle: "Ethical Hacking",
            code: "CLX-2026-ETH-8841",
            issuedAt: now,
          });
        }

        await flushStoreToDatabase(store);
      } else {
        const adminUser = store.users.find(
          (u) => u.id === "usr-admin-demo" || u.role === "ADMIN"
        );
        if (adminUser) {
          let changed = false;
          if (adminUser.username !== rawAdminUser) {
            adminUser.username = rawAdminUser;
            changed = true;
          }
          if (resolvedAdminHash && adminUser.passwordHash !== resolvedAdminHash) {
            adminUser.passwordHash = resolvedAdminHash;
            changed = true;
          }
          if (changed) {
            const nowIso = new Date().toISOString();
            for (const rt of store.refreshTokens) {
              if (rt.userId === adminUser.id && !rt.revokedAt) rt.revokedAt = nowIso;
            }
            await flushStoreToDatabase(store);
          }
        }
      }
    })();
  }

  await globalForPrisma.__clxSeedPromise;
  return store;
}

export function persistLocalStore(store: LocalStoreData): void {
  try {
    fs.writeFileSync(LOCAL_DB_PATH, JSON.stringify(store, null, 2), "utf8");
  } catch {
    // Non-fatal in read-only environments
  }
  if (isFirebaseDbConfigured()) {
    const prev = globalForPrisma.__clxSyncQueue ?? Promise.resolve();
    globalForPrisma.__clxSyncQueue = prev
      .then(() => syncStoreToFirebase(store))
      .catch(() => {});
  }
}

export async function refreshUsersFromStore(): Promise<LocalStoreData> {
  const store = await ensureStoreReady();
  if (isFirebaseDbConfigured()) {
    const freshUsers = await fetchUsersFromFirebase();
    if (freshUsers && freshUsers.length > 0) {
      store.users = freshUsers;
    }
  }
  return store;
}

export async function flushStoreToDatabase(store: LocalStoreData): Promise<void> {
  persistLocalStore(store);
  if (globalForPrisma.__clxSyncQueue) {
    await globalForPrisma.__clxSyncQueue;
  }
}

export const flushStoreToSupabase = flushStoreToDatabase;

export async function recordAuditLog(entry: {
  actorId?: string | null;
  actorEmail?: string | null;
  action: string;
  resource: string;
  resourceId?: string | null;
  ipAddress?: string | null;
  details: string;
}): Promise<void> {
  const store = await ensureStoreReady();
  store.auditLogs.unshift({
    id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    actorId: entry.actorId ?? null,
    actorEmail: entry.actorEmail ?? null,
    action: entry.action,
    resource: entry.resource,
    resourceId: entry.resourceId ?? null,
    ipAddress: entry.ipAddress ?? null,
    details: entry.details,
    createdAt: new Date().toISOString(),
  });
  if (store.auditLogs.length > 500) {
    store.auditLogs.length = 500;
  }
  persistLocalStore(store);
}

/**
 * Strict backend enrollment verification used before issuing Zoom/Meet links,
 * signed video URLs, or study material downloads.
 * Automatically expires 24-hour live passes once expiresAt passes.
 */
export async function hasVerifiedActiveEnrollment(
  userId: string,
  courseSlug: string,
  userRole: Role,
  scope: "COURSE" | "LIVE" = "COURSE"
): Promise<boolean> {
  if (userRole === "ADMIN" || userRole === "INSTRUCTOR") {
    return true;
  }
  const store = await ensureStoreReady();
  const now = Date.now();
  let mutated = false;

  for (const enr of store.enrollments) {
    if (
      enr.userId === userId &&
      enr.status === "ACTIVE" &&
      enr.expiresAt &&
      new Date(enr.expiresAt).getTime() <= now
    ) {
      enr.status = "EXPIRED";
      mutated = true;
    }
  }
  if (mutated) {
    persistLocalStore(store);
  }

  const active = store.enrollments.find((e) => {
    if (e.userId !== userId || e.status !== "ACTIVE") return false;
    if (e.expiresAt && new Date(e.expiresAt).getTime() <= now) return false;
    if (e.planType === "MONTHLY" || e.planType === "YEARLY") return true;
    if (scope === "LIVE" && e.planType === "LIVE_24H") return true;
    if (courseSlug === "live-class" && e.planType !== "LIVE_24H") return true;
    return e.courseSlug === courseSlug && e.planType !== "LIVE_24H";
  });
  if (active) return true;

  if (scope === "LIVE") {
    const dbUser = store.users.find((u) => u.id === userId);
    if (
      dbUser?.freeLivePassExpiresAt &&
      new Date(dbUser.freeLivePassExpiresAt).getTime() > now
    ) {
      return true;
    }
  }
  return false;
}

export async function getActiveLivePassExpiry(userId: string): Promise<string | null> {
  const store = await ensureStoreReady();
  const now = Date.now();
  const pass = store.enrollments.find(
    (e) =>
      e.userId === userId &&
      e.status === "ACTIVE" &&
      e.planType === "LIVE_24H" &&
      (!e.expiresAt || new Date(e.expiresAt).getTime() > now)
  );
  const enrollmentExpiry = pass?.expiresAt ?? null;
  const dbUser = store.users.find((u) => u.id === userId);
  const userFreeExpiry =
    dbUser?.freeLivePassExpiresAt &&
    new Date(dbUser.freeLivePassExpiresAt).getTime() > now
      ? dbUser.freeLivePassExpiresAt
      : null;

  if (enrollmentExpiry && userFreeExpiry) {
    return new Date(enrollmentExpiry).getTime() >= new Date(userFreeExpiry).getTime()
      ? enrollmentExpiry
      : userFreeExpiry;
  }
  return enrollmentExpiry || userFreeExpiry;
}
