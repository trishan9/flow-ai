'use client'

// Admin → Workspaces → detail. Change plan, manage members and roles, review
// projects and payments, and delete the workspace.

import React from 'react'
import { useRouter } from 'next/navigation'
import { Avatar, Badge, Icon } from '@/components/flowai/primitives'
import { Dropdown, MenuItem, useModal, useToast } from '@/components/flowai/overlays'
import { ConfirmDialog } from '@/components/flowai/modals'
import { WorkspaceAvatar } from '@/components/flowai/workspace-icon'
import { Select } from '@/components/ui/Select'
import {
  deleteAdminWorkspace, getAdminWorkspace, removeAdminMember, updateAdminMember,
  updateAdminWorkspace, type AdminWorkspaceDetail,
} from '@/lib/api/admin'
import {
  EmptyState, StatTile, TableError, TableHead, fmtDate, fmtDateTime, fmtNum,
} from '@/components/admin/ui'
import { PLAN_BADGE } from './Workspaces'

const MEMBER_TEMPLATE = 'minmax(200px,1.6fr) 120px 1fr 44px'
const ROLE_BADGE: Record<string, string> = { owner: 'soft', admin: 'violet', member: 'success', viewer: 'info' }
const ROLES = ['admin', 'member', 'viewer']
const PAY_BADGE: Record<string, string> = { paid: 'success', pending: 'warning', failed: 'danger', canceled: 'soft' }

const memberLabel = (m: { name: string | null; email: string | null }) =>
  m.name || m.email?.split('@')[0] || 'Member'

export function AdminWorkspaceDetailScreen({ workspaceId }: { workspaceId: string }) {
  const router = useRouter()
  const { push } = useToast()
  const { open } = useModal()

  const [ws, setWs] = React.useState<AdminWorkspaceDetail | null>(null)
  const [error, setError] = React.useState<string | null>(null)

  const load = React.useCallback(async () => {
    setError(null)
    try { setWs(await getAdminWorkspace(workspaceId)) }
    catch (e) { setError(e instanceof Error ? e.message : 'Failed to load workspace') }
  }, [workspaceId])

  React.useEffect(() => { load() }, [load])

  const changePlan = async (plan: string) => {
    if (!ws || plan === ws.plan) return
    const prev = ws
    setWs({ ...ws, plan })
    try {
      await updateAdminWorkspace(ws.id, { plan })
      push({ kind: 'success', title: `Plan changed to ${plan}` })
    } catch (e) {
      setWs(prev)
      push({ kind: 'danger', title: e instanceof Error ? e.message : 'Could not change plan' })
    }
  }

  const setRole = async (userId: string, role: string) => {
    if (!ws) return
    const prev = ws
    setWs({ ...ws, members: ws.members.map(m => (m.user_id === userId ? { ...m, role } : m)) })
    try {
      await updateAdminMember(ws.id, userId, role)
      push({ kind: 'success', title: `Role updated to ${role}` })
    } catch (e) {
      setWs(prev)
      push({ kind: 'danger', title: e instanceof Error ? e.message : 'Could not change role' })
    }
  }

  const removeMember = (userId: string, name: string) => {
    if (!ws) return
    open(<ConfirmDialog
      title="Remove member"
      message={`Remove ${name} from “${ws.name}”? They lose access immediately.`}
      confirmText="Remove" danger icon="x"
      onConfirm={async () => {
        try {
          await removeAdminMember(ws.id, userId)
          setWs(w => (w ? { ...w, members: w.members.filter(m => m.user_id !== userId) } : w))
          push({ kind: 'danger', title: `${name} removed` })
        } catch (e) {
          push({ kind: 'danger', title: e instanceof Error ? e.message : 'Could not remove member' })
        }
      }}
    />)
  }

  const confirmDelete = () => {
    if (!ws) return
    open(<ConfirmDialog
      title="Delete workspace"
      message={`Permanently delete “${ws.name}” and all its content? This cannot be undone.`}
      confirmText="Delete workspace" danger icon="trash"
      onConfirm={async () => {
        try {
          await deleteAdminWorkspace(ws.id)
          push({ kind: 'danger', title: `“${ws.name}” deleted` })
          router.push('/admin/workspaces')
        } catch (e) {
          push({ kind: 'danger', title: e instanceof Error ? e.message : 'Delete failed' })
        }
      }}
    />)
  }

  if (error) {
    return (
      <div className="content content-pad">
        <div className="card"><TableError message={error} onRetry={load} /></div>
      </div>
    )
  }

  return (
    <div className="content content-pad">
      <button className="btn btn-ghost btn-sm" style={{ marginBottom: 12 }} onClick={() => router.push('/admin/workspaces')}>
        <Icon name="chevron_l" size={11} /> All workspaces
      </button>

      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, marginBottom: 20 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
          {ws
            ? <WorkspaceAvatar ws={ws} size={44} radius={11} />
            : <div className="skeleton" style={{ width: 44, height: 44, borderRadius: 11 }} />}
          <div style={{ minWidth: 0 }}>
            <h1 style={{ fontSize: 22, fontWeight: 600, margin: 0, letterSpacing: '-0.015em', display: 'flex', alignItems: 'center', gap: 8 }}>
              {ws ? ws.name : '…'}
              {ws && <Badge kind={PLAN_BADGE[ws.plan] ?? 'soft'}>{ws.plan}</Badge>}
            </h1>
            <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 3 }}>
              {ws ? <>/{ws.slug} · owned by {ws.owner_name ?? ws.owner_email} · created {fmtDate(ws.created_at)}</> : 'Loading…'}
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div style={{ width: 140 }}>
            <Select
              value={ws?.plan ?? 'free'} onChange={changePlan} ariaLabel="Change plan"
              options={[
                { value: 'free', label: 'Free plan' },
                { value: 'pro', label: 'Pro plan' },
                { value: 'business', label: 'Business plan' },
              ]}
            />
          </div>
          <button className="btn btn-danger btn-sm" onClick={confirmDelete}><Icon name="trash" size={12} /> Delete</button>
        </div>
      </div>

      {/* Stats */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12, marginBottom: 20 }}>
        <StatTile icon="users" color="#00B864" label="Members" value={ws ? ws.members.length : '-'} />
        <StatTile icon="folder" color="#2563EB" label="Projects" value={ws ? ws.projects.length : '-'} />
        <StatTile icon="sparkles" color="#7C3AED" label="AI credits · 30d" value={ws ? fmtNum(ws.credits_30d) : '-'}
          sub={ws ? `${fmtNum(ws.tokens_30d)} tokens` : undefined} />
        <StatTile icon="card" color="#D97706" label="Payments" value={ws ? ws.payments.length : '-'}
          sub={ws ? `${ws.payments.filter(p => p.status === 'paid').length} paid` : undefined} />
      </div>

      {/* Members */}
      <div className="card tbl-card" style={{ marginBottom: 20 }}>
        <TableHead template={MEMBER_TEMPLATE} columns={['Member', 'Role', 'Joined', '']} />
        {!ws && Array.from({ length: 3 }).map((_, i) => (
          <div key={i} style={{ padding: '12px 20px', borderTop: i ? '1px solid var(--border)' : undefined }}>
            <div className="skeleton" style={{ width: '45%', height: 13 }} />
          </div>
        ))}
        {ws?.members.map((m, i) => (
          <div key={m.user_id} style={{ display: 'grid', gridTemplateColumns: MEMBER_TEMPLATE, gap: 8, alignItems: 'center', padding: '12px 20px', borderTop: i ? '1px solid var(--border)' : 0, fontSize: 13 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
              <Avatar name={memberLabel(m)} url={m?.avatar_url} size="md" />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{memberLabel(m)}</div>
                <div style={{ fontSize: 11.5, color: 'var(--muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.email}</div>
              </div>
            </div>
            <span>
              {m.role === 'owner' ? <Badge kind="soft">Owner</Badge> : (
                <Dropdown trigger={({ toggle }) => (
                  <button className="btn btn-sm" style={{ height: 26 }} onClick={toggle}>
                    <Badge kind={ROLE_BADGE[m.role] || 'soft'}>{m.role}</Badge> <Icon name="chevron_d" size={10} />
                  </button>
                )}>
                  {ROLES.map(r => (
                    <MenuItem key={r} label={r[0].toUpperCase() + r.slice(1)} icon={m.role === r ? 'check' : ''} onClick={() => setRole(m.user_id, r)} />
                  ))}
                </Dropdown>
              )}
            </span>
            <span style={{ color: 'var(--muted)' }}>{fmtDate(m.joined_at)}</span>
            <span>
              {m.role !== 'owner' && (
                <Dropdown trigger={({ toggle }) => (
                  <button className="btn btn-ghost btn-icon btn-sm" aria-label={`Actions for ${memberLabel(m)}`} onClick={toggle}>
                    <Icon name="more_v" size={13} />
                  </button>
                )}>
                  <MenuItem icon="x" label="Remove from workspace" danger onClick={() => removeMember(m.user_id, memberLabel(m))} />
                </Dropdown>
              )}
            </span>
          </div>
        ))}
      </div>

      {/* Projects + payments */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 12 }}>
        <div className="card tbl-card">
          <div style={{ padding: '12px 20px', borderBottom: '1px solid var(--border)', fontSize: 13, fontWeight: 600 }}>Projects</div>
          {ws && ws.projects.length === 0 && <EmptyState icon="folder" message="No projects" />}
          {ws?.projects.map((p, i) => (
            <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 20px', borderTop: i ? '1px solid var(--border)' : 0, fontSize: 13 }}>
              <span style={{ width: 8, height: 8, borderRadius: 999, background: p.color, flexShrink: 0 }} />
              <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.name}</span>
              <span style={{ color: 'var(--muted)', fontSize: 12 }}>{p.task_count} task{p.task_count === 1 ? '' : 's'}</span>
            </div>
          ))}
        </div>
        <div className="card tbl-card">
          <div style={{ padding: '12px 20px', borderBottom: '1px solid var(--border)', fontSize: 13, fontWeight: 600 }}>Recent payments</div>
          {ws && ws.payments.length === 0 && <EmptyState icon="card" message="No payments" />}
          {ws?.payments.map((p, i) => (
            <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 20px', borderTop: i ? '1px solid var(--border)' : 0, fontSize: 13 }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 500 }}>
                  {p.currency === 'NPR' ? 'रु ' : '$'}{fmtNum(p.amount)} · {p.plan}
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>{p.provider} · {fmtDateTime(p.created_at)}</div>
              </div>
              <Badge kind={PAY_BADGE[p.status] ?? 'soft'}>{p.status}</Badge>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
