import fs from "fs";
import path from "path";
import { NextResponse } from "next/server";
import { PDFDocument, rgb, StandardFonts } from "pdf-lib";
import { verifySignedMediaToken } from "@/lib/media-live";
import { checkRateLimit, getClientIp, sanitizeDownloadFilename } from "@/lib/security";

const VIDEO_UPLOAD_DIR =
  process.env.VERCEL || process.env.K_SERVICE
    ? "/tmp/.cyberlynx-uploads/videos"
    : path.join(process.cwd(), ".cyberlynx-uploads", "videos");

/**
 * GET /api/media/stream?key=...&uid=...&exp=...&sig=...
 * Validates short-lived HMAC-SHA256 expiring URLs before streaming uploaded MP4/WebM
 * lectures (supporting HTTP Range requests) or protected PDF study materials.
 */
export async function GET(req: Request) {
  const ip = getClientIp(req.headers);
  const rl = checkRateLimit(`media-stream:${ip}`, 90, 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many media requests" },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  const { searchParams } = new URL(req.url);
  const key = searchParams.get("key") || "";
  const uid = searchParams.get("uid") || "";
  const exp = searchParams.get("exp") || "";
  const sig = searchParams.get("sig") || "";

  if (!key || !uid || !exp || !sig) {
    return NextResponse.json({ error: "Missing signed URL parameters" }, { status: 400 });
  }

  const ok = verifySignedMediaToken({
    resourcePath: key,
    userId: uid,
    exp,
    sig,
  });

  if (!ok) {
    return NextResponse.json(
      { error: "Signed URL expired or invalid signature" },
      { status: 403 }
    );
  }

  if (key.startsWith("videos/")) {
    const safeName = path.basename(key);
    const resolvedBase = path.resolve(VIDEO_UPLOAD_DIR);
    const fullPath = path.resolve(resolvedBase, safeName);
    if (!fullPath.startsWith(resolvedBase + path.sep)) {
      return NextResponse.json({ error: "Invalid resource path" }, { status: 400 });
    }
    if (!fs.existsSync(fullPath)) {
      return NextResponse.json({ error: "Video file not found" }, { status: 404 });
    }

    const stat = fs.statSync(fullPath);
    const fileSize = stat.size;
    const ext = path.extname(safeName).toLowerCase();
    const contentType =
      ext === ".webm" ? "video/webm" : ext === ".mov" ? "video/quicktime" : "video/mp4";

    const range = req.headers.get("range");
    if (range) {
      const parts = range.replace(/bytes=/, "").split("-");
      const start = parseInt(parts[0], 10);
      const rawEnd = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;
      const end = Math.min(fileSize - 1, Number.isFinite(rawEnd) ? rawEnd : fileSize - 1);
      if (!Number.isFinite(start) || start < 0 || start > end || start >= fileSize) {
        return new NextResponse(null, {
          status: 416,
          headers: { "Content-Range": `bytes */${fileSize}` },
        });
      }
      const chunkSize = end - start + 1;
      const buf = Buffer.alloc(chunkSize);
      const fd = fs.openSync(fullPath, "r");
      fs.readSync(fd, buf, 0, chunkSize, start);
      fs.closeSync(fd);

      return new NextResponse(buf, {
        status: 206,
        headers: {
          "Content-Range": `bytes ${start}-${end}/${fileSize}`,
          "Accept-Ranges": "bytes",
          "Content-Length": String(chunkSize),
          "Content-Type": contentType,
          "X-Content-Type-Options": "nosniff",
          "X-Robots-Tag": "noindex, nofollow, noarchive",
          "Cache-Control": "private, no-store",
        },
      });
    }

    const fileStream = fs.createReadStream(fullPath);
    const webStream = new ReadableStream<Uint8Array>({
      start(controller) {
        fileStream.on("data", (chunk: Buffer | string) => {
          controller.enqueue(typeof chunk === "string" ? Buffer.from(chunk) : new Uint8Array(chunk));
        });
        fileStream.on("end", () => controller.close());
        fileStream.on("error", (err) => controller.error(err));
      },
      cancel() {
        fileStream.destroy();
      },
    });
    return new NextResponse(webStream, {
      status: 200,
      headers: {
        "Content-Length": String(fileSize),
        "Accept-Ranges": "bytes",
        "Content-Type": contentType,
        "X-Content-Type-Options": "nosniff",
        "X-Robots-Tag": "noindex, nofollow, noarchive",
        "Cache-Control": "private, no-store",
      },
    });
  }

  if (key.endsWith(".pdf")) {
    const doc = await PDFDocument.create();
    const page = doc.addPage([595, 842]);
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const bold = await doc.embedFont(StandardFonts.HelveticaBold);

    page.drawRectangle({ x: 0, y: 0, width: 595, height: 842, color: rgb(0.02, 0.016, 0.04) });
    page.drawText("LEARNKOT PROTECTED STUDY MATERIAL", {
      x: 48,
      y: 775,
      size: 16,
      font: bold,
      color: rgb(0.18, 0.902, 0.773),
    });
    const safePdfKey = key.replace(/[^\x20-\x7E]/g, "").slice(0, 120);
    const safePdfUid = uid.replace(/[^\x20-\x7E]/g, "").slice(0, 80);
    page.drawText(`Resource: ${safePdfKey}`, { x: 48, y: 742, size: 11, font, color: rgb(1, 1, 1) });
    page.drawText(`Licensed Student ID: ${safePdfUid}`, {
      x: 48,
      y: 722,
      size: 10,
      font,
      color: rgb(0.949, 0.722, 0.294),
    });
    page.drawText(
      "Lab & Cheat Sheet Reference: Follow responsible disclosure and authorized scope rules.",
      { x: 48, y: 675, size: 10.5, font, color: rgb(0.8, 0.82, 0.88) }
    );

    const bytes = await doc.save();
    return new NextResponse(Buffer.from(bytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${sanitizeDownloadFilename(key, "material.pdf")}"`,
        "X-Content-Type-Options": "nosniff",
        "X-Robots-Tag": "noindex, nofollow, noarchive",
        "Cache-Control": "private, no-store",
      },
    });
  }

  return NextResponse.json({
    authorized: true,
    resourcePath: key,
    expiresAt: Number(exp),
    streamHint: "Verified expiring signed media URL",
  });
}
