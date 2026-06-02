'use client'

// Members - wired to the backend. Loads workspace members, lets owners/admins
// change roles and remove members. Workspace-scoped.

import React from 'react'
import { Icon, Avatar } from '@/components/flowai/primitives'
import { Dropdown, MenuItem, useToast, useModal } from '@/components/flowai/overlays'
import { ConfirmDialog, InviteModal } from '@/components/flowai/modals'
import { useWorkspace } from '@/contexts/workspace-context'
import { Select } from '@/components/ui/Select'
import { listMembers, memberLabel, removeMember, updateMemberRole, type Member } from '@/lib/api/members'
import { getBillingOverview, type BillingOverview } from '@/lib/api/billing'
import { getRoles, getRoleAssignments, assignRole, unassignRole, type Role } from '@/lib/api/roles'
import { usePermissions } from '@/contexts/permissions'

// Color + icon per base role, used for the role pill and its dropdown menu.
const ROLE_META: Record<string, { color: string; icon: string }> = {
  owner: { color: 'var(--fg)', icon: 'shield' },
  admin: { color: '#7C3AED', icon: 'shield' },
  member: { color: '#00B864', icon: 'user' },
  viewer: { color: '#2563EB', icon: 'eye' },
}
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
const ROLES = ['admin', 'member', 'viewer']

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const fmt = (iso: string) => { const d = new Date(iso); return `${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}` }

const StatTile = ({ icon, color, label, value, sub, progress }: {
  icon: string; color: string; label: string; value: React.ReactNode; sub: string; progress?: number
}) => (
  <div className="card" style={{ padding: 16 }}>
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
      <div style={{ width: 30, height: 30, borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center', background: `color-mix(in oklch,${color} 12%,var(--surface-2))`, color }}>
        <Icon name={icon} size={13} />
      </div>
      <span style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 500 }}>{label}</span>
    </div>
    <div style={{ fontFamily: 'var(--font-mono)', fontSize: 26, fontWeight: 600, letterSpacing: '-0.02em' }}>{value}</div>
    <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 4 }}>{sub}</div>
    {progress != null && (
      <div style={{ height: 4, borderRadius: 999, background: 'var(--surface-2)', marginTop: 8, overflow: 'hidden' }}>
        <div style={{ height: '100%', borderRadius: 999, background: color, width: `${Math.min(progress, 100)}%`, transition: 'width 600ms ease' }} />
      </div>
    )}
  </div>
)

const ROLE_DOCS = [
  { name: 'Owner', color: 'var(--fg)', desc: 'Full control - can delete the workspace.', perks: ['Manage billing', 'Manage members', 'All admin features'] },
  { name: 'Admin', color: '#7C3AED', desc: 'Manage workspace settings & people.', perks: ['Invite & remove members', 'Manage integrations', 'Change roles'] },
  { name: 'Member', color: '#00B864', desc: 'Use everything - chat, tasks, docs, code.', perks: ['Create projects', 'Invite collaborators', 'Use all AI features'] },
  { name: 'Viewer', color: '#2563EB', desc: 'Read-only access to shared content.', perks: ['View docs & tasks', 'Comment on items', 'No edit access'] },
]

export function MembersScreen() {
  const { activeWorkspace } = useWorkspace()
  const wsId = activeWorkspace?.id
  const { push } = useToast()
  const { open } = useModal()

  const [members, setMembers] = React.useState<Member[]>([])
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)
  const [q, setQ] = React.useState('')
  const [roleFilter, setRoleFilter] = React.useState('all')
  const [billing, setBilling] = React.useState<BillingOverview | null>(null)
  // Custom workspace roles (Discord-style) + per-user assignments.
  const [roles, setRoles] = React.useState<Role[]>([])
  const [assignments, setAssignments] = React.useState<Record<string, string[]>>({})
  const { has } = usePermissions()
  const canManageRoles = has('manage_roles')

  const load = React.useCallback(async () => {
    if (!wsId) return
    setLoading(true); setError(null)
    getBillingOverview(wsId).then(setBilling).catch(() => setBilling(null))
    getRoles(wsId).then(setRoles).catch(() => setRoles([]))
    getRoleAssignments(wsId).then(setAssignments).catch(() => setAssignments({}))
    try { setMembers(await listMembers(wsId)) }
    catch (e) { setError(e instanceof Error ? e.message : 'Failed to load members') }
    finally { setLoading(false) }
  }, [wsId])

  React.useEffect(() => { load() }, [load])

  // Quick-create deep link (?invite=1) → open the invite modal once.
  React.useEffect(() => {
    if (!wsId) return
    const params = new URLSearchParams(window.location.search)
    if (params.get('invite') !== '1') return
    params.delete('invite')
    window.history.replaceState(null, '', window.location.pathname + (params.size ? `?${params}` : ''))
    open(<InviteModal />)
  }, [wsId, open])

  const setRole = async (userId: string, role: string) => {
    if (!wsId) return
    const prev = members
    setMembers(ms => ms.map(m => m.user_id === userId ? { ...m, role } : m))
    try { await updateMemberRole(wsId, userId, role); push({ kind: 'success', title: `Role updated to ${role}` }) }
    catch { setMembers(prev); push({ kind: 'danger', title: 'Could not change role' }) }
  }

  // Assign/unassign a custom workspace role (separate from the base owner/admin/member role).
  const toggleRole = async (userId: string, role: Role) => {
    if (!wsId) return
    const assigned = (assignments[userId] ?? []).includes(role.id)
    setAssignments(a => ({
      ...a,
      [userId]: assigned ? (a[userId] ?? []).filter(id => id !== role.id) : [...(a[userId] ?? []), role.id],
    }))
    try {
      if (assigned) await unassignRole(wsId, userId, role.id)
      else await assignRole(wsId, userId, role.id)
      push({ kind: 'success', title: assigned ? `Removed ${role.name}` : `Assigned ${role.name}` })
    } catch {
      setAssignments(a => ({
        ...a,
        [userId]: assigned ? [...(a[userId] ?? []), role.id] : (a[userId] ?? []).filter(id => id !== role.id),
      }))
      push({ kind: 'danger', title: 'Could not update role' })
    }
  }

  const remove = (m: Member) => {
    if (!wsId) return
    open(<ConfirmDialog title="Remove member" message={`Remove ${memberLabel(m)} from the workspace? They lose access immediately.`} confirmText="Remove" danger icon="x"
      onConfirm={async () => {
        const prev = members
        setMembers(ms => ms.filter(x => x.user_id !== m.user_id))
        try { await removeMember(wsId, m.user_id); push({ kind: 'danger', title: `${memberLabel(m).split(' ')[0]} removed` }) }
        catch { setMembers(prev); push({ kind: 'danger', title: 'Could not remove member' }) }
      }} />)
  }

  const filtered = members.filter(m => {
    if (roleFilter !== 'all' && m.role !== roleFilter) return false
    if (q && !`${memberLabel(m)} ${m.email ?? ''}`.toLowerCase().includes(q.toLowerCase())) return false
    return true
  })
  const admins = members.filter(m => m.role === 'admin' || m.role === 'owner').length

  return (
    <div className="content content-pad">
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 20 }}>
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 600, margin: 0, letterSpacing: '-0.015em' }}>Members</h1>
          <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 3 }}>{members.length} member{members.length === 1 ? '' : 's'} · {admins} admin{admins === 1 ? '' : 's'}</div>
        </div>
        <button className="btn btn-primary btn-sm" disabled={!wsId} onClick={() => open(<InviteModal />)}><Icon name="users" size={12} /> Invite members</button>
      </div>

      {/* Stat tiles - all real data */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12, marginBottom: 20 }}>
        <StatTile icon="users" color="#00B864" label="Total members" value={loading ? '-' : members.length} sub={`${admins} admin${admins === 1 ? '' : 's'} incl. owner`} />
        <StatTile icon="shield" color="#7C3AED" label="Admins" value={loading ? '-' : admins} sub="1 owner" />
        <StatTile icon="user" color="#D97706" label="Regular members" value={loading ? '-' : members.filter(m => m.role === 'member').length} sub={`${members.filter(m => m.role === 'viewer').length} viewer${members.filter(m => m.role === 'viewer').length === 1 ? '' : 's'}`} />
        <StatTile icon="card" color="#2563EB" label="Seats used"
          value={billing ? `${billing.seats_used} / ${billing.seats}` : '-'}
          sub={billing ? `${billing.plan_name} plan · ${Math.max(0, billing.seats - billing.seats_used)} seat${billing.seats - billing.seats_used === 1 ? '' : 's'} left` : 'Loading plan…'}
          progress={billing ? (billing.seats_used / Math.max(1, billing.seats)) * 100 : undefined} />
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
        <div className="input" style={{ width: 260, height: 32 }}>
          <Icon name="search" size={12} style={{ color: 'var(--muted)', marginRight: 6 }} />
          <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search members…" style={{ fontSize: 12.5 }} />
        </div>
        <span style={{ flex: 1 }} />
        <div style={{ width: 150 }}>
          <Select value={roleFilter} onChange={setRoleFilter} ariaLabel="Filter by role"
            options={[
              { value: 'all', label: 'All roles' }, { value: 'owner', label: 'Owner' },
              { value: 'admin', label: 'Admin' }, { value: 'member', label: 'Member' }, { value: 'viewer', label: 'Viewer' },
            ]} />
        </div>
      </div>

      <div className="card" style={{ overflow: 'hidden' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(220px,1.8fr) 120px 1fr 44px', padding: '10px 20px', background: 'var(--surface-2)', borderBottom: '1px solid var(--border)', fontSize: 11, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
          <span>Member</span><span>Role</span><span>Joined</span><span />
        </div>
        {loading && [0, 1, 2, 3].map(i => (
          <div key={i} style={{ display: 'grid', gridTemplateColumns: 'minmax(220px,1.8fr) 120px 1fr 44px', alignItems: 'center', padding: '12px 20px', borderTop: i ? '1px solid var(--border)' : undefined }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div className="skeleton" style={{ width: 32, height: 32, borderRadius: 999 }} />
              <div>
                <div className="skeleton" style={{ width: 120 + i * 14, height: 13, marginBottom: 5 }} />
                <div className="skeleton" style={{ width: 150, height: 10 }} />
              </div>
            </div>
            <div className="skeleton" style={{ width: 64, height: 20, borderRadius: 999 }} />
            <div className="skeleton" style={{ width: 90, height: 11 }} />
            <span />
          </div>
        ))}
        {!loading && error && <div style={{ padding: 24, color: 'var(--danger)', fontSize: 13 }}>{error} <button className="btn btn-sm" style={{ marginLeft: 8 }} onClick={load}>Retry</button></div>}
        {!loading && !error && filtered.map((m, i) => (
          <div key={m.user_id} style={{ display: 'grid', gridTemplateColumns: 'minmax(220px,1.8fr) 120px 1fr 44px', alignItems: 'center', padding: '12px 20px', borderTop: i ? '1px solid var(--border)' : 0, fontSize: 13 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
              <Avatar name={memberLabel(m)} url={m?.avatar_url} size="md" />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{memberLabel(m)}</div>
                <div style={{ fontSize: 11.5, color: 'var(--muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.email}</div>
                {roles.length > 0 && (canManageRoles || (assignments[m.user_id] ?? []).length > 0) && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 4, marginTop: 5 }}>
                    {roles.filter(r => (assignments[m.user_id] ?? []).includes(r.id)).map(r => (
                      <span key={r.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '2px 8px', borderRadius: 999, fontSize: 11, fontWeight: 600, color: r.color, background: `${r.color}14`, border: `1px solid ${r.color}55` }}>
                        <span style={{ width: 6, height: 6, borderRadius: 999, background: r.color, flexShrink: 0 }} />
                        {r.name}
                        {canManageRoles && (
                          <button onClick={() => toggleRole(m.user_id, r)} title={`Remove ${r.name}`}
                            style={{ display: 'inline-flex', alignItems: 'center', border: 'none', background: 'transparent', padding: 0, marginLeft: 1, cursor: 'pointer', color: r.color, opacity: 0.7 }}>
                            <Icon name="x" size={9} />
                          </button>
                        )}
                      </span>
                    ))}
                    {canManageRoles && (
                      <Dropdown align="left" width={200} trigger={({ toggle }) => (
                        <button onClick={toggle} title="Assign a role"
                          style={{ display: 'inline-flex', alignItems: 'center', gap: 3, padding: '2px 8px', borderRadius: 999, fontSize: 11, fontWeight: 600, color: 'var(--muted)', background: 'transparent', border: '1px dashed var(--border-strong)', cursor: 'pointer' }}>
                          <Icon name="plus" size={9} /> Role
                        </button>
                      )}>
                        {roles.map(r => {
                          const on = (assignments[m.user_id] ?? []).includes(r.id)
                          return <MenuItem key={r.id} icon={on ? 'check' : ''} label={r.name} onClick={() => toggleRole(m.user_id, r)} />
                        })}
                      </Dropdown>
                    )}
                  </div>
                )}
              </div>
            </div>
            <span>
              {(() => {
                const meta = ROLE_META[m.role] ?? ROLE_META.member
                const pill: React.CSSProperties = {
                  display: 'inline-flex', alignItems: 'center', gap: 6, height: 26, padding: '0 9px',
                  borderRadius: 7, fontSize: 12, fontWeight: 600, color: meta.color,
                  background: `${meta.color}14`, border: `1px solid ${meta.color}3d`,
                }
                const dot = <span style={{ width: 6, height: 6, borderRadius: 999, background: meta.color, flexShrink: 0 }} />
                if (m.role === 'owner') {
                  return <span style={pill}>{dot} Owner</span>
                }
                return (
                  <Dropdown width={180} trigger={({ toggle }) => (
                    <button onClick={toggle} title="Change role" style={{ ...pill, cursor: 'pointer' }}>
                      {dot} {cap(m.role)}
                      <Icon name="chevron_d" size={11} style={{ opacity: 0.5, marginLeft: 1 }} />
                    </button>
                  )}>
                    {ROLES.map(r => (
                      <MenuItem key={r} label={cap(r)} onClick={() => setRole(m.user_id, r)}
                        icon={m.role === r ? 'check' : ROLE_META[r].icon} />
                    ))}
                  </Dropdown>
                )
              })()}
            </span>
            <span style={{ color: 'var(--muted)' }}>{fmt(m.joined_at)}</span>
            <span>
              {m.role !== 'owner' && (
                <Dropdown trigger={({ toggle }) => <button className="btn btn-ghost btn-icon btn-sm" onClick={toggle}><Icon name="more_v" size={13} /></button>}>
                  <MenuItem icon="x" label="Remove from workspace" danger onClick={() => remove(m)} />
                </Dropdown>
              )}
            </span>
          </div>
        ))}
        {!loading && !error && filtered.length === 0 && (
          <div style={{ padding: '32px 20px', textAlign: 'center', color: 'var(--muted)' }}>
            <Icon name="users" size={22} style={{ marginBottom: 8, opacity: 0.4 }} />
            <div style={{ fontSize: 13 }}>No members match this filter</div>
          </div>
        )}
      </div>

      {/* Roles & permissions */}
      <div className="card" style={{ marginTop: 20 }}>
        <div className="card-header">
          <div className="card-title">Roles &amp; permissions</div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12, padding: 16 }}>
          {ROLE_DOCS.map(r => (
            <div key={r.name} style={{ padding: 14, borderRadius: 12, background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                <span style={{ width: 8, height: 8, borderRadius: 999, background: r.color, flexShrink: 0 }} />
                <span style={{ fontWeight: 600, fontSize: 13 }}>{r.name}</span>
              </div>
              <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 10, lineHeight: 1.45 }}>{r.desc}</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {r.perks.map(p => (
                  <div key={p} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11.5 }}>
                    <Icon name="check" size={10} style={{ color: r.color }} stroke={3} />
                    {p}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
