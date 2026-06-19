'use client'

// Admin → Automations. Every automation across the platform with run health;
// individual automations can be paused or resumed (e.g. runaway webhooks).

import React from 'react'
import { Badge } from '@/components/flowai/primitives'
import { useToast } from '@/components/flowai/overlays'
import { listAdminAutomations, toggleAdminAutomation, type AdminAutomation } from '@/lib/api/admin'
import {
  EmptyState, PageHeader, TableError, TableHead, TableSkeleton, fmtDateTime, fmtNum,
} from '@/components/admin/ui'

const TEMPLATE = 'minmax(200px,1.6fr) minmax(150px,1.1fr) 90px 110px 130px 100px'

export function AdminAutomationsScreen() {
  const { push } = useToast()

  const [items, setItems] = React.useState<AdminAutomation[]>([])
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)

  const load = React.useCallback(async () => {
    setLoading(true); setError(null)
    try { setItems(await listAdminAutomations()) }
    catch (e) { setError(e instanceof Error ? e.message : 'Failed to load automations') }
    finally { setLoading(false) }
  }, [])

  React.useEffect(() => { load() }, [load])

  const toggle = async (a: AdminAutomation) => {
    const next = !a.is_active
    const prev = items
    setItems(list => list.map(x => (x.id === a.id ? { ...x, is_active: next } : x)))
    try {
      const updated = await toggleAdminAutomation(a.id, next)
      setItems(list => list.map(x => (x.id === a.id ? updated : x)))
      push({ kind: next ? 'success' : 'warning', title: `“${a.name}” ${next ? 'resumed' : 'paused'}` })
    } catch (e) {
      setItems(prev)
      push({ kind: 'danger', title: e instanceof Error ? e.message : 'Update failed' })
    }
  }

  const active = items.filter(a => a.is_active).length

  return (
    <div className="content content-pad">
      <PageHeader
        title="Automations"
        sub={loading ? 'Loading…' : `${fmtNum(items.length)} automation${items.length === 1 ? '' : 's'} · ${active} active`}
      />

      <div className="card tbl-card">
        <TableHead template={TEMPLATE} columns={['Automation', 'Workspace', 'Status', 'Runs', 'Last run', '']} />
        {loading && <TableSkeleton template={TEMPLATE} />}
        {!loading && error && <TableError message={error} onRetry={load} />}
        {!loading && !error && items.map((a, i) => (
          <div key={a.id} style={{ display: 'grid', gridTemplateColumns: TEMPLATE, gap: 8, alignItems: 'center', padding: '12px 20px', borderTop: i ? '1px solid var(--border)' : 0, fontSize: 13 }}>
            <span style={{ fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.name}</span>
            <span style={{ color: 'var(--muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.workspace_name}</span>
            <span>{a.is_active ? <Badge kind="success">Active</Badge> : <Badge kind="soft">Paused</Badge>}</span>
            <span style={{ color: 'var(--muted)' }}>
              {fmtNum(a.runs_total)}{a.runs_failed > 0 && <span style={{ color: 'var(--danger)' }}> · {a.runs_failed} failed</span>}
            </span>
            <span style={{ color: 'var(--muted)' }}>{a.last_run_at ? fmtDateTime(a.last_run_at) : 'Never'}</span>
            <span>
              <button className="btn btn-sm" onClick={() => toggle(a)}>
                {a.is_active ? 'Pause' : 'Resume'}
              </button>
            </span>
          </div>
        ))}
        {!loading && !error && items.length === 0 && (
          <EmptyState icon="zap" message="No automations on the platform yet" />
        )}
      </div>
    </div>
  )
}
