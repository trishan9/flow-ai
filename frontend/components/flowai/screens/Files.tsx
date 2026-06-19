'use client'

// Files - the workspace's shared file space, styled after the FlowAI Files
// (Drive-like) reference: a left sub-nav, grid/list views, type filters, sort,
// and rich file cards with type thumbnails + an inline upload flow. Every datum
// is real: uploaded workspace files, linked Google Drive files, FlowAI Docs and
// workspace members. "Starred" is genuine per-user state, persisted locally.

import React from 'react'
import { useRouter } from 'next/navigation'
import { Icon, Avatar } from '@/components/flowai/primitives'
import { useToast, useModal, Dropdown, MenuItem } from '@/components/flowai/overlays'
import { Select } from '@/components/ui/Select'
import { useWorkspace } from '@/contexts/workspace-context'
import { listMembers, memberLabel, type Member } from '@/lib/api/members'
import { deleteFile, fmtSize, listFiles, uploadWorkspaceFile, type WorkspaceFile } from '@/lib/api/files'
import { gdriveLinks, gdriveStatus, gdriveUnlink, type DriveLink } from '@/lib/api/gdrive'
import { listDocs, type Doc } from '@/lib/api/docs'
import { DrivePanel } from '@/components/flowai/DrivePanel'
import { LockedOverlay, usePlanCap } from '@/components/flowai/LockedFeature'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const fmtWhen = (iso: string | null) => {
  if (!iso) return '-'
  const d = new Date(iso)
  return `${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`
}

// ── File-type classification → thumbnail badge (label + colour) ──────────────
type Kind = 'pdf' | 'doc' | 'sheet' | 'slides' | 'image' | 'video' | 'audio' | 'archive' | 'design' | 'code' | 'file'
const KIND_META: Record<Kind, { label: string; color: string; icon: string }> = {
  pdf: { label: 'PDF', color: '#ef4444', icon: 'doc' },
  doc: { label: 'DOC', color: '#3b82f6', icon: 'text' },
  sheet: { label: 'XLS', color: '#22c55e', icon: 'table' },
  slides: { label: 'PPT', color: '#f59e0b', icon: 'layers' },
  image: { label: 'IMG', color: '#ec4899', icon: 'image' },
  video: { label: 'VID', color: '#8b5cf6', icon: 'video' },
  audio: { label: 'AUD', color: '#14b8a6', icon: 'music' },
  archive: { label: 'ZIP', color: 'var(--warning)', icon: 'archive' },
  design: { label: 'FIG', color: '#a855f7', icon: 'design' },
  code: { label: 'DEV', color: '#0ea5e9', icon: 'code' },
  file: { label: 'FILE', color: 'var(--muted)', icon: 'doc' },
}
function kindOf(name: string, type: string | null): Kind {
  const ext = name.includes('.') ? name.split('.').pop()!.toLowerCase() : ''
  const t = type ?? ''
  if (ext === 'pdf' || t.includes('pdf')) return 'pdf'
  if (['doc', 'docx', 'rtf', 'odt', 'txt', 'md'].includes(ext) || t.includes('word')) return 'doc'
  if (['xls', 'xlsx', 'csv', 'ods'].includes(ext) || t.includes('sheet')) return 'sheet'
  if (['ppt', 'pptx', 'key', 'odp'].includes(ext) || t.includes('presentation')) return 'slides'
  if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'ico'].includes(ext) || t.startsWith('image/')) return 'image'
  if (['mp4', 'mov', 'webm', 'avi', 'mkv'].includes(ext) || t.startsWith('video/')) return 'video'
  if (['mp3', 'wav', 'ogg', 'flac', 'm4a'].includes(ext) || t.startsWith('audio/')) return 'audio'
  if (['zip', 'rar', '7z', 'tar', 'gz'].includes(ext)) return 'archive'
  if (['fig', 'sketch', 'xd', 'ai', 'psd'].includes(ext)) return 'design'
  if (['js', 'ts', 'tsx', 'jsx', 'py', 'go', 'rs', 'java', 'json', 'html', 'css'].includes(ext)) return 'code'
  return 'file'
}

const Thumb = ({ kind, size = 44 }: { kind: Kind; size?: number }) => {
  const m = KIND_META[kind]
  return (
    <div style={{
      width: size, height: size, borderRadius: size * 0.2, flexShrink: 0,
      background: `color-mix(in oklch, ${m.color} 12%, var(--surface-2))`, color: m.color,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      boxShadow: `0 1px 4px ${m.color}22`,
    }}><Icon name={m.icon} size={Math.round(size * 0.46)} /></div>
  )
}

// Google Drive brand glyph.
const GDriveIcon = ({ size = 14 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" style={{ flexShrink: 0 }}>
    <path d="M4.5 20.5L8 14.5H20L16.5 20.5H4.5Z" fill="#34A853" />
    <path d="M8 14.5L4.5 20.5L1 14.5L8 2.5H15L8 14.5Z" fill="#FBBC05" />
    <path d="M15 2.5L22 14.5H20H8L15 2.5Z" fill="#4285F4" />
  </svg>
)

type NavKey = 'all' | 'starred' | 'docs' | 'drive'
const STAR_KEY = (ws: string) => `flowai:starred-files:${ws}`

// A normalized row the grid/list both render (file, drive link, or doc).
interface Row {
  id: string
  name: string
  kind: Kind
  sizeBytes: number
  sizeLabel: string
  when: string
  whenSort: number
  ownerId: string | null
  ownerLabel: string
  href: string | null
  source: 'file' | 'drive' | 'doc'
  raw: WorkspaceFile | DriveLink | Doc
}

function NavItem({ icon, label, active, count, onClick, driveTint }: {
  icon: React.ReactNode; label: string; active: boolean; count?: number; onClick: () => void; driveTint?: boolean
}) {
  const [h, setH] = React.useState(false)
  const activeColor = driveTint ? '#4285F4' : 'var(--primary)'
  const activeBg = driveTint ? 'rgba(66,133,244,0.10)' : 'var(--primary-soft)'
  return (
    <button onClick={onClick} onMouseEnter={() => setH(true)} onMouseLeave={() => setH(false)}
      style={{ display: 'flex', alignItems: 'center', gap: 9, width: '100%', padding: '7px 12px', borderRadius: 8,
        fontSize: 13, fontWeight: active ? 600 : 400, textAlign: 'left', cursor: 'pointer', border: 'none',
        color: active ? activeColor : 'var(--fg-2)', background: active ? activeBg : h ? 'var(--surface-2)' : 'transparent', transition: 'background 120ms' }}>
      <span style={{ color: active ? activeColor : 'var(--muted)', display: 'flex', flexShrink: 0 }}>{icon}</span>
      <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{label}</span>
      {count != null && count > 0 && (
        <span style={{ fontSize: 10.5, fontWeight: 600, minWidth: 18, height: 16, padding: '0 5px', borderRadius: 999,
          display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
          background: active ? activeColor : 'var(--surface-3)', color: active ? 'white' : 'var(--muted)' }}>{count}</span>
      )}
    </button>
  )
}

function FileCard({ row, starred, onStar, onOpen, onDelete }: {
  row: Row; starred: boolean; onStar: () => void; onOpen: () => void; onDelete?: () => void
}) {
  const [h, setH] = React.useState(false)
  return (
    <div onMouseEnter={() => setH(true)} onMouseLeave={() => setH(false)} onClick={onOpen}
      style={{ position: 'relative', border: '1px solid var(--border)', borderRadius: 12, padding: 14, background: 'var(--surface)',
        cursor: 'pointer', transition: 'box-shadow 140ms, border-color 140ms, transform 140ms',
        boxShadow: h ? 'var(--shadow-md)' : 'var(--shadow-sm)', borderColor: h ? 'var(--border-strong)' : 'var(--border)',
        transform: h ? 'translateY(-1px)' : 'none' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
        <Thumb kind={row.kind} size={44} />
        <span style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.05em', textTransform: 'uppercase', color: KIND_META[row.kind].color, background: `color-mix(in oklch, ${KIND_META[row.kind].color} 12%, transparent)`, padding: '2px 7px', borderRadius: 999 }}>
          {KIND_META[row.kind].label}
        </span>
        <button onClick={e => { e.stopPropagation(); onStar() }} title={starred ? 'Unstar' : 'Star'}
          style={{ marginLeft: 'auto', color: starred ? '#f59e0b' : 'var(--muted-2)', display: 'flex', padding: 2, opacity: starred || h ? 1 : 0, transition: 'opacity 120ms' }}>
          <Icon name="star" size={15} style={starred ? { fill: '#f59e0b' } : undefined} />
        </button>
      </div>
      <div title={row.name} style={{ fontSize: 13.5, fontWeight: 600, lineHeight: 1.35, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginBottom: 4 }}>{row.name}</div>
      <div style={{ fontSize: 11.5, color: 'var(--muted)', display: 'flex', alignItems: 'center', gap: 5 }}>
        {row.source === 'drive' ? <GDriveIcon size={11} /> : row.ownerId && <Avatar name={row.ownerLabel} size="sm" style={{ width: 14, height: 14, fontSize: 7 }} />}
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{row.source === 'drive' ? 'Drive' : row.ownerLabel.split(' ')[0]}</span>
        <span>·</span>
        <span>{row.sizeLabel}</span>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 12, paddingTop: 10, borderTop: '1px solid var(--border)' }}>
        <span style={{ fontSize: 11, color: 'var(--muted-2)', flex: 1 }}>{row.when}</span>
        {row.href && (
          <a onClick={e => e.stopPropagation()} href={row.href} target="_blank" rel="noopener noreferrer" download={row.source === 'file' ? row.name : undefined}
            className="btn btn-ghost btn-icon btn-sm" style={{ height: 26, width: 26 }} title={row.source === 'file' ? 'Download' : 'Open'}>
            <Icon name={row.source === 'file' ? 'download' : 'external'} size={12} />
          </a>
        )}
        {onDelete && (
          <button onClick={e => { e.stopPropagation(); onDelete() }} className="btn btn-ghost btn-icon btn-sm" style={{ height: 26, width: 26, color: 'var(--danger)' }} title="Delete">
            <Icon name={row.source === 'drive' ? 'x' : 'trash'} size={12} />
          </button>
        )}
      </div>
    </div>
  )
}

const GRID_MIN = 'repeat(auto-fill, minmax(208px, 1fr))'

export function FilesScreen() {
  const { activeWorkspace } = useWorkspace()
  const wsId = activeWorkspace?.id
  const router = useRouter()
  const { push } = useToast()
  const { open } = useModal()

  const [files, setFiles] = React.useState<WorkspaceFile[]>([])
  const [links, setLinks] = React.useState<DriveLink[]>([])
  const [docs, setDocs] = React.useState<Doc[]>([])
  const [members, setMembers] = React.useState<Member[]>([])
  const [driveConnected, setDriveConnected] = React.useState(false)
  const [loading, setLoading] = React.useState(true)

  // Files syncing (Google Drive) is a paid capability - see plans.py caps.
  const { allowed: syncAllowed, loading: capLoading, requiredPlanName } = usePlanCap('files_sync')
  const syncLocked = !capLoading && !syncAllowed

  const [nav, setNav] = React.useState<NavKey>('all')
  const [view, setView] = React.useState<'grid' | 'list'>('grid')
  const [sortBy, setSortBy] = React.useState<'date' | 'name' | 'size'>('date')
  const [typeFilter, setTypeFilter] = React.useState<Kind | 'all'>('all')
  const [search, setSearch] = React.useState('')
  const [dragOver, setDragOver] = React.useState(false)
  const [uploading, setUploading] = React.useState<string[]>([])  // names currently uploading
  const [starred, setStarred] = React.useState<Set<string>>(new Set())
  const fileRef = React.useRef<HTMLInputElement>(null)

  const memberMap = React.useMemo(() => Object.fromEntries(members.map(m => [m.user_id, m])), [members])

  // Load starred IDs (per-user, per-workspace).
  React.useEffect(() => {
    if (!wsId) return
    try { setStarred(new Set(JSON.parse(localStorage.getItem(STAR_KEY(wsId)) || '[]'))) } catch { setStarred(new Set()) }
  }, [wsId])
  const toggleStar = (id: string) => {
    setStarred(prev => {
      const n = new Set(prev)
      n.has(id) ? n.delete(id) : n.add(id)
      if (wsId) try { localStorage.setItem(STAR_KEY(wsId), JSON.stringify([...n])) } catch { /* quota */ }
      push({ kind: 'success', title: prev.has(id) ? 'Removed from starred' : 'Added to starred' })
      return n
    })
  }

  const load = React.useCallback(() => {
    if (!wsId) return
    setLoading(true)
    Promise.allSettled([
      listFiles(wsId),
      gdriveLinks(wsId).catch(() => [] as DriveLink[]),
      listDocs(wsId).catch(() => [] as Doc[]),
      listMembers(wsId).catch(() => [] as Member[]),
      gdriveStatus().catch(() => ({ connected: false })),
    ]).then(([f, l, d, m, s]) => {
      if (f.status === 'fulfilled') setFiles(f.value)
      if (l.status === 'fulfilled') setLinks(l.value)
      if (d.status === 'fulfilled') setDocs(d.value)
      if (m.status === 'fulfilled') setMembers(m.value)
      if (s.status === 'fulfilled') setDriveConnected(!!s.value.connected)
      setLoading(false)
    })
  }, [wsId])
  React.useEffect(() => { load() }, [load])

  const uploadFiles = async (list: FileList | File[]) => {
    if (!wsId) return
    const arr = Array.from(list)
    setUploading(u => [...u, ...arr.map(f => f.name)])
    for (const f of arr) {
      try {
        const uploaded = await uploadWorkspaceFile(wsId, f)
        setFiles(prev => [uploaded, ...prev])
        push({ kind: 'success', title: `${f.name} uploaded` })
      } catch (e) {
        push({ kind: 'danger', title: `Could not upload ${f.name}`, msg: e instanceof Error ? e.message : undefined })
      } finally {
        setUploading(u => u.filter(n => n !== f.name))
      }
    }
  }

  const removeFile = async (f: WorkspaceFile) => {
    setFiles(fs => fs.filter(x => x.id !== f.id))
    try { await deleteFile(f.id) } catch { push({ kind: 'danger', title: 'Could not delete file' }); load() }
  }
  const unlink = async (l: DriveLink) => {
    setLinks(ls => ls.filter(x => x.id !== l.id))
    try { await gdriveUnlink(l.id) } catch { push({ kind: 'danger', title: 'Could not unlink' }); load() }
  }

  // ── Normalize everything into Rows ──
  const allRows: Row[] = React.useMemo(() => {
    const fileRows: Row[] = files.map(f => ({
      id: f.id, name: f.name, kind: kindOf(f.name, f.content_type), sizeBytes: f.size, sizeLabel: fmtSize(f.size),
      when: fmtWhen(f.created_at), whenSort: new Date(f.created_at).getTime(),
      ownerId: f.uploaded_by, ownerLabel: f.uploaded_by ? memberLabel(memberMap[f.uploaded_by]) : 'Someone',
      href: f.url, source: 'file', raw: f,
    }))
    const linkRows: Row[] = links.map(l => ({
      id: l.id, name: l.name, kind: l.is_google_doc ? 'doc' : kindOf(l.name, l.mime_type), sizeBytes: 0, sizeLabel: 'Drive',
      when: fmtWhen(l.modified_time || l.created_at), whenSort: new Date(l.modified_time || l.created_at || 0).getTime(),
      ownerId: null, ownerLabel: l.linked_by ?? 'A teammate', href: l.web_view_link, source: 'drive', raw: l,
    }))
    const docRows: Row[] = docs.map(d => ({
      id: d.id, name: d.title || 'Untitled', kind: 'doc', sizeBytes: 0, sizeLabel: 'FlowAI Doc',
      when: fmtWhen(d.updated_at || d.created_at), whenSort: new Date(d.updated_at || d.created_at).getTime(),
      ownerId: d.author_id, ownerLabel: d.author_id ? memberLabel(memberMap[d.author_id]) : 'FlowAI',
      href: null, source: 'doc', raw: d,
    }))
    return [...fileRows, ...linkRows, ...docRows]
  }, [files, links, docs, memberMap])

  const counts = React.useMemo(() => ({
    all: files.length + links.length,
    starred: allRows.filter(r => starred.has(r.id)).length,
    docs: docs.length,
    drive: links.length,
  }), [files.length, links.length, docs.length, allRows, starred])

  // Type-filter chips available in the current section.
  const rowsForNav = React.useMemo(() => {
    if (nav === 'starred') return allRows.filter(r => starred.has(r.id))
    if (nav === 'docs') return allRows.filter(r => r.source === 'doc')
    if (nav === 'drive') return allRows.filter(r => r.source === 'drive')
    return allRows.filter(r => r.source !== 'doc')  // "All files": uploads + drive
  }, [nav, allRows, starred])

  const availableKinds = React.useMemo(() => {
    const s = new Set<Kind>()
    rowsForNav.forEach(r => s.add(r.kind))
    return [...s]
  }, [rowsForNav])

  const rows = React.useMemo(() => {
    const q = search.trim().toLowerCase()
    return rowsForNav
      .filter(r => typeFilter === 'all' || r.kind === typeFilter)
      .filter(r => !q || r.name.toLowerCase().includes(q))
      .sort((a, b) => sortBy === 'name' ? a.name.localeCompare(b.name) : sortBy === 'size' ? b.sizeBytes - a.sizeBytes : b.whenSort - a.whenSort)
  }, [rowsForNav, typeFilter, search, sortBy])

  const openRow = (r: Row) => {
    if (r.source === 'doc') { router.push(`/w/${wsId}/docs?doc=${r.id}`); return }
    if (r.href) window.open(r.href, '_blank', 'noopener,noreferrer')
  }
  const deleteFor = (r: Row): (() => void) | undefined => {
    if (r.source === 'file') return () => removeFile(r.raw as WorkspaceFile)
    if (r.source === 'drive') return () => unlink(r.raw as DriveLink)
    return undefined
  }

  const navLabel = nav === 'all' ? 'All files' : nav === 'starred' ? 'Starred' : nav === 'docs' ? 'FlowAI Docs' : 'Google Drive'

  return (
    <div style={{ display: 'flex', flex: 1, minHeight: 0 }}
      onDragOver={e => { e.preventDefault(); setDragOver(true) }}
      onDragLeave={e => { if (e.currentTarget === e.target) setDragOver(false) }}
      onDrop={e => { e.preventDefault(); setDragOver(false); if (e.dataTransfer.files.length) uploadFiles(e.dataTransfer.files) }}>
      <input ref={fileRef} type="file" multiple style={{ display: 'none' }}
        onChange={e => { if (e.target.files) uploadFiles(e.target.files); e.currentTarget.value = '' }} />

      {/* ── Left sub-nav ── */}
      <div style={{ width: 220, borderRight: '1px solid var(--border)', display: 'flex', flexDirection: 'column', minHeight: 0, flexShrink: 0, background: 'var(--surface)' }}>
        <div style={{ padding: '14px 12px 8px' }}>
          <Dropdown width={196} align="left" trigger={({ toggle }) => (
            <button onClick={toggle} disabled={!wsId} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 7, padding: '9px 14px',
              background: 'var(--primary)', color: '#fff', borderRadius: 22, fontSize: 13.5, fontWeight: 700,
              boxShadow: '0 2px 12px rgba(22,163,74,0.30)', cursor: wsId ? 'pointer' : 'not-allowed' }}>
              <Icon name="plus" size={15} /> New <Icon name="chevron_d" size={11} style={{ marginLeft: 'auto', opacity: 0.7 }} />
            </button>
          )}>
            <MenuItem icon="arrow_u" label="Upload file" onClick={() => fileRef.current?.click()} />
            <MenuItem icon={syncLocked ? 'lock' : 'external'} label="Browse Google Drive"
              kind={syncLocked ? requiredPlanName : undefined}
              onClick={() => syncLocked ? router.push(`/w/${wsId}/billing`)
                : driveConnected ? open(<DrivePanel onDisconnected={load} />) : router.push(`/w/${wsId}/integrations`)} />
            <MenuItem icon="doc" label="New FlowAI Doc" onClick={() => router.push(`/w/${wsId}/docs?new=1`)} />
          </Dropdown>
        </div>
        <div style={{ flex: 1, overflowY: 'auto', padding: '0 8px 12px', display: 'flex', flexDirection: 'column', gap: 2 }}>
          <NavItem icon={<Icon name="layers" size={15} />} label="All files" active={nav === 'all'} count={counts.all} onClick={() => { setNav('all'); setTypeFilter('all') }} />
          <NavItem icon={<Icon name="star" size={15} />} label="Starred" active={nav === 'starred'} count={counts.starred} onClick={() => { setNav('starred'); setTypeFilter('all') }} />
          <NavItem icon={<Icon name="sparkles" size={15} />} label="FlowAI Docs" active={nav === 'docs'} count={counts.docs} onClick={() => { setNav('docs'); setTypeFilter('all') }} />
          <div style={{ height: 1, background: 'var(--border)', margin: '10px 4px' }} />
          <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--muted-2)', padding: '4px 8px 6px', display: 'flex', alignItems: 'center', gap: 5 }}>
            <GDriveIcon size={11} /> Google Drive
          </div>
          <NavItem icon={<Icon name={syncLocked ? 'lock' : 'folder'} size={15} />} driveTint label="Drive files"
            active={nav === 'drive'} count={syncLocked ? undefined : counts.drive}
            onClick={() => { setNav('drive'); setTypeFilter('all') }} />
          {syncLocked ? (
            <button onClick={() => router.push(`/w/${wsId}/billing`)} style={{ fontSize: 11.5, color: 'var(--primary)', padding: '6px 12px', textAlign: 'left', cursor: 'pointer', width: '100%', fontWeight: 500 }}>
              Unlock with {requiredPlanName} →
            </button>
          ) : !driveConnected && (
            <button onClick={() => router.push(`/w/${wsId}/integrations`)} style={{ fontSize: 11.5, color: 'var(--muted)', padding: '6px 12px', textAlign: 'left', cursor: 'pointer', width: '100%' }}>
              Connect in Integrations →
            </button>
          )}
        </div>
        <div style={{ padding: '10px 14px', borderTop: '1px solid var(--border)', fontSize: 11, color: 'var(--muted)' }}>
          {fmtSize(files.reduce((s, f) => s + f.size, 0))} used · {counts.all} item{counts.all === 1 ? '' : 's'}
        </div>
      </div>

      {/* ── Main ── */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', minWidth: 0 }}>
        {/* Toolbar */}
        <div className="toolbar-scroll" style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '12px 20px', borderBottom: '1px solid var(--border)', flexShrink: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 13, flex: 1, minWidth: 0, marginRight: 8 }}>
            <span style={{ color: 'var(--muted)' }}>Files</span>
            <Icon name="chevron_r" size={12} style={{ opacity: 0.4 }} />
            <span style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{navLabel}</span>
            <span style={{ fontSize: 12, color: 'var(--muted-2)', marginLeft: 4 }}>· {rows.length}</span>
          </div>
          <div className="input" style={{ height: 32, width: 200, flexShrink: 0 }}>
            <Icon name="search" size={13} style={{ color: 'var(--muted)', marginRight: 6 }} />
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search files…" style={{ fontSize: 12.5 }} />
          </div>
          <div style={{ width: 120, flexShrink: 0 }}>
            <Select value={sortBy} onChange={v => setSortBy(v as 'date' | 'name' | 'size')} ariaLabel="Sort files"
              options={[{ value: 'date', label: 'Date' }, { value: 'name', label: 'Name' }, { value: 'size', label: 'Size' }]} />
          </div>
          <div style={{ display: 'flex', border: '1px solid var(--border)', borderRadius: 8, overflow: 'hidden', flexShrink: 0 }}>
            {(['grid', 'list'] as const).map(v => (
              <button key={v} onClick={() => setView(v)} title={`${v} view`}
                style={{ width: 32, height: 32, display: 'flex', alignItems: 'center', justifyContent: 'center',
                  background: view === v ? 'var(--primary-soft)' : 'var(--surface)', color: view === v ? 'var(--primary)' : 'var(--muted)', transition: 'all 120ms' }}>
                <Icon name={v === 'grid' ? 'card' : 'list'} size={14} />
              </button>
            ))}
          </div>
        </div>

        {/* Type-filter chips */}
        {availableKinds.length > 1 && (
          <div className="toolbar-scroll" style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '12px 20px 0' }}>
            {(['all', ...availableKinds] as const).map(k => {
              const active = typeFilter === k
              const label = k === 'all' ? 'All types' : KIND_META[k as Kind].label
              return (
                <button key={k} onClick={() => setTypeFilter(k as Kind | 'all')}
                  style={{ padding: '5px 12px', borderRadius: 999, fontSize: 12, fontWeight: 500, whiteSpace: 'nowrap', flexShrink: 0,
                    border: `1px solid ${active ? 'var(--primary)' : 'var(--border)'}`,
                    background: active ? 'var(--primary-soft)' : 'var(--surface)', color: active ? 'var(--primary)' : 'var(--fg-2)', cursor: 'pointer', transition: 'all 120ms' }}>
                  {label}
                </button>
              )
            })}
          </div>
        )}

        {/* Content */}
        <div style={{ flex: 1, overflowY: 'auto', padding: 20, position: 'relative' }}>
          {dragOver && (
            <div style={{ position: 'absolute', inset: 12, border: '2px dashed var(--primary)', borderRadius: 16, background: 'color-mix(in oklch, var(--primary-soft) 80%, transparent)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 5, pointerEvents: 'none' }}>
              <div style={{ textAlign: 'center', color: 'var(--primary)', fontWeight: 600 }}>
                <div style={{ fontSize: 34, marginBottom: 6 }}>📥</div>Drop to upload to the team
              </div>
            </div>
          )}

          {/* Uploading progress rows */}
          {uploading.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 16 }}>
              {uploading.map((name, i) => (
                <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 14px', border: '1px solid var(--border)', borderRadius: 10, background: 'var(--surface-2)' }}>
                  <span className="spinner" />
                  <span style={{ flex: 1, fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</span>
                  <div style={{ width: 120, height: 6, borderRadius: 999, background: 'var(--surface-3)', overflow: 'hidden' }}>
                    <div className="shimmer" style={{ height: '100%', width: '70%', borderRadius: 999, background: 'var(--ai-grad)' }} />
                  </div>
                  <span style={{ fontSize: 11.5, color: 'var(--muted)' }}>Uploading…</span>
                </div>
              ))}
            </div>
          )}

          {nav === 'drive' && syncLocked ? (
            <LockedOverlay
              requiredPlanName={requiredPlanName}
              title="Files syncing is a paid feature"
              description={`Connect Google Drive and keep files in sync with your workspace - search Drive, link files alongside uploads, and open them without leaving FlowAI. Available on ${requiredPlanName} and above.`}
            >
              {/* Inert, blurred placeholder of the Drive grid (no invented file data). */}
              <div style={{ display: 'grid', gridTemplateColumns: GRID_MIN, gap: 12 }}>
                {Array.from({ length: 8 }).map((_, i) => (
                  <div key={i} style={{ height: 148, borderRadius: 12, border: '1px solid var(--border)', background: 'var(--surface-2)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
                    <GDriveIcon size={26} />
                    <div style={{ width: '60%', height: 9, borderRadius: 999, background: 'var(--border)' }} />
                    <div style={{ width: '38%', height: 7, borderRadius: 999, background: 'var(--border)' }} />
                  </div>
                ))}
              </div>
            </LockedOverlay>
          ) : loading ? (
            view === 'grid' ? (
              <div style={{ display: 'grid', gridTemplateColumns: GRID_MIN, gap: 12 }}>
                {Array.from({ length: 8 }).map((_, i) => <div key={i} className="skeleton" style={{ height: 148, borderRadius: 12 }} />)}
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {Array.from({ length: 6 }).map((_, i) => <div key={i} className="skeleton" style={{ height: 48, borderRadius: 10 }} />)}
              </div>
            )
          ) : rows.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '64px 20px', color: 'var(--muted)' }}>
              <div style={{ fontSize: 40, marginBottom: 12 }}>{nav === 'starred' ? '⭐' : nav === 'docs' ? '📝' : nav === 'drive' ? '🔗' : '📂'}</div>
              <div style={{ fontSize: 15, fontWeight: 600, color: 'var(--fg)', marginBottom: 4 }}>
                {search ? 'No files match your search'
                  : nav === 'starred' ? 'No starred files yet'
                  : nav === 'docs' ? 'No FlowAI Docs yet'
                  : nav === 'drive' ? (driveConnected ? 'Nothing linked from Drive' : 'Google Drive not connected')
                  : 'No files shared yet'}
              </div>
              <div style={{ fontSize: 13 }}>
                {search ? 'Try a different search term.'
                  : nav === 'starred' ? 'Star files to find them fast.'
                  : nav === 'docs' ? 'Create one from the New menu.'
                  : nav === 'drive' ? (driveConnected ? 'Open Browse Google Drive to link files.' : 'Connect it in Integrations.')
                  : 'Upload a file or drag & drop it anywhere here.'}
              </div>
              {nav === 'all' && !search && (
                <button className="btn btn-primary btn-sm" style={{ marginTop: 14 }} onClick={() => fileRef.current?.click()}>
                  <Icon name="plus" size={12} /> Upload file
                </button>
              )}
            </div>
          ) : view === 'grid' ? (
            <div style={{ display: 'grid', gridTemplateColumns: GRID_MIN, gap: 12 }}>
              {rows.map(r => (
                <FileCard key={r.id} row={r} starred={starred.has(r.id)} onStar={() => toggleStar(r.id)} onOpen={() => openRow(r)} onDelete={deleteFor(r)} />
              ))}
            </div>
          ) : (
            <div style={{ border: '1px solid var(--border)', borderRadius: 12, overflow: 'hidden' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'minmax(200px,2fr) 1fr 130px 90px 44px 44px', gap: 8, padding: '9px 16px', background: 'var(--surface-2)', borderBottom: '1px solid var(--border)', fontSize: 10.5, fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: 'var(--muted)' }}>
                <span>Name</span><span>Owner</span><span>Modified</span><span>Size</span><span /><span />
              </div>
              {rows.map((r, i) => {
                const del = deleteFor(r)
                return (
                  <div key={r.id} onClick={() => openRow(r)} style={{ display: 'grid', gridTemplateColumns: 'minmax(200px,2fr) 1fr 130px 90px 44px 44px', gap: 8, alignItems: 'center', padding: '9px 16px', borderTop: i ? '1px solid var(--border)' : undefined, fontSize: 13, cursor: 'pointer' }}
                    onMouseEnter={e => (e.currentTarget.style.background = 'var(--surface-2)')} onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                      <Thumb kind={r.kind} size={30} />
                      <span style={{ fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.name}</span>
                      <button onClick={e => { e.stopPropagation(); toggleStar(r.id) }} style={{ color: starred.has(r.id) ? '#f59e0b' : 'var(--muted-2)', display: 'flex' }} title="Star">
                        <Icon name="star" size={13} style={starred.has(r.id) ? { fill: '#f59e0b' } : undefined} />
                      </button>
                    </div>
                    <span style={{ color: 'var(--muted)', display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                      {r.source === 'drive' ? <GDriveIcon size={12} /> : r.ownerId && <Avatar name={r.ownerLabel} size="sm" style={{ width: 18, height: 18, fontSize: 8 }} />}
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.ownerLabel}</span>
                    </span>
                    <span style={{ color: 'var(--muted)' }}>{r.when}</span>
                    <span style={{ color: 'var(--muted)' }}>{r.sizeLabel}</span>
                    <span onClick={e => e.stopPropagation()}>
                      {r.href && (
                        <a href={r.href} target="_blank" rel="noopener noreferrer" download={r.source === 'file' ? r.name : undefined} className="btn btn-ghost btn-icon btn-sm" style={{ width: 30, height: 28 }} title={r.source === 'file' ? 'Download' : 'Open'}>
                          <Icon name={r.source === 'file' ? 'download' : 'external'} size={12} />
                        </a>
                      )}
                    </span>
                    <span onClick={e => e.stopPropagation()}>
                      {del && <button onClick={del} className="btn btn-ghost btn-icon btn-sm" style={{ width: 30, height: 28, color: 'var(--danger)' }} title="Delete"><Icon name={r.source === 'drive' ? 'x' : 'trash'} size={12} /></button>}
                    </span>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
