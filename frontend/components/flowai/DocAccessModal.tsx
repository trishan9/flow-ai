'use client'

// Per-document access. The owner picks whether the whole workspace can edit, or
// restricts the doc to explicitly-granted teammates with view/comment/edit roles.

import React from 'react'
import { Icon, Avatar, Badge } from '@/components/flowai/primitives'
import { useToast, useModal } from '@/components/flowai/overlays'
import { Select } from '@/components/ui/Select'
import { listMembers, memberLabel, type Member } from '@/lib/api/members'
import {
  getDocAccess, setDocVisibility, setDocCollaborator, removeDocCollaborator,
  type DocAccess, type DocRole,
} from '@/lib/api/docs'

const ROLE_OPTIONS = [
  { value: 'view', label: 'Can view' },
  { value: 'comment', label: 'Can comment' },
  { value: 'edit', label: 'Can edit' },
]

export function DocAccessModal({ docId, wsId, title, onChanged }: {
  docId: string; wsId: string; title: string; onChanged?: () => void
}) {
  const { close } = useModal()
  const { push } = useToast()
  const [access, setAccess] = React.useState<DocAccess | null>(null)
  const [members, setMembers] = React.useState<Member[]>([])
  const [query, setQuery] = React.useState('')
  const [busy, setBusy] = React.useState(false)

  React.useEffect(() => {
    getDocAccess(docId).then(setAccess).catch(() => setAccess(null))
    listMembers(wsId).then(setMembers).catch(() => setMembers([]))
  }, [docId, wsId])

  const restricted = access?.visibility === 'restricted'
  const roleOf = (userId: string): DocRole | null =>
    access?.collaborators.find(c => c.user_id === userId)?.role ?? null

  const flip = async (next: 'workspace' | 'restricted') => {
    if (!access || busy) return
    setBusy(true)
    try {
      await setDocVisibility(docId, next)
      setAccess({ ...access, visibility: next })
      onChanged?.()
    } catch (e) { push({ kind: 'danger', title: 'Could not change access', msg: e instanceof Error ? e.message : undefined }) }
    finally { setBusy(false) }
  }

  const grant = async (userId: string, role: DocRole | 'none') => {
    if (!access) return
    try {
      if (role === 'none') {
        await removeDocCollaborator(docId, userId)
        setAccess({ ...access, collaborators: access.collaborators.filter(c => c.user_id !== userId) })
      } else {
        await setDocCollaborator(docId, userId, role)
        const rest = access.collaborators.filter(c => c.user_id !== userId)
        setAccess({ ...access, collaborators: [...rest, { user_id: userId, role }] })
      }
      onChanged?.()
    } catch (e) { push({ kind: 'danger', title: 'Could not update access', msg: e instanceof Error ? e.message : undefined }) }
  }

  const shown = members.filter(m => {
    if (m.user_id === access?.owner_id) return false
    const l = memberLabel(m).toLowerCase()
    return !query.trim() || l.includes(query.trim().toLowerCase()) || (m.email || '').toLowerCase().includes(query.trim().toLowerCase())
  })
  const owner = members.find(m => m.user_id === access?.owner_id)

  return (
    <div className="modal" style={{ width: 520, maxWidth: '94vw' }}>
      <div className="modal-header">
        <div>
          <h3 className="modal-title">Share “{title || 'Untitled'}”</h3>
          <div className="modal-sub">Choose who in your workspace can view, comment or edit.</div>
        </div>
      </div>

      {!access ? (
        <div style={{ padding: 22 }}><div className="skeleton" style={{ height: 90, borderRadius: 10 }} /></div>
      ) : (
        <>
          {/* General access */}
          <div style={{ padding: '14px 20px 0' }}>
            <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--muted)', marginBottom: 8 }}>General access</div>
            <div style={{ display: 'flex', gap: 8 }}>
              {([
                { id: 'workspace', ico: 'users', label: 'Everyone in workspace', hint: 'All members can edit' },
                { id: 'restricted', ico: 'lock', label: 'Only people I invite', hint: 'Access by invitation' },
              ] as const).map(o => {
                const on = access.visibility === o.id
                return (
                  <button key={o.id} onClick={() => flip(o.id)} disabled={busy}
                    style={{ flex: 1, textAlign: 'left', padding: '11px 12px', borderRadius: 10, cursor: 'pointer', border: '1px solid ' + (on ? 'var(--primary)' : 'var(--border)'), background: on ? 'var(--primary-soft)' : 'var(--surface)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 3 }}>
                      <Icon name={o.ico} size={13} style={{ color: on ? 'var(--primary)' : 'var(--muted)' }} />
                      <span style={{ fontSize: 12.5, fontWeight: 600, color: on ? 'var(--primary)' : 'var(--fg)' }}>{o.label}</span>
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--muted)' }}>{o.hint}</div>
                  </button>
                )
              })}
            </div>
          </div>

          {/* People */}
          <div style={{ padding: '14px 20px 0' }}>
            <div className="input" style={{ height: 34 }}>
              <Icon name="search" size={13} style={{ color: 'var(--muted)', marginRight: 6 }} />
              <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search teammates…" style={{ fontSize: 13 }} />
            </div>
          </div>

          <div style={{ maxHeight: '38vh', overflowY: 'auto', padding: '10px 20px' }}>
            {owner && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 0' }}>
                <Avatar name={memberLabel(owner)} url={owner?.avatar_url} size="sm" />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 500 }}>{memberLabel(owner)}</div>
                  <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>{owner.email}</div>
                </div>
                <Badge kind="soft">Owner</Badge>
              </div>
            )}
            {shown.map(m => {
              const role = roleOf(m.user_id)
              // With workspace-wide access everyone can already edit; grants only
              // matter (and only apply) once the doc is restricted.
              const effective = role ?? (restricted ? 'none' : 'edit')
              return (
                <div key={m.user_id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 0' }}>
                  <Avatar name={memberLabel(m)} url={m?.avatar_url} size="sm" />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{memberLabel(m)}</div>
                    <div style={{ fontSize: 11.5, color: 'var(--muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.email}</div>
                  </div>
                  <div style={{ width: 140 }}>
                    <Select value={effective} onChange={v => grant(m.user_id, v as DocRole | 'none')} ariaLabel="Access level"
                      options={restricted ? [{ value: 'none', label: 'No access' }, ...ROLE_OPTIONS] : ROLE_OPTIONS}
                      disabled={!restricted} />
                  </div>
                </div>
              )
            })}
            {shown.length === 0 && <div style={{ padding: 16, textAlign: 'center', fontSize: 12.5, color: 'var(--muted)' }}>No teammates found.</div>}
          </div>

          {!restricted && (
            <div style={{ padding: '0 20px', fontSize: 11.5, color: 'var(--muted)', lineHeight: 1.5 }}>
              Everyone in the workspace can already edit this doc. Switch to <b>Only people I invite</b> to set per-person access.
            </div>
          )}
        </>
      )}

      <div className="modal-footer">
        <button className="btn btn-sm" onClick={close}>Done</button>
      </div>
    </div>
  )
}
