'use client'

// Admin → Users. Search, paginate, suspend/reactivate, verify, grant or revoke
// superadmin, and delete any account on the platform.

import React from 'react'
import { Avatar, Badge, Icon } from '@/components/flowai/primitives'
import { Dropdown, MenuItem, useModal, useToast } from '@/components/flowai/overlays'
import { ConfirmDialog } from '@/components/flowai/modals'
import {
  deleteAdminUser, listAdminUsers, updateAdminUser, type AdminUser,
} from '@/lib/api/admin'
import {
  EmptyState, PageHeader, Pager, SearchBox, TableError, TableHead, TableSkeleton, fmtDate, fmtNum,
} from '@/components/admin/ui'

const TEMPLATE = 'minmax(220px,1.8fr) 150px 110px 90px 110px 44px'
const PER_PAGE = 25

const label = (u: AdminUser) => u.name || u.email.split('@')[0]

export function AdminUsersScreen() {
  const { push } = useToast()
  const { open } = useModal()

  const [items, setItems] = React.useState<AdminUser[]>([])
  const [total, setTotal] = React.useState(0)
  const [page, setPage] = React.useState(1)
  const [q, setQ] = React.useState('')
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)

  const load = React.useCallback(async (query: string, p: number) => {
    setLoading(true); setError(null)
    try {
      const res = await listAdminUsers({ q: query, page: p, per_page: PER_PAGE })
      setItems(res.items); setTotal(res.total)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load users')
    } finally {
      setLoading(false)
    }
  }, [])

  // Debounced search; resets to page 1.
  React.useEffect(() => {
    const t = setTimeout(() => { setPage(1); load(q, 1) }, q ? 300 : 0)
    return () => clearTimeout(t)
  }, [q, load])

  const goPage = (p: number) => { setPage(p); load(q, p) }

  const patch = async (u: AdminUser, body: Parameters<typeof updateAdminUser>[1], done: string) => {
    const prev = items
    setItems(list => list.map(x => (x.id === u.id ? { ...x, ...body } : x)))
    try {
      const updated = await updateAdminUser(u.id, body)
      setItems(list => list.map(x => (x.id === u.id ? updated : x)))
      push({ kind: 'success', title: done })
    } catch (e) {
      setItems(prev)
      push({ kind: 'danger', title: e instanceof Error ? e.message : 'Update failed' })
    }
  }

  const confirmDelete = (u: AdminUser) => {
    open(<ConfirmDialog
      title="Delete user"
      message={`Permanently delete ${label(u)} (${u.email})? Workspaces they own - and everything inside them - are deleted too. This cannot be undone.`}
      confirmText="Delete user" danger icon="trash"
      onConfirm={async () => {
        try {
          await deleteAdminUser(u.id)
          push({ kind: 'danger', title: `${label(u)} deleted` })
          load(q, page)
        } catch (e) {
          push({ kind: 'danger', title: e instanceof Error ? e.message : 'Delete failed' })
        }
      }}
    />)
  }

  return (
    <div className="content content-pad">
      <PageHeader title="Users" sub={`${fmtNum(total)} account${total === 1 ? '' : 's'} on the platform`} />

      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
        <SearchBox value={q} onChange={setQ} placeholder="Search by name or email…" />
      </div>

      <div className="card tbl-card">
        <TableHead template={TEMPLATE} columns={['User', 'Status', 'Workspaces', 'Role', 'Joined', '']} />
        {loading && <TableSkeleton template={TEMPLATE} />}
        {!loading && error && <TableError message={error} onRetry={() => load(q, page)} />}
        {!loading && !error && items.map((u, i) => (
          <div key={u.id} style={{ display: 'grid', gridTemplateColumns: TEMPLATE, gap: 8, alignItems: 'center', padding: '12px 20px', borderTop: i ? '1px solid var(--border)' : 0, fontSize: 13, opacity: u.is_active ? 1 : 0.6 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
              <Avatar name={label(u)} size="md" />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{label(u)}</div>
                <div style={{ fontSize: 11.5, color: 'var(--muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{u.email}</div>
              </div>
            </div>
            <span style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
              {!u.is_active && <Badge kind="danger">Suspended</Badge>}
              {u.is_active && (u.is_verified ? <Badge kind="success">Verified</Badge> : <Badge kind="soft">Unverified</Badge>)}
            </span>
            <span style={{ color: 'var(--muted)' }}>{u.workspace_count}</span>
            <span>{u.is_superadmin ? <Badge kind="violet">Admin</Badge> : <span style={{ color: 'var(--muted)', fontSize: 12.5 }}>User</span>}</span>
            <span style={{ color: 'var(--muted)' }}>{fmtDate(u.created_at)}</span>
            <span>
              <Dropdown trigger={({ toggle }) => (
                <button className="btn btn-ghost btn-icon btn-sm" aria-label={`Actions for ${label(u)}`} onClick={toggle}>
                  <Icon name="more_v" size={13} />
                </button>
              )}>
                {u.is_active
                  ? <MenuItem icon="slash" label="Suspend account" danger onClick={() => patch(u, { is_active: false }, `${label(u)} suspended`)} />
                  : <MenuItem icon="check" label="Reactivate account" onClick={() => patch(u, { is_active: true }, `${label(u)} reactivated`)} />}
                {!u.is_verified && (
                  <MenuItem icon="mail" label="Mark email verified" onClick={() => patch(u, { is_verified: true }, 'Email marked verified')} />
                )}
                {u.is_superadmin
                  ? <MenuItem icon="shield" label="Revoke superadmin" onClick={() => patch(u, { is_superadmin: false }, 'Superadmin revoked')} />
                  : <MenuItem icon="shield" label="Grant superadmin" onClick={() => patch(u, { is_superadmin: true }, 'Superadmin granted')} />}
                <MenuItem icon="trash" label="Delete user" danger onClick={() => confirmDelete(u)} />
              </Dropdown>
            </span>
          </div>
        ))}
        {!loading && !error && items.length === 0 && (
          <EmptyState icon="users" message={q ? 'No users match this search' : 'No users yet'} />
        )}
      </div>

      <Pager page={page} perPage={PER_PAGE} total={total} onPage={goPage} />
    </div>
  )
}
