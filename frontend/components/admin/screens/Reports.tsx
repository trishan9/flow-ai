'use client'

// Admin → Reports. CSV exports of the platform's core datasets. Row-count
// context comes live from /admin/stats; every export is recorded in the
// platform audit trail by the backend.

import React from 'react'
import { Icon } from '@/components/flowai/primitives'
import { useToast } from '@/components/flowai/overlays'
import { Select } from '@/components/ui/Select'
import { downloadAdminReport, getAdminStats, type AdminStats } from '@/lib/api/admin'
import { PageHeader, fmtNum } from '@/components/admin/ui'

type Kind = 'users' | 'workspaces' | 'payments' | 'usage' | 'audit'

interface ReportDef {
  kind: Kind
  icon: string
  color: string
  title: string
  description: string
  count: (s: AdminStats) => string
  hasRange?: boolean
}

const REPORTS: ReportDef[] = [
  {
    kind: 'users', icon: 'users', color: '#00B864', title: 'Users',
    description: 'Every account with status, verification, superadmin flag, and workspace count.',
    count: s => `${fmtNum(s.users_total)} accounts`,
  },
  {
    kind: 'workspaces', icon: 'layers', color: '#7C3AED', title: 'Workspaces',
    description: 'All workspaces with plan, owner, member and project counts.',
    count: s => `${fmtNum(s.workspaces_total)} workspaces`,
  },
  {
    kind: 'payments', icon: 'card', color: '#D97706', title: 'Payments',
    description: 'The full payment ledger across providers, currencies, and statuses.',
    count: s => `${fmtNum(s.payments_paid)} paid invoices`,
  },
  {
    kind: 'usage', icon: 'sparkles', color: '#DB2777', title: 'AI usage',
    description: 'Credits, requests, and tokens per workspace × feature × day.',
    count: s => `${fmtNum(s.ai_requests_30d)} requests in 30 days`,
    hasRange: true,
  },
  {
    kind: 'audit', icon: 'shield', color: '#2563EB', title: 'Admin audit',
    description: 'Every action taken through this admin panel, with actor and target.',
    count: () => 'platform trail',
    hasRange: true,
  },
]

export function AdminReportsScreen() {
  const { push } = useToast()
  const [stats, setStats] = React.useState<AdminStats | null>(null)
  const [days, setDays] = React.useState<Record<string, number>>({ usage: 30, audit: 90 })
  const [busy, setBusy] = React.useState<Kind | null>(null)

  React.useEffect(() => {
    getAdminStats().then(setStats).catch(() => setStats(null))
  }, [])

  const download = async (r: ReportDef) => {
    setBusy(r.kind)
    try {
      const filename = await downloadAdminReport(
        r.kind, r.hasRange ? { days: days[r.kind] } : {},
      )
      push({ kind: 'success', title: 'Report downloaded', msg: filename })
    } catch (e) {
      push({ kind: 'danger', title: e instanceof Error ? e.message : 'Export failed' })
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="content content-pad">
      <PageHeader
        title="Reports"
        sub="CSV exports of the platform's core datasets. Every export is logged in the admin audit trail."
      />

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 12 }}>
        {REPORTS.map(r => (
          <div key={r.kind} className="card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ width: 34, height: 34, borderRadius: 9, display: 'flex', alignItems: 'center', justifyContent: 'center', background: `color-mix(in oklch,${r.color} 12%,var(--surface-2))`, color: r.color, flexShrink: 0 }}>
                <Icon name={r.icon} size={15} />
              </div>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 13.5, fontWeight: 600 }}>{r.title}</div>
                <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>
                  {stats ? r.count(stats) : <span className="skeleton" style={{ display: 'inline-block', width: 80, height: 10 }} />}
                </div>
              </div>
            </div>
            <div style={{ fontSize: 12.5, color: 'var(--muted)', flex: 1 }}>{r.description}</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              {r.hasRange && (
                <div style={{ width: 130 }}>
                  <Select
                    value={String(days[r.kind])}
                    onChange={v => setDays(d => ({ ...d, [r.kind]: Number(v) }))}
                    ariaLabel={`${r.title} report range`}
                    options={[
                      { value: '7', label: 'Last 7 days' },
                      { value: '30', label: 'Last 30 days' },
                      { value: '90', label: 'Last 90 days' },
                      { value: '365', label: 'Last year' },
                    ]}
                  />
                </div>
              )}
              <span style={{ flex: 1 }} />
              <button className="btn btn-sm" disabled={busy !== null} onClick={() => download(r)}>
                <Icon name="download" size={12} /> {busy === r.kind ? 'Exporting…' : 'Download CSV'}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
