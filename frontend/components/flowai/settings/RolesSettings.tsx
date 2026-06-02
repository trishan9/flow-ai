'use client'

// Roles & permissions manager (Discord-style). Create/edit/delete roles, toggle
// granular permissions by category, and assign roles to members. All actions hit
// the real /roles API and are gated server-side by the `manage_roles` permission.

import React from 'react'
import { Icon, Avatar, Badge } from '@/components/flowai/primitives'
import { useToast, useModal, Dropdown, MenuItem } from '@/components/flowai/overlays'
import { useWorkspace } from '@/contexts/workspace-context'
import { usePermissions } from '@/contexts/permissions'
import { ConfirmDialog } from '@/components/flowai/modals'
import {
  getRoles, getPermissionCatalog, getRoleAssignments, createRole, updateRole, deleteRole,
  assignRole, unassignRole, type Role, type PermissionDef,
} from '@/lib/api/roles'
import { listMembers, memberLabel, type Member } from '@/lib/api/members'

const ROLE_COLORS = ['#dc2626', '#ea580c', '#d97706', 'var(--primary)', '#0891b2', '#2563eb', '#7c3aed', '#db2777', 'var(--muted)']

export function RolesSettings() {
  const { push } = useToast()
  const { open } = useModal()
  const { refresh: refreshPerms } = usePermissions()
  const { activeWorkspace } = useWorkspace()
  const wsId = activeWorkspace?.id

  const [roles, setRoles] = React.useState<Role[]>([])
  const [catalog, setCatalog] = React.useState<PermissionDef[]>([])
  const [members, setMembers] = React.useState<Member[]>([])
  const [assignments, setAssignments] = React.useState<Record<string, string[]>>({})
  const [activeId, setActiveId] = React.useState<string | null>(null)
  const [loading, setLoading] = React.useState(true)

  const load = React.useCallback(() => {
    if (!wsId) return
    Promise.all([getRoles(wsId), getRoleAssignments(wsId), listMembers(wsId)])
      .then(([r, a, m]) => {
        setRoles(r); setAssignments(a); setMembers(m)
        setActiveId(prev => (prev && r.some(x => x.id === prev)) ? prev : r[0]?.id ?? null)
      })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [wsId])

  React.useEffect(() => { load() }, [load])
  React.useEffect(() => { getPermissionCatalog().then(r => setCatalog(r.permissions)).catch(() => {}) }, [])

  const active = roles.find(r => r.id === activeId) ?? null

  // ── mutations ──
  const addRole = async () => {
    if (!wsId) return
    try {
      const r = await createRole(wsId, { name: 'New role', color: ROLE_COLORS[Math.floor(Math.random() * 6)], permissions: ['view_dashboard', 'view_chat'] })
      setRoles(rs => [...rs, r]); setActiveId(r.id)
      push({ kind: 'success', title: 'Role created' })
    } catch (e) { push({ kind: 'danger', title: 'Could not create role', msg: e instanceof Error ? e.message : undefined }) }
  }

  const patch = async (role: Role, data: Partial<{ name: string; color: string; permissions: string[] }>) => {
    if (!wsId) return
    const optimistic = { ...role, ...data }
    setRoles(rs => rs.map(r => r.id === role.id ? optimistic : r))
    try {
      const saved = await updateRole(wsId, role.id, data)
      setRoles(rs => rs.map(r => r.id === role.id ? saved : r))
      refreshPerms()
    } catch (e) {
      setRoles(rs => rs.map(r => r.id === role.id ? role : r))
      push({ kind: 'danger', title: 'Could not save', msg: e instanceof Error ? e.message : undefined })
    }
  }

  const removeRole = (role: Role) => {
    if (!wsId) return
    open(<ConfirmDialog title={`Delete "${role.name}"`} message="Members lose the permissions this role grants. This can't be undone." confirmText="Delete role" danger icon="trash"
      onConfirm={async () => {
        try { await deleteRole(wsId, role.id); setRoles(rs => rs.filter(r => r.id !== role.id)); setActiveId(roles.find(r => r.id !== role.id)?.id ?? null); refreshPerms(); push({ kind: 'success', title: 'Role deleted' }) }
        catch (e) { push({ kind: 'danger', title: 'Could not delete', msg: e instanceof Error ? e.message : undefined }) }
      }} />)
  }

  const togglePerm = (role: Role, key: string) => {
    const has = role.permissions.includes(key)
    patch(role, { permissions: has ? role.permissions.filter(k => k !== key) : [...role.permissions, key] })
  }

  const toggleAssign = async (role: Role, userId: string) => {
    if (!wsId) return
    const has = (assignments[userId] ?? []).includes(role.id)
    setAssignments(a => ({ ...a, [userId]: has ? (a[userId] ?? []).filter(id => id !== role.id) : [...(a[userId] ?? []), role.id] }))
    setRoles(rs => rs.map(r => r.id === role.id ? { ...r, member_count: r.member_count + (has ? -1 : 1) } : r))
    try {
      if (has) await unassignRole(wsId, userId, role.id)
      else await assignRole(wsId, userId, role.id)
      refreshPerms()
    } catch (e) { push({ kind: 'danger', title: 'Could not update', msg: e instanceof Error ? e.message : undefined }); load() }
  }

  const categories = React.useMemo(() => {
    const map = new Map<string, PermissionDef[]>()
    for (const p of catalog) { if (!map.has(p.category)) map.set(p.category, []); map.get(p.category)!.push(p) }
    return [...map.entries()]
  }, [catalog])

  if (loading) {
    return <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>{Array.from({ length: 5 }).map((_, i) => <div key={i} className="skeleton" style={{ height: 44, borderRadius: 10 }} />)}</div>
  }

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 16 }}>
        <div>
          <div style={{ fontSize: 15, fontWeight: 600 }}>Roles & permissions</div>
          <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 2 }}>Grant granular, per-page access. Members get the union of their roles.</div>
        </div>
        <button className="btn btn-primary btn-sm" onClick={addRole}><Icon name="plus" size={12} /> New role</button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '240px 1fr', gap: 16, alignItems: 'start' }}>
        {/* Role list */}
        <div className="card" style={{ padding: 8 }}>
          {roles.map(r => (
            <button key={r.id} onClick={() => setActiveId(r.id)}
              style={{ display: 'flex', alignItems: 'center', gap: 9, width: '100%', padding: '8px 10px', borderRadius: 8, textAlign: 'left', cursor: 'pointer',
                background: activeId === r.id ? 'var(--primary-soft)' : 'transparent', border: '1px solid ' + (activeId === r.id ? 'color-mix(in oklch, var(--primary) 30%, transparent)' : 'transparent') }}>
              <span style={{ width: 10, height: 10, borderRadius: 999, background: r.color, flexShrink: 0 }} />
              <span style={{ flex: 1, fontSize: 13, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.name}</span>
              {r.is_system && <Icon name="lock" size={11} style={{ color: 'var(--muted-2)' }} />}
              <span style={{ fontSize: 11, color: 'var(--muted)' }}>{r.member_count}</span>
            </button>
          ))}
        </div>

        {/* Role editor */}
        {active && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="card" style={{ padding: 18 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14 }}>
                <input value={active.name} onChange={e => setRoles(rs => rs.map(r => r.id === active.id ? { ...r, name: e.target.value } : r))}
                  onBlur={e => patch(active, { name: e.target.value.trim() || active.name })}
                  className="input" style={{ flex: 1, fontWeight: 600, fontSize: 14 }} />
                {active.is_system ? <Badge kind="soft">Preset</Badge> : (
                  <Dropdown trigger={({ toggle }: { toggle: () => void }) => (<button className="btn btn-ghost btn-icon btn-sm" onClick={toggle}><Icon name="more_v" size={14} /></button>)}>
                    <MenuItem icon="trash" label="Delete role" danger onClick={() => removeRole(active)} />
                  </Dropdown>
                )}
              </div>
              <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 8 }}>Color</div>
              <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap' }}>
                {ROLE_COLORS.map(c => (
                  <button key={c} onClick={() => patch(active, { color: c })} title={c}
                    style={{ width: 26, height: 26, borderRadius: 999, background: c, cursor: 'pointer',
                      border: active.color === c ? '2px solid var(--fg)' : '2px solid transparent', boxShadow: '0 0 0 1px var(--border)' }} />
                ))}
              </div>
            </div>

            {/* Permissions by category */}
            <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
              <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: 14, fontWeight: 600 }}>Permissions</span>
                <span className="mono" style={{ fontSize: 11.5, color: 'var(--muted)' }}>{active.permissions.includes('*') ? catalog.length : active.permissions.length} / {catalog.length}</span>
              </div>
              {categories.map(([cat, perms]) => (
                <div key={cat}>
                  <div style={{ padding: '10px 18px 4px', fontSize: 11, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.05em', background: 'var(--surface-2)' }}>{cat}</div>
                  {perms.map(p => {
                    const on = active.permissions.includes('*') || active.permissions.includes(p.key)
                    const locked = active.permissions.includes('*')  // admin preset = all, non-editable individually
                    return (
                      <div key={p.key} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '11px 18px', borderTop: '1px solid var(--border)' }}>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: 13, fontWeight: 500 }}>{p.label}</div>
                          {p.desc && <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>{p.desc}</div>}
                        </div>
                        <button onClick={() => !locked && togglePerm(active, p.key)} disabled={locked}
                          style={{ width: 38, height: 22, borderRadius: 999, background: on ? 'var(--primary)' : 'var(--border-strong)', position: 'relative', flexShrink: 0, cursor: locked ? 'not-allowed' : 'pointer', opacity: locked ? 0.6 : 1 }}>
                          <span style={{ position: 'absolute', top: 3, left: on ? 19 : 3, width: 16, height: 16, borderRadius: 999, background: 'var(--surface)', transition: 'left 120ms' }} />
                        </button>
                      </div>
                    )
                  })}
                </div>
              ))}
            </div>

            {/* Members with this role */}
            <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
              <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--border)', fontSize: 14, fontWeight: 600 }}>
                Members <span className="mono" style={{ fontSize: 11.5, color: 'var(--muted)', fontWeight: 400 }}>· {active.member_count} assigned</span>
              </div>
              {members.map((m, i) => {
                const assigned = (assignments[m.user_id] ?? []).includes(active.id)
                return (
                  <div key={m.user_id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 18px', borderTop: i ? '1px solid var(--border)' : 'none' }}>
                    <Avatar name={memberLabel(m)} url={m?.avatar_url} size="sm" />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 500 }}>{memberLabel(m)}</div>
                      <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>{m.email}</div>
                    </div>
                    <button className={`btn btn-sm ${assigned ? '' : 'btn-ghost'}`} onClick={() => toggleAssign(active, m.user_id)}>
                      {assigned ? <><Icon name="check" size={11} /> Assigned</> : 'Assign'}
                    </button>
                  </div>
                )
              })}
              {members.length === 0 && <div style={{ padding: 18, fontSize: 13, color: 'var(--muted)' }}>No members yet.</div>}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
