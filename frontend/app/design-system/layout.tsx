import type { Metadata } from 'next'

// Server layout purely to give this (client) page a proper metadata title.
export const metadata: Metadata = { title: 'Design System' }

export default function DesignSystemLayout({ children }: { children: React.ReactNode }) {
  return children
}
