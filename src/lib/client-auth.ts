"use client";

let refreshInFlight: Promise<boolean> | null = null;
let cachedCsrfToken: string | null = null;
let csrfInFlight: Promise<string | null> | null = null;

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export function clearCachedCsrfToken(): void {
  cachedCsrfToken = null;
}

async function fetchCsrfToken(forceRefresh = false): Promise<string | null> {
  if (!forceRefresh && cachedCsrfToken) return cachedCsrfToken;
  if (!csrfInFlight || forceRefresh) {
    csrfInFlight = fetch("/api/auth/csrf", {
      credentials: "same-origin",
      cache: "no-store",
    })
      .then(async (res) => {
        if (!res.ok) return null;
        const data = (await res.json().catch(() => null)) as { csrfToken?: string } | null;
        const token = typeof data?.csrfToken === "string" && data.csrfToken ? data.csrfToken : null;
        cachedCsrfToken = token;
        return token;
      })
      .catch(() => null)
      .finally(() => {
        csrfInFlight = null;
      });
  }
  return csrfInFlight;
}

async function tryRefreshSession(): Promise<boolean> {
  if (!refreshInFlight) {
    refreshInFlight = fetch("/api/auth/refresh", {
      method: "POST",
      credentials: "same-origin",
      cache: "no-store",
    })
      .then((res) => res.ok)
      .catch(() => false)
      .finally(() => {
        refreshInFlight = null;
      });
  }
  return refreshInFlight;
}

async function executeFetch(
  input: RequestInfo | URL,
  init: RequestInit | undefined,
  forceFreshCsrf: boolean
): Promise<Response> {
  const method = (init?.method || "GET").toUpperCase();
  const headers = new Headers(init?.headers);

  if (MUTATING_METHODS.has(method) && !headers.has("x-clx-csrf")) {
    const csrfToken = await fetchCsrfToken(forceFreshCsrf);
    if (csrfToken) {
      headers.set("x-clx-csrf", csrfToken);
    }
  }

  return fetch(input, {
    credentials: "same-origin",
    cache: "no-store",
    ...init,
    headers,
  });
}

/**
 * Performs a same-origin fetch with automatic double-submit CSRF token attachment
 * for mutating requests, plus transparent single retry on 401 session expiry or
 * 403 stale CSRF token.
 */
export async function fetchWithAuthRefresh(
  input: RequestInfo | URL,
  init?: RequestInit
): Promise<Response> {
  const first = await executeFetch(input, init, false);

  if (first.status === 401) {
    const refreshed = await tryRefreshSession();
    if (!refreshed) return first;
    return executeFetch(input, init, false);
  }

  const method = (init?.method || "GET").toUpperCase();
  if (first.status === 403 && MUTATING_METHODS.has(method)) {
    const cloned = first.clone();
    const errBody = (await cloned.json().catch(() => null)) as { error?: string } | null;
    if (errBody?.error && /csrf/i.test(errBody.error)) {
      cachedCsrfToken = null;
      return executeFetch(input, init, true);
    }
  }

  return first;
}
