'use client'

import { useEffect, useState } from 'react'
import { AlertTriangle } from 'lucide-react'
import { getPlatformStatus } from '@/lib/api/admin'

/**
 * Amber strip shown across the workspace app whenever a maintenance message is
 * set in Admin → Settings. Fetched once per mount; renders nothing when unset.
 */
export function MaintenanceBanner() {
  const [message, setMessage] = useState('')

  useEffect(() => {
    let alive = true
    getPlatformStatus()
      .then(s => { if (alive) setMessage(s.maintenance_message) })
      .catch(() => {})
    return () => { alive = false }
  }, [])

  if (!message) return null

  return (
    <div
      role="status"
      style={{
        flexShrink: 0,
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        padding: '7px 14px',
        background: 'var(--warning-soft)',
        borderBottom: '1px solid color-mix(in oklch, var(--warning) 42%, transparent)',
        color: 'var(--warning)',
        fontSize: 12.5,
      }}
    >
      <AlertTriangle size={14} strokeWidth={2} style={{ flexShrink: 0 }} />
      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{message}</span>
    </div>
  )
}
