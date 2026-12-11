import crypto from "crypto";
import fs from "fs";
import path from "path";
import { NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth";
import { COURSES_CATALOG } from "@/lib/cyberlynx-data";
import {
  ensureStoreReady,
  flushStoreToSupabase,
  recordAuditLog,
} from "@/lib/db";
import {
  checkRateLimit,
  getClientIp,
  sanitizePlainText,
  verifyCsrfOrigin,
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
const MAX_BYTES = 5 * 1024 * 1024; // 5 MB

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

/**
 * POST /api/payments/upi-proof
 * Saves QR payment form details & screenshot image into Supabase Postgres + Supabase Storage.
 */
export async function POST(req: Request) {
  if (!verifyCsrfOrigin(req.headers)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }

  const ip = getClientIp(req.headers);
  const rl = checkRateLimit(`upi-proof:${ip}`, 10, 15 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many submissions. Please wait." }, { status: 429 });
  }

  try {
    const formData = await req.formData();
    const studentName = sanitizePlainText(String(formData.get("studentName") || ""), 80);
    const studentEmail = String(formData.get("studentEmail") || "").trim().toLowerCase();
    const courseSlug = String(formData.get("courseSlug") || "").trim();
    const utrNumber = sanitizePlainText(String(formData.get("utrNumber") || ""), 60);
    const screenshotLinkRaw = String(formData.get("screenshotLink") || "").trim();
    const file = formData.get("screenshot") as File | null;

    if (!studentName || !studentEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(studentEmail)) {
      return NextResponse.json({ error: "Valid name and email are required." }, { status: 400 });
    }

    const course = COURSES_CATALOG.find((c) => c.slug === courseSlug);
    const planMap: Record<string, { title: string; priceInr: number }> = {
      "live-24h": { title: "Live Class 24h Pass", priceInr: 10 },
      "all-access-monthly": { title: "All-Access Monthly", priceInr: 2999 },
      "annual-pro-pass": { title: "Annual Pro Pass", priceInr: 9999 },
    };
    const resolvedTarget = course
      ? { slug: course.slug, title: course.title, priceInr: course.priceInr }
      : planMap[courseSlug]
      ? { slug: courseSlug, ...planMap[courseSlug] }
      : null;

    if (!resolvedTarget) {
      return NextResponse.json({ error: "Select a valid CyberLynx course or plan." }, { status: 400 });
    }

    let screenshotLink: string | null = null;
    if (screenshotLinkRaw) {
      try {
        const parsedUrl = new URL(screenshotLinkRaw);
        if (parsedUrl.protocol !== "https:" && parsedUrl.protocol !== "http:") {
          return NextResponse.json({ error: "Screenshot link must be http/https." }, { status: 400 });
        }
        screenshotLink = parsedUrl.toString();
      } catch {
        return NextResponse.json({ error: "Invalid screenshot URL." }, { status: 400 });
      }
    }

    let storedFileName: string | null = null;
    if (file && file.size > 0) {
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
        { error: "Please upload a payment screenshot image or provide a screenshot link." },
        { status: 400 }
      );
    }

    const user = await getAuthenticatedUser(req);
    const store = await ensureStoreReady();

    const proof = {
      id: `upi-${crypto.randomUUID()}`,
      userId: user?.id ?? null,
      studentName,
      studentEmail,
      courseSlug: resolvedTarget.slug,
      amountInr: resolvedTarget.priceInr,
      utrNumber: utrNumber || "PENDING_UTR",
      screenshotLink,
      storedFileName,
      status: "PENDING" as const,
      reviewedBy: null,
      createdAt: new Date().toISOString(),
    };

    store.upiProofs.unshift(proof);
    await flushStoreToSupabase(store);

    await recordAuditLog({
      actorId: user?.id ?? null,
      actorEmail: studentEmail,
      action: "UPI_SCREENSHOT_SUBMITTED",
      resource: "UpiProof",
      resourceId: proof.id,
      ipAddress: ip,
      details: `Payment proof submitted for ${resolvedTarget.title} (₹${resolvedTarget.priceInr}, Ref: ${proof.utrNumber})`,
    });

    return NextResponse.json(
      {
        submitted: true,
        proofId: proof.id,
        status: proof.status,
        message: `Payment screenshot received! Our verification desk will confirm your ₹${resolvedTarget.priceInr} transaction and activate your access shortly.`,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("UPI proof upload error:", err);
    return NextResponse.json({ error: "Failed to upload payment screenshot." }, { status: 500 });
  }
}

/**
 * GET /api/payments/upi-proof?id=... — Admin-only preview of uploaded screenshot image
 */
export async function GET(req: Request) {
  const user = await getAuthenticatedUser(req);
  if (!user || user.role !== "ADMIN") {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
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
  const fullPath = path.join(UPLOAD_DIR, safeName);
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
      "Cache-Control": "private, no-store",
    },
  });
}
