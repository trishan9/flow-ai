'use client'

// Admin → Documents. Every doc across the platform with workspace + author;
// docs can be removed (e.g. abuse cleanup).

import React from 'react'
import { Icon } from '@/components/flowai/primitives'
import { Dropdown, MenuItem, useModal, useToast } from '@/components/flowai/overlays'
import { ConfirmDialog } from '@/components/flowai/modals'
import { deleteAdminDocument, listAdminDocuments, type AdminDocument } from '@/lib/api/admin'
import {
  EmptyState, PageHeader, Pager, SearchBox, TableError, TableHead, TableSkeleton, fmtDate, fmtNum,
} from '@/components/admin/ui'

const TEMPLATE = 'minmax(220px,1.8fr) minmax(150px,1.1fr) minmax(150px,1.1fr) 110px 44px'
const PER_PAGE = 25

export function AdminDocumentsScreen() {
  const { push } = useToast()
  const { open } = useModal()

  const [items, setItems] = React.useState<AdminDocument[]>([])
  const [total, setTotal] = React.useState(0)
  const [page, setPage] = React.useState(1)
  const [q, setQ] = React.useState('')
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)

  const load = React.useCallback(async (query: string, p: number) => {
    setLoading(true); setError(null)
    try {
      const res = await listAdminDocuments({ q: query, page: p, per_page: PER_PAGE })
      setItems(res.items); setTotal(res.total)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load documents')
    } finally {
      setLoading(false)
    }
  }, [])

  React.useEffect(() => {
    const t = setTimeout(() => { setPage(1); load(q, 1) }, q ? 300 : 0)
    return () => clearTimeout(t)
  }, [q, load])

  const confirmDelete = (d: AdminDocument) => {
    open(<ConfirmDialog
      title="Delete document"
      message={`Delete “${d.title}” from ${d.workspace_name}? Sub-pages are deleted too. This cannot be undone.`}
      confirmText="Delete document" danger icon="trash"
      onConfirm={async () => {
        try {
          await deleteAdminDocument(d.id)
          push({ kind: 'danger', title: `“${d.title}” deleted` })
          load(q, page)
        } catch (e) {
          push({ kind: 'danger', title: e instanceof Error ? e.message : 'Delete failed' })
        }
      }}
    />)
  }

  return (
    <div className="content content-pad">
      <PageHeader title="Documents" sub={`${fmtNum(total)} document${total === 1 ? '' : 's'} across all workspaces`} />

      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
        <SearchBox value={q} onChange={setQ} placeholder="Search by title…" />
      </div>

      <div className="card tbl-card">
        <TableHead template={TEMPLATE} columns={['Document', 'Workspace', 'Author', 'Updated', '']} />
        {loading && <TableSkeleton template={TEMPLATE} />}
        {!loading && error && <TableError message={error} onRetry={() => load(q, page)} />}
        {!loading && !error && items.map((d, i) => (
          <div key={d.id} style={{ display: 'grid', gridTemplateColumns: TEMPLATE, gap: 8, alignItems: 'center', padding: '12px 20px', borderTop: i ? '1px solid var(--border)' : 0, fontSize: 13 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
              <span style={{ fontSize: 15, flexShrink: 0 }}>{d.icon || '📄'}</span>
              <span style={{ fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{d.title}</span>
            </div>
            <span style={{ color: 'var(--muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{d.workspace_name}</span>
            <span style={{ color: 'var(--muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{d.author_name ?? d.author_email ?? '-'}</span>
            <span style={{ color: 'var(--muted)' }}>{fmtDate(d.updated_at)}</span>
            <span>
              <Dropdown trigger={({ toggle }) => (
                <button className="btn btn-ghost btn-icon btn-sm" aria-label={`Actions for ${d.title}`} onClick={toggle}>
                  <Icon name="more_v" size={13} />
                </button>
              )}>
                <MenuItem icon="trash" label="Delete document" danger onClick={() => confirmDelete(d)} />
              </Dropdown>
            </span>
          </div>
        ))}
        {!loading && !error && items.length === 0 && (
          <EmptyState icon="doc" message={q ? 'No documents match this search' : 'No documents yet'} />
        )}
      </div>

      <Pager page={page} perPage={PER_PAGE} total={total} onPage={p => { setPage(p); load(q, p) }} />
    </div>
  )
}
