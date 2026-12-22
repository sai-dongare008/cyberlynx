import { importPKCS8, SignJWT } from "jose";

export const FIREBASE_SERVER_CONFIG = {
  apiKey:
    process.env.FIREBASE_API_KEY ||
    process.env.NEXT_PUBLIC_FIREBASE_API_KEY ||
    "AIzaSyDTQoMmyEr9rpnTh6YP7lefJ3_RYI3wSpw",
  projectId:
    process.env.FIREBASE_PROJECT_ID ||
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ||
    "learnkot",
  storageBucket:
    process.env.FIREBASE_STORAGE_BUCKET ||
    process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET ||
    "learnkot.firebasestorage.app",
};

interface ServiceAccountCreds {
  clientEmail: string;
  privateKey: string;
  projectId: string;
}

const globalForFb = globalThis as unknown as {
  __clxFbTokenCache?: { accessToken: string; expiresAtMs: number };
};

export function getFirebaseServiceAccount(): ServiceAccountCreds | null {
  const rawJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (rawJson) {
    try {
      const parsed = JSON.parse(rawJson) as {
        client_email?: string;
        private_key?: string;
        project_id?: string;
      };
      if (parsed.client_email && parsed.private_key) {
        return {
          clientEmail: parsed.client_email,
          privateKey: parsed.private_key.replace(/\\n/g, "\n"),
          projectId: parsed.project_id || FIREBASE_SERVER_CONFIG.projectId,
        };
      }
    } catch (err) {
      console.error("[Firebase Config Error] Invalid FIREBASE_SERVICE_ACCOUNT_JSON:", err);
    }
  }

  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim();
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n").trim();
  if (clientEmail && privateKey) {
    return {
      clientEmail,
      privateKey,
      projectId: FIREBASE_SERVER_CONFIG.projectId,
    };
  }

  return null;
}

export function isFirebaseDbConfigured(): boolean {
  if (process.env.FIREBASE_DISABLE === "true") return false;
  return Boolean(
    FIREBASE_SERVER_CONFIG.projectId &&
      (getFirebaseServiceAccount() || FIREBASE_SERVER_CONFIG.apiKey)
  );
}

export function getFirebaseProjectId(): string {
  return getFirebaseServiceAccount()?.projectId || FIREBASE_SERVER_CONFIG.projectId;
}

export async function getFirebaseAccessToken(): Promise<string | null> {
  const sa = getFirebaseServiceAccount();
  if (!sa) return null;

  const cached = globalForFb.__clxFbTokenCache;
  if (cached && cached.expiresAtMs > Date.now() + 60_000) {
    return cached.accessToken;
  }

  try {
    const key = await importPKCS8(sa.privateKey, "RS256");
    const assertion = await new SignJWT({
      scope:
        "https://www.googleapis.com/auth/datastore https://www.googleapis.com/auth/devstorage.read_write",
    })
      .setProtectedHeader({ alg: "RS256", typ: "JWT" })
      .setIssuer(sa.clientEmail)
      .setSubject(sa.clientEmail)
      .setAudience("https://oauth2.googleapis.com/token")
      .setIssuedAt()
      .setExpirationTime("55m")
      .sign(key);

    const res = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
        assertion,
      }),
      cache: "no-store",
    });

    if (!res.ok) {
      const txt = await res.text().catch(() => "");
      console.error("[Firebase OAuth Error]", res.status, txt);
      return null;
    }

    const json = (await res.json()) as { access_token?: string; expires_in?: number };
    if (!json.access_token) return null;

    globalForFb.__clxFbTokenCache = {
      accessToken: json.access_token,
      expiresAtMs: Date.now() + Math.max(300, (json.expires_in ?? 3300) - 60) * 1000,
    };
    return json.access_token;
  } catch (err) {
    console.error("[Firebase Token Exception]", err);
    return null;
  }
}

export async function getFirebaseRestAuth(): Promise<{
  headers: Record<string, string>;
  querySuffix: string;
}> {
  const token = await getFirebaseAccessToken();
  if (token) {
    return {
      headers: { Authorization: `Bearer ${token}` },
      querySuffix: "",
    };
  }
  return {
    headers: {},
    querySuffix: `?key=${encodeURIComponent(FIREBASE_SERVER_CONFIG.apiKey)}`,
  };
}

export async function uploadBufferToFirebaseStorage(params: {
  objectPath: string;
  buffer: Buffer;
  contentType: string;
}): Promise<{ ok: boolean; objectPath: string; downloadToken?: string; error?: string }> {
  const bucket = FIREBASE_SERVER_CONFIG.storageBucket;
  if (!bucket) {
    return { ok: false, objectPath: params.objectPath, error: "Firebase storage bucket not configured" };
  }

  try {
    const { headers, querySuffix } = await getFirebaseRestAuth();
    const sep = querySuffix ? "&" : "?";
    const url = `https://firebasestorage.googleapis.com/v0/b/${encodeURIComponent(
      bucket
    )}/o${querySuffix}${sep}uploadType=media&name=${encodeURIComponent(params.objectPath)}`;

    const res = await fetch(url, {
      method: "POST",
      headers: {
        ...headers,
        "Content-Type": params.contentType,
      },
      body: new Uint8Array(params.buffer),
      cache: "no-store",
    });

    if (!res.ok) {
      const txt = await res.text().catch(() => res.statusText);
      return { ok: false, objectPath: params.objectPath, error: txt };
    }

    const data = (await res.json().catch(() => ({}))) as { downloadTokens?: string };
    const token = data.downloadTokens?.split(",")[0]?.trim();
    return { ok: true, objectPath: params.objectPath, downloadToken: token };
  } catch (err) {
    return {
      ok: false,
      objectPath: params.objectPath,
      error: err instanceof Error ? err.message : "Firebase Storage upload error",
    };
  }
}

export async function createFirebaseStorageDownloadUrl(params: {
  objectPath: string;
  downloadToken?: string | null;
}): Promise<string | null> {
  const bucket = FIREBASE_SERVER_CONFIG.storageBucket;
  if (!bucket) return null;

  if (params.downloadToken) {
    return `https://firebasestorage.googleapis.com/v0/b/${encodeURIComponent(
      bucket
    )}/o/${encodeURIComponent(params.objectPath)}?alt=media&token=${encodeURIComponent(
      params.downloadToken
    )}`;
  }

  try {
    const { headers, querySuffix } = await getFirebaseRestAuth();
    const url = `https://firebasestorage.googleapis.com/v0/b/${encodeURIComponent(
      bucket
    )}/o/${encodeURIComponent(params.objectPath)}${querySuffix}`;

    const res = await fetch(url, { headers, cache: "no-store" });
    if (!res.ok) return null;

    const meta = (await res.json().catch(() => ({}))) as { downloadTokens?: string };
    const token = meta.downloadTokens?.split(",")[0]?.trim();
    if (!token) return null;

    return `https://firebasestorage.googleapis.com/v0/b/${encodeURIComponent(
      bucket
    )}/o/${encodeURIComponent(params.objectPath)}?alt=media&token=${encodeURIComponent(token)}`;
  } catch {
    return null;
  }
}
