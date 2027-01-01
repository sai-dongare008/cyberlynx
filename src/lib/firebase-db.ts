import {
  DbAuditLog,
  DbCertificate,
  DbCoupon,
  DbCourseRecord,
  DbEnrollment,
  DbLiveSession,
  DbOtpToken,
  DbPayment,
  DbQuizAttempt,
  DbRefreshToken,
  DbRefund,
  DbStudyMaterial,
  DbUpiProof,
  DbUser,
  DbVideoLecture,
  DbVideoProgress,
  DbWebhookEvent,
  LocalStoreData,
} from "@/lib/db";
import {
  getFirebaseProjectId,
  getFirebaseRestAuth,
  getFirebaseServiceAccount,
  isFirebaseDbConfigured,
} from "@/lib/firebase-server";

const globalForFbCircuit = globalThis as unknown as {
  __clxFirestoreDeniedUntil?: number;
};

function isFirestoreCircuitOpen(): boolean {
  if (getFirebaseServiceAccount()) return false;
  return (globalForFbCircuit.__clxFirestoreDeniedUntil ?? 0) > Date.now();
}

function tripFirestoreCircuitIfDenied(status: number, errText: string): void {
  if (!getFirebaseServiceAccount() && (status === 403 || status === 401) && errText.includes("PERMISSION_DENIED")) {
    globalForFbCircuit.__clxFirestoreDeniedUntil = Date.now() + 60 * 1000;
  }
}

type FirestoreValue =
  | { nullValue: null }
  | { booleanValue: boolean }
  | { integerValue: string }
  | { doubleValue: number }
  | { stringValue: string }
  | { timestampValue: string }
  | { arrayValue: { values?: FirestoreValue[] } }
  | { mapValue: { fields?: Record<string, FirestoreValue> } };

interface FirestoreDocument {
  name: string;
  fields?: Record<string, FirestoreValue>;
}

const COLLECTIONS = {
  users: "clx_users",
  courses: "clx_courses",
  videos: "clx_videos",
  materials: "clx_materials",
  liveSessions: "clx_live_sessions",
  enrollments: "clx_enrollments",
  payments: "clx_payments",
  refunds: "clx_refunds",
  upiProofs: "clx_upi_proofs",
  coupons: "clx_coupons",
  certificates: "clx_certificates",
  videoProgress: "clx_video_progress",
  quizAttempts: "clx_quiz_attempts",
  refreshTokens: "clx_refresh_tokens",
  otpTokens: "clx_otp_tokens",
  webhookEvents: "clx_webhook_events",
  attendance: "clx_attendance",
  auditLogs: "clx_audit_logs",
} as const;

function getDocsBaseUrl(): string {
  const projectId = getFirebaseProjectId();
  return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/(default)/documents`;
}

function getDbRootUrl(): string {
  const projectId = getFirebaseProjectId();
  return `projects/${projectId}/databases/(default)/documents`;
}

function toFirestoreValue(val: unknown): FirestoreValue {
  if (val === null || val === undefined) {
    return { nullValue: null };
  }
  if (typeof val === "boolean") {
    return { booleanValue: val };
  }
  if (typeof val === "number") {
    if (!Number.isFinite(val)) return { nullValue: null };
    if (Number.isInteger(val) && Number.isSafeInteger(val)) {
      return { integerValue: String(val) };
    }
    return { doubleValue: val };
  }
  if (typeof val === "string") {
    return { stringValue: val };
  }
  if (Array.isArray(val)) {
    return {
      arrayValue: {
        values: val.map((item) => toFirestoreValue(item)),
      },
    };
  }
  if (typeof val === "object") {
    return {
      mapValue: {
        fields: toFirestoreFields(val as Record<string, unknown>),
      },
    };
  }
  return { stringValue: String(val) };
}

function toFirestoreFields(obj: Record<string, unknown>): Record<string, FirestoreValue> {
  const fields: Record<string, FirestoreValue> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      fields[k] = toFirestoreValue(v);
    }
  }
  return fields;
}

function fromFirestoreValue(val: FirestoreValue): unknown {
  if ("nullValue" in val) return null;
  if ("booleanValue" in val) return Boolean(val.booleanValue);
  if ("integerValue" in val) return Number(val.integerValue);
  if ("doubleValue" in val) return Number(val.doubleValue);
  if ("stringValue" in val) return val.stringValue;
  if ("timestampValue" in val) return val.timestampValue;
  if ("arrayValue" in val) {
    return (val.arrayValue.values || []).map((item) => fromFirestoreValue(item));
  }
  if ("mapValue" in val) {
    return fromFirestoreFields(val.mapValue.fields || {});
  }
  return null;
}

function fromFirestoreFields<T = Record<string, unknown>>(
  fields: Record<string, FirestoreValue> | undefined
): T {
  const out: Record<string, unknown> = {};
  if (!fields) return out as T;
  for (const [k, v] of Object.entries(fields)) {
    out[k] = fromFirestoreValue(v);
  }
  return out as T;
}

async function listCollection<T>(
  collectionId: string,
  maskIdOnly = false
): Promise<{ ok: boolean; docs: Array<{ id: string; data: T }> }> {
  if (isFirestoreCircuitOpen()) {
    return { ok: false, docs: [] };
  }
  const docs: Array<{ id: string; data: T }> = [];
  let pageToken = "";
  const baseUrl = getDocsBaseUrl();
  const { headers, querySuffix } = await getFirebaseRestAuth();

  try {
    do {
      const params = new URLSearchParams({ pageSize: "500" });
      if (pageToken) params.set("pageToken", pageToken);
      if (maskIdOnly) params.append("mask.fieldPaths", "__name__");

      const sep = querySuffix ? "&" : "?";
      const url = `${baseUrl}/${encodeURIComponent(
        collectionId
      )}${querySuffix}${sep}${params.toString()}`;

      const res = await fetch(url, { headers, cache: "no-store" });
      if (!res.ok) {
        if (res.status === 404) {
          return { ok: true, docs: [] };
        }
        const errText = await res.text().catch(() => res.statusText);
        tripFirestoreCircuitIfDenied(res.status, errText);
        if (!isFirestoreCircuitOpen()) {
          console.error(`[Firebase List Error] ${collectionId}:`, res.status, errText);
        }
        return { ok: false, docs: [] };
      }

      const json = (await res.json()) as {
        documents?: FirestoreDocument[];
        nextPageToken?: string;
      };

      for (const doc of json.documents || []) {
        const id = doc.name.split("/").pop() || "";
        docs.push({
          id,
          data: maskIdOnly ? ({} as T) : fromFirestoreFields<T>(doc.fields),
        });
      }
      pageToken = json.nextPageToken || "";
    } while (pageToken);

    return { ok: true, docs };
  } catch (err) {
    console.error(`[Firebase List Exception] ${collectionId}:`, err);
    return { ok: false, docs: [] };
  }
}

function sortByDateDesc<T>(items: T[], getter: (item: T) => string): T[] {
  return [...items].sort((a, b) => getter(b).localeCompare(getter(a)));
}

function sortByDateAsc<T>(items: T[], getter: (item: T) => string): T[] {
  return [...items].sort((a, b) => getter(a).localeCompare(getter(b)));
}

/**
 * Hydrates the store from Cloud Firestore collections in Firebase project `learnkot`.
 */
export async function loadStoreFromFirebase(): Promise<Partial<LocalStoreData> | null> {
  if (!isFirebaseDbConfigured()) return null;

  try {
    const [
      usersRes,
      coursesRes,
      videosRes,
      materialsRes,
      liveRes,
      enrollmentsRes,
      paymentsRes,
      refundsRes,
      upiProofsRes,
      couponsRes,
      certsRes,
      progressRes,
      quizRes,
      refreshRes,
      otpRes,
      webhookRes,
      attendanceRes,
      auditRes,
    ] = await Promise.all([
      listCollection<DbUser>(COLLECTIONS.users),
      listCollection<DbCourseRecord>(COLLECTIONS.courses),
      listCollection<DbVideoLecture>(COLLECTIONS.videos),
      listCollection<DbStudyMaterial>(COLLECTIONS.materials),
      listCollection<DbLiveSession>(COLLECTIONS.liveSessions),
      listCollection<DbEnrollment>(COLLECTIONS.enrollments),
      listCollection<DbPayment>(COLLECTIONS.payments),
      listCollection<DbRefund>(COLLECTIONS.refunds),
      listCollection<DbUpiProof>(COLLECTIONS.upiProofs),
      listCollection<DbCoupon>(COLLECTIONS.coupons),
      listCollection<DbCertificate>(COLLECTIONS.certificates),
      listCollection<DbVideoProgress>(COLLECTIONS.videoProgress),
      listCollection<DbQuizAttempt>(COLLECTIONS.quizAttempts),
      listCollection<DbRefreshToken>(COLLECTIONS.refreshTokens),
      listCollection<DbOtpToken>(COLLECTIONS.otpTokens),
      listCollection<DbWebhookEvent>(COLLECTIONS.webhookEvents),
      listCollection<{
        sessionId: string;
        userId: string;
        joinedAt: string;
        provider?: string;
      }>(COLLECTIONS.attendance),
      listCollection<DbAuditLog>(COLLECTIONS.auditLogs),
    ]);

    if (!usersRes.ok || !coursesRes.ok) {
      return null;
    }

    const users: DbUser[] = usersRes.docs.map(({ id, data }) => ({
      id: data.id || id,
      email: String(data.email || ""),
      username: data.username ?? null,
      mobileNumber: data.mobileNumber ?? null,
      name: String(data.name || ""),
      passwordHash: data.passwordHash ?? null,
      role: data.role || "STUDENT",
      emailVerified: Boolean(data.emailVerified),
      accountApproved: data.accountApproved !== false,
      freeLivePassExpiresAt: data.freeLivePassExpiresAt ?? null,
      googleId: data.googleId ?? null,
      totpSecret: data.totpSecret ?? null,
      totpEnabled: Boolean(data.totpEnabled),
      certifications: Array.isArray(data.certifications) ? data.certifications : [],
      createdAt: String(data.createdAt || new Date().toISOString()),
    }));

    return {
      users,
      courses: coursesRes.docs.map(({ id, data }) => ({
        ...data,
        id: data.id || id,
        instructorCerts: Array.isArray(data.instructorCerts) ? data.instructorCerts : [],
        published: data.published !== false,
      })),
      videos: sortByDateAsc(
        videosRes.docs.map(({ id, data }) => ({
          ...data,
          id: data.id || id,
          chapters: Array.isArray(data.chapters) ? data.chapters : [],
          isFreePreview: Boolean(data.isFreePreview),
        })),
        (v) => v.createdAt || ""
      ),
      materials: materialsRes.docs.map(({ id, data }) => ({
        ...data,
        id: data.id || id,
      })),
      liveSessions: sortByDateAsc(
        liveRes.docs.map(({ id, data }) => ({
          ...data,
          id: data.id || id,
        })),
        (l) => l.startsAt || ""
      ),
      enrollments: sortByDateDesc(
        enrollmentsRes.docs.map(({ id, data }) => ({
          ...data,
          id: data.id || id,
        })),
        (e) => e.enrolledAt || ""
      ),
      payments: sortByDateDesc(
        paymentsRes.docs.map(({ id, data }) => ({
          ...data,
          id: data.id || id,
        })),
        (p) => p.createdAt || ""
      ),
      refunds: sortByDateDesc(
        refundsRes.docs.map(({ id, data }) => ({
          ...data,
          id: data.id || id,
        })),
        (r) => r.createdAt || ""
      ),
      upiProofs: sortByDateDesc(
        upiProofsRes.docs.map(({ id, data }) => ({
          ...data,
          id: data.id || id,
        })),
        (u) => u.createdAt || ""
      ),
      coupons: couponsRes.docs.map(({ id, data }) => ({
        ...data,
        id: data.id || id,
      })),
      certificates: certsRes.docs.map(({ id, data }) => ({
        ...data,
        id: data.id || id,
      })),
      videoProgress: progressRes.docs.map(({ data }) => data),
      quizAttempts: sortByDateDesc(
        quizRes.docs.map(({ id, data }) => ({
          ...data,
          id: data.id || id,
        })),
        (q) => q.attemptedAt || ""
      ),
      refreshTokens: refreshRes.docs.map(({ id, data }) => ({
        ...data,
        id: data.id || id,
      })),
      otpTokens: otpRes.docs.map(({ id, data }) => ({
        ...data,
        id: data.id || id,
      })),
      webhookEvents: webhookRes.docs.map(({ id, data }) => ({
        ...data,
        id: data.id || id,
      })),
      attendance: attendanceRes.docs.map(({ data }) => ({
        sessionId: String(data.sessionId || ""),
        userId: String(data.userId || ""),
        joinedAt: String(data.joinedAt || ""),
        provider: String(data.provider || "ZOOM"),
      })),
      auditLogs: sortByDateDesc(
        auditRes.docs.map(({ id, data }) => ({
          ...data,
          id: data.id || id,
        })),
        (a) => a.createdAt || ""
      ),
    };
  } catch (err) {
    console.error("[Firebase Hydrate Exception]", err);
    return null;
  }
}

export async function fetchUsersFromFirebase(): Promise<DbUser[] | null> {
  if (!isFirebaseDbConfigured()) return null;
  const res = await listCollection<DbUser>(COLLECTIONS.users);
  if (!res.ok) return null;
  return res.docs.map(({ id, data }) => ({
    id: data.id || id,
    email: String(data.email || ""),
    username: data.username ?? null,
    mobileNumber: data.mobileNumber ?? null,
    name: String(data.name || ""),
    passwordHash: data.passwordHash ?? null,
    role: data.role || "STUDENT",
    emailVerified: Boolean(data.emailVerified),
    accountApproved: data.accountApproved !== false,
    googleId: data.googleId ?? null,
    totpSecret: data.totpSecret ?? null,
    totpEnabled: Boolean(data.totpEnabled),
    certifications: Array.isArray(data.certifications) ? data.certifications : [],
    createdAt: String(data.createdAt || new Date().toISOString()),
  }));
}

type FirestoreWriteOp =
  | {
      update: {
        name: string;
        fields: Record<string, FirestoreValue>;
      };
    }
  | {
      delete: string;
    };

async function commitWrites(writes: FirestoreWriteOp[]): Promise<void> {
  if (writes.length === 0 || isFirestoreCircuitOpen()) return;

  const projectId = getFirebaseProjectId();
  const commitUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/(default)/documents:commit`;
  const { headers, querySuffix } = await getFirebaseRestAuth();

  const CHUNK_SIZE = 400;
  for (let i = 0; i < writes.length; i += CHUNK_SIZE) {
    const chunk = writes.slice(i, i + CHUNK_SIZE);
    const res = await fetch(`${commitUrl}${querySuffix}`, {
      method: "POST",
      headers: {
        ...headers,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ writes: chunk }),
      cache: "no-store",
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => res.statusText);
      tripFirestoreCircuitIfDenied(res.status, errText);
      if (!isFirestoreCircuitOpen()) {
        console.error("[Firebase Commit Error]", res.status, errText);
      }
    }
  }
}

/**
 * Syncs store state cleanly to Cloud Firestore collections in project `learnkot`.
 */
export async function syncStoreToFirebase(store: LocalStoreData): Promise<void> {
  if (!isFirebaseDbConfigured()) return;

  try {
    const dbRoot = getDbRootUrl();
    const writes: FirestoreWriteOp[] = [];

    const addUpsert = (collectionId: string, docId: string, obj: unknown) => {
      const safeId = docId.replace(/\//g, "_");
      writes.push({
        update: {
          name: `${dbRoot}/${collectionId}/${safeId}`,
          fields: toFirestoreFields(obj as Record<string, unknown>),
        },
      });
    };

    for (const u of store.users) addUpsert(COLLECTIONS.users, u.id, u);
    for (const c of store.courses) addUpsert(COLLECTIONS.courses, c.id, c);
    for (const v of store.videos) addUpsert(COLLECTIONS.videos, v.id, v);
    for (const m of store.materials) addUpsert(COLLECTIONS.materials, m.id, m);
    for (const l of store.liveSessions) addUpsert(COLLECTIONS.liveSessions, l.id, l);
    for (const e of store.enrollments) addUpsert(COLLECTIONS.enrollments, e.id, e);
    for (const p of store.payments) addUpsert(COLLECTIONS.payments, p.id, p);
    for (const r of store.refunds) addUpsert(COLLECTIONS.refunds, r.id, r);
    for (const up of store.upiProofs) addUpsert(COLLECTIONS.upiProofs, up.id, up);
    for (const cp of store.coupons) addUpsert(COLLECTIONS.coupons, cp.id, cp);
    for (const cert of store.certificates) addUpsert(COLLECTIONS.certificates, cert.id, cert);
    for (const vp of store.videoProgress) {
      addUpsert(COLLECTIONS.videoProgress, `${vp.userId}__${vp.videoId}`, vp);
    }
    for (const qa of store.quizAttempts) addUpsert(COLLECTIONS.quizAttempts, qa.id, qa);
    for (const rt of store.refreshTokens) addUpsert(COLLECTIONS.refreshTokens, rt.id, rt);
    for (const ot of store.otpTokens) addUpsert(COLLECTIONS.otpTokens, ot.id, ot);
    for (const we of store.webhookEvents) addUpsert(COLLECTIONS.webhookEvents, we.id, we);
    for (const att of store.attendance) {
      addUpsert(COLLECTIONS.attendance, `${att.sessionId}__${att.userId}`, att);
    }
    for (const aud of store.auditLogs.slice(0, 100)) {
      addUpsert(COLLECTIONS.auditLogs, aud.id, aud);
    }

    // Remove deleted items from deletable collections (matching previous Supabase behavior)
    const deletableCollections: Array<{ col: string; keepIds: Set<string> }> = [
      { col: COLLECTIONS.courses, keepIds: new Set(store.courses.map((c) => c.id)) },
      { col: COLLECTIONS.videos, keepIds: new Set(store.videos.map((v) => v.id)) },
      { col: COLLECTIONS.materials, keepIds: new Set(store.materials.map((m) => m.id)) },
      { col: COLLECTIONS.liveSessions, keepIds: new Set(store.liveSessions.map((s) => s.id)) },
    ];

    const existingLists = await Promise.all(
      deletableCollections.map(({ col }) => listCollection(col, true))
    );
    deletableCollections.forEach(({ col, keepIds }, idx) => {
      const existing = existingLists[idx];
      if (!existing.ok) return;
      for (const doc of existing.docs) {
        if (!keepIds.has(doc.id)) {
          writes.push({ delete: `${dbRoot}/${col}/${doc.id}` });
        }
      }
    });

    await commitWrites(writes);
  } catch (err) {
    console.error("[Firebase Sync Error]", err);
  }
}
