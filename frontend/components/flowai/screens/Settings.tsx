'use client'

// Settings - original reference design (FlowAI/src/app/components/settings.tsx),
// wired to the real backend: workspace save/delete, live members & roles,
// persisted AI/security/integration/notification preferences, real active
// sessions, real audit log, and real plan/usage in the billing panel.

import React from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { Icon, Avatar, Badge } from '@/components/flowai/primitives'
import { githubConnectUrl, githubStatus } from '@/lib/api/github'
import { gdriveConnectUrl, gdriveStatus } from '@/lib/api/gdrive'
import { DrivePanel } from '@/components/flowai/DrivePanel'
import { ConnectIntegrationModal, IntegrationPanel } from '@/components/flowai/IntegrationPanels'
import { listIntegrations, type IntegrationStatus, type Provider } from '@/lib/api/integrations'
import { INTEGRATIONS, type IntegrationDef } from '@/lib/integrations-catalog'
import { Brand } from '@/components/flowai/brand-logos'
import { Dropdown, MenuItem, useToast, useModal } from '@/components/flowai/overlays'
import { InviteModal, Field2, ConfirmDialog } from '@/components/flowai/modals'
import { WorkspaceIconPicker, WorkspaceAvatar } from '@/components/flowai/workspace-icon'
import { Select } from '@/components/ui/Select'
import { TIMEZONES, LANGUAGES, REGIONS } from '@/lib/data/locale'
import { useWorkspace } from '@/contexts/workspace-context'
import { RolesSettings } from '@/components/flowai/settings/RolesSettings'
import { PreferencesSettings } from '@/components/flowai/settings/PreferencesSettings'
import { updateWorkspace, deleteWorkspace, transferOwnership } from '@/lib/api/workspaces'
import { useI18n } from '@/lib/i18n'
import type { WorkspaceIcon } from '@/types/workspace'
import {
  getWorkspaceSettings, updateWorkspaceSettings, getMyPreferences, updateMyPreferences,
  type SettingsBlob,
} from '@/lib/api/settings'
import { listMembers, memberLabel, removeMember, updateMemberRole, type Member } from '@/lib/api/members'
import {
  getSessions, revokeSession, revokeOtherSessions, getAuditLog,
  type Session, type AuditEvent,
} from '@/lib/api/security'
import { getBillingOverview, getInvoices, getUsage, type BillingOverview, type Invoice, type Usage } from '@/lib/api/billing'

const SField = ({ label, children, style }: { label: string; children: React.ReactNode; style?: React.CSSProperties }) => (
  <div style={style}>
    <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 5 }}>{label}</div>
    {children}
  </div>
)

// Persisted toggle (same look as the reference SToggle).
const Toggle = ({ on, onChange, disabled }: { on: boolean; onChange: (v: boolean) => void; disabled?: boolean }) => (
  <button onClick={() => !disabled && onChange(!on)} disabled={disabled}
    style={{ width: 38, height: 22, borderRadius: 999, background: on ? 'var(--primary)' : 'var(--border-strong)', position: 'relative', transition: 'background 120ms', flexShrink: 0, opacity: disabled ? 0.5 : 1 }}>
    <span style={{ position: 'absolute', top: 3, left: on ? 18 : 3, width: 16, height: 16, borderRadius: 999, background: 'var(--surface)', boxShadow: 'var(--shadow-sm)', transition: 'left 120ms' }} />
  </button>
)

interface Ctx {
  canEdit: boolean
  ws: SettingsBlob
  prefs: SettingsBlob
  patchWs: (partial: SettingsBlob) => void
  patchPrefs: (partial: SettingsBlob) => void
}

const bool = (blob: SettingsBlob | undefined, key: string, def: boolean): boolean => {
  const v = blob?.[key]
  return typeof v === 'boolean' ? v : def
}

const timeAgo = (iso: string): string => {
  const diff = Date.now() - new Date(iso).getTime()
  const m = Math.floor(diff / 60000)
  if (m < 1) return 'just now'
  if (m < 60) return `${m}m ago`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}h ago`
  const d = Math.floor(h / 24)
  return d < 30 ? `${d}d ago` : new Date(iso).toLocaleDateString()
}

/* ── Workspace ── */

const TransferOwnershipModal = () => {
  const { close } = useModal()
  const { push } = useToast()
  const { activeWorkspace, refreshWorkspaces } = useWorkspace()
  const wsId = activeWorkspace?.id
  const [members, setMembers] = React.useState<Member[]>([])
  const [selected, setSelected] = React.useState<string>('')
  const [busy, setBusy] = React.useState(false)

  React.useEffect(() => {
    if (wsId) listMembers(wsId).then(ms => setMembers(ms.filter(m => m.role !== 'owner'))).catch(() => {})
  }, [wsId])

  const transfer = async () => {
    if (!wsId || !selected) return
    setBusy(true)
    try {
      await transferOwnership(wsId, selected)
      await refreshWorkspaces()
      push({ kind: 'success', title: 'Ownership transferred', msg: 'You are now an admin of this workspace.' })
      close()
    } catch (e) {
      push({ kind: 'danger', title: 'Could not transfer', msg: e instanceof Error ? e.message : undefined })
      setBusy(false)
    }
  }

  return (
    <div className="modal" style={{ width: 460 }}>
      <div className="modal-header">
        <div style={{ width: 36, height: 36, borderRadius: 999, background: 'var(--primary-soft)', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          <Icon name="users" size={16} />
        </div>
        <div>
          <h3 className="modal-title">Transfer ownership</h3>
          <div className="modal-sub">Choose a member to become the new owner. You&apos;ll become an admin.</div>
        </div>
      </div>
      <div className="modal-body">
        {members.length === 0 ? (
          <div style={{ padding: '16px 0', fontSize: 13, color: 'var(--muted)', textAlign: 'center' }}>
            Invite another member first - there&apos;s no one to transfer ownership to yet.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {members.map(m => {
              const active = selected === m.user_id
              return (
                <button key={m.user_id} onClick={() => setSelected(m.user_id)}
                  style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', borderRadius: 9, cursor: 'pointer', textAlign: 'left',
                    border: `1px solid ${active ? 'var(--primary)' : 'var(--border)'}`, background: active ? 'var(--primary-soft)' : 'var(--surface)' }}>
                  <Avatar name={memberLabel(m)} url={m?.avatar_url} size="sm" />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 500 }}>{memberLabel(m)}</div>
                    <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>{m.email ?? ''} · {ROLE_LABELS[m.role] ?? m.role}</div>
                  </div>
                  {active && <Icon name="check" size={14} />}
                </button>
              )
            })}
          </div>
        )}
      </div>
      <div className="modal-footer">
        <button className="btn btn-sm" onClick={close} disabled={busy}>Cancel</button>
        <button className="btn btn-primary btn-sm" disabled={!selected || busy} onClick={transfer}>
          {busy && <span className="spinner" style={{ borderTopColor: 'white' }} />}
          {busy ? 'Transferring…' : 'Transfer ownership'}
        </button>
      </div>
    </div>
  )
}

const WorkspaceSettings = ({ p }: { p: Ctx }) => {
  const { open } = useModal()
  const { push } = useToast()
  const { setLang } = useI18n()
  const { activeWorkspace, refreshWorkspaces } = useWorkspace()
  const wsId = activeWorkspace?.id
  const [name, setName] = React.useState(activeWorkspace?.name ?? '')
  const [icon, setIcon] = React.useState<WorkspaceIcon>({
    icon_kind: activeWorkspace?.icon_kind ?? 'letter',
    icon_name: activeWorkspace?.icon_name ?? null,
    image_url: activeWorkspace?.image_url ?? null,
  })
  const [saving, setSaving] = React.useState(false)
  React.useEffect(() => {
    setName(activeWorkspace?.name ?? '')
    setIcon({
      icon_kind: activeWorkspace?.icon_kind ?? 'letter',
      icon_name: activeWorkspace?.icon_name ?? null,
      image_url: activeWorkspace?.image_url ?? null,
    })
  }, [activeWorkspace?.id, activeWorkspace?.name, activeWorkspace?.icon_kind, activeWorkspace?.icon_name, activeWorkspace?.image_url])

  const general = (p.ws.general as SettingsBlob) ?? {}
  const str = (k: string, def: string) => (typeof general[k] === 'string' ? (general[k] as string) : def)

  const save = async () => {
    if (!wsId) return
    setSaving(true)
    try {
      await updateWorkspace(wsId, {
        ...(name.trim() && name.trim() !== activeWorkspace?.name ? { name: name.trim() } : {}),
        ...icon,
      })
      await refreshWorkspaces()
      push({ kind: 'success', title: 'Changes saved', msg: 'Workspace settings updated successfully.' })
    } catch (e) { push({ kind: 'danger', title: 'Could not save', msg: e instanceof Error ? e.message : undefined }) }
    finally { setSaving(false) }
  }

  const del = () => open(<ConfirmDialog title="Delete workspace" message={`This will permanently delete ${activeWorkspace?.name} and all its data. This action cannot be undone.`} confirmText="Delete workspace" danger icon="trash"
    onConfirm={async () => { if (!wsId) return; try { await deleteWorkspace(wsId); push({ kind: 'danger', title: 'Workspace deleted' }); window.location.href = '/' } catch (e) { push({ kind: 'danger', title: 'Could not delete', msg: e instanceof Error ? e.message : undefined }) } }} />)

  const isOwner = activeWorkspace?.role === 'owner'

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="card" style={{ padding: 24 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
          <div>
            <div style={{ fontSize: 16, fontWeight: 600 }}>Workspace</div>
            <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 2 }}>Basic settings for your workspace</div>
          </div>
          <button className="btn btn-primary btn-sm" disabled={!p.canEdit || saving} onClick={save}>{saving ? 'Saving…' : 'Save changes'}</button>
        </div>
        {p.canEdit ? (
          <div style={{ marginBottom: 20 }}>
            <div style={{ fontSize: 13, fontWeight: 500, marginBottom: 10 }}>Workspace icon</div>
            <WorkspaceIconPicker name={name || 'Workspace'} color={activeWorkspace?.color ?? 'var(--primary)'} value={icon} onChange={setIcon} />
          </div>
        ) : (
          <div style={{ display: 'flex', gap: 16, alignItems: 'center', marginBottom: 20 }}>
            <WorkspaceAvatar ws={{ name, color: activeWorkspace?.color, ...icon }} size={56} radius={12} />
            <div style={{ fontSize: 13, color: 'var(--muted)' }}>Only owners and admins can change the workspace icon.</div>
          </div>
        )}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
          <SField label="Workspace name"><div className="input"><input value={name} disabled={!p.canEdit} onChange={e => setName(e.target.value)} /></div></SField>
          <SField label="Workspace URL"><div className="input"><span style={{ color: 'var(--muted)', fontSize: 12.5 }}>flowai.dev/</span><input value={activeWorkspace?.slug ?? ''} readOnly /></div></SField>
          <SField label="Default language"><Select value={str('language', 'en-US')} options={LANGUAGES} disabled={!p.canEdit} onChange={v => { p.patchWs({ general: { ...general, language: v } }); setLang(v) }} ariaLabel="Default language" /></SField>
          <SField label="Default timezone"><Select value={str('timezone', 'Asia/Kathmandu')} options={TIMEZONES} searchable disabled={!p.canEdit} onChange={v => p.patchWs({ general: { ...general, timezone: v } })} ariaLabel="Default timezone" /></SField>
          <SField label="Region" style={{ gridColumn: '1 / -1' }}><Select value={str('region', 'NP')} options={REGIONS} searchable disabled={!p.canEdit} onChange={v => p.patchWs({ general: { ...general, region: v } })} ariaLabel="Region" /></SField>
        </div>
      </div>

      <div className="card" style={{ padding: 24 }}>
        <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 4 }}>Danger zone</div>
        <div style={{ fontSize: 13, color: 'var(--muted)', marginBottom: 16 }}>Irreversible actions - proceed with caution.</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', padding: '14px 16px', borderRadius: 10, border: '1px solid var(--border)', background: 'var(--surface-2)' }}>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 13, fontWeight: 500 }}>Transfer ownership</div>
              <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>Transfer this workspace to another member. Only the owner can do this.</div>
            </div>
            <button className="btn btn-sm" disabled={!isOwner} onClick={() => open(<TransferOwnershipModal />)}>Transfer</button>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', padding: '14px 16px', borderRadius: 10, border: '1px solid color-mix(in oklch, var(--danger) 30%, transparent)', background: 'var(--danger-soft)' }}>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 13, fontWeight: 500 }}>Delete workspace</div>
              <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>Permanently delete this workspace and all its data.</div>
            </div>
            <button className="btn btn-sm" style={{ color: 'var(--danger)', borderColor: 'rgba(194,65,12,0.4)' }} disabled={activeWorkspace?.role !== 'owner'} onClick={del}>Delete workspace</button>
          </div>
        </div>
      </div>
    </div>
  )
}

/* ── Members ── */

const ROLE_LABELS: Record<string, string> = { owner: 'Owner', admin: 'Admin', member: 'Member', viewer: 'Viewer' }
const ROLES = ['admin', 'member', 'viewer']

const MembersSettings = ({ p }: { p: Ctx }) => {
  const { push } = useToast()
  const { open } = useModal()
  const { activeWorkspace } = useWorkspace()
  const wsId = activeWorkspace?.id
  const [members, setMembers] = React.useState<Member[]>([])
  const [q, setQ] = React.useState('')
  const security = (p.ws.security as SettingsBlob) ?? {}

  const load = React.useCallback(() => { if (wsId) listMembers(wsId).then(setMembers).catch(() => {}) }, [wsId])
  React.useEffect(() => { load() }, [load])

  const setRole = async (m: Member, role: string) => {
    if (!wsId) return
    const prev = members
    setMembers(ms => ms.map(x => x.user_id === m.user_id ? { ...x, role } : x))
    try { await updateMemberRole(wsId, m.user_id, role); push({ kind: 'success', title: `Role updated to ${role}` }) }
    catch { setMembers(prev); push({ kind: 'danger', title: 'Could not change role' }) }
  }
  const remove = (m: Member) => open(<ConfirmDialog title="Remove member" message={`Remove ${memberLabel(m)} from the workspace?`} confirmText="Remove" danger icon="x"
    onConfirm={async () => { if (!wsId) return; setMembers(ms => ms.filter(x => x.user_id !== m.user_id)); try { await removeMember(wsId, m.user_id); push({ kind: 'danger', title: 'Member removed' }) } catch { load(); push({ kind: 'danger', title: 'Could not remove' }) } }} />)

  const filtered = members.filter(m => !q || `${memberLabel(m)} ${m.email ?? ''}`.toLowerCase().includes(q.toLowerCase()))
  const twoFA = bool(security, 'two_factor', false)

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="card">
        <div className="card-header">
          <div><div className="card-title">Team members</div><div className="card-sub">{members.length} member{members.length === 1 ? '' : 's'}</div></div>
          <div style={{ display: 'flex', gap: 8 }}>
            <div className="input" style={{ height: 32, width: 220 }}><Icon name="search" size={12} style={{ color: 'var(--muted)', marginRight: 6 }} /><input value={q} onChange={e => setQ(e.target.value)} placeholder="Search…" style={{ fontSize: 12.5 }} /></div>
            <button className="btn btn-primary btn-sm" disabled={!p.canEdit} onClick={() => open(<InviteModal />)}><Icon name="plus" size={12} /> Invite</button>
          </div>
        </div>
        <div>
          <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr 0.8fr 50px', padding: '8px 20px', fontSize: 11, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.05em', background: 'var(--surface-2)', borderBottom: '1px solid var(--border)' }}>
            <span>Member</span><span>Role</span><span>Joined</span><span>2FA</span><span />
          </div>
          {filtered.map(m => (
            <div key={m.user_id} style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr 0.8fr 50px', alignItems: 'center', padding: '12px 20px', borderTop: '1px solid var(--border)', fontSize: 13 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <Avatar name={memberLabel(m)} url={m?.avatar_url} size="md" />
                <div>
                  <div style={{ fontWeight: 500 }}>{memberLabel(m)}</div>
                  <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>{m.email}</div>
                </div>
              </div>
              <span>
                {m.role === 'owner' || !p.canEdit ? <button className="btn btn-sm" style={{ height: 26 }} disabled>{ROLE_LABELS[m.role] ?? m.role}</button> : (
                  <Dropdown trigger={({ toggle }: { toggle: () => void }) => <button className="btn btn-sm" style={{ height: 26 }} onClick={toggle}>{ROLE_LABELS[m.role] ?? m.role} <Icon name="chevron_d" size={10} /></button>}>
                    {ROLES.map(r => <MenuItem key={r} label={ROLE_LABELS[r]} onClick={() => setRole(m, r)} icon={m.role === r ? 'check' : ''} />)}
                  </Dropdown>
                )}
              </span>
              <span style={{ fontSize: 12.5, color: 'var(--muted)' }}>{m.joined_at ? new Date(m.joined_at).toLocaleDateString() : '-'}</span>
              <span><Badge kind={twoFA ? 'success' : 'warning'}>{twoFA ? 'Enabled' : 'Off'}</Badge></span>
              {m.role !== 'owner' && p.canEdit ? (
                <Dropdown trigger={({ toggle }: { toggle: () => void }) => <button className="btn btn-ghost btn-icon btn-sm" onClick={toggle}><Icon name="more_v" size={13} /></button>}>
                  <MenuItem icon="x" label="Remove from workspace" danger onClick={() => remove(m)} />
                </Dropdown>
              ) : <span />}
            </div>
          ))}
          {filtered.length === 0 && <div style={{ padding: '24px 20px', textAlign: 'center', color: 'var(--muted)', fontSize: 13 }}>No members match this search</div>}
        </div>
      </div>

      <div className="card" style={{ padding: 20 }}>
        <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 12 }}>Pending invitations</div>
        <div style={{ fontSize: 12.5, color: 'var(--muted)' }}>Invitations are sent as shareable links - generate one from the Invite button above.</div>
      </div>
    </div>
  )
}

/* ── AI ── */

// The models the backend can actually serve (Gemini). Selecting one persists to
// workspace settings and every AI endpoint honors it via resolve_model().
const AI_MODELS = [
  { id: 'gemini-2.5-flash', name: 'Gemini 2.5 Flash', hint: 'Balanced quality & speed', tier: 'Default', tokensK: 1000 },
  { id: 'gemini-2.5-flash-lite', name: 'Gemini 2.5 Flash-Lite', hint: 'Fastest, lightest', tier: 'Fast', tokensK: 1000 },
]
const AI_BEHAVIOUR = [
  { id: 'auto_summarize_channels', t: 'Auto-summarize channels', d: 'Generate a catch-up summary after 40+ unread messages', def: true },
  { id: 'index_documents', t: 'Index workspace documents', d: 'Improves Ask FlowAI quality for docs & search', def: true },
  { id: 'index_repos', t: 'Index code repositories', d: 'Enables repo-aware suggestions in AI Code', def: true },
  { id: 'auto_summarize_meetings', t: 'Auto-summarize meetings', d: 'Transcribe and summarize meetings by default', def: true },
  { id: 'proactive_tasks', t: 'Proactive task suggestions', d: 'FlowAI suggests tasks from chat messages', def: false },
  { id: 'model_training', t: 'Use for model training', d: 'Anonymized data helps improve future model versions', def: false },
]

const AISettings = ({ p }: { p: Ctx }) => {
  const { activeWorkspace } = useWorkspace()
  const ai = (p.ws.ai as SettingsBlob) ?? {}
  const behaviour = (ai.behaviour as SettingsBlob) ?? {}
  const model = typeof ai.model === 'string' ? ai.model : AI_MODELS[0].id
  const [usage, setUsage] = React.useState<Usage | null>(null)
  React.useEffect(() => { if (activeWorkspace?.id) getUsage(activeWorkspace.id).then(setUsage).catch(() => {}) }, [activeWorkspace?.id])

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="card">
        <div className="card-header"><div><div className="card-title">Default model</div><div className="card-sub">Used across AI Chat, Code, Content, and meetings</div></div></div>
        <div style={{ padding: '16px 20px', display: 'grid', gridTemplateColumns: `repeat(${AI_MODELS.length},1fr)`, gap: 12 }}>
          {AI_MODELS.map(m => {
            const picked = m.id === model
            return (
              <button key={m.id} onClick={() => p.canEdit && p.patchWs({ ai: { ...ai, model: m.id } })} disabled={!p.canEdit}
                style={{ textAlign: 'left', padding: 16, borderRadius: 12, border: `2px solid ${picked ? 'var(--primary)' : 'var(--border)'}`, background: picked ? 'var(--primary-soft)' : 'var(--surface)', cursor: p.canEdit ? 'pointer' : 'default' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                  <div style={{ width: 22, height: 22, borderRadius: 6, background: 'var(--ai-grad)' }} />
                  <span style={{ fontWeight: 600, fontSize: 13, flex: 1 }}>{m.name}</span>
                  {picked && <Icon name="check" size={13} style={{ color: 'var(--primary)' }} stroke={3} />}
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--muted)', marginBottom: 10, lineHeight: 1.4 }}>{m.hint}</div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Badge kind={m.tier === 'Default' ? 'violet' : 'success'}>{m.tier}</Badge>
                  <span style={{ fontSize: 11, color: 'var(--muted)' }} className="mono">{m.tokensK}k ctx</span>
                </div>
              </button>
            )
          })}
        </div>
      </div>

      <div className="card">
        <div className="card-header"><div><div className="card-title">AI behaviour</div><div className="card-sub">Tune how FlowAI behaves across the workspace</div></div></div>
        <div style={{ padding: '0 4px' }}>
          {AI_BEHAVIOUR.map((s, i, a) => (
            <div key={s.id} style={{ display: 'flex', alignItems: 'center', padding: '14px 16px', borderBottom: i < a.length - 1 ? '1px solid var(--border)' : undefined }}>
              <div style={{ flex: 1 }}><div style={{ fontSize: 13, fontWeight: 500 }}>{s.t}</div><div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 2 }}>{s.d}</div></div>
              <Toggle on={bool(behaviour, s.id, s.def)} disabled={!p.canEdit} onChange={v => p.patchWs({ ai: { ...ai, behaviour: { ...behaviour, [s.id]: v } } })} />
            </div>
          ))}
        </div>
      </div>

      <div className="card" style={{ padding: 20 }}>
        <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 4 }}>Usage this month</div>
        <div style={{ fontSize: 13, color: 'var(--muted)', marginBottom: 16 }}>{usage ? `${usage.total.toLocaleString()} of ${usage.limit.toLocaleString()} credits` : 'Loading…'}</div>
        {usage && [
          { label: 'AI Code', key: 'ai_code' },
          { label: 'Content generation', key: 'ai_content' },
          { label: 'Meeting summaries', key: 'meeting_summary' },
        ].map(u => {
          const used = usage.by_feature?.[u.key] ?? 0
          const total = Math.max(usage.limit, 1)
          return (
            <div key={u.label} style={{ marginBottom: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 5 }}>
                <span style={{ fontSize: 13 }}>{u.label}</span>
                <span style={{ fontSize: 12, fontFamily: 'var(--font-mono)', color: 'var(--muted)' }}>{used.toLocaleString()} credits</span>
              </div>
              <div style={{ height: 6, borderRadius: 999, background: 'var(--surface-2)', overflow: 'hidden' }}>
                <div style={{ height: '100%', borderRadius: 999, background: 'var(--primary)', width: `${Math.min(100, (used / total) * 100)}%` }} />
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

/* ── Integrations ── */

// Every entry here is a REAL integration: GitHub + Google Drive via OAuth,
// Linear/Jira/Figma/Slack via live-validated workspace tokens, Stripe/eSewa via
// the billing checkout that already processes payments.
const IntegrationsSettings = ({ p }: { p: Ctx }) => {
  const router = useRouter()
  const { push } = useToast()
  const { open } = useModal()
  const { activeWorkspace } = useWorkspace()
  const wsId = activeWorkspace?.id
  const [q, setQ] = React.useState('')
  const [loadingStatuses, setLoadingStatuses] = React.useState(true)
  const [gh, setGh] = React.useState<{ connected: boolean; label?: string | null }>({ connected: false })
  const [drive, setDrive] = React.useState<{ connected: boolean; label?: string | null }>({ connected: false })
  const [tokenStatuses, setTokenStatuses] = React.useState<Record<string, IntegrationStatus>>({})

  const loadAll = React.useCallback(() => {
    if (!wsId) return
    Promise.allSettled([githubStatus(), gdriveStatus(), listIntegrations(wsId)]).then(([g, d, t]) => {
      if (g.status === 'fulfilled') setGh({ connected: !!g.value.connected, label: g.value.account_label ?? g.value.login })
      if (d.status === 'fulfilled') setDrive({ connected: !!d.value.connected, label: d.value.account_label })
      if (t.status === 'fulfilled') setTokenStatuses(Object.fromEntries(t.value.map(s => [s.provider, s])))
      setLoadingStatuses(false)
    })
  }, [wsId])
  React.useEffect(() => { loadAll() }, [loadAll])

  // OAuth returns (?gdrive= / ?github=) land back here - toast + refresh + open the manager.
  React.useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const gdriveR = params.get('gdrive')
    const githubR = params.get('github')
    if (!gdriveR && !githubR) return
    params.delete('gdrive'); params.delete('github')
    window.history.replaceState(null, '', window.location.pathname + (params.size ? `?${params}` : ''))
    if (gdriveR === 'connected') { push({ kind: 'success', title: 'Google Drive connected' }); loadAll(); open(<DrivePanel onDisconnected={loadAll} />) }
    else if (gdriveR) push({ kind: 'danger', title: 'Google Drive connection failed', msg: 'Nothing was saved - try connecting again.' })
    if (githubR === 'connected') { push({ kind: 'success', title: 'GitHub connected' }); loadAll() }
    else if (githubR === 'conflict') push({ kind: 'danger', title: 'That GitHub account is linked to another user' })
    else if (githubR) push({ kind: 'danger', title: 'GitHub connection failed', msg: 'Nothing was saved - try connecting again.' })
  }, [push, open, loadAll])

  // Rendered from the shared catalogue so this tab and the Integrations page
  // always show the same set, logos and descriptions.
  const statusOf = (d: IntegrationDef): { connected: boolean; label: string | null } => {
    if (d.connect === 'billing') return { connected: true, label: 'Available at checkout' }
    if (d.id === 'github') return { connected: gh.connected, label: gh.label ?? null }
    if (d.id === 'gdrive') return { connected: drive.connected, label: drive.label ?? null }
    const st = tokenStatuses[d.id]
    return { connected: !!st?.connected, label: st?.account_label ?? null }
  }

  const actionFor = (d: IntegrationDef) => () => {
    const s = statusOf(d)
    if (d.connect === 'billing') { if (wsId) router.push(`/w/${wsId}/billing`); return }
    if (d.id === 'github') {
      if (s.connected) { if (wsId) router.push(`/w/${wsId}/github`) }
      else window.location.href = githubConnectUrl(window.location.pathname)
      return
    }
    if (d.id === 'gdrive') {
      if (s.connected) open(<DrivePanel onDisconnected={loadAll} />)
      else window.location.href = gdriveConnectUrl(window.location.pathname)
      return
    }
    if (s.connected) open(<IntegrationPanel provider={d.id as Provider} accountLabel={s.label} onDisconnected={loadAll} />)
    else open(<ConnectIntegrationModal provider={d.id as Provider} onDone={loadAll} />)
  }

  const needle = q.trim().toLowerCase()
  const items = INTEGRATIONS.filter(d =>
    !needle || d.name.toLowerCase().includes(needle) || d.purpose.toLowerCase().includes(needle) || d.category.toLowerCase().includes(needle))

  const connectable = INTEGRATIONS.filter(d => d.connect !== 'billing')
  const connectedCount = connectable.filter(d => statusOf(d).connected).length
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <div className="input" style={{ flex: 1, height: 34 }}><Icon name="search" size={13} style={{ color: 'var(--muted)', marginRight: 6 }} /><input value={q} onChange={e => setQ(e.target.value)} placeholder="Search integrations…" style={{ fontSize: 13 }} /></div>
        <Badge kind="success">{connectedCount} of {connectable.length} connected</Badge>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,1fr)', gap: 12 }}>
        {items.map(d => {
          const s = statusOf(d)
          const isBilling = d.connect === 'billing'
          return (
            <div key={d.id} style={{ display: 'flex', alignItems: 'center', gap: 14, padding: 16, borderRadius: 12, border: '1px solid var(--border)', background: 'var(--surface)' }}>
              {/* Real brand logo - same asset the Integrations page uses. */}
              <div style={{ width: 40, height: 40, borderRadius: 10, background: 'var(--surface)', border: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <Brand name={d.brand} size={21} />
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 600, fontSize: 13 }}>{d.name}</div>
                <div style={{ fontSize: 11.5, color: s.connected && !isBilling ? 'var(--success)' : 'var(--muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {s.connected && s.label ? (isBilling ? s.label : `Connected as ${s.label}`) : d.purpose}
                </div>
              </div>
              {loadingStatuses
                ? <button className="btn btn-sm" disabled style={{ minWidth: 84, justifyContent: 'center' }}><span className="spinner" /></button>
                : isBilling
                  ? <button className="btn btn-sm" onClick={actionFor(d)}>Billing</button>
                  : s.connected
                    ? <button className="btn btn-sm" style={{ gap: 5 }} onClick={actionFor(d)}><span style={{ width: 6, height: 6, borderRadius: 999, background: 'var(--success)' }} /> Manage</button>
                    : <button className="btn btn-primary btn-sm" disabled={!p.canEdit} onClick={actionFor(d)}>Connect</button>}
            </div>
          )
        })}
      </div>
    </div>
  )
}

/* ── Security ── */

const SECURITY_TOGGLES = [
  { id: 'two_factor', t: 'Two-factor authentication', d: 'Require 2FA for all admins', def: true },
  { id: 'sso_google', t: 'SSO via Google Workspace', d: 'Allow sign-in with company Google account', def: true },
  { id: 'email_login', t: 'Email / password login', d: 'Allow members to sign in with email', def: true },
  { id: 'session_timeout', t: 'Session timeout (7 days)', d: 'Auto-sign out after 7 days of inactivity', def: false },
]
const AUDIT_ICON: Record<string, { ico: string; color: string }> = {
  renamed_workspace: { ico: 'settings', color: '#0ea5e9' },
  updated_settings: { ico: 'flow', color: '#7c3aed' },
  changed_role: { ico: 'shield', color: '#7c3aed' },
  removed_member: { ico: 'trash', color: '#ef4444' },
  invited_members: { ico: 'users', color: '#0ea5e9' },
  upgraded_plan: { ico: 'card', color: '#16a34a' },
}

const SecuritySettings = ({ p }: { p: Ctx }) => {
  const { push } = useToast()
  const { open } = useModal()
  const { activeWorkspace } = useWorkspace()
  const wsId = activeWorkspace?.id
  const security = (p.ws.security as SettingsBlob) ?? {}
  const [sessions, setSessions] = React.useState<Session[]>([])
  const [audit, setAudit] = React.useState<AuditEvent[]>([])
  React.useEffect(() => { getSessions().then(setSessions).catch(() => {}) }, [])
  React.useEffect(() => { if (wsId) getAuditLog(wsId).then(setAudit).catch(() => {}) }, [wsId])

  const revoke = async (id: string) => { const prev = sessions; setSessions(s => s.filter(x => x.id !== id)); try { await revokeSession(id); push({ kind: 'success', title: 'Session revoked' }) } catch { setSessions(prev); push({ kind: 'danger', title: 'Could not revoke' }) } }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="card">
        <div className="card-header"><div><div className="card-title">Authentication</div><div className="card-sub">How members sign in to your workspace</div></div></div>
        <div style={{ padding: '0 4px' }}>
          {SECURITY_TOGGLES.map((s, i, a) => (
            <div key={s.id} style={{ display: 'flex', alignItems: 'center', padding: '14px 16px', borderBottom: i < a.length - 1 ? '1px solid var(--border)' : undefined }}>
              <div style={{ flex: 1 }}><div style={{ fontSize: 13, fontWeight: 500 }}>{s.t}</div><div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 2 }}>{s.d}</div></div>
              <Toggle on={bool(security, s.id, s.def)} disabled={!p.canEdit} onChange={v => p.patchWs({ security: { ...security, [s.id]: v } })} />
            </div>
          ))}
        </div>
      </div>

      <div className="card">
        <div className="card-header"><div className="card-title">Active sessions</div>
          {sessions.filter(s => !s.current).length > 0 && <button className="btn btn-ghost btn-sm" style={{ color: 'var(--danger)' }} onClick={() => open(<ConfirmDialog title="Revoke all sessions" message="Sign out from all devices except this one?" confirmText="Revoke all" danger icon="x" onConfirm={async () => { try { await revokeOtherSessions(); setSessions(s => s.filter(x => x.current)); push({ kind: 'success', title: 'All other sessions revoked' }) } catch { push({ kind: 'danger', title: 'Could not revoke' }) } }} />)}>Revoke all</button>}
        </div>
        <div>
          {sessions.length === 0 && <div style={{ padding: 20, color: 'var(--muted)', fontSize: 13 }}>No active sessions.</div>}
          {sessions.map((s, i) => (
            <div key={s.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 20px', borderTop: i ? '1px solid var(--border)' : undefined }}>
              <div style={{ width: 36, height: 36, borderRadius: 9, background: 'var(--surface-2)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <Icon name={(s.device ?? '').includes('iPhone') || (s.device ?? '').includes('Android') ? 'phone' : 'desktop'} size={16} style={{ color: 'var(--muted)' }} />
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 13, fontWeight: 500, display: 'flex', alignItems: 'center', gap: 7 }}>{s.device ?? 'Unknown device'}{s.current && <Badge kind="success" style={{ fontSize: 10 }}>This device</Badge>}</div>
                <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>{s.ip ?? 'unknown IP'} · active {timeAgo(s.last_seen_at)}</div>
              </div>
              {!s.current && <button className="btn btn-ghost btn-sm" style={{ color: 'var(--danger)', fontSize: 12 }} onClick={() => revoke(s.id)}>Revoke</button>}
            </div>
          ))}
        </div>
      </div>

      <div className="card" style={{ padding: 20 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
          <div><div style={{ fontSize: 14, fontWeight: 600 }}>Audit log</div><div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 2 }}>Recent administrative activity</div></div>
        </div>
        {audit.length === 0 && <div style={{ fontSize: 13, color: 'var(--muted)' }}>No audit events yet.</div>}
        {audit.map((ev, i) => {
          const ic = AUDIT_ICON[ev.verb] ?? { ico: 'flow', color: 'var(--muted)' }
          const actor = typeof ev.meta?.actor_name === 'string' ? ev.meta.actor_name : null
          return (
            <div key={ev.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '9px 0', borderTop: i ? '1px solid var(--border)' : undefined }}>
              <div style={{ width: 28, height: 28, borderRadius: 7, background: `color-mix(in oklch,${ic.color} 12%,var(--surface-2))`, color: ic.color, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <Icon name={ic.ico} size={13} />
              </div>
              <div style={{ flex: 1, fontSize: 13 }}>{actor && <b style={{ fontWeight: 600 }}>{actor} </b>}<span style={{ color: 'var(--fg-2)' }}>{ev.summary}</span></div>
              <span style={{ fontSize: 11.5, color: 'var(--muted)', whiteSpace: 'nowrap' }}>{timeAgo(ev.created_at)}</span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

/* ── Notifications ── */

const NOTIFICATION_GROUPS = [
  { group: 'Tasks & projects', items: [
    { id: 'task_assigned', t: 'Task assigned to me', d: 'In-app + email', def: true },
    { id: 'task_due', t: 'Task due reminder', d: 'In-app, 1h before', def: true },
    { id: 'subtask_done', t: 'Subtask completed', d: 'In-app only', def: false },
  ] },
  { group: 'Chat & mentions', items: [
    { id: 'channel_mention', t: 'Mentioned in a channel', d: 'In-app notification', def: true },
    { id: 'direct_message', t: 'Direct message', d: 'In-app notification', def: true },
    { id: 'reaction', t: 'Reactions to my messages', d: 'In-app notification', def: true },
    { id: 'thread_reply', t: 'Thread reply', d: 'In-app notification', def: true },
  ] },
  { group: 'AI & automation', items: [
    { id: 'ai_suggestions', t: 'AI task suggestions', d: 'In-app', def: false },
    { id: 'meeting_summary', t: 'Meeting summary ready', d: 'In-app + email', def: true },
    { id: 'automation_failures', t: 'Automation failures', d: 'In-app + email', def: true },
  ] },
  { group: 'Digest & reports', items: [
    { id: 'daily_digest', t: 'Daily digest', d: 'Email at 9AM', def: false },
    { id: 'weekly_summary', t: 'Weekly sprint summary', d: 'Email on Mondays', def: true },
  ] },
]

const NotificationSettings = ({ p }: { p: Ctx }) => {
  const notif = (p.prefs.notifications as SettingsBlob) ?? {}
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="card">
        <div className="card-header"><div><div className="card-title">Notification preferences</div><div className="card-sub">Choose how and when FlowAI notifies you</div></div></div>
        {NOTIFICATION_GROUPS.map(g => (
          <div key={g.group}>
            <div style={{ padding: '10px 20px', fontSize: 11, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.05em', background: 'var(--surface-2)', borderTop: '1px solid var(--border)' }}>{g.group}</div>
            {g.items.map(s => (
              <div key={s.id} style={{ display: 'flex', alignItems: 'center', padding: '13px 20px', borderTop: '1px solid var(--border)' }}>
                <div style={{ flex: 1 }}><div style={{ fontSize: 13, fontWeight: 500 }}>{s.t}</div><div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 2 }}>{s.d}</div></div>
                <Toggle on={bool(notif, s.id, s.def)} onChange={v => p.patchPrefs({ notifications: { ...notif, [s.id]: v } })} />
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}

/* ── Billing panel ── */

const BillingSettingsPanel = () => {
  const { push } = useToast()
  const { activeWorkspace } = useWorkspace()
  const wsId = activeWorkspace?.id
  const [overview, setOverview] = React.useState<BillingOverview | null>(null)
  const [usage, setUsage] = React.useState<Usage | null>(null)
  const [invoices, setInvoices] = React.useState<Invoice[]>([])
  React.useEffect(() => {
    if (!wsId) return
    getBillingOverview(wsId).then(setOverview).catch(() => {})
    getUsage(wsId).then(setUsage).catch(() => {})
    getInvoices(wsId).then(setInvoices).catch(() => {})
  }, [wsId])
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  const fmt = (iso: string) => { const d = new Date(iso); return `${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}` }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div style={{ background: 'var(--ai-grad)', padding: '20px 24px', color: 'white' }}>
          <div style={{ fontSize: 11.5, opacity: 0.8, marginBottom: 4 }}>Current plan</div>
          <div style={{ fontSize: 24, fontWeight: 700, letterSpacing: '-0.02em' }}>{overview?.plan_name ?? '-'}</div>
          <div style={{ fontSize: 13, opacity: 0.85, marginTop: 2 }}>{overview?.status === 'active' ? 'Active subscription' : 'Free plan'}</div>
        </div>
        <div style={{ padding: '16px 24px', display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 16 }}>
          {[
            { l: 'Seats', t: overview ? `${overview.seats_used} / ${overview.seats}` : '-' },
            { l: 'AI credits', t: usage ? `${usage.total.toLocaleString()} / ${usage.limit.toLocaleString()}` : '-' },
            { l: 'Plan', t: overview?.plan_name ?? '-' },
          ].map(s => (
            <div key={s.l}><div style={{ fontSize: 11.5, color: 'var(--muted)', marginBottom: 3 }}>{s.l}</div><div style={{ fontSize: 15, fontWeight: 600 }} className="mono">{s.t}</div></div>
          ))}
        </div>
      </div>
      <div className="card">
        <div className="card-header"><div className="card-title">Billing history</div><button className="btn btn-sm" disabled={invoices.length === 0} onClick={() => {
          const rows = [['id', 'date', 'plan', 'provider', 'status', 'amount', 'currency'], ...invoices.map(r => [r.id, r.created_at, r.plan, r.provider, r.status, String(r.amount), r.currency])]
          const csv = rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n')
          const a = document.createElement('a')
          a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
          a.download = 'flowai-invoices.csv'
          a.click()
          URL.revokeObjectURL(a.href)
        }}><Icon name="download" size={11} /> Download all</button></div>
        <div>
          {invoices.length === 0 && <div style={{ padding: '20px', color: 'var(--muted)', fontSize: 13 }}>No invoices yet.</div>}
          {invoices.map((inv, i) => (
            <div key={inv.id} style={{ display: 'flex', alignItems: 'center', padding: '12px 20px', borderTop: i ? '1px solid var(--border)' : undefined, fontSize: 13 }}>
              <span style={{ flex: 1 }}>{fmt(inv.created_at)}</span>
              <span className="mono" style={{ fontWeight: 500 }}>{inv.currency === 'NPR' ? `Rs. ${inv.amount.toLocaleString()}` : `$${inv.amount.toLocaleString()}`}</span>
              <Badge kind={inv.status === 'paid' ? 'success' : inv.status === 'failed' ? 'danger' : 'warning'} style={{ marginLeft: 12 }}>{inv.status}</Badge>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

/* ── Settings Screen ── */

type SectionId = 'preferences' | 'workspace' | 'members' | 'roles' | 'integrations' | 'ai' | 'security' | 'notifications' | 'billing'

export const SettingsScreen = () => {
  const { push } = useToast()
  const { t } = useI18n()
  const { activeWorkspace } = useWorkspace()
  const wsId = activeWorkspace?.id
  const canEdit = activeWorkspace?.role === 'owner' || activeWorkspace?.role === 'admin'
  const searchParams = useSearchParams()
  const SECTION_IDS: SectionId[] = ['preferences', 'workspace', 'members', 'roles', 'integrations', 'ai', 'security', 'notifications', 'billing']
  const initialSection = SECTION_IDS.find(s => s === searchParams.get('section')) ?? 'workspace'
  const [section, setSection] = React.useState<SectionId>(initialSection)
  const [ws, setWs] = React.useState<SettingsBlob>({})
  const [prefs, setPrefs] = React.useState<SettingsBlob>({})

  React.useEffect(() => { if (wsId) getWorkspaceSettings(wsId).then(setWs).catch(() => setWs({})) }, [wsId])
  React.useEffect(() => { getMyPreferences().then(setPrefs).catch(() => setPrefs({})) }, [])

  const patchWs = (partial: SettingsBlob) => {
    if (!wsId) return
    const prev = ws
    setWs({ ...ws, ...partial })
    updateWorkspaceSettings(wsId, partial).then(setWs).catch(() => { setWs(prev); push({ kind: 'danger', title: 'Could not save setting' }) })
  }
  const patchPrefs = (partial: SettingsBlob) => {
    const prev = prefs
    setPrefs({ ...prefs, ...partial })
    updateMyPreferences(partial).then(setPrefs).catch(() => { setPrefs(prev); push({ kind: 'danger', title: 'Could not save preference' }) })
  }
  const ctx: Ctx = { canEdit, ws, prefs, patchWs, patchPrefs }

  const sections: { id: SectionId; label: string; ico: string }[] = [
    { id: 'preferences', label: 'Preferences', ico: 'settings' },
    { id: 'workspace', label: t('settings.workspace'), ico: 'home' },
    { id: 'members', label: t('settings.members'), ico: 'users' },
    { id: 'roles', label: t('settings.roles'), ico: 'shield' },
    { id: 'integrations', label: t('settings.integrations'), ico: 'flow' },
    { id: 'ai', label: t('settings.ai'), ico: 'sparkles' },
    { id: 'security', label: t('settings.security'), ico: 'shield' },
    { id: 'notifications', label: t('settings.notifications'), ico: 'bell' },
    { id: 'billing', label: t('settings.billing'), ico: 'card' },
  ]

  return (
    <div className="content content-pad">
      <div>
        <div style={{ marginBottom: 24 }}>
          <h1 style={{ fontSize: 22, fontWeight: 600, margin: 0, letterSpacing: '-0.015em' }}>Settings</h1>
          <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 3 }}>Manage your workspace, team, and integrations{!canEdit && ' · view-only access'}</div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '220px 1fr', gap: 28 }}>
          <div style={{ position: 'sticky', top: 16, alignSelf: 'flex-start' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
              {sections.map(s => (
                <button key={s.id} onClick={() => setSection(s.id)} className={`nav-item ${section === s.id ? 'active' : ''}`}>
                  <Icon name={s.ico} className="ico" />
                  <span>{s.label}</span>
                </button>
              ))}
            </div>
          </div>
          <div style={{ minWidth: 0 }}>
            {section === 'preferences' && <PreferencesSettings />}
            {section === 'workspace' && <WorkspaceSettings p={ctx} />}
            {section === 'members' && <MembersSettings p={ctx} />}
            {section === 'roles' && <RolesSettings />}
            {section === 'integrations' && <IntegrationsSettings p={ctx} />}
            {section === 'ai' && <AISettings p={ctx} />}
            {section === 'security' && <SecuritySettings p={ctx} />}
            {section === 'notifications' && <NotificationSettings p={ctx} />}
            {section === 'billing' && <BillingSettingsPanel />}
          </div>
        </div>
      </div>
    </div>
  )
}
