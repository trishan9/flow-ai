'use client'

// Ported from FlowAI/src/app/components/modals.tsx - the modal dialogs referenced
// by the ported screens (invite + confirm). Task creation lives in
// components/layout/NewTaskModal (API-wired); image upload goes through
// lib/api/uploads directly.

import React from 'react'
import { Icon } from './primitives'
import { useModal, useToast } from './overlays'
import { useWorkspace } from '@/contexts/workspace-context'
import { Select } from '@/components/ui/Select'
import { createInvites, getInviteCode, resetInviteCode } from '@/lib/api/workspaces'

export const Field2 = ({ label, children, style }: { label: string; children: React.ReactNode; style?: React.CSSProperties }) => (
  <div className="field" style={style}>
    <label className="field-label">{label}</label>
    {children}
  </div>
)

export const SelectField = ({ label, value, options, onChange }: { label: string; value: string; options: string[]; onChange: (v: string) => void }) => (
  <div className="field">
    <label className="field-label">{label}</label>
    <Select value={value} onChange={onChange} ariaLabel={label} options={options.map(o => ({ value: o, label: o }))} />
  </div>
)

export const InviteModal = () => {
  const { close } = useModal()
  const { push } = useToast()
  const { activeWorkspace } = useWorkspace()
  const wsId = activeWorkspace?.id
  const [emails, setEmails] = React.useState('')
  const [role, setRole] = React.useState('Member')
  const [link, setLink] = React.useState('')
  const [code, setCode] = React.useState('')
  const [copied, setCopied] = React.useState<'code' | 'link' | null>(null)
  const [resetting, setResetting] = React.useState(false)
  const [sending, setSending] = React.useState(false)

  // Fetch the real invite code + link for the active workspace.
  React.useEffect(() => {
    if (!wsId) return
    let alive = true
    getInviteCode(wsId)
      .then(r => { if (alive) { setLink(r.invite_link); setCode(r.invite_code) } })
      .catch(() => { /* leave empty on failure */ })
    return () => { alive = false }
  }, [wsId])

  const copy = (value: string, which: 'code' | 'link') => {
    navigator.clipboard?.writeText(value)
    setCopied(which)
    setTimeout(() => setCopied(null), 1400)
  }

  const reset = async () => {
    if (!wsId) return
    setResetting(true)
    try {
      const r = await resetInviteCode(wsId)
      setLink(r.invite_link); setCode(r.invite_code)
      push({ kind: 'success', title: 'Invite code reset', msg: 'The previous code no longer works.' })
    } catch (e) {
      push({ kind: 'danger', title: 'Could not reset code', msg: e instanceof Error ? e.message : undefined })
    } finally {
      setResetting(false)
    }
  }

  const emailList = emails.split(/[\s,]+/).map(s => s.trim()).filter(Boolean)

  const send = async () => {
    if (!wsId || emailList.length === 0) return
    setSending(true)
    try {
      const res = await createInvites(wsId, emailList, role.toLowerCase())
      push({
        kind: 'success',
        title: `Invited ${res.invited} ${role.toLowerCase()}${res.invited === 1 ? '' : 's'}`,
        msg: res.created_accounts > 0
          ? `${res.created_accounts} new account${res.created_accounts === 1 ? '' : 's'} created - credentials emailed.`
          : 'Invitation emails are on their way.',
      })
      close()
    } catch (e) {
      push({ kind: 'danger', title: 'Could not send invites', msg: e instanceof Error ? e.message : undefined })
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="modal" style={{ width: 480 }}>
      <div className="modal-header">
        <div>
          <h3 className="modal-title">Invite teammates</h3>
          <div className="modal-sub">{activeWorkspace?.name ?? 'Workspace'}{activeWorkspace ? ` · ${activeWorkspace.members_count} member${activeWorkspace.members_count === 1 ? '' : 's'}` : ''}</div>
        </div>
        <span className="spacer" />
        <button className="btn btn-ghost btn-icon btn-sm" onClick={close}><Icon name="x" size={14} /></button>
      </div>
      <div className="modal-body">
        <div className="field">
          <label className="field-label">Emails</label>
          <textarea className="input" rows={3} value={emails} onChange={e => setEmails(e.target.value)} placeholder="biplov@flowai.dev, dikshanta@flowai.dev…" />
        </div>
        <div className="field" style={{ marginTop: 12 }}>
          <label className="field-label">Role</label>
          <div style={{ display: 'flex', gap: 6 }}>
            {['Member', 'Admin', 'Viewer'].map(r => (
              <button key={r} onClick={() => setRole(r)} style={{ flex: 1, padding: '7px 12px', borderRadius: 7, border: `1px solid ${role === r ? 'var(--primary)' : 'var(--border)'}`, background: role === r ? 'var(--primary-soft)' : 'var(--surface)', color: role === r ? 'var(--primary)' : 'var(--fg-2)', fontSize: 12.5, fontWeight: 500, cursor: 'pointer' }}>{r}</button>
            ))}
          </div>
        </div>
        <div className="divider" style={{ margin: '18px 0' }} />
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
          <span className="field-label" style={{ margin: 0 }}>Or share an invite code</span>
          <button className="btn btn-ghost btn-sm" disabled={!code || resetting} onClick={reset} style={{ fontSize: 11.5 }}>
            {resetting ? <span className="spinner" /> : <Icon name="refresh" size={11} />} Reset
          </button>
        </div>
        {/* Invite code */}
        <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
          <div className="input mono" style={{ flex: 1, display: 'flex', alignItems: 'center', fontSize: 16, fontWeight: 700, letterSpacing: 3, color: 'var(--primary)' }}>
            {code || '········'}
          </div>
          <button className="btn btn-sm" disabled={!code} onClick={() => copy(code, 'code')}>
            <Icon name={copied === 'code' ? 'check' : 'copy'} size={12} /> {copied === 'code' ? 'Copied' : 'Copy code'}
          </button>
        </div>
        {/* Invite link */}
        <div style={{ display: 'flex', gap: 6 }}>
          <div className="input" style={{ flex: 1 }}><input className="mono" style={{ fontSize: 12.5 }} value={link} placeholder="Generating link…" readOnly /></div>
          <button className="btn btn-sm" disabled={!link} onClick={() => copy(link, 'link')}>
            <Icon name={copied === 'link' ? 'check' : 'copy'} size={12} /> {copied === 'link' ? 'Copied' : 'Copy link'}
          </button>
        </div>
        <div className="field-hint" style={{ marginTop: 6 }}>Anyone with this code or link can join {activeWorkspace?.name ?? 'the workspace'}.</div>
      </div>
      <div className="modal-footer">
        <button className="btn btn-sm" onClick={close} disabled={sending}>Cancel</button>
        <button className="btn btn-primary btn-sm" disabled={emailList.length === 0 || sending || !wsId} onClick={send}>
          {sending && <span className="spinner" style={{ borderTopColor: 'white' }} />}
          {sending ? 'Sending…' : 'Send invites'}
        </button>
      </div>
    </div>
  )
}

export const ConfirmDialog = ({
  title, message, confirmText = 'Confirm', cancelText = 'Cancel', onConfirm, danger = false, icon = 'alert',
}: {
  title: string; message: string; confirmText?: string; cancelText?: string; onConfirm: () => void; danger?: boolean; icon?: string
}) => {
  const { close } = useModal()
  const [busy, setBusy] = React.useState(false)
  const handleConfirm = () => {
    setBusy(true)
    setTimeout(() => { onConfirm(); setBusy(false); close() }, 400)
  }
  return (
    <div className="modal" style={{ width: 440 }}>
      <div className="modal-header">
        <div style={{ width: 36, height: 36, borderRadius: 999, background: danger ? 'rgba(239,68,68,0.1)' : 'var(--primary-soft)', color: danger ? '#ef4444' : 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          <Icon name={icon} size={16} />
        </div>
        <div>
          <h3 className="modal-title">{title}</h3>
          <div className="modal-sub">{message}</div>
        </div>
      </div>
      <div className="modal-footer">
        <button className="btn btn-sm" onClick={close} disabled={busy}>{cancelText}</button>
        <button className={`btn btn-sm ${danger ? 'btn-danger' : 'btn-primary'}`} onClick={handleConfirm} disabled={busy}>
          {busy && <span className="spinner" style={{ borderTopColor: 'white' }} />}
          {busy ? 'Processing…' : confirmText}
        </button>
      </div>
    </div>
  )
}
