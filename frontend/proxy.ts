import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

// Auth pages: reachable when logged out, and a logged-in visitor is bounced
// back into the app (no reason to see login again).
const AUTH_PATHS = [
  '/login',
  '/signup',
  '/forgot-password',
  '/reset-password',
  '/verify-email',
  '/welcome',
]

// Informational pages anyone can read in either state (never redirected).
const OPEN_PATHS = [
  '/legal',
  // Internal design-system reference. Not linked from any navigation, but
  // reachable by direct URL (including logged-out) so it can be shared/reviewed.
  '/design-system',
]

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl
  // A valid session may have an expired access cookie but a live refresh cookie -
  // treat either as "logged in" so we don't bounce people to /login mid-session.
  const hasAuth =
    !!request.cookies.get('flowai_access') || !!request.cookies.get('flowai_refresh')

  const isAuthPage = AUTH_PATHS.some((p) => pathname.startsWith(p))
  const isOpen = OPEN_PATHS.some((p) => pathname.startsWith(p))

  // ── Marketing landing page at the root: open to everyone. The page itself
  //    sends signed-in users on to their workspace. (Exact match - we must NOT
  //    add "/" to OPEN_PATHS since every path startsWith "/".) ──
  if (pathname === '/') return

  // ── Always-open informational pages (legal): let everyone through. ──
  if (isOpen) return

  // ── Logged-in user tries to access an auth page → send to the app root,
  //    which resolves to their workspace (or onboarding). ──
  if (isAuthPage && hasAuth) {
    const redirect = request.nextUrl.searchParams.get('redirect')
    const target = redirect && redirect.startsWith('/') ? redirect : '/'
    return NextResponse.redirect(new URL(target, request.url))
  }

  // ── Not logged-in user tries to access ANY protected path → login,
  //    preserving where they were headed (e.g. a /join/<code> invite link). ──
  if (!isAuthPage && !hasAuth) {
    const loginUrl = new URL('/login', request.url)
    const dest = pathname + request.nextUrl.search
    if (dest && dest !== '/') loginUrl.searchParams.set('redirect', dest)
    return NextResponse.redirect(loginUrl)
  }
}

export const config = {
  // Exclude Next.js internals, API routes, and any request for a static file in
  // `public/` (a path whose last segment has a file extension, e.g. `/logo.png`).
  // Without the extension exclusion the proxy redirects logged-out asset requests
  // to /login, so `<img src="/logo.png">` on the auth pages receives HTML and the
  // logo renders broken.
  matcher: ['/((?!api|_next/static|_next/image|_next/webpack|favicon.ico|.*\\.[^/]+$).*)'],
}
