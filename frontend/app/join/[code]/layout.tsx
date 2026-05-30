import type { Metadata } from 'next'

// Server layout to give this client page a proper metadata title.
export const metadata: Metadata = { title: 'Join workspace' }

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}
