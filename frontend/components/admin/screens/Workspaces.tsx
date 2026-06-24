'use client'

// Admin → Workspaces. Search and paginate every workspace; open one for full
// management (plan, members, projects, payments) or delete it outright.

import React from 'react'
import { useRouter } from 'next/navigation'
import { Badge, Icon } from '@/components/flowai/primitives'
import { Dropdown, MenuItem, useModal, useToast } from '@/components/flowai/overlays'
import { ConfirmDialog } from '@/components/flowai/modals'
import { WorkspaceAvatar } from '@/components/flowai/workspace-icon'
import {
  deleteAdminWorkspace, listAdminWorkspaces, type AdminWorkspace,
} from '@/lib/api/admin'
import {
  EmptyState, PageHeader, Pager, SearchBox, TableError, TableHead, TableSkeleton, fmtDate, fmtNum,
} from '@/components/admin/ui'

const TEMPLATE = 'minmax(200px,1.6fr) minmax(160px,1.2fr) 90px 90px 90px 110px 44px'
const PER_PAGE = 25

export const PLAN_BADGE: Record<string, string> = { free: 'soft', pro: 'success', business: 'violet' }

export function AdminWorkspacesScreen() {
  const router = useRouter()
  const { push } = useToast()
  const { open } = useModal()

  const [items, setItems] = React.useState<AdminWorkspace[]>([])
  const [total, setTotal] = React.useState(0)
  const [page, setPage] = React.useState(1)
  const [q, setQ] = React.useState('')
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)

  const load = React.useCallback(async (query: string, p: number) => {
    setLoading(true); setError(null)
    try {
      const res = await listAdminWorkspaces({ q: query, page: p, per_page: PER_PAGE })
      setItems(res.items); setTotal(res.total)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load workspaces')
    } finally {
      setLoading(false)
    }
  }, [])

  React.useEffect(() => {
    const t = setTimeout(() => { setPage(1); load(q, 1) }, q ? 300 : 0)
    return () => clearTimeout(t)
  }, [q, load])

  const goPage = (p: number) => { setPage(p); load(q, p) }

  const confirmDelete = (ws: AdminWorkspace) => {
    open(<ConfirmDialog
      title="Delete workspace"
      message={`Permanently delete “${ws.name}” with ${ws.member_count} member${ws.member_count === 1 ? '' : 's'}, ${ws.project_count} project${ws.project_count === 1 ? '' : 's'}, and all content? This cannot be undone.`}
      confirmText="Delete workspace" danger icon="trash"
      onConfirm={async () => {
        try {
          await deleteAdminWorkspace(ws.id)
          push({ kind: 'danger', title: `“${ws.name}” deleted` })
          load(q, page)
        } catch (e) {
          push({ kind: 'danger', title: e instanceof Error ? e.message : 'Delete failed' })
        }
      }}
    />)
  }

  return (
    <div className="content content-pad">
      <PageHeader title="Workspaces" sub={`${fmtNum(total)} workspace${total === 1 ? '' : 's'} on the platform`} />

      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
        <SearchBox value={q} onChange={setQ} placeholder="Search by name or slug…" />
      </div>

      <div className="card tbl-card">
        <TableHead template={TEMPLATE} columns={['Workspace', 'Owner', 'Plan', 'Members', 'Projects', 'Created', '']} />
        {loading && <TableSkeleton template={TEMPLATE} />}
        {!loading && error && <TableError message={error} onRetry={() => load(q, page)} />}
        {!loading && !error && items.map((ws, i) => (
          <div
            key={ws.id}
            role="link" tabIndex={0}
            onClick={() => router.push(`/admin/workspaces/${ws.id}`)}
            onKeyDown={e => { if (e.key === 'Enter') router.push(`/admin/workspaces/${ws.id}`) }}
            style={{ display: 'grid', gridTemplateColumns: TEMPLATE, gap: 8, alignItems: 'center', padding: '12px 20px', borderTop: i ? '1px solid var(--border)' : 0, fontSize: 13, cursor: 'pointer' }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
              <WorkspaceAvatar ws={ws} size={30} radius={8} />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{ws.name}</div>
                <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>/{ws.slug}</div>
              </div>
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{ws.owner_name ?? '-'}</div>
              <div style={{ fontSize: 11.5, color: 'var(--muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{ws.owner_email}</div>
            </div>
            <span><Badge kind={PLAN_BADGE[ws.plan] ?? 'soft'}>{ws.plan}</Badge></span>
            <span style={{ color: 'var(--muted)' }}>{ws.member_count}</span>
            <span style={{ color: 'var(--muted)' }}>{ws.project_count}</span>
            <span style={{ color: 'var(--muted)' }}>{fmtDate(ws.created_at)}</span>
            <span onClick={e => e.stopPropagation()}>
              <Dropdown trigger={({ toggle }) => (
                <button className="btn btn-ghost btn-icon btn-sm" aria-label={`Actions for ${ws.name}`} onClick={toggle}>
                  <Icon name="more_v" size={13} />
                </button>
              )}>
                <MenuItem icon="panel" label="Manage workspace" onClick={() => router.push(`/admin/workspaces/${ws.id}`)} />
                <MenuItem icon="trash" label="Delete workspace" danger onClick={() => confirmDelete(ws)} />
              </Dropdown>
            </span>
          </div>
        ))}
        {!loading && !error && items.length === 0 && (
          <EmptyState icon="layers" message={q ? 'No workspaces match this search' : 'No workspaces yet'} />
        )}
      </div>

      <Pager page={page} perPage={PER_PAGE} total={total} onPage={goPage} />
    </div>
  )
}
