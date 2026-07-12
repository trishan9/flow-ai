'use client'

import type { ReactNode } from 'react'
import { OverlaysProvider } from './overlays'

/**
 * Wraps a ported FlowAI screen in the `.flowai-scope` design-token scope and
 * provides the toast/modal context the screens depend on. The scope div is a
 * flex column that fills the remaining height of the dashboard layout's main
 * area, so screens using `.content` (flex:1; overflow:auto) lay out correctly.
 */
export function FlowAIScreen({ children }: { children: ReactNode }) {
  return (
    <div
      className="flowai-scope"
      style={{ flex: 1, minWidth: 0, minHeight: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}
    >
      <OverlaysProvider>{children}</OverlaysProvider>
    </div>
  )
}
