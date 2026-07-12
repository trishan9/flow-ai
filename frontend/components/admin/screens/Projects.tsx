'use client'

// Admin → Projects. Every project across the platform, with owner workspace
// and task volume; projects can be deleted (tasks cascade).

import React from 'react'
import { Icon } from '@/components/flowai/primitives'
import { Dropdown, MenuItem, useModal, useToast } from '@/components/flowai/overlays'
import { ConfirmDialog } from '@/components/flowai/modals'
import { deleteAdminProject, listAdminProjects, type AdminProject } from '@/lib/api/admin'
import {
  EmptyState, PageHeader, Pager, SearchBox, TableError, TableHead, TableSkeleton, fmtDate, fmtNum,
} from '@/components/admin/ui'

const TEMPLATE = 'minmax(200px,1.6fr) minmax(160px,1.2fr) 90px 110px 44px'
const PER_PAGE = 25

export function AdminProjectsScreen() {
  const { push } = useToast()
  const { open } = useModal()

  const [items, setItems] = React.useState<AdminProject[]>([])
  const [total, setTotal] = React.useState(0)
  const [page, setPage] = React.useState(1)
  const [q, setQ] = React.useState('')
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)

  const load = React.useCallback(async (query: string, p: number) => {
    setLoading(true); setError(null)
    try {
      const res = await listAdminProjects({ q: query, page: p, per_page: PER_PAGE })
      setItems(res.items); setTotal(res.total)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load projects')
    } finally {
      setLoading(false)
    }
  }, [])

  React.useEffect(() => {
    const t = setTimeout(() => { setPage(1); load(q, 1) }, q ? 300 : 0)
    return () => clearTimeout(t)
  }, [q, load])

  const confirmDelete = (p: AdminProject) => {
    open(<ConfirmDialog
      title="Delete project"
      message={`Delete “${p.name}” from ${p.workspace_name}? Its ${p.task_count} task${p.task_count === 1 ? '' : 's'} will be deleted too.`}
      confirmText="Delete project" danger icon="trash"
      onConfirm={async () => {
        try {
          await deleteAdminProject(p.id)
          push({ kind: 'danger', title: `“${p.name}” deleted` })
          load(q, page)
        } catch (e) {
          push({ kind: 'danger', title: e instanceof Error ? e.message : 'Delete failed' })
        }
      }}
    />)
  }

  return (
    <div className="content content-pad">
      <PageHeader title="Projects" sub={`${fmtNum(total)} project${total === 1 ? '' : 's'} across all workspaces`} />

      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
        <SearchBox value={q} onChange={setQ} placeholder="Search projects…" />
      </div>

      <div className="card tbl-card">
        <TableHead template={TEMPLATE} columns={['Project', 'Workspace', 'Tasks', 'Created', '']} />
        {loading && <TableSkeleton template={TEMPLATE} />}
        {!loading && error && <TableError message={error} onRetry={() => load(q, page)} />}
        {!loading && !error && items.map((p, i) => (
          <div key={p.id} style={{ display: 'grid', gridTemplateColumns: TEMPLATE, gap: 8, alignItems: 'center', padding: '12px 20px', borderTop: i ? '1px solid var(--border)' : 0, fontSize: 13 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
              <span style={{ width: 8, height: 8, borderRadius: 999, background: p.color, flexShrink: 0 }} />
              <span style={{ fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.name}</span>
            </div>
            <span style={{ color: 'var(--muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.workspace_name}</span>
            <span style={{ color: 'var(--muted)' }}>{p.task_count}</span>
            <span style={{ color: 'var(--muted)' }}>{fmtDate(p.created_at)}</span>
            <span>
              <Dropdown trigger={({ toggle }) => (
                <button className="btn btn-ghost btn-icon btn-sm" aria-label={`Actions for ${p.name}`} onClick={toggle}>
                  <Icon name="more_v" size={13} />
                </button>
              )}>
                <MenuItem icon="trash" label="Delete project" danger onClick={() => confirmDelete(p)} />
              </Dropdown>
            </span>
          </div>
        ))}
        {!loading && !error && items.length === 0 && (
          <EmptyState icon="folder" message={q ? 'No projects match this search' : 'No projects yet'} />
        )}
      </div>

      <Pager page={page} perPage={PER_PAGE} total={total} onPage={p => { setPage(p); load(q, p) }} />
    </div>
  )
}
