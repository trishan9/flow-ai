import type { NextConfig } from "next"

const API_URL = process.env.API_URL ?? "http://localhost:8000"

const nextConfig: NextConfig = {
  // Dev-only: keep more compiled routes resident and hold them far longer before
  // the on-demand entry handler disposes them, so navigating back to a page you've
  // already visited doesn't trigger a fresh (slow) recompile on this low-free-RAM box.
  onDemandEntries: {
    maxInactiveAge: 1000 * 60 * 60, // 1h (default 60s)
    pagesBufferLength: 12,          // keep ~12 routes hot (default 5)
  },
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: `${API_URL}/api/:path*`,
      },
    ]
  },
}

export default nextConfig
