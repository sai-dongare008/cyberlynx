import { NextResponse } from "next/server";
import { ensureStoreReady } from "@/lib/db";
import { generateCertificatePdf } from "@/lib/media-live";
import { checkRateLimit, getClientIp, sanitizeDownloadFilename } from "@/lib/security";

export async function GET(
  req: Request,
  context: { params: Promise<{ code: string }> }
) {
  const ip = getClientIp(req.headers);
  const rl = checkRateLimit(`cert:${ip}`, 30, 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many verification requests" }, { status: 429 });
  }

  const { code } = await context.params;
  const { searchParams } = new URL(req.url);
  const format = searchParams.get("format") || "json";

  let decodedCode = code;
  try {
    decodedCode = decodeURIComponent(code);
  } catch {
    return NextResponse.json({ valid: false, error: "Invalid certificate code" }, { status: 400 });
  }

  const store = await ensureStoreReady();
  const cert = store.certificates.find(
    (c) => c.code.toUpperCase() === decodedCode.toUpperCase()
  );

  if (!cert) {
    return NextResponse.json({ valid: false, error: "Certificate not found" }, { status: 404 });
  }

  if (format === "pdf") {
    const pdfBytes = await generateCertificatePdf({
      studentName: cert.userName,
      courseTitle: cert.courseTitle,
      certificateCode: cert.code,
      issuedAt: cert.issuedAt,
    });
    return new NextResponse(Buffer.from(pdfBytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${sanitizeDownloadFilename(`${cert.code}.pdf`, "certificate.pdf")}"`,
        "X-Content-Type-Options": "nosniff",
        "X-Robots-Tag": "noindex, nofollow, noarchive",
        "Cache-Control": "private, no-store",
      },
    });
  }

  return NextResponse.json({
    valid: true,
    certificate: {
      code: cert.code,
      userName: cert.userName,
      courseSlug: cert.courseSlug,
      courseTitle: cert.courseTitle,
      issuedAt: cert.issuedAt,
    },
  });
}
