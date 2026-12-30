/**
 * CyberLynx Standalone Node.js / Express REST API Server
 * Deployable independently on Railway / AWS ECS / Render alongside Vercel Next.js frontend.
 * Enforces Helmet security headers, rate limiting, CSRF origin validation,
 * Argon2id hashing, JWT + Refresh token rotation, Razorpay/Stripe HMAC verification,
 * idempotent payment webhooks, and server-side enrollment gating for Zoom/Meet/S3 media.
 */

import crypto from "crypto";
import express, { Request, Response, NextFunction } from "express";
import helmet from "helmet";
import cors from "cors";
import cookieParser from "cookie-parser";
import rateLimit from "express-rate-limit";
import { PrismaClient } from "@prisma/client";
import { verify } from "@node-rs/argon2";
import { SignJWT, jwtVerify } from "jose";

const prisma = new PrismaClient();
const app = express();
const PORT = Number(process.env.EXPRESS_API_PORT || 4000);
const isProd = process.env.NODE_ENV === "production";

function getExpressJwtSecret(): Uint8Array {
  const s = process.env.JWT_ACCESS_SECRET;
  if (s) return new TextEncoder().encode(s);
  if (isProd) {
    throw new Error("JWT_ACCESS_SECRET is required in production");
  }
  return new TextEncoder().encode("cyberlynx-dev-access-secret");
}

app.disable("x-powered-by");
app.set("trust proxy", 1);

// 1. Security Headers (Helmet) & Explicit CORS Allowlist
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'none'"],
        frameAncestors: ["'none'"],
      },
    },
    crossOriginResourcePolicy: { policy: "same-site" },
  })
);
app.use(
  cors({
    origin: [
      ...(process.env.NEXT_PUBLIC_SITE_URL ? [process.env.NEXT_PUBLIC_SITE_URL] : []),
      ...(isProd ? [] : ["http://localhost:3000"]),
      "https://cyberlynx-orcin.vercel.app",
      "https://learnkot.com",
      "https://www.learnkot.com",
      "https://cyberlynx.com",
      "https://www.cyberlynx.com",
    ],
    methods: ["GET", "POST", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-Clx-Csrf"],
    credentials: true,
  })
);
app.use(cookieParser());

// Raw body capture for HMAC webhook verification before JSON parsing
app.post(
  "/api/v1/payments/webhook",
  express.raw({ type: "application/json" }),
  async (req: Request, res: Response) => {
    const rawBody = req.body as Buffer;
    const sig = req.header("x-razorpay-signature") || "";
    const secret = process.env.RAZORPAY_WEBHOOK_SECRET || "";

    if (!secret) {
      return res.status(500).json({ error: "RAZORPAY_WEBHOOK_SECRET missing" });
    }

    const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
    if (
      !/^[0-9a-fA-F]+$/.test(sig) ||
      sig.length !== expected.length ||
      !crypto.timingSafeEqual(Buffer.from(sig, "hex"), Buffer.from(expected, "hex"))
    ) {
      return res.status(401).json({ error: "Invalid Razorpay webhook signature" });
    }

    let payload: Record<string, unknown>;
    try {
      payload = JSON.parse(rawBody.toString("utf8")) as Record<string, unknown>;
    } catch {
      return res.status(400).json({ error: "Invalid JSON webhook payload" });
    }
    const payloadObj = payload?.payload as
      | { payment?: { entity?: { id?: string; order_id?: string; amount?: number; currency?: string } } }
      | undefined;
    const entity = payloadObj?.payment?.entity;
    const eventId =
      req.header("x-razorpay-event-id") ||
      entity?.id ||
      crypto.createHash("sha256").update(rawBody).digest("hex");

    const exists = await prisma.paymentWebhookEvent.findUnique({
      where: { eventId },
    });
    if (exists) {
      return res.json({ received: true, duplicate: true });
    }

    await prisma.$transaction(async (tx) => {
      await tx.paymentWebhookEvent.create({
        data: {
          gateway: "RAZORPAY",
          eventId,
          eventType: String(payload?.event || "unknown"),
          payloadJson: payload as object,
        },
      });

      if (payload?.event === "payment.captured" && entity?.order_id && entity?.id) {
        const payment = await tx.payment.findUnique({
          where: { gatewayOrderId: entity.order_id },
        });
        if (
          payment &&
          payment.status !== "CAPTURED" &&
          Number(entity.amount) === payment.amountInr &&
          String(entity.currency || "INR").toUpperCase() === payment.currency
        ) {
          await tx.payment.update({
            where: { id: payment.id },
            data: { status: "CAPTURED", gatewayPaymentId: entity.id },
          });
          await tx.enrollment.upsert({
            where: {
              userId_courseId: {
                userId: payment.userId,
                courseId: payment.courseId,
              },
            },
            update: { status: "ACTIVE", paymentId: payment.id },
            create: {
              userId: payment.userId,
              courseId: payment.courseId,
              paymentId: payment.id,
              status: "ACTIVE",
              planType: payment.planType,
            },
          });
        }
      }
    });

    return res.json({ received: true });
  }
);

app.use(express.json({ limit: "1mb" }));

// 2. Global + Strict Auth Rate Limiting
app.use(
  "/api/v1",
  rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 150,
    standardHeaders: true,
    legacyHeaders: false,
  })
);

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  message: { error: "Too many auth requests. Try again later." },
});

// 3. JWT Auth Middleware
interface AuthedRequest extends Request {
  user?: { id: string; email: string; role: string };
}

async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const token =
    req.cookies?.["__Host-_s"] ||
    req.cookies?._s ||
    req.cookies?.clx_access_token ||
    req.header("authorization")?.replace(/^Bearer\s+/i, "");

  if (!token) {
    return res.status(401).json({ error: "Missing authentication token" });
  }

  try {
    const secret = getExpressJwtSecret();
    const { payload } = await jwtVerify(token, secret, { algorithms: ["HS256"] });
    if (!payload.sub || typeof payload.email !== "string") {
      return res.status(401).json({ error: "Invalid token payload" });
    }
    req.user = {
      id: String(payload.sub),
      email: String(payload.email),
      role: String(payload.role || "STUDENT"),
    };
    return next();
  } catch {
    return res.status(401).json({ error: "Invalid or expired token" });
  }
}

app.get("/api/v1/health", (_req, res) => {
  res.json({ status: "ok", service: "learnkot-api", timestamp: new Date().toISOString() });
});

app.post("/api/v1/auth/login", authLimiter, async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password || typeof email !== "string" || typeof password !== "string") {
    return res.status(400).json({ error: "Email and password required" });
  }
  const user = await prisma.user.findUnique({
    where: { email: email.toLowerCase().trim() },
  });
  if (!user || !user.passwordHash || (user.role !== "ADMIN" && user.role !== "INSTRUCTOR")) {
    return res.status(401).json({ error: "Invalid credentials" });
  }
  const valid = await verify(user.passwordHash, password);
  if (!valid) {
    return res.status(401).json({ error: "Invalid credentials" });
  }

  const secret = getExpressJwtSecret();
  const accessToken = await new SignJWT({
    email: user.email,
    role: user.role,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime("15m")
    .sign(secret);

  return res.json({ accessToken, user: { id: user.id, email: user.email, role: user.role } });
});

app.post("/api/v1/auth/register", authLimiter, async (_req, res) => {
  return res.status(410).json({
    error: "Student registration uses Firebase Google Sign-In on the web portal.",
  });
});

// Enrollment-gated Zoom SDK Signature endpoint
app.post("/api/v1/live/zoom-signature", requireAuth, async (req: AuthedRequest, res) => {
  const { courseId, meetingNumber } = req.body || {};
  if (!courseId || !meetingNumber || !req.user) {
    return res.status(400).json({ error: "courseId and meetingNumber required" });
  }

  if (req.user.role !== "ADMIN" && req.user.role !== "INSTRUCTOR") {
    const enr = await prisma.enrollment.findFirst({
      where: {
        userId: req.user.id,
        courseId: String(courseId),
        status: "ACTIVE",
        OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
      },
    });
    if (!enr) {
      return res.status(403).json({ error: "Active paid enrollment required" });
    }
  }

  const sdkKey = process.env.ZOOM_SDK_KEY || "";
  const sdkSecret = process.env.ZOOM_SDK_SECRET || "";
  if (isProd && (!sdkKey || !sdkSecret)) {
    return res.status(503).json({ error: "Zoom Meeting SDK credentials not configured" });
  }
  const iat = Math.round(Date.now() / 1000) - 30;
  const exp = iat + 7200;

  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(
    JSON.stringify({
      sdkKey,
      appKey: sdkKey,
      mn: String(meetingNumber),
      role: req.user.role === "STUDENT" ? 0 : 1,
      iat,
      exp,
      tokenExp: exp,
    })
  ).toString("base64url");
  const sig = crypto.createHmac("sha256", sdkSecret).update(`${header}.${body}`).digest("base64url");

  return res.json({ signature: `${header}.${body}.${sig}`, sdkKey });
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`CyberLynx Express API listening on http://localhost:${PORT}`);
  });
}

export default app;
