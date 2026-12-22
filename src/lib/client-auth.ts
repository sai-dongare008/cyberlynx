"use client";

let refreshInFlight: Promise<boolean> | null = null;

async function tryRefreshSession(): Promise<boolean> {
  if (!refreshInFlight) {
    refreshInFlight = fetch("/api/auth/refresh", {
      method: "POST",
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

/**
 * Performs a same-origin fetch and transparently attempts a single session
 * refresh via POST /api/auth/refresh if the response is 401.
 */
export async function fetchWithAuthRefresh(
  input: RequestInfo | URL,
  init?: RequestInit
): Promise<Response> {
  const first = await fetch(input, { cache: "no-store", ...init });
  if (first.status !== 401) return first;

  const refreshed = await tryRefreshSession();
  if (!refreshed) return first;

  return fetch(input, { cache: "no-store", ...init });
}
