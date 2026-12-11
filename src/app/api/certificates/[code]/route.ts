import { NextResponse } from "next/server";
import { ensureStoreReady } from "@/lib/db";
import { generateCertificatePdf } from "@/lib/media-live";

export async function GET(
  req: Request,
  context: { params: Promise<{ code: string }> }
) {
  const { code } = await context.params;
  const { searchParams } = new URL(req.url);
  const format = searchParams.get("format") || "json";

  const store = await ensureStoreReady();
  const cert = store.certificates.find(
    (c) => c.code.toUpperCase() === decodeURIComponent(code).toUpperCase()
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
        "Content-Disposition": `attachment; filename="${cert.code}.pdf"`,
      },
    });
  }

  return NextResponse.json({ valid: true, certificate: cert });
}
