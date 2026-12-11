import { Resend } from "resend";

/**
 * Transactional Email delivery via Resend (or structured console/dev fallback
 * when RESEND_API_KEY is not configured locally).
 */
export async function sendCyberLynxEmail(params: {
  to: string;
  subject: string;
  html: string;
  attachment?: { filename: string; content: Uint8Array };
}): Promise<{ delivered: boolean; mode: "resend" | "dev-log" }> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM || "CyberLynx Academy <noreply@cyberlynx.com>";

  if (!apiKey) {
    console.info(`[CyberLynx Dev Email] To: ${params.to} | Subject: ${params.subject}`);
    return { delivered: true, mode: "dev-log" };
  }

  try {
    const resend = new Resend(apiKey);
    await resend.emails.send({
      from,
      to: params.to,
      subject: params.subject,
      html: params.html,
      attachments: params.attachment
        ? [
            {
              filename: params.attachment.filename,
              content: Buffer.from(params.attachment.content),
            },
          ]
        : undefined,
    });
    return { delivered: true, mode: "resend" };
  } catch (err) {
    console.error("[CyberLynx Email Error]", err);
    return { delivered: false, mode: "resend" };
  }
}
