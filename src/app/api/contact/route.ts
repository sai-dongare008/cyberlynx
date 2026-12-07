import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit, contactFormSchema } from "@/lib/security";

function getClientIp(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() || "unknown";
  }
  return request.headers.get("x-real-ip") || "unknown";
}

export async function POST(request: NextRequest) {
  try {
    const ip = getClientIp(request);
    const rate = checkRateLimit(ip);

    if (!rate.allowed) {
      return NextResponse.json(
        {
          error: `Too many requests. Please wait ${rate.retryAfterSeconds}s before trying again.`,
        },
        {
          status: 429,
          headers: { "Retry-After": String(rate.retryAfterSeconds) },
        }
      );
    }

    const body: unknown = await request.json();
    const parsed = contactFormSchema.safeParse(body);

    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0]?.message ?? "Invalid form input.";
      return NextResponse.json({ error: firstIssue }, { status: 400 });
    }

    const data = parsed.data;

    // Anti-spam 1: Honeypot field must remain empty
    if (data.companyWebsite && data.companyWebsite.trim().length > 0) {
      // Return generic 200 to avoid tipping off automated bots
      return NextResponse.json({
        ok: true,
        message: "Submission received.",
      });
    }

    // Anti-spam 2: Reject instantaneous automated submissions (< 1.8 seconds)
    const elapsedMs = Date.now() - data.formStartedAt;
    if (elapsedMs < 1800 || elapsedMs > 24 * 60 * 60 * 1000) {
      return NextResponse.json(
        { error: "Submission timing check failed. Please try again." },
        { status: 400 }
      );
    }

    // Optional server-side webhook integration (never expose secrets to client)
    const webhookUrl = process.env.CONTACT_WEBHOOK_URL;
    if (webhookUrl) {
      const webhookRes = await fetch(webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: data.name,
          email: data.email,
          subject: data.subject,
          message: data.message,
          receivedAt: new Date().toISOString(),
        }),
      });

      if (!webhookRes.ok) {
        return NextResponse.json(
          { error: "Message delivery service unavailable. Please email directly." },
          { status: 502 }
        );
      }
    }

    return NextResponse.json(
      {
        ok: true,
        message: webhookUrl
          ? "Message delivered securely. Thank you for reaching out!"
          : "Validated securely (demo mode — configure CONTACT_WEBHOOK_URL in Vercel to forward submissions).",
      },
      { status: 200 }
    );
  } catch {
    return NextResponse.json(
      { error: "Malformed request payload." },
      { status: 400 }
    );
  }
}
