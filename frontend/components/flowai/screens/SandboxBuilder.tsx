'use client'

// AI Code - a mirror of Kodr (github.com/trishan9/Kodr): describe an app, and a
// GPT-4.1 agent writes it into a live Next.js 15 + shadcn E2B sandbox using
// terminal / createOrUpdateFiles / readFiles. The sandbox's dev server hot-reloads,
// so Preview is a real running Next.js app (not an in-browser bundler).
// Layout: chat rail · [Preview | Code] with a file tree + highlighted code view.

import React from 'react'
import Prism from 'prismjs'
import 'prismjs/components/prism-javascript'
import 'prismjs/components/prism-jsx'
import 'prismjs/components/prism-typescript'
import 'prismjs/components/prism-tsx'
import 'prismjs/components/prism-json'
import 'prismjs/components/prism-css'
import '@/components/flowai/code-theme.css'

import { Icon, Badge } from '@/components/flowai/primitives'
import { useToast, useModal } from '@/components/flowai/overlays'
import { ConfirmDialog } from '@/components/flowai/modals'
import { useWorkspace } from '@/contexts/workspace-context'
import { uploadWorkspaceFile } from '@/lib/api/files'
import {
  sandboxStatus, listCodeProjects, getCodeProject, createCodeProject, sendCodeMessage, deleteCodeProject,
  downloadCodebase, exportToGithub, convertFilesToTreeItems,
  type SandboxStatus, type CodeProjectSummary, type CodeProjectDetail, type CodeMessage,
  type FileCollection, type TreeItem,
} from '@/lib/api/aicode'

// Kodr's PROJECT_TEMPLATES - icons, never emojis.
const TEMPLATES = [
  { icon: 'video', title: 'Netflix clone', hint: 'Streaming home', prompt: 'Build a Netflix-style homepage with a hero banner (use a nice, dark-mode compatible gradient here), movie sections, responsive cards, and a modal for viewing details using mock data and local state. Use dark mode.' },
  { icon: 'chart', title: 'Admin dashboard', hint: 'Stats & tables', prompt: 'Create an admin dashboard with a sidebar, stat cards, a chart placeholder, and a basic table with filter and pagination using local state. Use clear visual grouping and balance in your design for a modern, professional look.' },
  { icon: 'todo', title: 'Kanban board', hint: 'Drag & drop', prompt: 'Build a kanban board with drag-and-drop and support for adding and removing tasks with local state. Use consistent spacing, column widths, and hover effects for a polished UI.' },
  { icon: 'folder', title: 'File manager', hint: 'Folders & grid', prompt: 'Build a file manager with folder list, file grid, and options to rename or delete items using mock data and local state. Focus on spacing, clear icons, and visual distinction between folders and files.' },
  { icon: 'play', title: 'YouTube clone', hint: 'Video grid', prompt: 'Build a YouTube-style homepage with mock video thumbnails, a category sidebar, and a modal preview with title and description using local state. Ensure clean alignment and a well-organized grid layout.' },
  { icon: 'card', title: 'Store page', hint: 'Cart & filters', prompt: 'Build a store page with category filters, a product grid, and local cart logic to add and remove items. Focus on clear typography, spacing, and button states for a great e-commerce UI.' },
  { icon: 'home', title: 'Airbnb clone', hint: 'Listings', prompt: 'Build an Airbnb-style listings grid with mock data, filter sidebar, and a modal with property details using local state. Use card spacing, soft shadows, and clean layout for a welcoming design.' },
  { icon: 'mic', title: 'Spotify clone', hint: 'Music player', prompt: 'Build a Spotify-style music player with a sidebar for playlists, a main area for song details, and playback controls. Use local state for playback and song selection. Use dark mode.' },
]

const MAX_SEGMENTS = 4
const langOf = (filename: string) => {
  const e = filename.split('.').pop()?.toLowerCase() || 'text'
  return e === 'ts' ? 'typescript' : e === 'js' ? 'javascript' : e
}
const fileSlug = (t: string) => (t.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'app')

// File-type accents for the tree, so the file list is scannable at a glance.
const EXT_COLOR: Record<string, string> = {
  tsx: '#61dafb', ts: '#3178c6', jsx: '#61dafb', js: '#f1e05a', json: '#8b949e',
  css: '#a855f7', md: '#9fb0a8', mjs: '#f1e05a', html: '#e34c26',
}
const extOf = (p: string) => p.split('.').pop()?.toLowerCase() || ''

// ── Prism code view (with line-number gutter) ────────────────────────────────
const CODE_FS = 12.5
const CODE_LH = 1.7

function CodeView({ code, lang }: { code: string; lang: string }) {
  const html = React.useMemo(() => {
    const grammar = Prism.languages[lang] || Prism.languages.tsx || Prism.languages.javascript
    try { return Prism.highlight(code, grammar, lang) } catch { return null }
  }, [code, lang])
  const cls = `language-${lang}`
  const lineCount = React.useMemo(() => code.split('\n').length, [code])

  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', minWidth: 'min-content' }}>
      <div aria-hidden style={{
        flexShrink: 0, padding: '14px 12px 14px 16px', textAlign: 'right', userSelect: 'none',
        fontFamily: 'var(--font-mono)', fontSize: CODE_FS, lineHeight: CODE_LH, color: '#4b5563',
        borderRight: '1px solid #1b222c', position: 'sticky', left: 0, background: '#0d1117',
      }}>
        {Array.from({ length: lineCount }, (_, i) => <div key={i}>{i + 1}</div>)}
      </div>
      <pre className={cls} style={{ margin: 0, padding: '14px 18px', fontSize: CODE_FS, lineHeight: CODE_LH, flex: 1 }}>
        {html ? <code className={cls} dangerouslySetInnerHTML={{ __html: html }} /> : <code className={cls}>{code}</code>}
      </pre>
    </div>
  )
}

// ── File tree ────────────────────────────────────────────────────────────────
function TreeNode({ item, parentPath, selected, onSelect, depth }: {
  item: TreeItem; parentPath: string; selected: string | null; onSelect: (p: string) => void; depth: number
}) {
  const [name, ...children] = Array.isArray(item) ? item : [item]
  const path = parentPath ? `${parentPath}/${name}` : (name as string)
  const [open, setOpen] = React.useState(true)

  if (!children.length) {
    const isSel = selected === path
    const dot = EXT_COLOR[extOf(name as string)] || 'var(--muted-2)'
    return (
      <button onClick={() => onSelect(path)}
        style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%', textAlign: 'left', padding: '5px 8px', paddingLeft: 10 + depth * 12, borderRadius: 6, fontSize: 12.5, cursor: 'pointer', background: isSel ? 'var(--primary-soft)' : 'transparent', color: isSel ? 'var(--primary)' : 'var(--fg-2)', fontWeight: isSel ? 600 : 400 }}
        onMouseEnter={e => { if (!isSel) (e.currentTarget as HTMLButtonElement).style.background = 'var(--surface-2)' }}
        onMouseLeave={e => { if (!isSel) (e.currentTarget as HTMLButtonElement).style.background = 'transparent' }}>
        <span style={{ width: 6, height: 6, borderRadius: 2, background: dot, flexShrink: 0 }} />
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name as string}</span>
      </button>
    )
  }
  return (
    <div>
      <button onClick={() => setOpen(o => !o)}
        style={{ display: 'flex', alignItems: 'center', gap: 6, width: '100%', textAlign: 'left', padding: '4px 8px', paddingLeft: 8 + depth * 12, borderRadius: 6, fontSize: 12, cursor: 'pointer', background: 'transparent', color: 'var(--fg-2)', fontWeight: 500 }}>
        <Icon name={open ? 'chevron_d' : 'chevron_r'} size={10} style={{ flexShrink: 0 }} />
        <Icon name="folder" size={11} style={{ flexShrink: 0, opacity: 0.8 }} />
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name as string}</span>
      </button>
      {open && children.map((c, i) => (
        <TreeNode key={i} item={c} parentPath={path} selected={selected} onSelect={onSelect} depth={depth + 1} />
      ))}
    </div>
  )
}

function FileBreadcrumb({ filePath }: { filePath: string }) {
  const segs = filePath.split('/')
  const shown = segs.length <= MAX_SEGMENTS ? segs : [segs[0], '…', segs[segs.length - 1]]
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12, minWidth: 0 }}>
      {shown.map((s, i) => (
        <React.Fragment key={i}>
          {i > 0 && <span style={{ color: 'var(--muted-2)' }}>/</span>}
          <span style={{ color: i === shown.length - 1 ? 'var(--fg)' : 'var(--muted)', fontWeight: i === shown.length - 1 ? 600 : 400, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s}</span>
        </React.Fragment>
      ))}
    </div>
  )
}

function FileExplorer({ files }: { files: FileCollection }) {
  const paths = React.useMemo(() => Object.keys(files).sort(), [files])
  const tree = React.useMemo(() => convertFilesToTreeItems(files), [files])
  const [selected, setSelected] = React.useState<string | null>(paths[0] ?? null)
  const [copied, setCopied] = React.useState(false)
  React.useEffect(() => { if (!selected || !files[selected]) setSelected(paths[0] ?? null) }, [paths, selected, files])

  if (paths.length === 0) return <Center>No files yet - the agent writes them as it builds.</Center>

  const code = selected ? files[selected] ?? '' : ''
  const lang = langOf(selected || '')
  const lines = code ? code.split('\n').length : 0
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '236px 1fr', height: '100%', minHeight: 0 }}>
      {/* Tree */}
      <div style={{ borderRight: '1px solid var(--border)', display: 'flex', flexDirection: 'column', minHeight: 0, background: 'var(--surface)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '10px 12px', borderBottom: '1px solid var(--border)' }}>
          <Icon name="folder" size={12} style={{ color: 'var(--muted)' }} />
          <span style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--muted)' }}>Files</span>
          <span className="spacer" />
          <span className="mono" style={{ fontSize: 10.5, color: 'var(--muted)', background: 'var(--surface-2)', padding: '1px 7px', borderRadius: 999 }}>{paths.length}</span>
        </div>
        <div style={{ flex: 1, overflowY: 'auto', padding: 8 }}>
          {tree.map((t, i) => <TreeNode key={i} item={t} parentPath="" selected={selected} onSelect={setSelected} depth={0} />)}
        </div>
      </div>

      {/* Editor */}
      <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0, minHeight: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '9px 14px', borderBottom: '1px solid #1b222c', background: '#0d1117' }}>
          {selected && (
            <>
              <span style={{ width: 7, height: 7, borderRadius: 2, background: EXT_COLOR[extOf(selected)] || '#8b949e', flexShrink: 0 }} />
              <div style={{ color: '#c9d1d9', minWidth: 0 }}><FileBreadcrumb filePath={selected} /></div>
            </>
          )}
          <span className="spacer" />
          <span className="mono" style={{ fontSize: 10.5, color: '#6e7681' }}>{lines} lines</span>
          <span className="mono" style={{ fontSize: 10, color: '#8b949e', background: '#161b22', border: '1px solid #21262d', padding: '2px 7px', borderRadius: 5, textTransform: 'uppercase' }}>{lang}</span>
          <button onClick={() => { navigator.clipboard?.writeText(code); setCopied(true); setTimeout(() => setCopied(false), 1400) }}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11.5, padding: '4px 9px', borderRadius: 6, cursor: 'pointer', border: '1px solid #21262d', background: '#161b22', color: copied ? '#3fb950' : '#c9d1d9' }}>
            <Icon name={copied ? 'check' : 'copy'} size={11} /> {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
        <div style={{ flex: 1, overflow: 'auto', background: '#0d1117' }}>
          <CodeView code={code} lang={lang} />
        </div>
      </div>
    </div>
  )
}

// ── Preview ──────────────────────────────────────────────────────────────────
function PreviewPane({ url }: { url: string | null }) {
  const { push } = useToast()
  const [key, setKey] = React.useState(0)
  if (!url) return <Center>Run a build to get a live preview.</Center>
  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px', borderBottom: '1px solid var(--border)', background: 'var(--surface)' }}>
        <button className="btn btn-sm btn-icon" style={{ height: 30, width: 30, flexShrink: 0 }} title="Refresh" onClick={() => setKey(k => k + 1)}><Icon name="refresh" size={12} /></button>
        <button className="btn btn-sm" style={{ flex: 1, height: 30, justifyContent: 'flex-start', fontWeight: 400, minWidth: 0 }}
          onClick={() => { navigator.clipboard?.writeText(url); push({ kind: 'success', title: 'Link copied' }) }}>
          <span className="mono" style={{ fontSize: 11.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{url}</span>
        </button>
        <a className="btn btn-sm btn-icon" style={{ height: 30, width: 30, flexShrink: 0 }} href={url} target="_blank" rel="noreferrer" title="Open in new tab"><Icon name="external" size={12} /></a>
      </div>
      <iframe key={key} src={url} loading="lazy" sandbox="allow-forms allow-scripts allow-same-origin allow-popups"
        style={{ flex: 1, width: '100%', border: 'none', background: 'var(--surface)' }} />
    </div>
  )
}

const Center = ({ children }: { children: React.ReactNode }) => (
  <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--muted)', fontSize: 13, padding: 24, textAlign: 'center' }}>{children}</div>
)

// ── Push to GitHub ───────────────────────────────────────────────────────────
function GithubExportModal({ projectId, defaultName }: { projectId: string; defaultName: string }) {
  const { close } = useModal()
  const { push } = useToast()
  const [name, setName] = React.useState(fileSlug(defaultName))
  const [priv, setPriv] = React.useState(true)
  const [busy, setBusy] = React.useState(false)
  const [done, setDone] = React.useState<{ html_url: string; full_name: string; files: number } | null>(null)

  const run = async () => {
    if (!name.trim() || busy) return
    setBusy(true)
    try { setDone(await exportToGithub(projectId, name.trim(), priv)) }
    catch (e) { push({ kind: 'danger', title: 'Export failed', msg: e instanceof Error ? e.message : undefined }) }
    finally { setBusy(false) }
  }

  return (
    <div className="modal" style={{ width: 460, maxWidth: '94vw' }}>
      <div className="modal-header">
        <div>
          <h3 className="modal-title">Push to GitHub</h3>
          <div className="modal-sub">Creates a brand-new repository with the full codebase in one commit.</div>
        </div>
      </div>
      {done ? (
        <div style={{ padding: 20, textAlign: 'center' }}>
          <div style={{ width: 44, height: 44, borderRadius: 12, background: 'var(--success-soft, var(--surface-2))', color: 'var(--success, var(--primary))', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', marginBottom: 10 }}><Icon name="check" size={20} stroke={3} /></div>
          <div style={{ fontSize: 14.5, fontWeight: 600 }}>Pushed {done.files} files</div>
          <div className="mono" style={{ fontSize: 12, color: 'var(--muted)', margin: '4px 0 14px' }}>{done.full_name}</div>
          <a className="btn btn-primary btn-sm" href={done.html_url} target="_blank" rel="noreferrer"><Icon name="external" size={12} /> Open repository</a>
        </div>
      ) : (
        <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--fg-2)', marginBottom: 6 }}>Repository name</div>
            <input value={name} onChange={e => setName(e.target.value)} autoFocus
              style={{ width: '100%', height: 36, padding: '0 12px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--surface)', fontSize: 13.5, fontFamily: 'var(--font-mono)', outline: 'none' }} />
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer' }}>
            <button onClick={() => setPriv(p => !p)} type="button"
              style={{ width: 38, height: 22, borderRadius: 999, padding: 2, cursor: 'pointer', border: 'none', background: priv ? 'var(--primary)' : 'var(--border-strong)', display: 'flex', justifyContent: priv ? 'flex-end' : 'flex-start' }}>
              <span style={{ width: 18, height: 18, borderRadius: 999, background: 'var(--surface)', display: 'block' }} />
            </button>
            <span style={{ fontSize: 13 }}>Private repository</span>
          </label>
          <div style={{ fontSize: 11.5, color: 'var(--muted)', lineHeight: 1.5 }}>
            Uses your connected GitHub account. Connect it in Integrations if this fails.
          </div>
        </div>
      )}
      <div className="modal-footer">
        <button className="btn btn-sm" onClick={close}>{done ? 'Close' : 'Cancel'}</button>
        {!done && (
          <button className="btn btn-primary btn-sm" onClick={run} disabled={busy || !name.trim()}>
            {busy ? <span className="spinner" style={{ borderTopColor: 'white' }} /> : <Icon name="github" size={12} />} Create repo
          </button>
        )}
      </div>
    </div>
  )
}

function ExportMenu({ projectId, projectName }: { projectId: string; projectName: string }) {
  const { push } = useToast()
  const { open } = useModal()
  const wsId = useWorkspace().activeWorkspace?.id
  const [openMenu, setOpenMenu] = React.useState(false)
  const [busy, setBusy] = React.useState<string | null>(null)

  const zip = async () => {
    setBusy('zip')
    try {
      const blob = await downloadCodebase(projectId)
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url; a.download = `${fileSlug(projectName)}.zip`
      document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url)
    } catch (e) { push({ kind: 'danger', title: 'Download failed', msg: e instanceof Error ? e.message : undefined }) }
    finally { setBusy(null); setOpenMenu(false) }
  }
  const toFiles = async () => {
    if (!wsId) return
    setBusy('files')
    try {
      const blob = await downloadCodebase(projectId)
      await uploadWorkspaceFile(wsId, new File([blob], `${fileSlug(projectName)}.zip`, { type: 'application/zip' }))
      push({ kind: 'success', title: 'Saved to Files' })
    } catch (e) { push({ kind: 'danger', title: 'Could not save', msg: e instanceof Error ? e.message : undefined }) }
    finally { setBusy(null); setOpenMenu(false) }
  }

  const Item = ({ ic, label, k, fn }: { ic: string; label: string; k: string; fn: () => void }) => (
    <button onClick={fn} disabled={!!busy}
      style={{ display: 'flex', alignItems: 'center', gap: 9, width: '100%', padding: '8px 10px', borderRadius: 7, fontSize: 12.5, textAlign: 'left', background: 'transparent' }}
      onMouseEnter={e => (e.currentTarget as HTMLButtonElement).style.background = 'var(--surface-2)'}
      onMouseLeave={e => (e.currentTarget as HTMLButtonElement).style.background = 'transparent'}>
      {busy === k ? <span className="spinner" style={{ width: 12, height: 12 }} /> : <Icon name={ic} size={13} style={{ color: 'var(--muted)' }} />} {label}
    </button>
  )

  return (
    <div style={{ position: 'relative' }}>
      <button className="btn btn-sm" style={{ height: 32, flexShrink: 0 }} onClick={() => setOpenMenu(o => !o)}><Icon name="download" size={12} /> Export</button>
      {openMenu && (
        <>
          <div style={{ position: 'fixed', inset: 0, zIndex: 30 }} onClick={() => setOpenMenu(false)} />
          <div style={{ position: 'absolute', top: 'calc(100% + 6px)', right: 0, width: 232, background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, boxShadow: 'var(--shadow-lg)', zIndex: 40, padding: 6 }}>
            <Item ic="download" label="Download .zip" k="zip" fn={zip} />
            <Item ic="folder" label="Save to FlowAI Files" k="files" fn={toFiles} />
            <div style={{ height: 1, background: 'var(--border)', margin: '4px 0' }} />
            <Item ic="github" label="Push to new GitHub repo" k="gh" fn={() => { setOpenMenu(false); open(<GithubExportModal projectId={projectId} defaultName={projectName} />) }} />
          </div>
        </>
      )}
    </div>
  )
}

// ── Screen ───────────────────────────────────────────────────────────────────
export function SandboxBuilderScreen() {
  const wsId = useWorkspace().activeWorkspace?.id
  const { push } = useToast()
  const { open } = useModal()

  const [status, setStatus] = React.useState<SandboxStatus | null>(null)
  const [projects, setProjects] = React.useState<CodeProjectSummary[]>([])
  const [project, setProject] = React.useState<CodeProjectDetail | null>(null)
  const [prompt, setPrompt] = React.useState('')
  const [draft, setDraft] = React.useState('')
  const [busy, setBusy] = React.useState(false)
  const [tab, setTab] = React.useState<'preview' | 'code'>('preview')
  const [activeFragment, setActiveFragment] = React.useState<CodeMessage | null>(null)
  const [query, setQuery] = React.useState('')
  const shownProjects = React.useMemo(
    () => (query.trim() ? projects.filter(p => p.name.toLowerCase().includes(query.trim().toLowerCase())) : projects),
    [projects, query],
  )

  React.useEffect(() => { sandboxStatus().then(setStatus).catch(() => setStatus(null)) }, [])
  const loadProjects = React.useCallback(() => {
    if (!wsId) return
    listCodeProjects(wsId).then(setProjects).catch(() => setProjects([]))
  }, [wsId])
  React.useEffect(() => { loadProjects() }, [loadProjects])

  const pending = !!project?.messages.some(m => m.status === 'pending')

  React.useEffect(() => {
    if (!project || !pending) return
    const id = project.id
    const t = setInterval(async () => {
      try {
        const p = await getCodeProject(id)
        setProject(p)
        const last = [...p.messages].reverse().find(m => m.role === 'ASSISTANT' && m.status === 'done' && m.sandbox_url)
        if (last) setActiveFragment(last)
      } catch { /* keep polling */ }
    }, 2500)
    return () => clearInterval(t)
  }, [project, pending])

  const openProject = async (id: string) => {
    try {
      const p = await getCodeProject(id)
      setProject(p)
      setActiveFragment([...p.messages].reverse().find(m => m.role === 'ASSISTANT' && m.sandbox_url) ?? null)
      setTab('preview')
    } catch (e) { push({ kind: 'danger', title: 'Could not open project', msg: e instanceof Error ? e.message : undefined }) }
  }

  const start = async (text: string) => {
    if (!wsId || !text.trim() || busy) return
    setBusy(true)
    try {
      const p = await createCodeProject(wsId, text.trim())
      setProject(p); setActiveFragment(null); setPrompt(''); setTab('preview')
      loadProjects()
    } catch (e) { push({ kind: 'danger', title: 'Could not start build', msg: e instanceof Error ? e.message : undefined }) }
    finally { setBusy(false) }
  }

  const send = async () => {
    if (!project || !draft.trim() || pending) return
    const text = draft.trim()
    setDraft('')
    try { setProject(await sendCodeMessage(project.id, text)) }
    catch (e) { push({ kind: 'danger', title: 'Could not send', msg: e instanceof Error ? e.message : undefined }) }
  }

  const remove = (id: string) => open(
    <ConfirmDialog title="Delete project" message="This removes the project and its history. The sandbox expires on its own." confirmText="Delete" danger icon="trash"
      onConfirm={async () => {
        try {
          await deleteCodeProject(id)
          setProjects(l => l.filter(p => p.id !== id))
          setProject(p => (p?.id === id ? null : p))
          push({ kind: 'success', title: 'Deleted' })
        } catch (e) { push({ kind: 'danger', title: 'Could not delete', msg: e instanceof Error ? e.message : undefined }) }
      }} />)

  if (status && !status.enabled) {
    return (
      <div className="content content-pad">
        <div className="card" style={{ padding: 40, textAlign: 'center', maxWidth: 620, margin: '32px auto' }}>
          <div style={{ width: 56, height: 56, borderRadius: 14, background: 'var(--surface-2)', color: 'var(--muted)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', marginBottom: 12 }}><Icon name="terminal" size={26} /></div>
          <div style={{ fontSize: 17, fontWeight: 600 }}>Live sandboxes aren&apos;t configured</div>
          <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 8, lineHeight: 1.6 }}>
            {status.reason}<br />
            Template <span className="mono">{status.template}</span> · agent <span className="mono">{status.model}</span>
          </div>
        </div>
      </div>
    )
  }

  // ── Landing ──
  if (!project) {
    return (
      <div className="content" style={{ overflow: 'auto', padding: 0, position: 'relative' }}>
        {/* soft ambient backdrop */}
        <div aria-hidden style={{ position: 'absolute', inset: 0, pointerEvents: 'none', background: 'radial-gradient(680px 320px at 50% -40px, color-mix(in oklch, var(--primary) 12%, transparent), transparent 70%)' }} />
        <div style={{ position: 'relative', minHeight: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '64px 24px 56px' }}>
          <div style={{ width: '100%', maxWidth: 740 }}>
            {/* Hero */}
            <div style={{ textAlign: 'center', marginBottom: 28 }}>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 7, padding: '5px 12px', borderRadius: 999, border: '1px solid var(--border)', background: 'var(--surface)', fontSize: 11.5, color: 'var(--muted)', marginBottom: 18 }}>
                <span style={{ width: 6, height: 6, borderRadius: 999, background: '#16a34a' }} />
                Live Next.js sandbox
              </div>
              <h1 style={{ fontSize: 40, fontWeight: 700, margin: 0, letterSpacing: '-0.035em', lineHeight: 1.05 }}>
                What should we build?
              </h1>
              <p style={{ fontSize: 15, color: 'var(--muted)', marginTop: 12, lineHeight: 1.6, maxWidth: 480, marginLeft: 'auto', marginRight: 'auto' }}>
                Describe an app in plain English. FlowAI writes the code into a real sandbox - live preview, full source, yours to export.
              </p>
            </div>

            {/* Composer */}
            <div className="ai-border" style={{ boxShadow: '0 18px 44px color-mix(in oklch, var(--primary) 12%, transparent)' }}>
              <div className="inner" style={{ padding: 18 }}>
                <textarea value={prompt} onChange={e => setPrompt(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); start(prompt) } }}
                  placeholder="Build a project management dashboard with a sidebar, task board and activity feed…"
                  style={{ width: '100%', minHeight: 108, fontSize: 15.5, lineHeight: 1.6, padding: 2, border: 'none', background: 'transparent', resize: 'none', outline: 'none', color: 'var(--fg)', fontFamily: 'inherit' }} />
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 10, paddingTop: 12, borderTop: '1px solid var(--border)', flexWrap: 'wrap' }}>
                  {['Next.js 15', 'shadcn/ui', 'Tailwind'].map(t => (
                    <span key={t} style={{ fontSize: 11, color: 'var(--muted)', padding: '3px 9px', borderRadius: 999, background: 'var(--surface-2)' }}>{t}</span>
                  ))}
                  <span className="spacer" />
                  <span className="mono" style={{ fontSize: 10.5, color: 'var(--muted-2)' }}>⌘ ↵</span>
                  <button className="btn btn-ai" disabled={!prompt.trim() || busy || !wsId} onClick={() => start(prompt)} style={{ height: 36, padding: '0 18px' }}>
                    {busy ? <><span className="spinner" style={{ borderTopColor: 'white' }} /> Starting…</> : <><Icon name="arrow_u" size={13} /> Build</>}
                  </button>
                </div>
              </div>
            </div>

            {/* Templates */}
            <div style={{ marginTop: 26 }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 12, textAlign: 'center' }}>Or start from an idea</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10 }}>
                {TEMPLATES.map(t => (
                  <button key={t.title} onClick={() => setPrompt(t.prompt)}
                    style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 8, padding: '13px 12px', borderRadius: 12, border: '1px solid var(--border)', background: 'var(--surface)', cursor: 'pointer', textAlign: 'left', transition: 'border-color 140ms, transform 140ms' }}
                    onMouseEnter={e => { const b = e.currentTarget; b.style.borderColor = 'var(--primary)'; b.style.transform = 'translateY(-1px)' }}
                    onMouseLeave={e => { const b = e.currentTarget; b.style.borderColor = 'var(--border)'; b.style.transform = 'none' }}>
                    <div style={{ width: 30, height: 30, borderRadius: 9, background: 'var(--surface-2)', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <Icon name={t.icon} size={15} />
                    </div>
                    <div>
                      <div style={{ fontSize: 12.5, fontWeight: 600, lineHeight: 1.2 }}>{t.title}</div>
                      <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 2 }}>{t.hint}</div>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Projects */}
            {projects.length > 0 && (
              <div style={{ marginTop: 38 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                  <span style={{ fontSize: 13.5, fontWeight: 600 }}>Your projects</span>
                  <span className="mono" style={{ fontSize: 10.5, color: 'var(--muted)', background: 'var(--surface-2)', padding: '1px 7px', borderRadius: 999 }}>{projects.length}</span>
                  <span className="spacer" />
                  {projects.length > 4 && (
                    <div className="input" style={{ height: 30, width: 200 }}>
                      <Icon name="search" size={12} style={{ color: 'var(--muted)', marginRight: 6 }} />
                      <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search projects…" style={{ fontSize: 12.5 }} />
                    </div>
                  )}
                </div>
                {/* Own scroll container so a long list never stretches the page */}
                <div style={{ maxHeight: 348, overflowY: 'auto', paddingRight: 4, marginRight: -4 }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(228px, 1fr))', gap: 10 }}>
                  {shownProjects.map(p => (
                    <div key={p.id} className="card" style={{ padding: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
                      <button onClick={() => openProject(p.id)} style={{ flex: 1, textAlign: 'left', background: 'transparent', cursor: 'pointer', padding: '14px 14px 10px', minWidth: 0 }}>
                        <div style={{ width: 30, height: 30, borderRadius: 9, background: 'var(--ai-grad)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 10 }}>
                          <Icon name="code" size={14} />
                        </div>
                        <div style={{ fontSize: 13, fontWeight: 600, lineHeight: 1.35, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{p.name}</div>
                      </button>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 12px', borderTop: '1px solid var(--border)', background: 'var(--surface-2)' }}>
                        <span className="mono" style={{ fontSize: 10.5, color: 'var(--muted)' }}>{new Date(p.updated_at || p.created_at).toLocaleDateString()}</span>
                        <span className="spacer" />
                        <button className="btn btn-ghost btn-sm" title="Open" onClick={() => openProject(p.id)}><Icon name="arrow_r" size={11} /></button>
                        <button className="btn btn-ghost btn-sm" title="Delete" style={{ color: 'var(--danger)' }} onClick={() => remove(p.id)}><Icon name="trash" size={11} /></button>
                      </div>
                    </div>
                  ))}
                </div>
                {shownProjects.length === 0 && (
                  <div style={{ padding: '20px 0', textAlign: 'center', fontSize: 12.5, color: 'var(--muted)' }}>No projects match “{query}”.</div>
                )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    )
  }

  // ── Workbench ──
  const files = activeFragment?.files ?? {}
  return (
    <div className="content" style={{ padding: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      <div style={{ height: 52, borderBottom: '1px solid var(--border)', background: 'var(--surface)', display: 'flex', alignItems: 'center', gap: 10, padding: '0 16px', flexShrink: 0 }}>
        <button className="btn btn-ghost btn-sm" style={{ height: 30, flexShrink: 0 }} onClick={() => { setProject(null); loadProjects() }}>
          <Icon name="chevron_l" size={12} /> Projects
        </button>
        <span style={{ width: 1, height: 20, background: 'var(--border)', flexShrink: 0 }} />
        <span style={{ fontSize: 13.5, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 260, minWidth: 0 }}>{project.name}</span>
        {pending && <Badge kind="ai">Building…</Badge>}
        <span className="spacer" />
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 3, padding: 3, borderRadius: 9, background: 'var(--surface-2)', border: '1px solid var(--border)', height: 32, flexShrink: 0 }}>
          {(['preview', 'code'] as const).map(t => (
            <button key={t} onClick={() => setTab(t)}
              style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, height: 24, padding: '0 13px', borderRadius: 6, fontSize: 12.5, fontWeight: tab === t ? 600 : 500, cursor: 'pointer', color: tab === t ? 'var(--fg)' : 'var(--muted)', background: tab === t ? 'var(--surface)' : 'transparent', boxShadow: tab === t ? '0 1px 2px rgba(0,0,0,0.08)' : 'none' }}>
              <Icon name={t === 'preview' ? 'globe' : 'code'} size={12} style={{ color: tab === t ? 'var(--primary)' : 'var(--muted)' }} /> {t === 'preview' ? 'Preview' : 'Code'}
            </button>
          ))}
        </div>
        <ExportMenu projectId={project.id} projectName={project.name} />
      </div>

      <div style={{ flex: 1, display: 'grid', gridTemplateColumns: '360px 1fr', minHeight: 0 }}>
        <div style={{ borderRight: '1px solid var(--border)', background: 'var(--surface)', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
          <div style={{ flex: 1, overflowY: 'auto', padding: 14, display: 'flex', flexDirection: 'column', gap: 12 }}>
            {project.messages.map(m => (
              <div key={m.id}>
                {m.role === 'USER' ? (
                  <div style={{ marginLeft: 'auto', maxWidth: '92%' }}>
                    <div style={{ fontSize: 12.5, lineHeight: 1.5, padding: '9px 12px', borderRadius: 12, borderBottomRightRadius: 3, background: 'var(--primary)', color: '#fff' }}>{m.content}</div>
                  </div>
                ) : m.status === 'pending' ? (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '10px 12px', borderRadius: 12, background: 'var(--surface-2)' }}>
                    <span className="spinner" style={{ width: 13, height: 13, borderTopColor: 'var(--primary)' }} />
                    <span style={{ fontSize: 12.5, color: 'var(--muted)' }}>Building your app in the sandbox…</span>
                  </div>
                ) : (
                  <div>
                    <div style={{ fontSize: 12.5, lineHeight: 1.55, padding: '9px 12px', borderRadius: 12, borderBottomLeftRadius: 3, background: m.status === 'error' ? 'color-mix(in oklch, var(--danger) 10%, var(--surface))' : 'var(--surface-2)', color: m.status === 'error' ? 'var(--danger)' : 'var(--fg)' }}>
                      {m.content}
                    </div>
                    {m.sandbox_url && (
                      <button onClick={() => { setActiveFragment(m); setTab('preview') }}
                        style={{ display: 'flex', alignItems: 'center', gap: 9, width: '100%', marginTop: 8, padding: '10px 12px', borderRadius: 10, cursor: 'pointer', textAlign: 'left', border: '1px solid ' + (activeFragment?.id === m.id ? 'var(--primary)' : 'var(--border)'), background: activeFragment?.id === m.id ? 'var(--primary-soft)' : 'var(--surface)' }}>
                        <div style={{ width: 28, height: 28, borderRadius: 8, background: 'var(--ai-grad)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}><Icon name="code" size={13} /></div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: 12.5, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.fragment_title || 'Fragment'}</div>
                          <div style={{ fontSize: 11, color: 'var(--muted)' }}>{Object.keys(m.files || {}).length} files · click to preview</div>
                        </div>
                        <Icon name="chevron_r" size={12} style={{ color: 'var(--muted)' }} />
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
          <div style={{ padding: 12, borderTop: '1px solid var(--border)' }}>
            <div style={{ position: 'relative' }}>
              <textarea value={draft} onChange={e => setDraft(e.target.value)} rows={2} disabled={pending}
                onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send() } }}
                placeholder={pending ? 'Building…' : 'Ask for a change - e.g. add a dark mode toggle'}
                style={{ width: '100%', fontSize: 13, lineHeight: 1.5, padding: '10px 42px 10px 12px', borderRadius: 10, border: '1px solid var(--border)', background: 'var(--surface)', resize: 'none', outline: 'none', fontFamily: 'inherit', opacity: pending ? 0.6 : 1 }} />
              <button onClick={send} disabled={pending || !draft.trim()} className="btn btn-ai btn-icon btn-sm"
                style={{ position: 'absolute', right: 8, bottom: 8, width: 28, height: 28 }}><Icon name="send" size={13} /></button>
            </div>
          </div>
        </div>

        <div style={{ minWidth: 0, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
          {tab === 'preview'
            ? <PreviewPane url={activeFragment?.sandbox_url ?? null} />
            : <FileExplorer files={files} />}
        </div>
      </div>
    </div>
  )
}
