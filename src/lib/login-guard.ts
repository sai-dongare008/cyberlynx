import { ensureStoreReady, flushStoreToDatabase, recordAuditLog } from "@/lib/db";
import { checkRateLimit, resetRateLimit } from "@/lib/security";

export const LOGIN_MAX_ATTEMPTS = 5;
export const LOGIN_WINDOW_MS = 15 * 60 * 1000;

export interface LoginLimitCheck {
  allowed: boolean;
  retryAfterSec: number;
  remainingAttempts: number;
  maxAttempts: number;
}

function normalizeId(raw?: string | null): string {
  return (raw || "").trim().toLowerCase();
}

function countPersistentRecentFailures(params: {
  auditLogs: Array<{
    action: string;
    ipAddress: string | null;
    actorEmail: string | null;
    createdAt: string;
  }>;
  failAction: string;
  successAction: string;
  ip: string;
  identifier?: string;
  windowMs: number;
}): { count: number; oldestRelevantMs: number | null } {
  const now = Date.now();
  const cutoff = now - params.windowMs;
  const targetId = normalizeId(params.identifier);

  // auditLogs is ordered newest-first; count consecutive failures before any reset/success
  let count = 0;
  let oldestMs: number | null = null;

  for (const log of params.auditLogs) {
    const ts = new Date(log.createdAt).getTime();
    if (!Number.isFinite(ts) || ts < cutoff) break;

    const sameIp = log.ipAddress === params.ip;
    const sameId = targetId && normalizeId(log.actorEmail) === targetId;
    if (!sameIp && !sameId) continue;

    if (log.action === params.successAction && (sameId || (!targetId && sameIp))) {
      break;
    }

    if (log.action === params.failAction) {
      count += 1;
      oldestMs = ts;
    }
  }

  return { count, oldestRelevantMs: oldestMs };
}

/**
 * Enforces both in-memory sliding-window and persistent Firestore/audit-log
 * lockout after consecutive failed login attempts across IP & account identifier.
 */
export async function checkLoginAttemptLimit(params: {
  portal: "admin" | "staff" | "student";
  ip: string;
  identifier?: string;
  failAction: string;
  successAction: string;
  maxAttempts?: number;
  windowMs?: number;
}): Promise<LoginLimitCheck> {
  const maxAttempts = params.maxAttempts ?? LOGIN_MAX_ATTEMPTS;
  const windowMs = params.windowMs ?? LOGIN_WINDOW_MS;
  const targetId = normalizeId(params.identifier);

  const ipRl = checkRateLimit(`${params.portal}-ip:${params.ip}`, maxAttempts * 2, windowMs);
  if (!ipRl.allowed) {
    return {
      allowed: false,
      retryAfterSec: ipRl.retryAfterSec,
      remainingAttempts: 0,
      maxAttempts,
    };
  }

  const store = await ensureStoreReady();
  const { count, oldestRelevantMs } = countPersistentRecentFailures({
    auditLogs: store.auditLogs,
    failAction: params.failAction,
    successAction: params.successAction,
    ip: params.ip,
    identifier: targetId,
    windowMs,
  });

  if (count >= maxAttempts) {
    const retryAfterSec = oldestRelevantMs
      ? Math.max(1, Math.ceil((oldestRelevantMs + windowMs - Date.now()) / 1000))
      : Math.ceil(windowMs / 1000);
    return {
      allowed: false,
      retryAfterSec,
      remainingAttempts: 0,
      maxAttempts,
    };
  }

  return {
    allowed: true,
    retryAfterSec: 0,
    remainingAttempts: Math.max(0, maxAttempts - count),
    maxAttempts,
  };
}

export async function recordFailedLoginAndGetRemaining(params: {
  portal: "admin" | "staff" | "student";
  ip: string;
  identifier?: string;
  userId?: string | null;
  failAction: string;
  successAction: string;
  resource: string;
  details: string;
  maxAttempts?: number;
  windowMs?: number;
}): Promise<{ remainingAttempts: number; retryAfterSec: number; locked: boolean }> {
  const maxAttempts = params.maxAttempts ?? LOGIN_MAX_ATTEMPTS;
  const windowMs = params.windowMs ?? LOGIN_WINDOW_MS;
  const targetId = normalizeId(params.identifier);

  await recordAuditLog({
    actorId: params.userId ?? null,
    actorEmail: targetId || null,
    action: params.failAction,
    resource: params.resource,
    ipAddress: params.ip,
    details: params.details,
  });

  const store = await ensureStoreReady();
  await flushStoreToDatabase(store);

  const { count, oldestRelevantMs } = countPersistentRecentFailures({
    auditLogs: store.auditLogs,
    failAction: params.failAction,
    successAction: params.successAction,
    ip: params.ip,
    identifier: targetId,
    windowMs,
  });

  const remainingAttempts = Math.max(0, maxAttempts - count);
  const locked = count >= maxAttempts;
  const retryAfterSec = locked
    ? oldestRelevantMs
      ? Math.max(1, Math.ceil((oldestRelevantMs + windowMs - Date.now()) / 1000))
      : Math.ceil(windowMs / 1000)
    : 0;

  return { remainingAttempts, retryAfterSec, locked };
}

export function clearLoginAttemptLimits(params: {
  portal: "admin" | "staff" | "student";
  ip: string;
  identifier?: string;
}): void {
  resetRateLimit(`${params.portal}-ip:${params.ip}`);
  const id = normalizeId(params.identifier);
  if (id) resetRateLimit(`${params.portal}-acct:${id}`);
}
