'use client'

// Right-hand comments rail for a document. Anyone with `comment` or `edit`
// access can post; viewers see the thread read-only.

import React from 'react'
import { Icon, Avatar } from '@/components/flowai/primitives'
import { useToast } from '@/components/flowai/overlays'
import { memberLabel, type Member } from '@/lib/api/members'
import {
  listDocComments, addDocComment, resolveDocComment, deleteDocComment,
  type DocComment, type DocRole,
} from '@/lib/api/docs'

const when = (iso: string) => {
  const diff = Date.now() - new Date(iso).getTime()
  const m = Math.floor(diff / 60000)
  if (m < 1) return 'just now'
  if (m < 60) return `${m}m ago`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}h ago`
  return new Date(iso).toLocaleDateString()
}

export function DocComments({ docId, members, myRole, meId }: {
  docId: string; members: Member[]; myRole: DocRole | null; meId?: string
}) {
  const { push } = useToast()
  const [comments, setComments] = React.useState<DocComment[] | null>(null)
  const [draft, setDraft] = React.useState('')
  const [busy, setBusy] = React.useState(false)
  const [showResolved, setShowResolved] = React.useState(false)

  const canComment = myRole === 'comment' || myRole === 'edit'

  const load = React.useCallback(() => {
    listDocComments(docId).then(setComments).catch(() => setComments([]))
  }, [docId])
  React.useEffect(() => { load() }, [load])

  const nameOf = (id: string | null) => {
    if (!id) return 'Someone'
    const m = members.find(x => x.user_id === id)
    return m ? memberLabel(m) : 'Teammate'
  }

  const post = async () => {
    const body = draft.trim()
    if (!body || busy || !canComment) return
    setBusy(true)
    try {
      const c = await addDocComment(docId, body)
      setComments(cs => [...(cs ?? []), c])
      setDraft('')
    } catch (e) { push({ kind: 'danger', title: 'Could not comment', msg: e instanceof Error ? e.message : undefined }) }
    finally { setBusy(false) }
  }

  const toggle = async (c: DocComment) => {
    try {
      const updated = await resolveDocComment(docId, c.id, !c.resolved)
      setComments(cs => (cs ?? []).map(x => (x.id === c.id ? updated : x)))
    } catch (e) { push({ kind: 'danger', title: 'Could not update', msg: e instanceof Error ? e.message : undefined }) }
  }

  const remove = async (c: DocComment) => {
    try {
      await deleteDocComment(docId, c.id)
      setComments(cs => (cs ?? []).filter(x => x.id !== c.id))
    } catch (e) { push({ kind: 'danger', title: 'Could not delete', msg: e instanceof Error ? e.message : undefined }) }
  }

  const all = comments ?? []
  const open = all.filter(c => !c.resolved)
  const done = all.filter(c => c.resolved)
  const shown = showResolved ? all : open

  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: 0, height: '100%' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 10 }}>
        <Icon name="msg" size={13} style={{ color: 'var(--muted)' }} />
        <span style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Comments</span>
        {open.length > 0 && (
          <span className="mono" style={{ fontSize: 10, color: 'var(--muted)', background: 'var(--surface-2)', padding: '1px 6px', borderRadius: 999 }}>{open.length}</span>
        )}
        <span className="spacer" />
        {done.length > 0 && (
          <button onClick={() => setShowResolved(s => !s)} style={{ fontSize: 11, color: 'var(--muted)', background: 'transparent', border: 0, cursor: 'pointer' }}>
            {showResolved ? 'Hide resolved' : `Resolved (${done.length})`}
          </button>
        )}
      </div>

      <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8, minHeight: 0 }}>
        {comments === null && <div className="skeleton" style={{ height: 60, borderRadius: 8 }} />}
        {comments !== null && shown.length === 0 && (
          <div style={{ fontSize: 12, color: 'var(--muted-2)', lineHeight: 1.5 }}>
            No comments yet.{canComment ? ' Start the discussion below.' : ''}
          </div>
        )}
        {shown.map(c => (
          <div key={c.id} style={{ padding: '9px 10px', borderRadius: 9, border: '1px solid var(--border)', background: c.resolved ? 'var(--surface-2)' : 'var(--surface)', opacity: c.resolved ? 0.72 : 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 5 }}>
              <Avatar name={nameOf(c.author_id)} url={c.author_id ? members.find(m => m.user_id === c.author_id)?.avatar_url : null} size="sm" style={{ width: 18, height: 18, fontSize: 8 }} />
              <span style={{ fontSize: 12, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{nameOf(c.author_id)}</span>
              <span className="spacer" />
              <span style={{ fontSize: 10.5, color: 'var(--muted-2)' }}>{when(c.created_at)}</span>
            </div>
            <div style={{ fontSize: 12.5, lineHeight: 1.55, color: 'var(--fg-2)', whiteSpace: 'pre-wrap', textDecoration: c.resolved ? 'line-through' : 'none' }}>{c.body}</div>
            {canComment && (
              <div style={{ display: 'flex', gap: 4, marginTop: 7 }}>
                <button onClick={() => toggle(c)} style={{ fontSize: 11, color: c.resolved ? 'var(--muted)' : 'var(--primary)', background: 'transparent', border: 0, cursor: 'pointer', padding: 0 }}>
                  {c.resolved ? 'Reopen' : 'Resolve'}
                </button>
                {(c.author_id === meId) && (
                  <>
                    <span style={{ color: 'var(--muted-2)', fontSize: 11 }}>·</span>
                    <button onClick={() => remove(c)} style={{ fontSize: 11, color: 'var(--danger)', background: 'transparent', border: 0, cursor: 'pointer', padding: 0 }}>Delete</button>
                  </>
                )}
              </div>
            )}
          </div>
        ))}
      </div>

      {canComment ? (
        <div style={{ marginTop: 10, position: 'relative' }}>
          <textarea value={draft} onChange={e => setDraft(e.target.value)} rows={2}
            onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); post() } }}
            placeholder="Add a comment…"
            style={{ width: '100%', fontSize: 12.5, lineHeight: 1.5, padding: '8px 34px 8px 10px', borderRadius: 9, border: '1px solid var(--border)', background: 'var(--surface)', resize: 'none', outline: 'none', fontFamily: 'inherit' }} />
          <button onClick={post} disabled={busy || !draft.trim()} title="Comment"
            style={{ position: 'absolute', right: 6, bottom: 8, width: 24, height: 24, borderRadius: 6, border: 'none', cursor: 'pointer', background: draft.trim() ? 'var(--primary)' : 'var(--surface-2)', color: draft.trim() ? '#fff' : 'var(--muted-2)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="send" size={11} />
          </button>
        </div>
      ) : (
        <div style={{ marginTop: 10, fontSize: 11.5, color: 'var(--muted-2)' }}>You have view-only access.</div>
      )}
    </div>
  )
}
