import crypto from "crypto";
import fs from "fs";
import path from "path";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth";
import { COURSES_CATALOG } from "@/lib/cyberlynx-data";
import {
  ensureStoreReady,
  flushStoreToSupabase,
  recordAuditLog,
} from "@/lib/db";
import {
  createSignedQrChallenge,
  verifySignedQrChallenge,
} from "@/lib/payments";
import {
  checkRateLimit,
  CSRF_NONCE_COOKIE,
  getClientIp,
  sanitizePlainText,
  verifyPaymentCsrf,
} from "@/lib/security";
import {
  createSupabaseStorageSignedUrl,
  isSupabaseAdminConfigured,
  SUPABASE_BUCKETS,
  uploadBufferToSupabaseStorage,
} from "@/lib/supabase";

const UPLOAD_DIR = process.env.VERCEL
  ? "/tmp/.cyberlynx-uploads"
  : path.join(process.cwd(), ".cyberlynx-uploads");
const MIN_IMAGE_BYTES = 2048; // Reject tiny dummy/1px payloads
const MAX_BYTES = 5 * 1024 * 1024; // 5 MB

const QR_PLAN_MAP: Record<string, { title: string; priceInr: number }> = {
  "live-24h": { title: "Live Class Pass", priceInr: 29 },
  "live-class": { title: "Live Class Pass", priceInr: 29 },
  "all-access-monthly": { title: "Live Class Monthly Pass", priceInr: 2999 },
  "annual-pro-pass": { title: "Live Class Annual Pro", priceInr: 9999 },
};

async function resolveQrTarget(courseSlug: string) {
  const store = await ensureStoreReady();
  const dbCourse = store.courses.find((c) => c.slug === courseSlug);
  if (dbCourse) {
    return { slug: dbCourse.slug, title: dbCourse.title, priceInr: dbCourse.priceInr };
  }
  const course = COURSES_CATALOG.find((c) => c.slug === courseSlug);
  if (course) {
    return { slug: course.slug, title: course.title, priceInr: course.priceInr };
  }
  if (QR_PLAN_MAP[courseSlug]) {
    return { slug: courseSlug, ...QR_PLAN_MAP[courseSlug] };
  }
  return null;
}

function detectImageExtension(buf: Buffer): string | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return "png";
  }
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return "jpg";
  }
  if (
    buf.slice(0, 4).toString("ascii") === "RIFF" &&
    buf.slice(8, 12).toString("ascii") === "WEBP"
  ) {
    return "webp";
  }
  return null;
}

function normalizeAndValidateUtr(raw: string): string | null {
  const cleaned = raw.replace(/[\s-]+/g, "").toUpperCase();
  if (!/^[A-Z0-9]{10,24}$/.test(cleaned)) return null;
  if (/^(.)\1+$/.test(cleaned)) return null; // Reject 0000000000 / 1111111111
  if (cleaned === "PENDINGUTR" || cleaned === "TESTUTR1234") return null;
  return cleaned;
}

/**
 * POST /api/payments/upi-proof
 * Hardened QR payment proof submission:
 * - Requires authenticated user + double-submit CSRF token
 * - Verifies HMAC-signed QR payment challenge (amount/course/user lock)
 * - Enforces valid 10–24 char UTR format and blocks UTR replay
 * - Computes SHA-256 of uploaded PNG/JPG/WebP screenshot to block duplicate receipt reuse
 */
export async function POST(req: Request) {
  const cookieStore = await cookies();
  if (!verifyPaymentCsrf(req, cookieStore.get(CSRF_NONCE_COOKIE)?.value)) {
    return NextResponse.json({ error: "Invalid origin or CSRF token" }, { status: 403 });
  }

  const user = await getAuthenticatedUser(req);
  if (!user) {
    return NextResponse.json(
      { error: "Please sign in first to submit a payment screenshot." },
      { status: 401 }
    );
  }

  const ip = getClientIp(req.headers);
  const rl = checkRateLimit(`upi-proof:${user.id}:${ip}`, 6, 15 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many submissions. Please wait." }, { status: 429 });
  }

  try {
    const formData = await req.formData();
    const studentName = sanitizePlainText(
      String(formData.get("studentName") || user.name || ""),
      80
    );
    const courseSlug = String(formData.get("courseSlug") || "").trim();
    const utrNumberRaw = String(formData.get("utrNumber") || "").trim();
    const qrReference = sanitizePlainText(
      String(formData.get("qrReference") || ""),
      40
    );
    const qrExpiresAt = Number(formData.get("qrExpiresAt") || 0);
    const qrSignature = String(formData.get("qrSignature") || "").trim();
    const screenshotLinkRaw = String(formData.get("screenshotLink") || "").trim();
    const file = formData.get("screenshot") as File | null;

    if (!studentName) {
      return NextResponse.json({ error: "Valid student name is required." }, { status: 400 });
    }

    const resolvedTarget = await resolveQrTarget(courseSlug);
    if (!resolvedTarget) {
      return NextResponse.json({ error: "Select a valid CyberLynx course or plan." }, { status: 400 });
    }

    if (
      !qrReference ||
      !qrSignature ||
      !verifySignedQrChallenge({
        qrReference,
        userId: user.id,
        courseSlug: resolvedTarget.slug,
        amountInr: resolvedTarget.priceInr,
        expiresAt: qrExpiresAt,
        signature: qrSignature,
      })
    ) {
      return NextResponse.json(
        { error: "Expired or invalid QR payment session. Refresh checkout and scan again." },
        { status: 403 }
      );
    }

    const normalizedUtr = normalizeAndValidateUtr(utrNumberRaw);
    if (!normalizedUtr) {
      return NextResponse.json(
        {
          error:
            "Enter a valid 10–24 character alphanumeric Transaction ID / UTR (no spaces or dummy repeated digits).",
        },
        { status: 400 }
      );
    }

    const store = await ensureStoreReady();

    // Prevent replay of QR reference, UTR number, or identical screenshot image
    if (store.upiProofs.some((p) => p.qrReference === qrReference)) {
      return NextResponse.json(
        { error: "This QR checkout session has already been submitted." },
        { status: 409 }
      );
    }

    if (
      store.upiProofs.some(
        (p) =>
          p.status !== "REJECTED" &&
          p.utrNumber.toUpperCase() === normalizedUtr
      )
    ) {
      await recordAuditLog({
        actorId: user.id,
        actorEmail: user.email,
        action: "UPI_UTR_REPLAY_BLOCKED",
        resource: "UpiProof",
        ipAddress: ip,
        details: `Blocked duplicate UTR ${normalizedUtr} submission`,
      });
      return NextResponse.json(
        { error: "This Transaction ID / UTR has already been used for another submission." },
        { status: 409 }
      );
    }

    let screenshotLink: string | null = null;
    if (screenshotLinkRaw) {
      try {
        const parsedUrl = new URL(screenshotLinkRaw);
        if (parsedUrl.protocol !== "https:") {
          return NextResponse.json(
            { error: "Screenshot link must use HTTPS." },
            { status: 400 }
          );
        }
        if (screenshotLinkRaw.length > 500) {
          return NextResponse.json({ error: "Screenshot link is too long." }, { status: 400 });
        }
        screenshotLink = parsedUrl.toString();
        if (
          store.upiProofs.some(
            (p) => p.status !== "REJECTED" && p.screenshotLink === screenshotLink
          )
        ) {
          return NextResponse.json(
            { error: "This screenshot URL was already submitted." },
            { status: 409 }
          );
        }
      } catch {
        return NextResponse.json({ error: "Invalid screenshot URL." }, { status: 400 });
      }
    }

    let storedFileName: string | null = null;
    let imageSha256: string | null = null;

    if (file && file.size > 0) {
      if (file.size < MIN_IMAGE_BYTES) {
        return NextResponse.json(
          { error: "Payment screenshot appears empty or corrupted (must be at least 2 KB)." },
          { status: 400 }
        );
      }
      if (file.size > MAX_BYTES) {
        return NextResponse.json({ error: "Screenshot must be under 5 MB." }, { status: 400 });
      }
      const bytes = Buffer.from(await file.arrayBuffer());
      const ext = detectImageExtension(bytes);
      if (!ext) {
        return NextResponse.json(
          { error: "Only PNG, JPG, or WebP payment screenshots are allowed." },
          { status: 400 }
        );
      }

      imageSha256 = crypto.createHash("sha256").update(bytes).digest("hex");
      if (
        store.upiProofs.some(
          (p) => p.status !== "REJECTED" && p.imageSha256 === imageSha256
        )
      ) {
        await recordAuditLog({
          actorId: user.id,
          actorEmail: user.email,
          action: "UPI_DUPLICATE_IMAGE_BLOCKED",
          resource: "UpiProof",
          ipAddress: ip,
          details: `Blocked duplicate screenshot image SHA-256 ${imageSha256.slice(0, 12)}`,
        });
        return NextResponse.json(
          { error: "Duplicate payment screenshot detected. Upload your original transaction receipt." },
          { status: 409 }
        );
      }

      const fileName = `upi_${Date.now()}_${crypto.randomBytes(6).toString("hex")}.${ext}`;
      const mime = ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "image/jpeg";

      if (isSupabaseAdminConfigured()) {
        const up = await uploadBufferToSupabaseStorage({
          bucket: SUPABASE_BUCKETS.paymentProofs,
          objectPath: fileName,
          buffer: bytes,
          contentType: mime,
        });
        if (!up.ok) {
          return NextResponse.json(
            { error: `Supabase screenshot upload failed: ${up.error}` },
            { status: 500 }
          );
        }
        storedFileName = `supabase-proofs:${fileName}`;
      } else {
        fs.mkdirSync(UPLOAD_DIR, { recursive: true });
        fs.writeFileSync(path.join(UPLOAD_DIR, fileName), bytes);
        storedFileName = fileName;
      }
    }

    if (!storedFileName && !screenshotLink) {
      return NextResponse.json(
        { error: "Please upload a payment screenshot image or provide an HTTPS screenshot link." },
        { status: 400 }
      );
    }

    const proof = {
      id: `upi-${crypto.randomUUID()}`,
      userId: user.id,
      studentName,
      studentEmail: user.email,
      courseSlug: resolvedTarget.slug,
      amountInr: resolvedTarget.priceInr,
      utrNumber: normalizedUtr,
      qrReference,
      imageSha256,
      screenshotLink,
      storedFileName,
      status: "PENDING" as const,
      reviewedBy: null,
      createdAt: new Date().toISOString(),
    };

    store.upiProofs.unshift(proof);
    await flushStoreToSupabase(store);

    await recordAuditLog({
      actorId: user.id,
      actorEmail: user.email,
      action: "UPI_SCREENSHOT_SUBMITTED",
      resource: "UpiProof",
      resourceId: proof.id,
      ipAddress: ip,
      details: `QR proof ${qrReference} submitted for ${resolvedTarget.title} (₹${resolvedTarget.priceInr}, UTR: ${normalizedUtr})`,
    });

    return NextResponse.json(
      {
        submitted: true,
        proofId: proof.id,
        qrReference,
        status: proof.status,
        message: `Payment proof (${qrReference}) received! Our verification desk will confirm UTR ${normalizedUtr} for ₹${resolvedTarget.priceInr} and activate your access.`,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("UPI proof upload error:", err);
    return NextResponse.json({ error: "Failed to upload payment screenshot." }, { status: 500 });
  }
}

/**
 * GET /api/payments/upi-proof?intent=1&courseSlug=... — Issues signed QR checkout intent for logged-in student
 * GET /api/payments/upi-proof?id=... — Admin-only preview of uploaded screenshot image
 */
export async function GET(req: Request) {
  const user = await getAuthenticatedUser(req);
  if (!user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  if (searchParams.get("intent") === "1") {
    const courseSlug = searchParams.get("courseSlug") || "live-24h";
    const resolvedTarget = await resolveQrTarget(courseSlug);
    if (!resolvedTarget) {
      return NextResponse.json({ error: "Invalid course or plan" }, { status: 400 });
    }
    const challenge = createSignedQrChallenge({
      userId: user.id,
      courseSlug: resolvedTarget.slug,
      amountInr: resolvedTarget.priceInr,
    });
    return NextResponse.json(
      {
        ...challenge,
        courseSlug: resolvedTarget.slug,
        title: resolvedTarget.title,
        amountInr: resolvedTarget.priceInr,
        studentName: user.name,
        studentEmail: user.email,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  if (user.role !== "ADMIN") {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  const id = searchParams.get("id") || "";
  const store = await ensureStoreReady();
  const proof = store.upiProofs.find((p) => p.id === id);

  if (!proof || !proof.storedFileName) {
    return NextResponse.json({ error: "Screenshot file not found" }, { status: 404 });
  }

  if (proof.storedFileName.startsWith("supabase-proofs:")) {
    const objectPath = proof.storedFileName.replace("supabase-proofs:", "");
    const signedUrl = await createSupabaseStorageSignedUrl({
      bucket: SUPABASE_BUCKETS.paymentProofs,
      objectPath,
      ttlSeconds: 180,
    });
    if (!signedUrl) {
      return NextResponse.json({ error: "Unable to sign Supabase proof URL" }, { status: 500 });
    }
    return NextResponse.redirect(signedUrl);
  }

  const safeName = path.basename(proof.storedFileName);
  const resolvedBase = path.resolve(UPLOAD_DIR);
  const fullPath = path.resolve(resolvedBase, safeName);
  if (!fullPath.startsWith(resolvedBase + path.sep)) {
    return NextResponse.json({ error: "Invalid file path" }, { status: 400 });
  }
  if (!fs.existsSync(fullPath)) {
    return NextResponse.json({ error: "File missing on disk" }, { status: 404 });
  }

  const ext = path.extname(safeName).toLowerCase();
  const mime =
    ext === ".png" ? "image/png" : ext === ".webp" ? "image/webp" : "image/jpeg";
  const fileBuf = fs.readFileSync(fullPath);

  return new NextResponse(fileBuf, {
    status: 200,
    headers: {
      "Content-Type": mime,
      "Content-Disposition": `inline; filename="${safeName}"`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
}
