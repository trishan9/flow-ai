'use client'

// Admin → Audit log. Two ledgers: actions taken by platform admins themselves
// (suspensions, plan changes, settings edits) and the cross-workspace activity
// feed (what users did inside their workspaces).

import React from 'react'
import { Avatar, Badge } from '@/components/flowai/primitives'
import {
  getAdminAudit, getAdminPlatformAudit, type AdminAction, type AdminAuditEntry,
} from '@/lib/api/admin'
import {
  EmptyState, PageHeader, Pager, SearchBox, TableError, TableHead, TableSkeleton, fmtDateTime, fmtNum,
} from '@/components/admin/ui'

const WS_TEMPLATE = 'minmax(260px,2fr) minmax(140px,1fr) 120px 130px'
const PL_TEMPLATE = 'minmax(260px,2fr) minmax(150px,1fr) 150px 130px'
const PER_PAGE = 50

const ACTION_BADGE = (action: string) =>
  action.includes('delete') || action.includes('removed') || action.includes('suspend') ? 'danger'
    : action.includes('settings') || action.includes('toggl') ? 'warning'
    : 'soft'

type Tab = 'platform' | 'workspaces'

export function AdminAuditScreen() {
  const [tab, setTab] = React.useState<Tab>('platform')
  const [platformItems, setPlatformItems] = React.useState<AdminAction[]>([])
  const [wsItems, setWsItems] = React.useState<AdminAuditEntry[]>([])
  const [total, setTotal] = React.useState(0)
  const [page, setPage] = React.useState(1)
  const [q, setQ] = React.useState('')
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)

  const load = React.useCallback(async (which: Tab, query: string, p: number) => {
    setLoading(true); setError(null)
    try {
      if (which === 'platform') {
        const res = await getAdminPlatformAudit({ q: query, page: p, per_page: PER_PAGE })
        setPlatformItems(res.items); setTotal(res.total)
      } else {
        const res = await getAdminAudit({ q: query, page: p, per_page: PER_PAGE })
        setWsItems(res.items); setTotal(res.total)
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load audit log')
    } finally {
      setLoading(false)
    }
  }, [])

  React.useEffect(() => {
    const t = setTimeout(() => { setPage(1); load(tab, q, 1) }, q ? 300 : 0)
    return () => clearTimeout(t)
  }, [tab, q, load])

  const switchTab = (t: Tab) => { if (t !== tab) { setTab(t); setQ(''); setPage(1) } }

  return (
    <div className="content content-pad">
      <PageHeader title="Audit log" sub={`${fmtNum(total)} recorded event${total === 1 ? '' : 's'}`} />

      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
        <div style={{ display: 'inline-flex', background: 'var(--surface-2)', borderRadius: 9, padding: 3, gap: 2 }}>
          {([['platform', 'Admin actions'], ['workspaces', 'Workspace activity']] as [Tab, string][]).map(([key, label]) => (
            <button
              key={key}
              onClick={() => switchTab(key)}
              style={{
                padding: '5px 12px', borderRadius: 7, border: 'none', cursor: 'pointer', fontSize: 12.5,
                fontWeight: tab === key ? 600 : 400,
                background: tab === key ? 'var(--surface)' : 'transparent',
                boxShadow: tab === key ? '0 1px 3px rgba(11,20,16,0.1)' : 'none',
                color: tab === key ? 'var(--fg)' : 'var(--muted)',
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <span style={{ flex: 1 }} />
        <SearchBox value={q} onChange={setQ} placeholder="Search events…" width={280} />
      </div>

      <div className="card tbl-card">
        {tab === 'platform' ? (
          <>
            <TableHead template={PL_TEMPLATE} columns={['Action', 'Admin', 'Type', 'When']} />
            {loading && <TableSkeleton template={PL_TEMPLATE} rows={8} />}
            {!loading && error && <TableError message={error} onRetry={() => load(tab, q, page)} />}
            {!loading && !error && platformItems.map((a, i) => (
              <div key={a.id} style={{ display: 'grid', gridTemplateColumns: PL_TEMPLATE, gap: 8, alignItems: 'center', padding: '10px 20px', borderTop: i ? '1px solid var(--border)' : 0, fontSize: 13 }}>
                <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.summary}</span>
                <span style={{ color: 'var(--muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.actor_email ?? 'system'}</span>
                <span><Badge kind={ACTION_BADGE(a.action)}>{a.action}</Badge></span>
                <span style={{ color: 'var(--muted)', fontSize: 12 }}>{fmtDateTime(a.created_at)}</span>
              </div>
            ))}
            {!loading && !error && platformItems.length === 0 && (
              <EmptyState icon="shield" message={q ? 'No admin actions match this search' : 'No admin actions recorded yet'} />
            )}
          </>
        ) : (
          <>
            <TableHead template={WS_TEMPLATE} columns={['Event', 'Workspace', 'Type', 'When']} />
            {loading && <TableSkeleton template={WS_TEMPLATE} rows={8} />}
            {!loading && error && <TableError message={error} onRetry={() => load(tab, q, page)} />}
            {!loading && !error && wsItems.map((a, i) => (
              <div key={a.id} style={{ display: 'grid', gridTemplateColumns: WS_TEMPLATE, gap: 8, alignItems: 'center', padding: '10px 20px', borderTop: i ? '1px solid var(--border)' : 0, fontSize: 13 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                  <Avatar name={a.actor_name ?? 'System'} size="sm" />
                  <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.summary}</span>
                </div>
                <span style={{ color: 'var(--muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.workspace_name ?? '-'}</span>
                <span><Badge kind="soft">{a.verb.replaceAll('_', ' ')}</Badge></span>
                <span style={{ color: 'var(--muted)', fontSize: 12 }}>{fmtDateTime(a.created_at)}</span>
              </div>
            ))}
            {!loading && !error && wsItems.length === 0 && (
              <EmptyState icon="history" message={q ? 'No events match this search' : 'No audit events yet'} />
            )}
          </>
        )}
      </div>

      <Pager page={page} perPage={PER_PAGE} total={total} onPage={p => { setPage(p); load(tab, q, p) }} />
    </div>
  )
}
