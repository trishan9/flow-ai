// Shared client-side fetch wrapper for all browser → /api/v1 calls.
//
// The backend issues a short-lived (15 min) `flowai_access` cookie plus a
// long-lived `flowai_refresh` cookie (scoped to /api/v1/auth/refresh). Without
// renewal, every client request - list/create workspace, projects, etc. - starts
// returning 401 once the access token expires, even though the user still looks
// logged in. This wrapper transparently refreshes the access token on a 401 and
// retries the original request once. Concurrent 401s share a single refresh.

// Deduped in-flight refresh so a burst of 401s triggers only one /auth/refresh.
let refreshPromise: Promise<boolean> | null = null

export function refreshSession(): Promise<boolean> {
  refreshPromise ??= fetch('/api/v1/auth/refresh', {
    method: 'POST',
    credentials: 'include',
  })
    .then((r) => r.ok)
    .catch(() => false)
    .finally(() => {
      // Allow a fresh refresh attempt on the next expiry.
      refreshPromise = null
    })
  return refreshPromise
}

async function parseError(res: Response): Promise<string> {
  try {
    const body = await res.json()
    return body?.detail ?? body?.message ?? res.statusText
  } catch {
    return res.statusText
  }
}

/**
 * Perform an authenticated request to the FastAPI backend (proxied via the
 * Next.js `/api/:path*` rewrite). On a 401 it attempts a single token refresh
 * and retries; if the refresh fails the session is genuinely over and the user
 * is sent to /login.
 *
 * @param path API path **without** the `/api/v1` prefix, e.g. `/workspaces`.
 */
export async function apiClient<T>(path: string, options: RequestInit = {}): Promise<T> {
  const isAuthCall = path.startsWith('/auth/')

  const send = () =>
    fetch(`/api/v1${path}`, {
      credentials: 'include',
      ...options,
      headers: { 'Content-Type': 'application/json', ...(options.headers ?? {}) },
    })

  let res = await send()

  // Access token expired → refresh once and retry (never for the auth endpoints
  // themselves, where a 401 is a genuine bad-credentials/expired-session result).
  if (res.status === 401 && !isAuthCall) {
    const refreshed = await refreshSession()
    if (refreshed) {
      res = await send()
    } else if (typeof window !== 'undefined') {
      window.location.href = '/login'
      // Surface a clear error to any awaiting caller while the redirect happens.
      throw new Error('Your session has expired. Please sign in again.')
    }
  }

  if (!res.ok) {
    throw new Error(await parseError(res))
  }

  // 204 No Content (e.g. DELETE) has no JSON body.
  if (res.status === 204 || res.headers.get('content-length') === '0') {
    return undefined as T
  }

  return res.json() as Promise<T>
}
