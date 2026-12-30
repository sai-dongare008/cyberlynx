import crypto from "crypto";
import { NextResponse } from "next/server";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { z } from "zod";
import { issueSessionTokens, setAuthCookies } from "@/lib/auth";
import {
  DbUser,
  flushStoreToSupabase,
  recordAuditLog,
  refreshUsersFromStore,
} from "@/lib/db";
import {
  checkLoginAttemptLimit,
  clearLoginAttemptLimits,
  LOGIN_MAX_ATTEMPTS,
  recordFailedLoginAndGetRemaining,
} from "@/lib/login-guard";
import {
  getClientIp,
  sanitizePlainText,
  verifyCsrfOrigin,
} from "@/lib/security";

const GoogleLoginSchema = z.object({
  idToken: z.string().min(40).max(8192),
});

const FIREBASE_PROJECT_ID =
  process.env.FIREBASE_PROJECT_ID ||
  process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ||
  "learnkot";

const FIREBASE_JWKS = createRemoteJWKSet(
  new URL(
    "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"
  )
);

interface FirebaseTokenClaims {
  sub?: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
  firebase?: {
    sign_in_provider?: string;
  };
}

async function verifyFirebaseGoogleIdToken(idToken: string): Promise<{
  uid: string;
  email: string;
  name: string;
}> {
  const { payload } = await jwtVerify(idToken, FIREBASE_JWKS, {
    algorithms: ["RS256"],
    issuer: `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`,
    audience: FIREBASE_PROJECT_ID,
    clockTolerance: 60,
  });

  const claims = payload as FirebaseTokenClaims;
  const uid = typeof claims.sub === "string" ? claims.sub.trim() : "";
  const email = typeof claims.email === "string" ? claims.email.trim().toLowerCase() : "";
  const signInProvider = claims.firebase?.sign_in_provider;

  if (!uid || uid.length > 128) {
    throw new Error("Invalid Google subject");
  }
  if (!email || !claims.email_verified) {
    throw new Error("Google email must be verified");
  }
  if (signInProvider !== "google.com") {
    throw new Error("Only Google sign-in tokens are accepted");
  }

  const rawName =
    typeof claims.name === "string" && claims.name.trim()
      ? claims.name.trim()
      : email.split("@")[0] || "Student";

  return {
    uid,
    email,
    name: sanitizePlainText(rawName, 80) || "Student",
  };
}

export async function POST(req: Request) {
  if (!verifyCsrfOrigin(req.headers)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }

  const ip = getClientIp(req.headers);
  const guard = await checkLoginAttemptLimit({
    portal: "student",
    ip,
    failAction: "GOOGLE_LOGIN_FAILED",
    successAction: "GOOGLE_LOGIN_SUCCESS",
    maxAttempts: LOGIN_MAX_ATTEMPTS * 5,
  });
  if (!guard.allowed) {
    return NextResponse.json(
      {
        error: `Too many sign-in attempts. Please wait ${Math.max(
          1,
          Math.ceil(guard.retryAfterSec / 60)
        )} min before trying again.`,
        locked: true,
        retryAfterSec: guard.retryAfterSec,
        remainingAttempts: 0,
      },
      { status: 429, headers: { "Retry-After": String(guard.retryAfterSec) } }
    );
  }

  try {
    const body = await req.json();
    const parsed = GoogleLoginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid Google auth payload" }, { status: 400 });
    }

    const googleUser = await verifyFirebaseGoogleIdToken(parsed.data.idToken);
    const store = await refreshUsersFromStore();

    let user = store.users.find(
      (u) =>
        u.googleId === googleUser.uid ||
        u.email.toLowerCase() === googleUser.email
    );

    if (user && user.role !== "STUDENT") {
      await recordAuditLog({
        actorId: user.id,
        actorEmail: user.email,
        action: "GOOGLE_LOGIN_ROLE_BLOCKED",
        resource: "Auth",
        ipAddress: ip,
        details: `Blocked Google student-portal login for ${user.role} account`,
      });
      return NextResponse.json(
        { error: "Staff and Admin accounts must sign in through their dedicated portals." },
        { status: 403 }
      );
    }

    if (user && user.accountApproved === false) {
      await recordAuditLog({
        actorId: user.id,
        actorEmail: user.email,
        action: "GOOGLE_LOGIN_SUSPENDED",
        resource: "Auth",
        ipAddress: ip,
        details: "Suspended student attempted Google sign-in",
      });
      return NextResponse.json(
        { error: "Your account has been suspended by an administrator." },
        { status: 403 }
      );
    }

    if (user && user.googleId && user.googleId !== googleUser.uid) {
      await recordAuditLog({
        actorId: user.id,
        actorEmail: user.email,
        action: "GOOGLE_LOGIN_SUBJECT_MISMATCH",
        resource: "Auth",
        ipAddress: ip,
        details: "Blocked sign-in due to Google UID subject mismatch",
      });
      return NextResponse.json(
        { error: "Account identity mismatch. Contact support if your Google account changed." },
        { status: 403 }
      );
    }

    if (!user) {
      const newUser: DbUser = {
        id: `usr-${crypto.randomUUID()}`,
        email: googleUser.email,
        username: null,
        mobileNumber: null,
        name: googleUser.name,
        passwordHash: null,
        role: "STUDENT",
        emailVerified: true,
        accountApproved: true,
        googleId: googleUser.uid,
        totpSecret: null,
        totpEnabled: false,
        certifications: [],
        createdAt: new Date().toISOString(),
      };
      store.users.push(newUser);
      user = newUser;
      await flushStoreToSupabase(store);
    } else if (!user.googleId || !user.emailVerified) {
      user.googleId = googleUser.uid;
      user.emailVerified = true;
      if (!user.name && googleUser.name) {
        user.name = googleUser.name;
      }
      await flushStoreToSupabase(store);
    }

    clearLoginAttemptLimits({ portal: "student", ip, identifier: user.email });
    const { accessToken, refreshToken } = await issueSessionTokens(user, {
      ipAddress: ip,
      userAgent: req.headers.get("user-agent"),
    });
    await setAuthCookies(accessToken, refreshToken);

    await recordAuditLog({
      actorId: user.id,
      actorEmail: user.email,
      action: "GOOGLE_LOGIN_SUCCESS",
      resource: "Auth",
      ipAddress: ip,
      details: "Student signed in via Firebase Google OAuth",
    });

    return NextResponse.json({
      approved: true,
      user: {
        id: user.id,
        email: user.email,
        mobileNumber: user.mobileNumber ?? null,
        name: user.name,
        role: user.role,
        emailVerified: user.emailVerified,
        accountApproved: user.accountApproved !== false,
      },
    });
  } catch (err) {
    console.error("[Google Auth Error]", err);
    const outcome = await recordFailedLoginAndGetRemaining({
      portal: "student",
      ip,
      failAction: "GOOGLE_LOGIN_FAILED",
      successAction: "GOOGLE_LOGIN_SUCCESS",
      resource: "Auth",
      details: "Google authentication token verification failed",
      maxAttempts: LOGIN_MAX_ATTEMPTS * 2,
    }).catch(() => ({ remainingAttempts: 0, retryAfterSec: 0, locked: false }));
    if (outcome.locked) {
      return NextResponse.json(
        {
          error: "Too many failed sign-in attempts. Please wait 15 minutes before retrying.",
          locked: true,
          retryAfterSec: outcome.retryAfterSec,
          remainingAttempts: 0,
        },
        { status: 429, headers: { "Retry-After": String(outcome.retryAfterSec) } }
      );
    }
    return NextResponse.json(
      {
        error: "Google authentication failed. Please try again.",
        remainingAttempts: outcome.remainingAttempts,
      },
      { status: 401 }
    );
  }
}
