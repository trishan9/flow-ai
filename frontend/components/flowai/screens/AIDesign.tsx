'use client'

// AI Design - two studios behind one clear switcher:
//   • Design - a Figma-style editor: AI chat to create & iterate, a grid canvas
//     with movable layers, a layers/properties rail, a clean Design/Code toggle,
//     version history, and save/export (code, Files).
//   • Deck   - an AI deck generator: templates, themes, a real slide preview,
//     chat-to-edit, present mode, PDF/PPTX export, a Canva-style share link,
//     save to Files, and history.
// Everything is persisted server-side so past work can be reopened and resumed.

import React from 'react'
import { Icon, Badge } from '@/components/flowai/primitives'
import { useToast, useModal } from '@/components/flowai/overlays'
import { Select } from '@/components/ui/Select'
import {
  generateDeck, generateDesign, editDesign, editDeck,
  type DesignNode, type DesignSpec, type Deck, type DeckSlide,
} from '@/lib/api/ai'
import {
  listProjects, getProject, createProject, updateProject, deleteProject,
  listVersions, getVersion, shareProject, unshareProject, deckPptxBlob,
  type DesignProjectSummary,
} from '@/lib/api/design'
import { listMembers, memberLabel, type Member } from '@/lib/api/members'
import { uploadWorkspaceFile } from '@/lib/api/files'
import { AutoScaleSlide, LAYOUT_META, type SlideMember } from '@/components/flowai/deck-slide'
import { DECK_THEMES } from '@/lib/deck-theme'
import { exportDeckPdf, deckPdfBlob } from '@/lib/deck-export'
import { useWorkspace } from '@/contexts/workspace-context'

type ChatMsg = { role: 'user' | 'ai'; text: string }

const STYLES = ['Minimal', 'Bold', 'Corporate', 'Playful', 'Dark', 'Gradient']
const DEVICES = [
  { id: 'SaaS web app', label: 'Web app', ico: 'panel' },
  { id: 'mobile app screen', label: 'Mobile', ico: 'phone' },
  { id: 'marketing landing page', label: 'Landing', ico: 'globe' },
  { id: 'analytics dashboard', label: 'Dashboard', ico: 'chart' },
]

async function saveBlobToFiles(wsId: string, blob: Blob, filename: string, type: string) {
  const file = new File([blob], filename, { type })
  return uploadWorkspaceFile(wsId, file)
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url; a.download = filename
  document.body.appendChild(a); a.click(); a.remove()
  URL.revokeObjectURL(url)
}
const fileSlug = (t: string) => (t.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'deck')

// ── Design → code export (Next.js + shadcn/Tailwind) ─────────────────────────
function specToCode(spec: DesignSpec): string {
  const need = new Set<string>()
  const r = (v: number) => Math.round(v)
  const pos = (n: DesignNode) => `absolute left-[${r(n.x)}px] top-[${r(n.y)}px] w-[${r(n.w)}px] h-[${r(n.h)}px]`
  const rad = (n: DesignNode) => (n.radius != null ? ` rounded-[${r(n.radius)}px]` : '')
  const fw = (w?: number | null) => w == null ? '' : w >= 800 ? ' font-extrabold' : w >= 700 ? ' font-bold' : w >= 600 ? ' font-semibold' : w >= 500 ? ' font-medium' : ''
  const esc = (t?: string | null) => (t ?? '').replace(/</g, '&lt;')
  const lines: string[] = []
  for (const n of spec.nodes) {
    if (n.type === 'frame') continue
    const t = esc(n.text)
    switch (n.type) {
      case 'card': need.add('Card'); lines.push(`      <Card className="${pos(n)}${rad(n)}" />`); break
      case 'button': need.add('Button'); lines.push(`      <Button className="${pos(n)}"${n.bg ? ` style={{ background: "${n.bg}" }}` : ''}>${t}</Button>`); break
      case 'badge': need.add('Badge'); lines.push(`      <Badge className="${pos(n)} justify-center"${n.bg ? ` style={{ background: "${n.bg}", color: "${n.color ?? '#fff'}" }}` : ''}>${t}</Badge>`); break
      case 'avatar': need.add('Avatar'); lines.push(`      <Avatar className="${pos(n)}"><AvatarFallback${n.bg ? ` style={{ background: "${n.bg}", color: "#fff" }}` : ''}>${t}</AvatarFallback></Avatar>`); break
      case 'input': need.add('Input'); lines.push(`      <Input placeholder="${t}" className="${pos(n)}${rad(n)}" />`); break
      case 'divider': need.add('Separator'); lines.push(`      <Separator orientation="${n.h > n.w ? 'vertical' : 'horizontal'}" className="${pos(n)}" />`); break
      case 'heading':
      case 'text': {
        const size = n.fontSize ? ` text-[${r(n.fontSize)}px]` : ''
        const color = n.color ? ` style={{ color: "${n.color}" }}` : ''
        const weight = fw(n.fontWeight ?? (n.type === 'heading' ? 700 : undefined))
        lines.push(`      <p className="${pos(n)} flex items-center leading-tight${size}${weight}"${color}>${t}</p>`); break
      }
      case 'image': lines.push(`      <div className="${pos(n)}${rad(n)} flex items-center justify-center bg-muted text-muted-foreground" />`); break
      case 'chart':
        lines.push(`      <div className="${pos(n)} flex items-end gap-1">`)
        lines.push(`        {[40, 64, 52, 78, 60, 88, 72, 96, 82, 100].map((h, i) => (`)
        lines.push(`          <div key={i} className="flex-1 rounded" style={{ height: \`\${h}%\`, background: "${n.color ?? 'var(--primary)'}" }} />`)
        lines.push('        ))}'); lines.push('      </div>'); break
      default: lines.push(`      <div className="${pos(n)}${rad(n)}"${n.bg ? ` style={{ background: "${n.bg}" }}` : ''} />`)
    }
  }
  const importMap: Record<string, string> = {
    Avatar: 'import { Avatar, AvatarFallback } from "@/components/ui/avatar"',
    Badge: 'import { Badge } from "@/components/ui/badge"',
    Button: 'import { Button } from "@/components/ui/button"',
    Card: 'import { Card } from "@/components/ui/card"',
    Input: 'import { Input } from "@/components/ui/input"',
    Separator: 'import { Separator } from "@/components/ui/separator"',
  }
  const imports = [...need].sort().map(k => importMap[k])
  const frame = spec.nodes.find(n => n.type === 'frame')
  const rootBg = frame?.bg ? ` style={{ background: "${frame.bg}" }}` : ''
  return [...imports, imports.length ? '' : '', 'export function GeneratedDesign() {', '  return (',
    `    <div className="relative w-[${spec.width}px] h-[${spec.height}px] overflow-hidden"${rootBg}>`,
    ...lines, '    </div>', '  )', '}'].join('\n')
}

// ── Node renderer (canvas) ───────────────────────────────────────────────────
function renderNode(n: DesignNode, selectedId: string | null, start: (n: DesignNode, e: React.MouseEvent) => void) {
  const isSel = n.id === selectedId
  const base: React.CSSProperties = {
    position: 'absolute', left: n.x, top: n.y, width: n.w, height: n.h,
    borderRadius: n.radius ?? 8, cursor: 'move', boxSizing: 'border-box', overflow: 'hidden',
    outline: isSel ? '2px solid var(--primary)' : 'none', outlineOffset: 2,
  }
  if (n.bg) base.background = n.bg
  if (n.color) base.color = n.color
  if (n.fontSize) base.fontSize = n.fontSize
  if (n.fontWeight) base.fontWeight = n.fontWeight
  let content: React.ReactNode = n.text ?? ''
  switch (n.type) {
    case 'card': base.background = n.bg || '#fff'; base.boxShadow = '0 1px 2px rgba(11,20,16,0.04), 0 1px 3px rgba(11,20,16,0.06)'; base.border = '1px solid #e8ebe9'; base.borderRadius = n.radius ?? 14; content = null; break
    case 'button': Object.assign(base, { display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: n.fontWeight ?? 600, fontSize: n.fontSize ?? 13, boxShadow: n.bg ? '0 1px 2px rgba(11,20,16,0.18)' : undefined, letterSpacing: '-0.01em' }); break
    case 'badge': Object.assign(base, { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: n.fontSize ?? 11, fontWeight: 600, borderRadius: n.radius ?? 999, padding: '0 4px' }); break
    case 'input': Object.assign(base, { border: '1px solid var(--border)', background: 'var(--surface)', display: 'flex', alignItems: 'center', padding: '0 12px', color: 'var(--muted-2)', fontSize: n.fontSize ?? 13 }); break
    case 'avatar': Object.assign(base, { borderRadius: 999, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontWeight: 700, fontSize: Math.max(9, Math.min(14, n.h * 0.4)), background: n.bg || 'var(--ai-grad)' }); break
    case 'image': Object.assign(base, { background: 'linear-gradient(135deg,var(--surface-3),#e2efe7)', display: 'flex', alignItems: 'center', justifyContent: 'center' }); content = <Icon name="image" size={Math.min(28, n.h * 0.4)} style={{ color: '#b6c0ba' }} />; break
    case 'divider': base.background = n.bg || '#e5e9e7'; content = null; break
    case 'heading': Object.assign(base, { display: 'flex', alignItems: 'center', lineHeight: 1.2, letterSpacing: '-0.02em', fontWeight: n.fontWeight ?? 700 }); break
    case 'text': Object.assign(base, { display: 'flex', alignItems: 'center', lineHeight: 1.35 }); break
    case 'chart': {
      base.background = 'transparent'
      const bars = [42, 64, 50, 78, 58, 88, 70, 96, 80, 100, 86, 72]; const c = n.color || 'var(--primary)'
      content = (<div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'flex-end', gap: '4%', padding: '6px 2px' }}>
        {bars.map((b, i) => <div key={i} style={{ flex: 1, height: `${b}%`, background: i === bars.length - 3 ? c : `color-mix(in oklch, ${c} 28%, var(--surface-3))`, borderRadius: 6 }} />)}
      </div>); break
    }
  }
  return <div key={n.id} onMouseDown={e => start(n, e)} onClick={e => e.stopPropagation()} style={base}>{content}</div>
}

// ── Version history dropdown ─────────────────────────────────────────────────
function VersionMenu({ projectId, onRestore }: { projectId: string | null; onRestore: (data: unknown, label: string) => void }) {
  const { push } = useToast()
  const [open, setOpen] = React.useState(false)
  const [versions, setVersions] = React.useState<{ id: string; label: string; note: string | null; created_at: string }[]>([])
  const [loading, setLoading] = React.useState(false)
  const load = () => {
    if (!projectId) return
    setLoading(true)
    listVersions(projectId).then(setVersions).catch(() => {}).finally(() => setLoading(false))
  }
  const pick = async (vid: string, label: string) => {
    if (!projectId) return
    try { const v = await getVersion(projectId, vid); onRestore(v.data, label); setOpen(false) }
    catch (e) { push({ kind: 'danger', title: 'Could not load version', msg: e instanceof Error ? e.message : undefined }) }
  }
  return (
    <div style={{ position: 'relative' }}>
      <button className="btn btn-sm" disabled={!projectId} onClick={() => { const n = !open; setOpen(n); if (n) load() }}>
        <Icon name="history" size={12} /> History {open ? <Icon name="chevron_d" size={10} /> : <Icon name="chevron_r" size={10} />}
      </button>
      {open && (
        <div style={{ position: 'absolute', top: 'calc(100% + 6px)', right: 0, width: 300, maxHeight: 360, overflowY: 'auto', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, boxShadow: 'var(--shadow-lg)', zIndex: 40, padding: 6 }}>
          {loading && <div style={{ padding: 14, fontSize: 12.5, color: 'var(--muted)', textAlign: 'center' }}>Loading…</div>}
          {!loading && versions.length === 0 && <div style={{ padding: 14, fontSize: 12.5, color: 'var(--muted)', textAlign: 'center' }}>No versions yet.</div>}
          {versions.map((v, i) => (
            <button key={v.id} onClick={() => pick(v.id, v.label)} style={{ display: 'flex', flexDirection: 'column', gap: 2, width: '100%', textAlign: 'left', padding: '8px 10px', borderRadius: 7, background: 'transparent' }}
              onMouseEnter={e => (e.currentTarget as HTMLButtonElement).style.background = 'var(--surface-2)'}
              onMouseLeave={e => (e.currentTarget as HTMLButtonElement).style.background = 'transparent'}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{ fontSize: 12.5, fontWeight: 600 }}>{v.label}</span>
                {i === 0 && <Badge kind="success">latest</Badge>}
              </div>
              {v.note && <span style={{ fontSize: 11, color: 'var(--muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{v.note}</span>}
              <span className="mono" style={{ fontSize: 10, color: 'var(--muted-2)' }}>{new Date(v.created_at).toLocaleString()}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

// ── History drawer (past projects) ───────────────────────────────────────────
function HistoryModal({ wsId, kind, onOpen }: { wsId: string; kind: 'design' | 'deck'; onOpen: (id: string) => void }) {
  const { close } = useModal()
  const { push } = useToast()
  const [items, setItems] = React.useState<DesignProjectSummary[] | null>(null)
  const load = React.useCallback(() => { listProjects(wsId, kind).then(setItems).catch(() => setItems([])) }, [wsId, kind])
  React.useEffect(() => { load() }, [load])
  const remove = async (id: string) => {
    try { await deleteProject(id); setItems(l => (l ?? []).filter(x => x.id !== id)); push({ kind: 'success', title: 'Deleted' }) }
    catch (e) { push({ kind: 'danger', title: 'Could not delete', msg: e instanceof Error ? e.message : undefined }) }
  }
  return (
    <div className="modal" style={{ width: 560, maxWidth: '94vw' }}>
      <div className="modal-header"><div><h3 className="modal-title">Your {kind === 'deck' ? 'decks' : 'designs'}</h3><div className="modal-sub">Reopen and keep working on anything you made before.</div></div></div>
      <div style={{ maxHeight: '56vh', overflowY: 'auto', padding: 14 }}>
        {items === null && [0, 1, 2].map(i => <div key={i} className="skeleton" style={{ height: 52, borderRadius: 10, marginBottom: 8 }} />)}
        {items?.length === 0 && <div style={{ padding: 24, textAlign: 'center', color: 'var(--muted)', fontSize: 13 }}>Nothing saved yet.</div>}
        {items?.map(p => (
          <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 12px', borderRadius: 10, border: '1px solid var(--border)', marginBottom: 8 }}>
            <div style={{ width: 34, height: 34, borderRadius: 9, background: 'var(--surface-2)', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              <Icon name={kind === 'deck' ? 'layers' : 'design'} size={15} />
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 13.5, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.title}</div>
              <div className="mono" style={{ fontSize: 11, color: 'var(--muted)' }}>{new Date(p.updated_at || p.created_at).toLocaleDateString()}{p.share_token ? ' · shared' : ''}</div>
            </div>
            <button className="btn btn-primary btn-sm" onClick={() => { onOpen(p.id); close() }}>Open</button>
            <button className="btn btn-ghost btn-sm" style={{ color: 'var(--danger)' }} onClick={() => remove(p.id)}><Icon name="trash" size={12} /></button>
          </div>
        ))}
      </div>
      <div className="modal-footer"><button className="btn btn-sm" onClick={close}>Close</button></div>
    </div>
  )
}

// ── In-app present overlay ───────────────────────────────────────────────────
function PresentOverlay({ slides, themeId, title, members, onClose }: { slides: DeckSlide[]; themeId: string; title: string; members: SlideMember[]; onClose: () => void }) {
  const [i, setI] = React.useState(0)
  const total = slides.length
  const go = React.useCallback((d: number) => setI(x => Math.min(total - 1, Math.max(0, x + d))), [total])
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); go(1) }
      else if (e.key === 'ArrowLeft') go(-1)
      else if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey)
  }, [go, onClose])
  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 200, background: '#0a0f0d', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <button onClick={onClose} style={{ position: 'fixed', top: 18, right: 20, width: 36, height: 36, borderRadius: 999, background: 'rgba(255,255,255,0.14)', color: '#fff', border: 'none', cursor: 'pointer', zIndex: 210 }}><Icon name="x" size={16} /></button>
      <div style={{ width: 'min(94vw, 168vh)', position: 'relative' }}>
        <AutoScaleSlide slide={slides[i]} themeId={themeId} index={i} total={total} members={members} rounded={12} style={{ boxShadow: '0 30px 90px rgba(0,0,0,0.5)' }} />
        <button onClick={() => go(-1)} style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: '30%', background: 'transparent', border: 'none', cursor: i > 0 ? 'pointer' : 'default' }} aria-label="prev" />
        <button onClick={() => go(1)} style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: '40%', background: 'transparent', border: 'none', cursor: i < total - 1 ? 'pointer' : 'default' }} aria-label="next" />
      </div>
      <div style={{ position: 'fixed', bottom: 22, left: '50%', transform: 'translateX(-50%)', display: 'flex', alignItems: 'center', gap: 12, padding: '8px 14px', borderRadius: 999, background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.12)' }}>
        <button onClick={() => go(-1)} disabled={i === 0} style={{ width: 30, height: 30, borderRadius: 999, border: 'none', background: 'rgba(255,255,255,0.14)', color: '#fff', cursor: 'pointer', opacity: i === 0 ? 0.3 : 1 }}>‹</button>
        <span style={{ color: '#e7ece9', fontSize: 13, minWidth: 54, textAlign: 'center' }}>{i + 1} / {total}</span>
        <button onClick={() => go(1)} disabled={i === total - 1} style={{ width: 30, height: 30, borderRadius: 999, border: 'none', background: 'rgba(255,255,255,0.14)', color: '#fff', cursor: 'pointer', opacity: i === total - 1 ? 0.3 : 1 }}>›</button>
      </div>
    </div>
  )
}

// A small AI chat panel used by both studios.
function ChatPanel({ messages, busy, placeholder, onSend, emptyHint }: {
  messages: ChatMsg[]; busy: boolean; placeholder: string; onSend: (t: string) => void; emptyHint?: React.ReactNode
}) {
  const [draft, setDraft] = React.useState('')
  const endRef = React.useRef<HTMLDivElement | null>(null)
  React.useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth' }) }, [messages.length, busy])
  const send = () => { const t = draft.trim(); if (!t || busy) return; onSend(t); setDraft('') }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: 0, flex: 1 }}>
      <div style={{ flex: 1, overflowY: 'auto', padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
        {messages.length === 0 && emptyHint}
        {messages.map((m, i) => (
          <div key={i} style={{ alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start', maxWidth: '92%' }}>
            <div style={{ fontSize: 12.5, lineHeight: 1.5, padding: '9px 12px', borderRadius: 12,
              background: m.role === 'user' ? 'var(--primary)' : 'var(--surface-2)',
              color: m.role === 'user' ? '#fff' : 'var(--fg)',
              borderBottomRightRadius: m.role === 'user' ? 3 : 12, borderBottomLeftRadius: m.role === 'ai' ? 3 : 12 }}>
              {m.text}
            </div>
          </div>
        ))}
        {busy && (
          <div style={{ alignSelf: 'flex-start', display: 'flex', alignItems: 'center', gap: 8, padding: '9px 12px', borderRadius: 12, background: 'var(--surface-2)' }}>
            <span className="spinner" style={{ width: 13, height: 13, borderTopColor: 'var(--primary)' }} />
            <span style={{ fontSize: 12, color: 'var(--muted)' }}>FlowAI is working…</span>
          </div>
        )}
        <div ref={endRef} />
      </div>
      <div style={{ padding: 12, borderTop: '1px solid var(--border)' }}>
        <div style={{ position: 'relative' }}>
          <textarea value={draft} onChange={e => setDraft(e.target.value)} rows={2} placeholder={placeholder}
            onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send() } }}
            style={{ width: '100%', fontSize: 13, lineHeight: 1.5, padding: '10px 42px 10px 12px', borderRadius: 10, border: '1px solid var(--border)', background: 'var(--surface)', resize: 'none', outline: 'none', fontFamily: 'inherit' }} />
          <button onClick={send} disabled={busy || !draft.trim()} className="btn btn-ai btn-icon btn-sm"
            style={{ position: 'absolute', right: 8, bottom: 8, width: 28, height: 28 }}><Icon name="send" size={13} /></button>
        </div>
      </div>
    </div>
  )
}

// ── Design studio ────────────────────────────────────────────────────────────
function DesignStudio({ wsId }: { wsId: string | undefined }) {
  const { push } = useToast()
  const { open } = useModal()
  const [projectId, setProjectId] = React.useState<string | null>(null)
  const [title, setTitle] = React.useState('Untitled design')
  const [prompt, setPrompt] = React.useState('A SaaS analytics dashboard with a sidebar, KPI cards and a trend chart')
  const [style, setStyle] = React.useState('Minimal')
  const [device, setDevice] = React.useState(DEVICES[0].id)
  const [spec, setSpec] = React.useState<DesignSpec | null>(null)
  const [busy, setBusy] = React.useState(false)
  const [view, setView] = React.useState<'design' | 'code'>('design')
  const [selectedId, setSelectedId] = React.useState<string | null>(null)
  const [messages, setMessages] = React.useState<ChatMsg[]>([])
  const [zoom, setZoom] = React.useState(0.62)
  const [copied, setCopied] = React.useState(false)
  const [savingFile, setSavingFile] = React.useState(false)
  const dragRef = React.useRef<{ id: string; sx: number; sy: number; nx: number; ny: number } | null>(null)

  const persist = async (nextSpec: DesignSpec, note: string, snapshot: boolean) => {
    if (!wsId) return
    try {
      if (!projectId) {
        const p = await createProject(wsId, { kind: 'design', title: nextSpec.title || title, prompt, style, data: nextSpec, version_label: 'Initial' })
        setProjectId(p.id); setTitle(p.title)
      } else {
        await updateProject(projectId, { data: nextSpec, title: nextSpec.title || title, ...(snapshot ? { snapshot_label: note } : {}) })
      }
    } catch { /* non-fatal; user still sees the design */ }
  }

  const generate = async () => {
    if (!wsId || !prompt.trim() || busy) return
    setBusy(true); setMessages(m => [...m, { role: 'user', text: prompt.trim() }])
    try {
      const s = await generateDesign(`${device} - ${prompt.trim()}`, style, [], wsId)
      setSpec(s); setSelectedId(null); setView('design'); setTitle(s.title || 'Untitled design')
      setProjectId(null)
      await persist(s, 'Initial', false)
      setMessages(m => [...m, { role: 'ai', text: s.placeholder ? 'Here is a starter layout (set GEMINI_API_KEY for AI designs). Tell me what to change.' : `Done - ${s.nodes.length} layers. Ask me to tweak anything: “make the sidebar dark”, “add a settings page header”…` }])
    } catch (e) {
      setMessages(m => [...m, { role: 'ai', text: e instanceof Error ? e.message : 'Generation failed.' }])
    } finally { setBusy(false) }
  }

  const sendEdit = async (instruction: string) => {
    if (!wsId || !spec || busy) return
    setBusy(true); setMessages(m => [...m, { role: 'user', text: instruction }])
    try {
      const s = await editDesign(spec, instruction, wsId)
      setSpec(s); setSelectedId(null)
      await persist(s, instruction.slice(0, 60), true)
      setMessages(m => [...m, { role: 'ai', text: `Updated - ${s.nodes.length} layers. Anything else?` }])
    } catch (e) {
      setMessages(m => [...m, { role: 'ai', text: e instanceof Error ? e.message : 'Could not apply that change.' }])
    } finally { setBusy(false) }
  }

  const update = (id: string, patch: Partial<DesignNode>) => setSpec(sp => sp && ({ ...sp, nodes: sp.nodes.map(n => n.id === id ? { ...n, ...patch } : n) }))
  const removeNode = (id: string) => { setSpec(sp => sp && ({ ...sp, nodes: sp.nodes.filter(n => n.id !== id) })); setSelectedId(null) }
  const startDrag = (n: DesignNode, e: React.MouseEvent) => { e.stopPropagation(); setSelectedId(n.id); dragRef.current = { id: n.id, sx: e.clientX, sy: e.clientY, nx: n.x, ny: n.y } }
  const onMouseMove = (e: React.MouseEvent) => { const d = dragRef.current; if (!d) return; update(d.id, { x: Math.round(d.nx + (e.clientX - d.sx) / zoom), y: Math.round(d.ny + (e.clientY - d.sy) / zoom) }) }
  const onMouseUp = () => { if (dragRef.current) { dragRef.current = null; if (spec) persist(spec, 'edit', false) } }

  const selected = spec?.nodes.find(n => n.id === selectedId) ?? null
  const groups = React.useMemo(() => {
    const g: Record<string, DesignNode[]> = {}
    for (const n of spec?.nodes ?? []) { const k = n.group || 'Elements'; (g[k] ||= []).push(n) }
    return g
  }, [spec])

  const restore = (data: unknown, label: string) => { setSpec(data as DesignSpec); setSelectedId(null); push({ kind: 'success', title: `Restored ${label}` }) }
  const openProject = async (id: string) => {
    try { const p = await getProject(id); setProjectId(p.id); setTitle(p.title); setPrompt(p.prompt || ''); setStyle(p.style || 'Minimal'); setSpec(p.data as unknown as DesignSpec); setSelectedId(null); setMessages([]); setView('design') }
    catch (e) { push({ kind: 'danger', title: 'Could not open', msg: e instanceof Error ? e.message : undefined }) }
  }
  const copyCode = () => { if (spec) { navigator.clipboard?.writeText(specToCode(spec)); setCopied(true); setTimeout(() => setCopied(false), 1400) } }
  const saveCodeToFiles = async () => {
    if (!wsId || !spec || savingFile) return
    setSavingFile(true)
    try { await saveBlobToFiles(wsId, new Blob([specToCode(spec)], { type: 'text/plain' }), `${(spec.title || 'design').toLowerCase().replace(/\s+/g, '-')}.tsx`, 'text/plain'); push({ kind: 'success', title: 'Saved code to Files' }) }
    catch (e) { push({ kind: 'danger', title: 'Could not save', msg: e instanceof Error ? e.message : undefined }) }
    finally { setSavingFile(false) }
  }

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '300px 1fr 264px', flex: 1, minHeight: 0 }}>
      {/* Left: AI chat / create */}
      <div style={{ borderRight: '1px solid var(--border)', background: 'var(--surface)', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
        <div style={{ padding: '12px 14px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: 8 }}>
          <div style={{ width: 24, height: 24, borderRadius: 7, background: 'var(--ai-grad)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="sparkles" size={12} /></div>
          <span style={{ fontSize: 13, fontWeight: 600 }}>Design assistant</span>
        </div>
        {!spec ? (
          <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 14, overflowY: 'auto' }}>
            <div>
              <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 8 }}>What are we designing?</div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                {DEVICES.map(d => (
                  <button key={d.id} onClick={() => setDevice(d.id)} style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '8px 10px', borderRadius: 9, fontSize: 12, cursor: 'pointer', textAlign: 'left', border: '1px solid ' + (device === d.id ? 'var(--primary)' : 'var(--border)'), background: device === d.id ? 'var(--primary-soft)' : 'var(--surface)', color: device === d.id ? 'var(--primary)' : 'var(--fg-2)', fontWeight: device === d.id ? 600 : 500 }}>
                    <Icon name={d.ico} size={13} /> {d.label}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 6 }}>Describe it</div>
              <textarea value={prompt} onChange={e => setPrompt(e.target.value)} rows={4}
                style={{ width: '100%', border: '1px solid var(--border)', borderRadius: 10, padding: 11, fontSize: 13, lineHeight: 1.5, resize: 'vertical', outline: 'none', fontFamily: 'inherit', background: 'var(--surface)' }} />
            </div>
            <div>
              <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 8 }}>Style</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {STYLES.map(s => <button key={s} onClick={() => setStyle(s)} style={{ padding: '5px 11px', borderRadius: 999, fontSize: 12, fontWeight: 500, border: `1px solid ${style === s ? 'var(--primary)' : 'var(--border)'}`, background: style === s ? 'var(--primary-soft)' : 'var(--surface)', color: style === s ? 'var(--primary)' : 'var(--fg-2)', cursor: 'pointer' }}>{s}</button>)}
              </div>
            </div>
            <button className="btn btn-ai" onClick={generate} disabled={busy || !prompt.trim()} style={{ justifyContent: 'center' }}>
              {busy ? <><span className="spinner" style={{ borderTopColor: 'white' }} /> Generating…</> : <><Icon name="sparkles" size={13} /> Generate design</>}
            </button>
          </div>
        ) : (
          <ChatPanel messages={messages} busy={busy} placeholder="Describe a change… e.g. make the header sticky, use a purple accent" onSend={sendEdit} />
        )}
      </div>

      {/* Center: canvas / code */}
      <div style={{ display: 'flex', flexDirection: 'column', minHeight: 0, minWidth: 0 }}>
        <div style={{ height: 50, borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: 10, padding: '0 14px', background: 'var(--surface)', flexShrink: 0 }}>
          {/* Design/Code segmented toggle (refined) */}
          <div style={{ display: 'inline-flex', gap: 3, padding: 3, borderRadius: 10, background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
            {(['design', 'code'] as const).map(v => (
              <button key={v} onClick={() => setView(v)} disabled={!spec}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 14px', borderRadius: 7, fontSize: 12.5, fontWeight: view === v ? 600 : 500, cursor: spec ? 'pointer' : 'not-allowed', color: view === v ? 'var(--fg)' : 'var(--muted)', background: view === v ? 'var(--surface)' : 'transparent', boxShadow: view === v ? '0 1px 2px rgba(0,0,0,0.08)' : 'none' }}>
                <Icon name={v === 'design' ? 'design' : 'code'} size={12} style={{ color: view === v ? 'var(--primary)' : 'var(--muted)' }} /> {v === 'design' ? 'Design' : 'Code'}
              </button>
            ))}
          </div>
          <span style={{ fontSize: 13, fontWeight: 600, marginLeft: 4, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 220 }}>{spec ? title : ''}</span>
          <span style={{ flex: 1 }} />
          {view === 'design' && spec && (
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4, marginRight: 4 }}>
              <button className="btn btn-ghost btn-icon btn-sm" onClick={() => setZoom(z => Math.max(0.3, +(z - 0.1).toFixed(2)))}><Icon name="minus" size={12} /></button>
              <span className="mono" style={{ fontSize: 11, color: 'var(--muted)', width: 38, textAlign: 'center' }}>{Math.round(zoom * 100)}%</span>
              <button className="btn btn-ghost btn-icon btn-sm" onClick={() => setZoom(z => Math.min(1.6, +(z + 0.1).toFixed(2)))}><Icon name="plus" size={12} /></button>
            </div>
          )}
          <button className="btn btn-sm" onClick={() => wsId && open(<HistoryModal wsId={wsId} kind="design" onOpen={openProject} />)}><Icon name="folder" size={11} /> My designs</button>
          {spec && <button className="btn btn-sm" onClick={() => { setSpec(null); setProjectId(null); setMessages([]); setSelectedId(null) }}><Icon name="plus" size={11} /> New</button>}
          <VersionMenu projectId={projectId} onRestore={restore} />
          {view === 'code' && spec && <button className="btn btn-sm" onClick={copyCode}><Icon name={copied ? 'check' : 'copy'} size={11} /> {copied ? 'Copied' : 'Copy'}</button>}
          {view === 'code' && spec && <button className="btn btn-sm" onClick={saveCodeToFiles} disabled={savingFile}>{savingFile ? <span className="spinner" /> : <Icon name="download" size={11} />} Save to Files</button>}
        </div>

        <div style={{ flex: 1, overflow: 'auto', background: 'var(--surface)', backgroundImage: 'radial-gradient(circle, #d4d4d8 1px, transparent 1px)', backgroundSize: '24px 24px' }}>
          {!spec ? (
            <div style={{ height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: 'var(--muted)', gap: 12 }}>
              <div style={{ width: 56, height: 56, borderRadius: 15, background: 'var(--ai-grad)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="design" size={26} /></div>
              <div style={{ fontSize: 15, fontWeight: 600, color: 'var(--fg)' }}>Describe a design to get started</div>
              <div style={{ fontSize: 12.5, maxWidth: 380, textAlign: 'center', lineHeight: 1.5 }}>You&apos;ll get an editable, movable layout with named layers - then just chat to refine it.</div>
            </div>
          ) : view === 'design' ? (
            <div style={{ minHeight: '100%', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: 40 }}>
              <div onMouseMove={onMouseMove} onMouseUp={onMouseUp} onMouseLeave={onMouseUp} onClick={() => setSelectedId(null)}
                style={{ width: spec.width * zoom, height: spec.height * zoom, boxShadow: 'var(--shadow-lg)', borderRadius: 12, overflow: 'hidden', background: 'var(--surface)', flexShrink: 0 }}>
                <div style={{ position: 'relative', width: spec.width, height: spec.height, transform: `scale(${zoom})`, transformOrigin: 'top left' }}>
                  {spec.nodes.map(n => renderNode(n, selectedId, startDrag))}
                </div>
              </div>
            </div>
          ) : (
            <pre style={{ margin: '24px auto', maxWidth: 1100, background: '#0e1115', color: '#e4e4e7', borderRadius: 12, padding: 18, fontSize: 12.5, lineHeight: 1.6, fontFamily: 'var(--font-mono)', overflow: 'auto' }}>{specToCode(spec)}</pre>
          )}
        </div>
      </div>

      {/* Right: layers + properties */}
      <div style={{ borderLeft: '1px solid var(--border)', background: 'var(--surface)', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
        <div style={{ flex: 1, overflowY: 'auto', padding: 12 }}>
          <div style={{ fontSize: 10.5, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 8 }}>Layers {spec ? `(${spec.nodes.length})` : ''}</div>
          {!spec && <div style={{ fontSize: 12, color: 'var(--muted)' }}>Generate a design to see its layers.</div>}
          {spec && Object.entries(groups).map(([group, nodes]) => (
            <div key={group} style={{ marginBottom: 8 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--fg-2)', padding: '4px 6px' }}>{group}</div>
              {nodes.map(n => (
                <button key={n.id} onClick={() => setSelectedId(n.id)} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '5px 8px', borderRadius: 6, fontSize: 12, textAlign: 'left', width: '100%', background: n.id === selectedId ? 'var(--primary-soft)' : 'transparent', color: n.id === selectedId ? 'var(--primary)' : 'var(--fg-2)' }}>
                  <Icon name={n.type === 'text' || n.type === 'heading' ? 'text' : n.type === 'image' ? 'image' : n.type === 'button' ? 'check' : n.type === 'chart' ? 'chart' : n.type === 'avatar' ? 'user' : 'panel'} size={11} />
                  <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{n.name || n.text || n.type}</span>
                </button>
              ))}
            </div>
          ))}
        </div>
        {selected && (
          <div style={{ borderTop: '1px solid var(--border)', padding: 12, background: 'var(--surface-2)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 10 }}>
              <span style={{ fontSize: 11.5, fontWeight: 700 }}>{selected.name || selected.type}</span>
              <span className="spacer" />
              <button className="btn btn-ghost btn-icon btn-sm" style={{ color: 'var(--danger)' }} onClick={() => removeNode(selected.id)}><Icon name="trash" size={12} /></button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
              {(['x', 'y', 'w', 'h'] as const).map(k => (
                <label key={k} style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, color: 'var(--muted)' }}>
                  <span style={{ width: 12, textTransform: 'uppercase' }}>{k}</span>
                  <input type="number" value={Math.round(selected[k])} onChange={e => update(selected.id, { [k]: Number(e.target.value) })}
                    style={{ flex: 1, minWidth: 0, border: '1px solid var(--border)', borderRadius: 5, padding: '3px 5px', fontSize: 11, fontFamily: 'var(--font-mono)', background: 'var(--surface)' }} />
                </label>
              ))}
            </div>
            {(selected.type === 'text' || selected.type === 'heading' || selected.type === 'button' || selected.type === 'badge') && (
              <input value={selected.text ?? ''} onChange={e => update(selected.id, { text: e.target.value })} placeholder="Text"
                style={{ width: '100%', marginTop: 6, border: '1px solid var(--border)', borderRadius: 5, padding: '5px 7px', fontSize: 12, background: 'var(--surface)' }} />
            )}
            <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, color: 'var(--muted)', flex: 1 }}>Fill
                <input type="color" value={selected.bg || '#ffffff'} onChange={e => update(selected.id, { bg: e.target.value })} style={{ width: 26, height: 22, border: '1px solid var(--border)', borderRadius: 5, padding: 0, background: 'none' }} />
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, color: 'var(--muted)', flex: 1 }}>Text
                <input type="color" value={selected.color || 'var(--fg)'} onChange={e => update(selected.id, { color: e.target.value })} style={{ width: 26, height: 22, border: '1px solid var(--border)', borderRadius: 5, padding: 0, background: 'none' }} />
              </label>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

// ── Deck templates ───────────────────────────────────────────────────────────
const DECK_TEMPLATES = [
  { t: 'Pitch deck', d: 'Investors', ico: 'sparkles', theme: 'clean', p: 'An investor pitch deck for [your company]: problem, solution, product, market size, business model, traction, competition, team, and the ask. Use real market figures with sources.' },
  { t: 'Product launch', d: 'Customer-facing', ico: 'bolt', theme: 'playful', p: 'A customer-facing product launch deck: the problem it solves, key features with benefits, pricing tiers, a rollout timeline, social proof, and a call to action.' },
  { t: 'Q-review', d: 'Board update', ico: 'chart', theme: 'corporate', p: 'A quarterly board review deck: quarter highlights, KPIs vs targets, revenue and growth stats, wins, risks, and asks for next quarter.' },
  { t: 'Sprint demo', d: 'Internal', ico: 'code', theme: 'dark', p: 'An internal sprint demo deck: sprint goal, what shipped, live demo highlights, metrics moved, learnings, and next sprint plan.' },
  { t: 'Sales proposal', d: 'Client', ico: 'card', theme: 'corporate', p: 'A client sales proposal deck: their challenge, our approach, deliverables, timeline, pricing, case studies, and next steps.' },
  { t: 'Company overview', d: 'About us', ico: 'globe', theme: 'clean', p: 'A company overview deck: mission, what we do, the market, our product, traction, customers, team, and how to get started.' },
]
const SLIDE_COUNTS = ['8', '10', '12', 'Auto'] as const

function ExportMenu({ onPdf, onPptx, onSavePdf, onSavePptx, onCopy }: { onPdf: () => void; onPptx: () => void; onSavePdf: () => void; onSavePptx: () => void; onCopy: () => void }) {
  const [open, setOpen] = React.useState(false)
  const [busy, setBusy] = React.useState<string | null>(null)
  const wrap = (key: string, fn: () => void | Promise<void>) => async () => { setBusy(key); try { await fn() } finally { setBusy(null); setOpen(false) } }
  const Item = ({ ic, label, k, fn }: { ic: string; label: string; k: string; fn: () => void | Promise<void> }) => (
    <button onClick={wrap(k, fn)} disabled={!!busy} style={{ display: 'flex', alignItems: 'center', gap: 9, width: '100%', padding: '8px 10px', borderRadius: 7, fontSize: 12.5, textAlign: 'left', background: 'transparent' }}
      onMouseEnter={e => (e.currentTarget as HTMLButtonElement).style.background = 'var(--surface-2)'} onMouseLeave={e => (e.currentTarget as HTMLButtonElement).style.background = 'transparent'}>
      {busy === k ? <span className="spinner" style={{ width: 12, height: 12 }} /> : <Icon name={ic} size={13} style={{ color: 'var(--muted)' }} />} {label}
    </button>
  )
  return (
    <div style={{ position: 'relative' }}>
      <button className="btn btn-sm" onClick={() => setOpen(o => !o)}><Icon name="download" size={12} /> Export</button>
      {open && (
        <>
          <div style={{ position: 'fixed', inset: 0, zIndex: 30 }} onClick={() => setOpen(false)} />
          <div style={{ position: 'absolute', top: 'calc(100% + 6px)', right: 0, width: 220, background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, boxShadow: 'var(--shadow-lg)', zIndex: 40, padding: 6 }}>
            <Item ic="download" label="Download PDF" k="pdf" fn={onPdf} />
            <Item ic="panel" label="Download PowerPoint" k="pptx" fn={onPptx} />
            <div style={{ height: 1, background: 'var(--border)', margin: '4px 0' }} />
            <Item ic="folder" label="Save PDF to Files" k="spdf" fn={onSavePdf} />
            <Item ic="folder" label="Save PPTX to Files" k="sppt" fn={onSavePptx} />
            <div style={{ height: 1, background: 'var(--border)', margin: '4px 0' }} />
            <Item ic="copy" label="Copy outline" k="copy" fn={onCopy} />
          </div>
        </>
      )}
    </div>
  )
}

function ShareMenu({ projectId, token, onToken }: { projectId: string | null; token: string | null; onToken: (t: string | null) => void }) {
  const { push } = useToast()
  const [open, setOpen] = React.useState(false)
  const [busy, setBusy] = React.useState(false)
  const url = token ? `${typeof window !== 'undefined' ? window.location.origin : ''}/present/${token}` : ''
  const enable = async () => {
    if (!projectId) return
    setBusy(true)
    try { const r = await shareProject(projectId); onToken(r.share_token) }
    catch (e) { push({ kind: 'danger', title: 'Could not create link', msg: e instanceof Error ? e.message : undefined }) }
    finally { setBusy(false) }
  }
  const disable = async () => { if (!projectId) return; try { await unshareProject(projectId); onToken(null) } catch { /* */ } }
  return (
    <div style={{ position: 'relative' }}>
      <button className="btn btn-sm" onClick={() => setOpen(o => !o)}><Icon name="share" size={12} /> Share</button>
      {open && (
        <>
          <div style={{ position: 'fixed', inset: 0, zIndex: 30 }} onClick={() => setOpen(false)} />
          <div style={{ position: 'absolute', top: 'calc(100% + 6px)', right: 0, width: 320, background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, boxShadow: 'var(--shadow-lg)', zIndex: 40, padding: 14 }}>
            <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 4 }}>Share this deck</div>
            <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 10, lineHeight: 1.5 }}>Anyone with the link can present it - no account needed.</div>
            {!token ? (
              <button className="btn btn-primary btn-sm" style={{ width: '100%', justifyContent: 'center' }} onClick={enable} disabled={busy || !projectId}>
                {busy ? <span className="spinner" style={{ borderTopColor: 'white' }} /> : <Icon name="link" size={12} />} Create share link
              </button>
            ) : (
              <>
                <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
                  <input readOnly value={url} onFocus={e => e.currentTarget.select()} style={{ flex: 1, minWidth: 0, fontSize: 11.5, padding: '7px 9px', borderRadius: 7, border: '1px solid var(--border)', background: 'var(--surface-2)', fontFamily: 'var(--font-mono)' }} />
                  <button className="btn btn-sm" onClick={() => { navigator.clipboard?.writeText(url); push({ kind: 'success', title: 'Link copied' }) }}><Icon name="copy" size={12} /></button>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <a className="btn btn-sm" href={url} target="_blank" rel="noreferrer" style={{ flex: 1, justifyContent: 'center' }}><Icon name="external" size={11} /> Open</a>
                  <button className="btn btn-sm" style={{ color: 'var(--danger)' }} onClick={disable}>Turn off</button>
                </div>
              </>
            )}
          </div>
        </>
      )}
    </div>
  )
}

function DeckStudio({ wsId }: { wsId: string | undefined }) {
  const { push } = useToast()
  const { open } = useModal()
  const [stage, setStage] = React.useState<'prompt' | 'editor'>('prompt')
  const [projectId, setProjectId] = React.useState<string | null>(null)
  const [prompt, setPrompt] = React.useState('An investor pitch deck for FlowAI, the AI workspace: problem, solution, product, market size, business model, traction, team, and the ask.')
  const [theme, setTheme] = React.useState('clean')
  const [slideCount, setSlideCount] = React.useState<(typeof SLIDE_COUNTS)[number]>('10')
  const [audience, setAudience] = React.useState('')
  const [tone, setTone] = React.useState('')
  const [deck, setDeck] = React.useState<Deck | null>(null)
  const [title, setTitle] = React.useState('Untitled deck')
  const [active, setActive] = React.useState(0)
  const [busy, setBusy] = React.useState(false)
  const [editing, setEditing] = React.useState(false)
  const [messages, setMessages] = React.useState<ChatMsg[]>([])
  const [members, setMembers] = React.useState<SlideMember[]>([])
  const [presenting, setPresenting] = React.useState(false)
  const [shareToken, setShareToken] = React.useState<string | null>(null)
  const [note, setNote] = React.useState<string | null>(null)
  const [showNote, setShowNote] = React.useState(false)
  const fileInputRef = React.useRef<HTMLInputElement | null>(null)

  React.useEffect(() => {
    if (!wsId) return
    listMembers(wsId).then((ms: Member[]) => setMembers(ms.map(m => {
      const name = memberLabel(m)
      return { name, role: m.role, initials: name.split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase() }
    }))).catch(() => setMembers([]))
  }, [wsId])

  const slides = deck?.slides ?? []
  const persist = async (nextDeck: Deck, snapshotLabel?: string) => {
    if (!wsId) return null
    const data = { slides: nextDeck.slides, theme, prompt, title: nextDeck.title }
    try {
      if (!projectId) {
        const p = await createProject(wsId, { kind: 'deck', title: nextDeck.title, prompt, style: theme, data, version_label: 'Initial' })
        setProjectId(p.id); setShareToken(p.share_token); return p.id
      } else {
        await updateProject(projectId, { data, title: nextDeck.title, ...(snapshotLabel ? { snapshot_label: snapshotLabel } : {}) })
        return projectId
      }
    } catch { return projectId }
  }

  const start = async () => {
    if (!wsId || !prompt.trim() || busy) return
    setBusy(true); setNote(null)
    try {
      const d = await generateDeck(prompt.trim(), theme, slideCount === 'Auto' ? null : Number(slideCount), wsId, { audience: audience.trim() || undefined, tone: tone.trim() || undefined })
      setDeck(d); setTitle(d.title); setActive(0); setProjectId(null); setShareToken(null); setStage('editor')
      setMessages([{ role: 'ai', text: d.placeholder ? 'Here is a starter deck (AI is unavailable). Tell me what to change and I will rewrite it.' : `Built your ${d.slides.length}-slide deck. Ask me to change anything - “add a competitor slide”, “make slide 3 punchier”, “tighten the numbers”.` }])
      if (d.placeholder) setNote('AI is unavailable - this deck was not generated from your prompt.')
      await persist(d)
    } catch (e) { setNote(e instanceof Error ? e.message : 'Deck generation failed') }
    finally { setBusy(false) }
  }

  const sendEdit = async (instruction: string) => {
    if (!wsId || !deck || editing) return
    setEditing(true); setMessages(m => [...m, { role: 'user', text: instruction }])
    const prevImgs = deck.slides.map(sl => sl.image)
    try {
      const d = await editDeck(deck, instruction, wsId)
      // Reapply user-added images positionally when the slide count is unchanged.
      if (d.slides.length === prevImgs.length) d.slides = d.slides.map((sl, i) => (prevImgs[i] ? { ...sl, image: prevImgs[i] } : sl))
      setDeck(d); setTitle(d.title); setActive(a => Math.min(a, d.slides.length - 1))
      await persist(d, instruction.slice(0, 60))
      setMessages(m => [...m, { role: 'ai', text: `Updated - ${d.slides.length} slides. Anything else?` }])
    } catch (e) { setMessages(m => [...m, { role: 'ai', text: e instanceof Error ? e.message : 'Could not apply that change.' }]) }
    finally { setEditing(false) }
  }

  const mutate = (fn: (arr: DeckSlide[]) => DeckSlide[], nextActive?: number) => {
    if (!deck) return
    const next = { ...deck, slides: fn([...deck.slides]) }
    setDeck(next); if (nextActive != null) setActive(Math.max(0, Math.min(nextActive, next.slides.length - 1)))
    persist(next)
  }
  const delSlide = (i: number) => { if (slides.length <= 1) return; mutate(a => a.filter((_, j) => j !== i), Math.max(0, i - 1)) }
  const moveSlide = (i: number, dir: -1 | 1) => { const j = i + dir; if (j < 0 || j >= slides.length) return; mutate(a => { const c = [...a]; [c[i], c[j]] = [c[j], c[i]]; return c }, j) }
  const dupSlide = (i: number) => mutate(a => [...a.slice(0, i + 1), { ...a[i] }, ...a.slice(i + 1)], i + 1)

  // Direct content editing of the active slide.
  const updateActiveSlide = (next: DeckSlide) => {
    if (!deck) return
    const nd = { ...deck, slides: deck.slides.map((sl, i) => (i === active ? next : sl)) }
    setDeck(nd); persist(nd)
  }
  const patchActive = (p: Partial<DeckSlide>) => { const cur = deck?.slides[active]; if (cur) updateActiveSlide({ ...cur, ...p }) }
  const pickImage = () => fileInputRef.current?.click()
  const onImageFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]; e.currentTarget.value = ''
    if (!f) return
    if (f.size > 4 * 1024 * 1024) { push({ kind: 'danger', title: 'Image too large', msg: 'Please use an image under 4 MB.' }); return }
    const reader = new FileReader()
    reader.onload = () => patchActive({ image: String(reader.result) })
    reader.readAsDataURL(f)
  }

  const restore = (data: unknown, label: string) => {
    const d = data as { slides?: DeckSlide[]; theme?: string; title?: string }
    setDeck({ title: d.title || title, slides: d.slides || [], placeholder: false }); setActive(0)
    if (d.theme) setTheme(d.theme)
    push({ kind: 'success', title: `Restored ${label}` })
  }
  const openProject = async (id: string) => {
    try {
      const p = await getProject(id)
      const d = p.data as { slides?: DeckSlide[]; theme?: string }
      setProjectId(p.id); setTitle(p.title); setPrompt(p.prompt || ''); setShareToken(p.share_token)
      setTheme(d.theme || p.style || 'clean'); setDeck({ title: p.title, slides: d.slides || [], placeholder: false })
      setActive(0); setMessages([]); setStage('editor')
    } catch (e) { push({ kind: 'danger', title: 'Could not open', msg: e instanceof Error ? e.message : undefined }) }
  }

  const copyOutline = () => {
    const text = [title, '', ...slides.map((s, i) => `${i + 1}. ${s.t} - ${s.sub}${s.bullets?.length ? '\n' + s.bullets.map(b => `   • ${b}`).join('\n') : ''}`)].join('\n')
    navigator.clipboard?.writeText(text); push({ kind: 'success', title: 'Outline copied' })
  }
  const doPptx = async () => { if (!wsId) return; try { downloadBlob(await deckPptxBlob(wsId, title, slides, theme), `${fileSlug(title)}.pptx`) } catch (e) { push({ kind: 'danger', title: 'PPTX export failed', msg: e instanceof Error ? e.message : undefined }) } }
  const doSavePdf = async () => { if (!wsId) return; await saveBlobToFiles(wsId, deckPdfBlob(title, slides, theme), `${fileSlug(title)}.pdf`, 'application/pdf'); push({ kind: 'success', title: 'Saved PDF to Files' }) }
  const doSavePptx = async () => { if (!wsId) return; await saveBlobToFiles(wsId, await deckPptxBlob(wsId, title, slides, theme), `${fileSlug(title)}.pptx`, 'application/vnd.openxmlformats-officedocument.presentationml.presentation'); push({ kind: 'success', title: 'Saved PPTX to Files' }) }

  // ── Prompt stage ──
  if (stage === 'prompt') {
    return (
      <div style={{ flex: 1, overflow: 'auto', background: 'var(--surface-2)', padding: '32px 24px' }}>
        <div style={{ width: '100%', maxWidth: 760, margin: '0 auto' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18 }}>
            <div>
              <h2 style={{ fontSize: 22, fontWeight: 700, margin: 0, letterSpacing: '-0.02em' }}>Generate a deck with AI</h2>
              <p style={{ fontSize: 13, color: 'var(--muted)', marginTop: 4 }}>Describe it in your own words - content, stats and sources come from your prompt.</p>
            </div>
            {wsId && <button className="btn btn-sm" onClick={() => open(<HistoryModal wsId={wsId} kind="deck" onOpen={openProject} />)}><Icon name="history" size={12} /> My decks</button>}
          </div>

          <div className="ai-border">
            <div className="inner" style={{ padding: 16 }}>
              <textarea value={prompt} onChange={e => setPrompt(e.target.value)} placeholder="e.g. A Series A pitch for our fintech app: problem, solution, market, traction, unit economics, team, ask…"
                style={{ width: '100%', minHeight: 96, fontSize: 14, lineHeight: 1.55, padding: 12, borderRadius: 8, border: '1px solid var(--border)', background: 'var(--surface)', resize: 'vertical', outline: 'none' }} />
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 12 }}>
                <div>
                  <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--muted)', marginBottom: 5 }}>Audience <span style={{ fontWeight: 400 }}>· optional</span></div>
                  <input value={audience} onChange={e => setAudience(e.target.value)} placeholder="e.g. seed investors" style={{ width: '100%', height: 34, padding: '0 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--surface)', fontSize: 13, outline: 'none' }} />
                </div>
                <div>
                  <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--muted)', marginBottom: 5 }}>Tone <span style={{ fontWeight: 400 }}>· optional</span></div>
                  <input value={tone} onChange={e => setTone(e.target.value)} placeholder="e.g. confident, concise" style={{ width: '100%', height: 34, padding: '0 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--surface)', fontSize: 13, outline: 'none' }} />
                </div>
              </div>
              <div style={{ display: 'flex', gap: 14, marginTop: 14, alignItems: 'flex-end', flexWrap: 'wrap' }}>
                <div>
                  <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--muted)', marginBottom: 5 }}>Theme</div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    {Object.values(DECK_THEMES).map(t => (
                      <button key={t.id} onClick={() => setTheme(t.id)} title={t.name}
                        style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '5px 10px', borderRadius: 999, fontSize: 12, cursor: 'pointer', border: '1px solid ' + (theme === t.id ? 'var(--primary)' : 'var(--border)'), background: theme === t.id ? 'var(--primary-soft)' : 'var(--surface)', color: theme === t.id ? 'var(--primary)' : 'var(--fg-2)', fontWeight: theme === t.id ? 600 : 500 }}>
                        <span style={{ width: 12, height: 12, borderRadius: 999, background: t.accent, border: `2px solid ${t.bg}`, boxShadow: '0 0 0 1px var(--border)' }} /> {t.name}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--muted)', marginBottom: 5 }}>Slides</div>
                  <div className="segment">{SLIDE_COUNTS.map(s => <button key={s} className={s === slideCount ? 'active' : ''} onClick={() => setSlideCount(s)}>{s}</button>)}</div>
                </div>
                <span className="spacer" />
                <button className="btn btn-ai btn-lg" onClick={start} disabled={!prompt.trim() || !wsId || busy}>
                  {busy ? <><span className="spinner" style={{ borderTopColor: 'white' }} /> Generating…</> : <><Icon name="sparkles" size={13} /> Generate deck</>}
                </button>
              </div>
              {note && <div style={{ marginTop: 10, fontSize: 12.5, color: 'var(--danger)' }}>{note}</div>}
            </div>
          </div>

          <div style={{ marginTop: 22 }}>
            <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 10 }}>Start from a template</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
              {DECK_TEMPLATES.map(t => (
                <button key={t.t} className="card hover-ring" style={{ padding: 14, textAlign: 'left' }} onClick={() => { setPrompt(t.p); setTheme(t.theme) }}>
                  <div style={{ width: 30, height: 30, borderRadius: 8, background: 'var(--surface-2)', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 10 }}><Icon name={t.ico} size={15} /></div>
                  <div style={{ fontSize: 13, fontWeight: 600 }}>{t.t}</div>
                  <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>{t.d}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    )
  }

  // ── Editor stage ──
  const s = slides[active]
  return (
    <div style={{ flex: 1, display: 'grid', gridTemplateColumns: '212px 1fr 328px', minHeight: 0, background: 'var(--surface-2)' }}>
      {/* Thumbnails */}
      <div style={{ background: 'var(--surface)', borderRight: '1px solid var(--border)', overflowY: 'auto', padding: 12 }}>
        <div style={{ fontSize: 10.5, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 10 }}>Slides ({slides.length})</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {slides.map((sl, i) => (
            <div key={i} onClick={() => setActive(i)} style={{ position: 'relative', borderRadius: 8, overflow: 'hidden', border: active === i ? '2px solid var(--primary)' : '1px solid var(--border)', cursor: 'pointer' }}>
              <div style={{ position: 'absolute', top: 4, left: 5, zIndex: 2, fontSize: 9, fontWeight: 700, color: '#fff', background: 'rgba(0,0,0,0.4)', borderRadius: 4, padding: '1px 4px' }} className="mono">{String(i + 1).padStart(2, '0')}</div>
              <AutoScaleSlide slide={sl} themeId={theme} index={i} total={slides.length} members={members} />
              {active === i && (
                <div style={{ position: 'absolute', bottom: 4, right: 4, display: 'flex', gap: 2, zIndex: 2 }}>
                  <MiniBtn ico="arrow_u" onClick={e => { e.stopPropagation(); moveSlide(i, -1) }} />
                  <MiniBtn ico="copy" onClick={e => { e.stopPropagation(); dupSlide(i) }} />
                  <MiniBtn ico="trash" onClick={e => { e.stopPropagation(); delSlide(i) }} danger />
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Preview */}
      <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0, minHeight: 0 }}>
        <div style={{ height: 50, borderBottom: '1px solid var(--border)', background: 'var(--surface)', display: 'flex', alignItems: 'center', gap: 8, padding: '0 14px' }}>
          <span style={{ fontSize: 13.5, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 260 }}>{title}</span>
          {s && <Badge kind="soft">{LAYOUT_META[s.layout]?.label || 'Slide'}</Badge>}
          <span className="spacer" />
          <button className="btn btn-primary btn-sm" onClick={() => setPresenting(true)}><Icon name="play" size={11} /> Present</button>
          <ShareMenu projectId={projectId} token={shareToken} onToken={setShareToken} />
          <ExportMenu onPdf={() => exportDeckPdf(title, slides, theme)} onPptx={doPptx} onSavePdf={doSavePdf} onSavePptx={doSavePptx} onCopy={copyOutline} />
          <VersionMenu projectId={projectId} onRestore={restore} />
          {wsId && <button className="btn btn-ghost btn-icon btn-sm" title="My decks" onClick={() => open(<HistoryModal wsId={wsId} kind="deck" onOpen={openProject} />)}><Icon name="folder" size={13} /></button>}
          <button className="btn btn-ghost btn-icon btn-sm" title="New deck" onClick={() => { setStage('prompt'); setDeck(null); setProjectId(null); setMessages([]) }}><Icon name="plus" size={13} /></button>
        </div>
        <div style={{ flex: 1, overflow: 'auto', padding: '24px 28px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
          {s && <div style={{ width: '100%', maxWidth: 940 }}><AutoScaleSlide slide={s} themeId={theme} index={active} total={slides.length} members={members} editable onChange={updateActiveSlide} onPickImage={pickImage} rounded={12} style={{ boxShadow: 'var(--shadow-md)', border: '1px solid var(--border)' }} /></div>}

          {s && (
            <div style={{ width: '100%', maxWidth: 940, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, padding: '8px 10px' }}>
              <span style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em', marginRight: 2 }}>Edit</span>
              <div style={{ width: 150 }}>
                <Select value={s.layout} onChange={v => patchActive({ layout: v })} ariaLabel="Layout"
                  options={Object.keys(LAYOUT_META).map(k => ({ value: k, label: LAYOUT_META[k].label }))} />
              </div>
              <button className="btn btn-ghost btn-sm" onClick={() => patchActive({ bullets: [...(s.bullets || []), 'New point'] })}><Icon name="plus" size={11} /> Bullet</button>
              <button className="btn btn-ghost btn-sm" onClick={() => patchActive({ stats: [...(s.stats || []), { value: '0', label: 'Metric' }] })}><Icon name="chart" size={11} /> Stat</button>
              {s.image
                ? <button className="btn btn-ghost btn-sm" onClick={() => patchActive({ image: null })}><Icon name="image" size={11} /> Remove image</button>
                : <button className="btn btn-ghost btn-sm" onClick={pickImage}><Icon name="image" size={11} /> Image</button>}
              <button className={`btn btn-ghost btn-sm ${showNote ? 'active' : ''}`} onClick={() => setShowNote(v => !v)}><Icon name="doc" size={11} /> Notes</button>
              <span className="spacer" />
              <button className="btn btn-ghost btn-sm" style={{ color: 'var(--danger)' }} disabled={slides.length <= 1} onClick={() => delSlide(active)}><Icon name="trash" size={11} /> Delete</button>
            </div>
          )}

          {s && showNote && (
            <textarea value={s.note || ''} onChange={e => patchActive({ note: e.target.value })} placeholder="Speaker notes for this slide (exported to PowerPoint)…"
              style={{ width: '100%', maxWidth: 940, minHeight: 66, fontSize: 13, lineHeight: 1.5, padding: 10, borderRadius: 10, border: '1px solid var(--border)', background: 'var(--surface)', resize: 'vertical', outline: 'none' }} />
          )}

          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <button className="btn btn-sm btn-icon" disabled={active === 0} onClick={() => setActive(a => a - 1)}><Icon name="chevron_l" size={13} /></button>
            <span className="mono" style={{ fontSize: 12, color: 'var(--muted)' }}>{active + 1} / {slides.length}</span>
            <button className="btn btn-sm btn-icon" disabled={active >= slides.length - 1} onClick={() => setActive(a => a + 1)}><Icon name="chevron_r" size={13} /></button>
            <span style={{ fontSize: 11.5, color: 'var(--muted-2)', marginLeft: 8 }}>Tip: click any title, number or bullet on the slide to edit it.</span>
          </div>

          <input ref={fileInputRef} type="file" accept="image/*" onChange={onImageFile} style={{ display: 'none' }} />
        </div>
      </div>

      {/* AI assistant */}
      <div style={{ borderLeft: '1px solid var(--border)', background: 'var(--surface)', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
        <div style={{ padding: '12px 14px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: 8 }}>
          <div style={{ width: 24, height: 24, borderRadius: 7, background: 'var(--ai-grad)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="sparkles" size={12} /></div>
          <span style={{ fontSize: 13, fontWeight: 600 }}>Deck assistant</span>
        </div>
        <ChatPanel messages={messages} busy={editing} placeholder="Edit by chatting… e.g. add a risks slide, cite a market source on slide 4"
          onSend={sendEdit}
          emptyHint={<div style={{ fontSize: 12.5, color: 'var(--muted)', lineHeight: 1.6, padding: '6px 2px' }}>Ask me to refine the deck - add or remove slides, rewrite copy, add stats or sources, or restyle it. I&apos;ll update the slides live.</div>} />
      </div>

      {presenting && s && <PresentOverlay slides={slides} themeId={theme} title={title} members={members} onClose={() => setPresenting(false)} />}
    </div>
  )
}

const MiniBtn = ({ ico, onClick, danger }: { ico: string; onClick: (e: React.MouseEvent) => void; danger?: boolean }) => (
  <button onClick={onClick} style={{ width: 22, height: 22, borderRadius: 6, border: 'none', cursor: 'pointer', background: 'rgba(255,255,255,0.92)', color: danger ? 'var(--danger)' : 'var(--fg-2)', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 1px 3px rgba(0,0,0,0.2)' }}>
    <Icon name={ico} size={11} />
  </button>
)

// ── Screen shell ─────────────────────────────────────────────────────────────
export function AIDesignScreen() {
  const wsId = useWorkspace().activeWorkspace?.id
  const [mode, setMode] = React.useState<'design' | 'deck'>('design')
  return (
    <div className="content" style={{ padding: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      <div style={{ padding: '10px 20px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: 12, background: 'var(--surface)' }}>
        <Icon name="design" size={16} style={{ color: 'var(--primary)' }} />
        <h1 style={{ fontSize: 16, fontWeight: 600, margin: 0 }}>AI Design</h1>
        <Badge kind="ai">Beta</Badge>
        <span className="spacer" />
        <div style={{ display: 'inline-flex', gap: 3, padding: 3, borderRadius: 11, background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
          {([['design', 'design', 'Design'], ['deck', 'layers', 'Deck']] as const).map(([id, ico, label]) => {
            const on = mode === id
            return (
              <button key={id} onClick={() => setMode(id)}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 7, padding: '7px 18px', borderRadius: 8, fontSize: 13, fontWeight: on ? 600 : 500, cursor: 'pointer', color: on ? 'var(--fg)' : 'var(--muted)', background: on ? 'var(--surface)' : 'transparent', boxShadow: on ? '0 1px 3px rgba(0,0,0,0.08)' : 'none' }}>
                <Icon name={ico} size={13} style={{ color: on ? 'var(--primary)' : 'var(--muted)' }} /> {label}
              </button>
            )
          })}
        </div>
      </div>
      {mode === 'design' ? <DesignStudio wsId={wsId} /> : <DeckStudio wsId={wsId} />}
    </div>
  )
}
