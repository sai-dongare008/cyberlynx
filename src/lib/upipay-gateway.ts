import {
  buildIntentLinks,
  generateUPIQR,
  type Environment,
  type Provider,
  type UPIIntentLink,
  UPIPay,
} from "upipay";

export interface UpiPayGatewaySummary {
  pspConfigured: boolean;
  provider: Provider | null;
  environment: Environment;
  qrVpaConfigured: boolean;
  vpaMasked: string | null;
  merchantName: string;
}

export interface UpiPayInitiatedSession {
  mode: "PSP_REDIRECT" | "UPI_QR_MANUAL" | "DEV_SANDBOX";
  provider: Provider | "upi-qr" | "sandbox";
  environment: Environment;
  paymentUrl: string | null;
  providerTransactionId: string | null;
  qrImage: string | null;
  upiUri: string | null;
  intentLinks: UPIIntentLink | null;
  requiresPhone: boolean;
}

export function isProductionDeployment(): boolean {
  return process.env.NODE_ENV === "production" || process.env.VERCEL === "1";
}

function resolveUpiPayEnvironment(): Environment {
  const raw = (process.env.UPIPAY_ENV || "").trim().toLowerCase();
  if (raw === "production" || raw === "live") return "production";
  if (raw === "sandbox" || raw === "uat" || raw === "test") return "sandbox";
  return isProductionDeployment() ? "production" : "sandbox";
}

function resolvePspCredentials(): {
  provider: Provider;
  credentials: Record<string, string>;
} | null {
  const forced = (process.env.UPIPAY_PROVIDER || "").trim().toLowerCase();

  const hasPhonePeV2 = Boolean(
    process.env.PHONEPE_CLIENT_ID?.trim() &&
      process.env.PHONEPE_CLIENT_SECRET?.trim()
  );
  const hasPhonePeV1 = Boolean(
    process.env.PHONEPE_MERCHANT_ID?.trim() &&
      process.env.PHONEPE_SALT_KEY?.trim()
  );
  const hasPaytm = Boolean(
    process.env.PAYTM_MERCHANT_ID?.trim() &&
      process.env.PAYTM_MERCHANT_KEY?.trim()
  );

  const buildPhonePeV2 = () => ({
    provider: "phonepe-v2" as const,
    credentials: {
      clientId: process.env.PHONEPE_CLIENT_ID!.trim(),
      clientSecret: process.env.PHONEPE_CLIENT_SECRET!.trim(),
      clientVersion: (process.env.PHONEPE_CLIENT_VERSION || "1").trim(),
      ...(process.env.PHONEPE_WEBHOOK_USERNAME?.trim() &&
      process.env.PHONEPE_WEBHOOK_PASSWORD?.trim()
        ? {
            webhookUsername: process.env.PHONEPE_WEBHOOK_USERNAME.trim(),
            webhookPassword: process.env.PHONEPE_WEBHOOK_PASSWORD.trim(),
          }
        : {}),
    },
  });

  const buildPhonePeV1 = () => ({
    provider: "phonepe" as const,
    credentials: {
      merchantId: process.env.PHONEPE_MERCHANT_ID!.trim(),
      saltKey: process.env.PHONEPE_SALT_KEY!.trim(),
      saltIndex: (process.env.PHONEPE_SALT_INDEX || "1").trim(),
    },
  });

  const buildPaytm = (env: Environment) => ({
    provider: "paytm" as const,
    credentials: {
      merchantId: process.env.PAYTM_MERCHANT_ID!.trim(),
      merchantKey: process.env.PAYTM_MERCHANT_KEY!.trim(),
      website: (
        process.env.PAYTM_WEBSITE ||
        (env === "production" ? "DEFAULT" : "WEBSTAGING")
      ).trim(),
    },
  });

  const env = resolveUpiPayEnvironment();

  if (forced === "phonepe-v2" && hasPhonePeV2) return buildPhonePeV2();
  if (forced === "phonepe" && hasPhonePeV1) return buildPhonePeV1();
  if (forced === "paytm" && hasPaytm) return buildPaytm(env);

  if (hasPhonePeV2) return buildPhonePeV2();
  if (hasPhonePeV1) return buildPhonePeV1();
  if (hasPaytm) return buildPaytm(env);
  return null;
}

function maskVpa(vpa: string): string {
  const at = vpa.indexOf("@");
  if (at <= 2) return vpa;
  return `${vpa.slice(0, 2)}***${vpa.slice(at)}`;
}

export function getUpiPayClient(): UPIPay | null {
  const resolved = resolvePspCredentials();
  if (!resolved) return null;

  return new UPIPay({
    provider: resolved.provider,
    environment: resolveUpiPayEnvironment(),
    credentials: resolved.credentials,
    options: {
      timeout: 25000,
      debug: false,
    },
  });
}

export function getUpiPayGatewaySummary(): UpiPayGatewaySummary {
  const resolved = resolvePspCredentials();
  const vpa = process.env.UPI_MERCHANT_VPA?.trim() || "";
  const merchantName = (process.env.UPI_MERCHANT_NAME || "Learnkot Academy").trim();
  return {
    pspConfigured: Boolean(resolved),
    provider: resolved?.provider ?? null,
    environment: resolveUpiPayEnvironment(),
    qrVpaConfigured: Boolean(vpa && /^[a-zA-Z0-9._-]+@[a-zA-Z0-9.-]+$/.test(vpa)),
    vpaMasked: vpa ? maskVpa(vpa) : null,
    merchantName,
  };
}

export function normalizeIndianMobile(raw?: string | null): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, "");
  const tenDigits =
    digits.length === 12 && digits.startsWith("91")
      ? digits.slice(2)
      : digits.length === 11 && digits.startsWith("0")
      ? digits.slice(1)
      : digits;
  return /^[6-9]\d{9}$/.test(tenDigits) ? tenDigits : null;
}

export function resolveSiteOrigin(requestUrl?: string): string {
  const envUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (envUrl && /^https?:\/\//i.test(envUrl)) {
    return envUrl.replace(/\/+$/, "");
  }
  if (process.env.VERCEL_URL?.trim()) {
    return `https://${process.env.VERCEL_URL.trim().replace(/\/+$/, "")}`;
  }
  if (requestUrl) {
    try {
      return new URL(requestUrl).origin;
    } catch {
      // ignore invalid URL
    }
  }
  return "http://localhost:3000";
}

export async function initiateUpiPayCheckout(params: {
  orderId: string;
  amountInrPaise: number;
  courseSlug: string;
  customerName: string;
  customerEmail: string;
  customerPhone?: string | null;
  idempotencyKey: string;
  siteOrigin: string;
}): Promise<UpiPayInitiatedSession> {
  const environment = resolveUpiPayEnvironment();
  const client = getUpiPayClient();

  if (client) {
    const phone = normalizeIndianMobile(params.customerPhone);
    if (!phone) {
      throw new Error(
        "A valid 10-digit Indian mobile number is required to initiate UPIPay checkout."
      );
    }

    const callbackUrl = `${params.siteOrigin}/api/payments/webhook`;
    const redirectUrl = `${params.siteOrigin}/api/payments/upipay/callback?orderId=${encodeURIComponent(
      params.orderId
    )}`;

    const res = await client.createPayment({
      amount: params.amountInrPaise,
      orderId: params.orderId,
      customerPhone: phone,
      customerName: params.customerName,
      customerEmail: params.customerEmail,
      callbackUrl,
      redirectUrl,
      idempotencyKey: params.idempotencyKey,
      metadata: {
        courseSlug: params.courseSlug,
      },
    });

    if (!res.success || !res.paymentUrl) {
      throw new Error("UPIPay PSP did not return a checkout URL.");
    }

    return {
      mode: "PSP_REDIRECT",
      provider: client.provider,
      environment: client.environment,
      paymentUrl: res.paymentUrl,
      providerTransactionId: res.providerTransactionId ?? null,
      qrImage: null,
      upiUri: null,
      intentLinks: null,
      requiresPhone: true,
    };
  }

  const vpa = process.env.UPI_MERCHANT_VPA?.trim();
  const merchantName = (process.env.UPI_MERCHANT_NAME || "Learnkot Academy").trim();
  const mcc = process.env.UPI_MERCHANT_MCC?.trim();

  if (vpa) {
    const amountRupees = Math.round(params.amountInrPaise) / 100;
    const qr = await generateUPIQR({
      vpa,
      name: merchantName,
      amount: amountRupees,
      orderId: params.orderId,
      note: `Learnkot ${params.courseSlug}`.slice(0, 80),
      mode: "fixed",
      ...(mcc && /^\d{4}$/.test(mcc) ? { mc: mcc } : {}),
    });
    const intentLinks = buildIntentLinks(qr.upiUri);
    return {
      mode: "UPI_QR_MANUAL",
      provider: "upi-qr",
      environment,
      paymentUrl: null,
      providerTransactionId: null,
      qrImage: qr.qrImage,
      upiUri: qr.upiUri,
      intentLinks,
      requiresPhone: false,
    };
  }

  if (isProductionDeployment()) {
    throw new Error(
      "UPIPay gateway credentials are not configured on this deployment. Set PHONEPE_CLIENT_ID & PHONEPE_CLIENT_SECRET (or PHONEPE_MERCHANT_ID & PHONEPE_SALT_KEY, or PAYTM_MERCHANT_ID & PAYTM_MERCHANT_KEY, or UPI_MERCHANT_VPA) in Vercel Environment Variables."
    );
  }

  // Local development sandbox simulation using upipay QR generator
  const devQr = await generateUPIQR({
    vpa: "learnkot.sandbox@ybl",
    name: merchantName,
    amount: Math.round(params.amountInrPaise) / 100,
    orderId: params.orderId,
    note: `Sandbox ${params.courseSlug}`.slice(0, 80),
    mode: "fixed",
  });
  const intentLinks = buildIntentLinks(devQr.upiUri);

  return {
    mode: "DEV_SANDBOX",
    provider: "sandbox",
    environment: "sandbox",
    paymentUrl: null,
    providerTransactionId: null,
    qrImage: devQr.qrImage,
    upiUri: devQr.upiUri,
    intentLinks,
    requiresPhone: false,
  };
}

export async function verifyUpiPayPspStatus(params: {
  orderId: string;
  expectedAmountInrPaise: number;
}): Promise<{
  status: "SUCCESS" | "PENDING" | "FAILED";
  transactionId: string | null;
  amount: number;
}> {
  const client = getUpiPayClient();
  if (!client) {
    throw new Error("UPIPay PSP client is not configured.");
  }

  const check = await client.checkStatus(params.orderId, {
    expectedAmount: params.expectedAmountInrPaise,
    maxRetries: 3,
    retryDelayMs: 600,
  });

  if (check.amount !== params.expectedAmountInrPaise) {
    throw new Error(
      `Amount mismatch from UPIPay PSP: expected ${params.expectedAmountInrPaise}, received ${check.amount}`
    );
  }

  const normalized =
    check.status === "SUCCESS"
      ? "SUCCESS"
      : check.status === "FAILED"
      ? "FAILED"
      : "PENDING";

  return {
    status: normalized,
    transactionId: check.transactionId ?? null,
    amount: check.amount,
  };
}
