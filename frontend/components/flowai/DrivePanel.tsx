'use client'

// Google Drive manager - search your Drive, link files into the workspace
// (visible to every member), import Google Docs into FlowAI Docs, unlink.

import React from 'react'
import { useRouter } from 'next/navigation'
import { Icon } from '@/components/flowai/primitives'
import { useModal, useToast } from '@/components/flowai/overlays'
import { ConfirmDialog } from '@/components/flowai/modals'
import { useWorkspace } from '@/contexts/workspace-context'
import {
  GOOGLE_DOC_MIME, gdriveDisconnect, gdriveImportDoc, gdriveLink, gdriveLinks, gdriveSearch, gdriveUnlink,
  type DriveFile, type DriveLink,
} from '@/lib/api/gdrive'

const fmtWhen = (iso: string | null) => {
  if (!iso) return ''
  const d = new Date(iso)
  return `${d.toLocaleDateString()} ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
}

function FileIcon({ mime }: { mime: string | null }) {
  const name = mime === GOOGLE_DOC_MIME ? 'doc'
    : mime?.includes('spreadsheet') ? 'list'
    : mime?.includes('presentation') ? 'layers'
    : mime?.includes('image') ? 'image'
    : mime?.includes('pdf') ? 'doc'
    : 'doc'
  return <Icon name={name} size={14} style={{ color: 'var(--muted)' }} />
}

export const DrivePanel = ({ onDisconnected }: { onDisconnected?: () => void } = {}) => {
  const { close, open } = useModal()
  const { push } = useToast()
  const router = useRouter()
  const { activeWorkspace } = useWorkspace()
  const wsId = activeWorkspace?.id

  const [q, setQ] = React.useState('')
  const [files, setFiles] = React.useState<DriveFile[]>([])
  const [links, setLinks] = React.useState<DriveLink[]>([])
  const [searching, setSearching] = React.useState(true)
  const [linksLoading, setLinksLoading] = React.useState(true)
  const [busyId, setBusyId] = React.useState<string | null>(null)
  const [error, setError] = React.useState<string | null>(null)

  const loadLinks = React.useCallback(() => {
    if (!wsId) return
    setLinksLoading(true)
    gdriveLinks(wsId).then(setLinks).catch(() => setLinks([])).finally(() => setLinksLoading(false))
  }, [wsId])
  React.useEffect(() => { loadLinks() }, [loadLinks])

  // Debounced Drive search (empty query = most recent files).
  React.useEffect(() => {
    let alive = true
    setSearching(true)
    setError(null)
    const id = setTimeout(() => {
      gdriveSearch(q.trim() || undefined)
        .then(f => { if (alive) setFiles(f) })
        .catch(e => { if (alive) { setFiles([]); setError(e instanceof Error ? e.message : 'Drive search failed') } })
        .finally(() => { if (alive) setSearching(false) })
    }, 300)
    return () => { alive = false; clearTimeout(id) }
  }, [q])

  const linkedIds = new Set(links.map(l => l.file_id))

  const link = async (f: DriveFile) => {
    if (!wsId) return
    setBusyId(f.id)
    try {
      const l = await gdriveLink(wsId, f)
      setLinks(ls => ls.some(x => x.id === l.id) ? ls : [l, ...ls])
      push({ kind: 'success', title: 'Linked to workspace', msg: `${f.name} is now visible to the whole team.` })
    } catch (e) {
      push({ kind: 'danger', title: 'Could not link file', msg: e instanceof Error ? e.message : undefined })
    } finally { setBusyId(null) }
  }

  const unlink = async (l: DriveLink) => {
    const prev = links
    setLinks(ls => ls.filter(x => x.id !== l.id))
    try { await gdriveUnlink(l.id) } catch { setLinks(prev); push({ kind: 'danger', title: 'Could not unlink' }) }
  }

  const importDoc = async (fileId: string, name: string) => {
    if (!wsId) return
    setBusyId(fileId)
    try {
      const res = await gdriveImportDoc(wsId, fileId)
      push({ kind: 'success', title: 'Imported into Docs', msg: `“${res.title}” · ${res.blocks} blocks` })
      close()
      router.push(`/w/${wsId}/docs`)
    } catch (e) {
      push({ kind: 'danger', title: 'Import failed', msg: e instanceof Error ? e.message : undefined })
    } finally { setBusyId(null) }
  }

  return (
    <div className="modal" style={{ width: 720, maxWidth: 'calc(100vw - 40px)' }}>
      <div className="modal-header">
        <div style={{ width: 36, height: 36, borderRadius: 999, background: '#e8f0fe', color: '#1a73e8', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          <Icon name="doc" size={16} />
        </div>
        <div>
          <h3 className="modal-title">Google Drive</h3>
          <div className="modal-sub">Link files for the whole team · import Google Docs into FlowAI Docs</div>
        </div>
        <span className="spacer" />
        <button className="btn btn-ghost btn-sm" style={{ color: 'var(--danger)' }} onClick={() => open(
          <ConfirmDialog
            title="Disconnect Google Drive"
            message="Drive search and Docs import will stop working until you reconnect. Files already linked to the workspace stay visible to the team."
            confirmText="Disconnect" danger icon="x"
            onConfirm={async () => {
              try {
                await gdriveDisconnect()
                push({ kind: 'success', title: 'Google Drive disconnected' })
                onDisconnected?.()
                close()
              } catch (e) {
                push({ kind: 'danger', title: 'Could not disconnect', msg: e instanceof Error ? e.message : undefined })
              }
            }}
          />
        )}>Disconnect</button>
        <button className="btn btn-ghost btn-icon btn-sm" onClick={close}><Icon name="x" size={14} /></button>
      </div>

      <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 16, maxHeight: '62vh' }}>
        {/* ── Search your Drive ── */}
        <div>
          <div className="input" style={{ height: 36 }}>
            <Icon name="search" size={13} style={{ color: 'var(--muted)', marginRight: 6 }} />
            <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search your Google Drive…" style={{ fontSize: 13 }} autoFocus />
            {searching && <span className="spinner" />}
          </div>
          {error && <div style={{ fontSize: 12.5, color: 'var(--danger)', marginTop: 8 }}>{error}</div>}
          <div style={{ marginTop: 8, maxHeight: 220, overflowY: 'auto', border: '1px solid var(--border)', borderRadius: 10 }}>
            {!searching && files.length === 0 && !error && (
              <div style={{ padding: 18, fontSize: 12.5, color: 'var(--muted)', textAlign: 'center' }}>No files{q ? ` matching “${q}”` : ''}.</div>
            )}
            {files.map((f, i) => (
              <div key={f.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '9px 12px', borderTop: i ? '1px solid var(--border)' : undefined, fontSize: 13 }}>
                <FileIcon mime={f.mime_type} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: 500 }}>{f.name}</div>
                  <div style={{ fontSize: 11, color: 'var(--muted)' }}>{f.owner ? `${f.owner} · ` : ''}{fmtWhen(f.modified_time)}</div>
                </div>
                {f.mime_type === GOOGLE_DOC_MIME && (
                  <button className="btn btn-sm" disabled={busyId === f.id} onClick={() => importDoc(f.id, f.name)} title="Import as a FlowAI doc">
                    {busyId === f.id ? <span className="spinner" /> : <Icon name="download" size={11} />} Import
                  </button>
                )}
                {linkedIds.has(f.id)
                  ? <button className="btn btn-sm" disabled><Icon name="check" size={11} /> Linked</button>
                  : <button className="btn btn-primary btn-sm" disabled={busyId === f.id} onClick={() => link(f)}>
                      {busyId === f.id ? <span className="spinner" style={{ borderTopColor: 'white' }} /> : <Icon name="plus" size={11} />} Link
                    </button>}
              </div>
            ))}
          </div>
        </div>

        {/* ── Team-shared links ── */}
        <div>
          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 6 }}>
            Shared with this workspace {links.length > 0 && `· ${links.length}`}
          </div>
          <div style={{ border: '1px solid var(--border)', borderRadius: 10, maxHeight: 190, overflowY: 'auto' }}>
            {linksLoading && <div style={{ padding: 14, fontSize: 12.5, color: 'var(--muted)' }}><span className="spinner" /> Loading…</div>}
            {!linksLoading && links.length === 0 && (
              <div style={{ padding: 18, fontSize: 12.5, color: 'var(--muted)', textAlign: 'center' }}>
                Nothing linked yet - link a file above and every member of {activeWorkspace?.name ?? 'the workspace'} will see it here.
              </div>
            )}
            {links.map((l, i) => (
              <div key={l.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '9px 12px', borderTop: i ? '1px solid var(--border)' : undefined, fontSize: 13 }}>
                <FileIcon mime={l.mime_type} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: 500 }}>{l.name}</div>
                  <div style={{ fontSize: 11, color: 'var(--muted)' }}>linked by {l.linked_by ?? 'a teammate'}{l.created_at ? ` · ${fmtWhen(l.created_at)}` : ''}</div>
                </div>
                {l.is_google_doc && (
                  <button className="btn btn-ghost btn-sm" disabled={busyId === l.file_id} onClick={() => importDoc(l.file_id, l.name)} title="Import as a FlowAI doc">
                    <Icon name="download" size={11} />
                  </button>
                )}
                {l.web_view_link && (
                  <a className="btn btn-ghost btn-sm" href={l.web_view_link} target="_blank" rel="noopener noreferrer" title="Open in Drive">
                    <Icon name="external" size={11} />
                  </a>
                )}
                <button className="btn btn-ghost btn-icon btn-sm" style={{ color: 'var(--danger)' }} onClick={() => unlink(l)} title="Unlink from workspace">
                  <Icon name="x" size={12} />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
