'use client'

// Page-level permission gate.
//
// Hiding a nav item isn't access control - someone can still type the URL. The
// backend already rejects the data calls, but that leaves an empty broken shell.
// This renders an honest "no access" state instead, and tells the user which
// role would grant it.

import React from 'react'
import { useRouter } from 'next/navigation'
import { Icon } from '@/components/flowai/primitives'
import { usePermissions } from '@/contexts/permissions'
import { useWorkspace } from '@/contexts/workspace-context'
import { getRoles, type Role } from '@/lib/api/roles'

export function RequirePermission({
  permission,
  label,
  children,
}: {
  permission: string
  /** Human name of the area, e.g. "CRM" - used in the denial copy. */
  label: string
  children: React.ReactNode
}) {
  const { state, has } = usePermissions()
  const router = useRouter()
  const wsId = useWorkspace().activeWorkspace?.id
  const [roles, setRoles] = React.useState<Role[]>([])

  const allowed = has(permission)

  React.useEffect(() => {
    if (allowed || state.loading || !wsId) return
    getRoles(wsId).then(setRoles).catch(() => {})
  }, [allowed, state.loading, wsId])

  // While permissions load, render nothing rather than flashing a denial.
  if (state.loading) {
    return (
      <div className="content" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <span className="spinner" style={{ borderTopColor: 'var(--primary)' }} />
      </div>
    )
  }

  if (allowed) return <>{children}</>

  const granting = roles.filter(r => r.permissions.includes('*') || r.permissions.includes(permission))

  return (
    <div className="content" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 32 }}>
      <div className="card" style={{ padding: 34, maxWidth: 460, textAlign: 'center' }}>
        <div style={{
          width: 54, height: 54, borderRadius: 15, background: 'var(--surface-2)', color: 'var(--muted)',
          display: 'inline-flex', alignItems: 'center', justifyContent: 'center', marginBottom: 14,
        }}>
          <Icon name="lock" size={24} />
        </div>
        <div style={{ fontSize: 17, fontWeight: 600, letterSpacing: '-0.01em' }}>You don’t have access to {label}</div>
        <div style={{ fontSize: 13.5, color: 'var(--muted)', marginTop: 8, lineHeight: 1.6 }}>
          Your roles don’t include the <span className="mono" style={{ fontSize: 12.5 }}>{permission}</span> permission.
          {granting.length > 0 && (
            <> Ask an owner or admin for {granting.length === 1 ? 'the' : 'one of these'} role{granting.length === 1 ? '' : 's'}:</>
          )}
        </div>
        {granting.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, justifyContent: 'center', marginTop: 12 }}>
            {granting.map(r => (
              <span key={r.id} style={{
                display: 'inline-flex', alignItems: 'center', gap: 6, padding: '4px 10px', borderRadius: 999,
                border: '1px solid var(--border)', background: 'var(--surface-2)', fontSize: 12, fontWeight: 500,
              }}>
                <span style={{ width: 8, height: 8, borderRadius: 999, background: r.color }} />
                {r.name}
              </span>
            ))}
          </div>
        )}
        <div style={{ display: 'flex', gap: 8, justifyContent: 'center', marginTop: 20 }}>
          <button className="btn btn-sm" onClick={() => router.push(`/w/${wsId}/dashboard`)}>Back to dashboard</button>
          <button className="btn btn-primary btn-sm" onClick={() => router.push(`/w/${wsId}/settings?section=roles`)}>
            View roles
          </button>
        </div>
      </div>
    </div>
  )
}
