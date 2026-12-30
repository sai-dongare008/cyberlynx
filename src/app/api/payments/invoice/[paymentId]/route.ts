import { NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth";
import { COURSES_CATALOG } from "@/lib/cyberlynx-data";
import { ensureStoreReady } from "@/lib/db";
import { generateGstInvoicePdf } from "@/lib/payments";
import { sanitizeDownloadFilename } from "@/lib/security";

export async function GET(
  req: Request,
  context: { params: Promise<{ paymentId: string }> }
) {
  const user = await getAuthenticatedUser(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { paymentId } = await context.params;
  const store = await ensureStoreReady();
  const payment = store.payments.find((p) => p.id === paymentId);

  if (!payment) {
    return NextResponse.json({ error: "Payment not found" }, { status: 404 });
  }
  if (payment.userId !== user.id && user.role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (payment.status !== "CAPTURED") {
    return NextResponse.json({ error: "Invoice available for captured payments only" }, { status: 400 });
  }

  const owner = store.users.find((u) => u.id === payment.userId) ?? user;
  const course =
    store.courses.find((c) => c.slug === payment.courseSlug) ??
    COURSES_CATALOG.find((c) => c.slug === payment.courseSlug);

  const pdfBytes = await generateGstInvoicePdf({
    payment,
    studentName: owner.name,
    studentEmail: owner.email,
    courseTitle: course?.title || payment.courseSlug,
  });

  return new NextResponse(Buffer.from(pdfBytes), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${sanitizeDownloadFilename(`${payment.invoiceNumber || payment.id}.pdf`, "invoice.pdf")}"`,
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "noindex, nofollow, noarchive",
      "Cache-Control": "private, no-store",
    },
  });
}
