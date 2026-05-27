'use client'

import { BrandMark } from '@/components/layout/BrandMark'
import { ProductShowcase } from './ProductShowcase'

interface AuthSplitLayoutProps {
  children: React.ReactNode
  /** Slot rendered instead of the default ProductShowcase on the right */
  rightPanel?: React.ReactNode
}

export function AuthSplitLayout({ children, rightPanel }: AuthSplitLayoutProps) {
  return (
    // `force-light`: auth is a light form beside a fixed dark marketing panel, so
    // it must stay light even when the user's saved app theme is dark (otherwise
    // the shadcn inputs/buttons flip to dark over a white panel - a broken mix).
    <div className="force-light min-h-svh grid lg:grid-cols-2" style={{ background: '#fff', color: '#0b1410' }}>

      {/* ── Left: Form panel ─────────────────────────────────── */}
      <div
        className="flex flex-col items-center justify-center px-14 py-10"
        style={{ background: '#fff' }}
      >
        <div className="w-full" style={{ maxWidth: 440 }}>

          {/* Logo */}
          <div className="flex items-center gap-2.5 mb-12">
            <BrandMark size={32} />
            <span style={{ fontWeight: 700, fontSize: 16, letterSpacing: '-0.025em' }}>
              FlowAI
            </span>
          </div>

          {/* Form content */}
          {children}

        </div>
      </div>

      {/* ── Right: Dark marketing panel ──────────────────────── */}
      <div
        className="relative hidden lg:flex flex-col justify-center px-12 py-10 overflow-hidden"
        style={{
          background: 'linear-gradient(135deg, #052e1c 0%, #0f3a26 40%, #0a3e3a 100%)',
        }}
      >
        {rightPanel ?? <ProductShowcase />}
      </div>

    </div>
  )
}
