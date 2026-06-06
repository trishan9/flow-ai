'use client'

// Read-only profile card for another workspace member. Opened from anywhere a
// user appears (chat, DMs, members lists) so you can see who someone is, jump to
// a DM, and - for admins - grant/revoke the workspace's custom roles right from
// the popout (Discord/Slack style). Data comes from GET /users/{id}/profile,
// which the server gates to people who share the workspace.

import { useEffect, useState } from 'react'
import { Loader2, X, MapPin, Briefcase, CalendarDays, MessageSquare, CheckSquare, ListTodo, Shield, Check, Plus } from 'lucide-react'
import { getMemberProfile, type PublicProfile } from '@/lib/api/people'
import { getRoles, getRoleAssignments, assignRole, unassignRole, type Role } from '@/lib/api/roles'
import { usePermissions } from '@/contexts/permissions'
import { useI18n } from '@/lib/i18n'

function Avatar({ url, name, size = 88 }: { url: string | null; name: string; size?: number }) {
  const letter = (name?.trim()?.[0] || 'U').toUpperCase()
  const common: React.CSSProperties = {
    width: size, height: size, borderRadius: 999, flexShrink: 0,
    display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
  }
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt={name} style={{ ...common, objectFit: 'cover' }} />
  }
  return (
    <div style={{ ...common, background: 'linear-gradient(135deg,#16a34a,#14b8a6,#0ea5e9)', color: '#fff', fontWeight: 700, fontSize: size * 0.4 }}>
      {letter}
    </div>
  )
}

function Stat({ icon, value, label }: { icon: React.ReactNode; value: number; label: string }) {
  return (
    <div style={{ flex: 1, textAlign: 'center', padding: '12px 8px', borderRadius: 10, background: 'var(--surface-2)', border: '1px solid var(--surface-3)' }}>
      <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--primary)', marginBottom: 4 }}>{icon}</div>
      <div style={{ fontSize: 19, fontWeight: 700, color: 'var(--fg)', letterSpacing: '-0.02em' }}>{value}</div>
      <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>{label}</div>
    </div>
  )
}

export function MemberProfileModal({
  userId, workspaceId, onClose, onMessage,
}: {
  userId: string
  workspaceId: string
  onClose: () => void
  /** Called with the user id when "Message" is pressed. */
  onMessage?: (userId: string) => void
}) {
  const { t } = useI18n()
  const { has } = usePermissions()
  const canManageRoles = has('manage_roles')

  const [profile, setProfile] = useState<PublicProfile | null>(null)
  const [error, setError] = useState(false)

  // Custom workspace roles + this member's assignments (Discord-style badges).
  const [roles, setRoles] = useState<Role[]>([])
  const [userRoleIds, setUserRoleIds] = useState<string[]>([])
  const [roleBusy, setRoleBusy] = useState<string | null>(null)

  useEffect(() => {
    setProfile(null); setError(false)
    getMemberProfile(userId, workspaceId).then(setProfile).catch(() => setError(true))
  }, [userId, workspaceId])

  useEffect(() => {
    let alive = true
    Promise.all([getRoles(workspaceId), getRoleAssignments(workspaceId)])
      .then(([rs, a]) => { if (!alive) return; setRoles(rs); setUserRoleIds(a[userId] ?? []) })
      .catch(() => { /* roles are optional chrome; ignore */ })
    return () => { alive = false }
  }, [userId, workspaceId])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const toggleRole = async (role: Role) => {
    const assigned = userRoleIds.includes(role.id)
    setRoleBusy(role.id)
    // Optimistic - reconcile on failure.
    setUserRoleIds(prev => assigned ? prev.filter(id => id !== role.id) : [...prev, role.id])
    try {
      if (assigned) await unassignRole(workspaceId, userId, role.id)
      else await assignRole(workspaceId, userId, role.id)
    } catch {
      setUserRoleIds(prev => assigned ? [...prev, role.id] : prev.filter(id => id !== role.id))
    } finally {
      setRoleBusy(null)
    }
  }

  const displayName = profile?.name || profile?.email || 'Member'
  const joined = profile?.joined_at ? new Date(profile.joined_at).toLocaleDateString(undefined, { year: 'numeric', month: 'long' }) : null
  const assignedRoles = roles.filter(r => userRoleIds.includes(r.id))

  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(9,9,11,0.45)', zIndex: 60, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <div onClick={e => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={`${displayName} profile`}
        style={{ width: 420, maxWidth: '100%', maxHeight: '90vh', overflowY: 'auto', background: 'var(--surface)', borderRadius: 16, boxShadow: '0 20px 60px rgba(9,9,11,0.22)', border: '1px solid var(--border)' }}>

        {/* Cover */}
        <div style={{ position: 'relative', height: 96, borderRadius: '16px 16px 0 0', overflow: 'hidden',
          background: profile?.cover_url ? undefined : 'linear-gradient(120deg,#0f766e 0%,var(--primary) 45%,#0ea5e9 100%)' }}>
          {profile?.cover_url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={profile.cover_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          )}
          <button onClick={onClose} aria-label="Close" style={{ position: 'absolute', top: 10, right: 10, width: 30, height: 30, borderRadius: 999, border: 'none', background: 'rgba(0,0,0,0.35)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', zIndex: 2 }}>
            <X size={15} />
          </button>
        </div>

        {error ? (
          <div style={{ padding: 32, textAlign: 'center', color: 'var(--muted)', fontSize: 13 }}>{t('profile.couldNotLoad', 'Could not load this profile.')}</div>
        ) : !profile ? (
          <div style={{ padding: 48, display: 'flex', justifyContent: 'center' }}><Loader2 size={22} className="animate-spin" color="var(--muted-2)" /></div>
        ) : (
          <div style={{ padding: '0 22px 22px' }}>
            {/* Avatar sits ON TOP of the cover: give it its own stacking context so
                the positioned cover above can't paint over it. */}
            <div style={{ position: 'relative', zIndex: 1, marginTop: -44, marginBottom: 6 }}>
              <div style={{ padding: 4, background: 'var(--surface)', borderRadius: 999, display: 'inline-flex' }}>
                <Avatar url={profile.avatar_url} name={displayName} size={80} />
              </div>
            </div>

            <div style={{ fontSize: 19, fontWeight: 700, color: 'var(--fg)', letterSpacing: '-0.02em' }}>{displayName}</div>
            {profile.job_title && (
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, color: 'var(--muted)', marginTop: 3 }}>
                <Briefcase size={13} /> {profile.job_title}
              </div>
            )}

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 14px', marginTop: 10, fontSize: 12.5, color: 'var(--muted)' }}>
              {profile.role && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontWeight: 600, color: 'var(--primary)', background: 'var(--primary-soft)', padding: '2px 9px', borderRadius: 999, textTransform: 'capitalize' }}>{profile.role}</span>}
              {profile.location && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><MapPin size={13} /> {profile.location}</span>}
              {joined && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><CalendarDays size={13} /> {t('profile.joined', 'Joined')} {joined}</span>}
            </div>

            {profile.bio && (
              <p style={{ fontSize: 13.5, lineHeight: 1.6, color: 'var(--fg-2)', margin: '14px 0 0', whiteSpace: 'pre-wrap' }}>{profile.bio}</p>
            )}

            <div style={{ display: 'flex', gap: 10, marginTop: 18 }}>
              <Stat icon={<ListTodo size={15} />} value={profile.open_tasks} label={t('profile.openTasks', 'Open tasks')} />
              <Stat icon={<CheckSquare size={15} />} value={profile.completed_tasks} label={t('profile.completed', 'Completed')} />
            </div>

            {/* Roles - read-only badges for everyone; click-to-toggle for admins. */}
            {canManageRoles && roles.length > 0 ? (
              <div style={{ marginTop: 18 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, fontWeight: 600, color: 'var(--muted-2)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 8 }}>
                  <Shield size={12} /> {t('profile.manageRoles', 'Manage roles')}
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {roles.map(r => {
                    const on = userRoleIds.includes(r.id)
                    return (
                      <button key={r.id} onClick={() => toggleRole(r)} disabled={roleBusy === r.id}
                        title={on ? `Remove ${r.name}` : `Assign ${r.name}`}
                        style={{
                          display: 'inline-flex', alignItems: 'center', gap: 6, padding: '4px 10px', borderRadius: 999,
                          fontSize: 12, fontWeight: 600, cursor: roleBusy === r.id ? 'default' : 'pointer',
                          color: on ? r.color : 'var(--muted)',
                          background: on ? `${r.color}14` : 'var(--surface)',
                          border: `1px solid ${on ? `${r.color}66` : 'var(--border)'}`,
                          opacity: roleBusy === r.id ? 0.6 : 1,
                        }}>
                        <span style={{ width: 8, height: 8, borderRadius: 999, background: r.color, flexShrink: 0 }} />
                        {r.name}
                        {roleBusy === r.id ? <Loader2 size={11} className="animate-spin" /> : on ? <Check size={12} /> : <Plus size={12} />}
                      </button>
                    )
                  })}
                </div>
              </div>
            ) : assignedRoles.length > 0 ? (
              <div style={{ marginTop: 18 }}>
                <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--muted-2)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 8 }}>{t('profile.roles', 'Roles')}</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {assignedRoles.map(r => (
                    <span key={r.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '4px 10px', borderRadius: 999, fontSize: 12, fontWeight: 600, color: r.color, background: `${r.color}14`, border: `1px solid ${r.color}66` }}>
                      <span style={{ width: 8, height: 8, borderRadius: 999, background: r.color, flexShrink: 0 }} />
                      {r.name}
                    </span>
                  ))}
                </div>
              </div>
            ) : null}

            {!profile.is_self && onMessage && (
              <button onClick={() => { onMessage(profile.id); onClose() }}
                style={{ marginTop: 18, width: '100%', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8, padding: '11px', borderRadius: 10, border: 'none', background: 'var(--primary)', color: '#fff', fontSize: 13.5, fontWeight: 600, cursor: 'pointer' }}>
                <MessageSquare size={15} /> {t('profile.message', 'Message')} {displayName.split(' ')[0]}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
