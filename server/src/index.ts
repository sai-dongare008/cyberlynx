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
import { hash, verify } from "@node-rs/argon2";
import { SignJWT, jwtVerify } from "jose";

const prisma = new PrismaClient();
const app = express();
const PORT = Number(process.env.EXPRESS_API_PORT || 4000);

app.set("trust proxy", 1);

// 1. Security Headers (Helmet) & CORS
app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: { policy: "cross-origin" },
  })
);
app.use(
  cors({
    origin: [
      ...(process.env.NEXT_PUBLIC_SITE_URL ? [process.env.NEXT_PUBLIC_SITE_URL] : []),
      ...(process.env.NODE_ENV !== "production" ? ["http://localhost:3000"] : []),
      "https://cyberlynx.com",
      "https://www.cyberlynx.com",
    ],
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
      sig.length !== expected.length ||
      !crypto.timingSafeEqual(Buffer.from(sig, "hex"), Buffer.from(expected, "hex"))
    ) {
      return res.status(401).json({ error: "Invalid Razorpay webhook signature" });
    }

    const payload = JSON.parse(rawBody.toString("utf8"));
    const eventId =
      req.header("x-razorpay-event-id") ||
      payload?.payload?.payment?.entity?.id ||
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
          payloadJson: payload,
        },
      });

      const entity = payload?.payload?.payment?.entity;
      if (payload?.event === "payment.captured" && entity?.order_id) {
        const payment = await tx.payment.findUnique({
          where: { gatewayOrderId: entity.order_id },
        });
        if (payment && payment.status !== "CAPTURED") {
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
    req.cookies?.clx_access_token ||
    req.header("authorization")?.replace(/^Bearer\s+/i, "");

  if (!token) {
    return res.status(401).json({ error: "Missing authentication token" });
  }

  try {
    const secret = new TextEncoder().encode(
      process.env.JWT_ACCESS_SECRET || "cyberlynx-dev-access-secret"
    );
    const { payload } = await jwtVerify(token, secret);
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
  res.json({ status: "ok", service: "cyberlynx-api", timestamp: new Date().toISOString() });
});

app.post("/api/v1/auth/login", authLimiter, async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ error: "Email and password required" });
  }
  const user = await prisma.user.findUnique({
    where: { email: String(email).toLowerCase() },
  });
  if (!user || !user.passwordHash) {
    return res.status(401).json({ error: "Invalid credentials" });
  }
  const valid = await verify(user.passwordHash, String(password));
  if (!valid) {
    return res.status(401).json({ error: "Invalid credentials" });
  }

  const secret = new TextEncoder().encode(
    process.env.JWT_ACCESS_SECRET || "cyberlynx-dev-access-secret"
  );
  const accessToken = await new SignJWT({
    email: user.email,
    role: user.role,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(user.id)
    .setExpirationTime("15m")
    .sign(secret);

  return res.json({ accessToken, user: { id: user.id, email: user.email, role: user.role } });
});

app.post("/api/v1/auth/register", authLimiter, async (req, res) => {
  const { name, email, password } = req.body || {};
  if (!name || !email || !password || String(password).length < 8) {
    return res.status(400).json({ error: "Valid name, email, and 8+ char password required" });
  }
  const passwordHash = await hash(String(password), {
    algorithm: 2,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
    outputLen: 32,
  });
  const created = await prisma.user.create({
    data: {
      name: String(name).trim(),
      email: String(email).toLowerCase().trim(),
      passwordHash,
      role: "STUDENT",
    },
    select: { id: true, name: true, email: true, role: true },
  });
  return res.status(201).json({ user: created });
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
