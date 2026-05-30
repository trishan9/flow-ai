'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  Search, Sparkles, Loader2, CornerDownLeft, CheckSquare, FileText, Star,
  LayoutDashboard, MessageSquare, Video, Code2, Users, Settings, ArrowRight,
} from 'lucide-react'
import { useModal } from '@/components/layout/modal-context'
import { useWorkspace } from '@/contexts/workspace-context'
import { search as searchApi, type SearchHit } from '@/lib/api/dashboard'
import { askAI } from '@/lib/api/ai'

type NavCmd = { id: string; label: string; icon: React.ReactNode; path: string }

export function CommandPalette() {
  const { close } = useModal()
  const router = useRouter()
  const { activeWorkspace } = useWorkspace()
  const wsId = activeWorkspace?.id
  const base = wsId ? `/w/${wsId}` : ''

  const NAV: NavCmd[] = useMemo(() => [
    { id: 'home', label: 'Go to Dashboard', icon: <LayoutDashboard size={15} />, path: `${base}/dashboard` },
    { id: 'tasks', label: 'Go to Tasks', icon: <CheckSquare size={15} />, path: `${base}/tasks` },
    { id: 'chat', label: 'Go to Chat', icon: <MessageSquare size={15} />, path: `${base}/chat` },
    { id: 'docs', label: 'Go to Docs', icon: <FileText size={15} />, path: `${base}/docs` },
    { id: 'decisions', label: 'Go to Decisions', icon: <Star size={15} />, path: `${base}/decisions` },
    { id: 'meetings', label: 'Go to Meetings', icon: <Video size={15} />, path: `${base}/meetings` },
    { id: 'aicode', label: 'Go to AI Code', icon: <Code2 size={15} />, path: `${base}/ai-code` },
    { id: 'members', label: 'Go to Members', icon: <Users size={15} />, path: `${base}/members` },
    { id: 'settings', label: 'Go to Settings', icon: <Settings size={15} />, path: `${base}/settings` },
  ], [base])

  const [q, setQ] = useState('')
  const [hits, setHits] = useState<SearchHit[]>([])
  const [searching, setSearching] = useState(false)
  const [active, setActive] = useState(0)
  const [answer, setAnswer] = useState<string | null>(null)
  const [asking, setAsking] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => { inputRef.current?.focus() }, [])

  // Debounced workspace search.
  useEffect(() => {
    setAnswer(null)
    if (!wsId || q.trim().length < 2) { setHits([]); return }
    let alive = true
    setSearching(true)
    const id = setTimeout(async () => {
      try { const r = await searchApi(wsId, q.trim()); if (alive) setHits(r.hits) }
      catch { if (alive) setHits([]) }
      finally { if (alive) setSearching(false) }
    }, 220)
    return () => { alive = false; clearTimeout(id) }
  }, [q, wsId])

  const navFiltered = q.trim()
    ? NAV.filter(n => n.label.toLowerCase().includes(q.toLowerCase()))
    : NAV.slice(0, 6)

  const doAsk = async () => {
    if (!wsId || !q.trim()) return
    setAsking(true); setAnswer('')
    try { const r = await askAI(wsId, q.trim()); setAnswer(r.answer) }
    catch (e) { setAnswer(e instanceof Error ? e.message : 'AI is unavailable.') }
    finally { setAsking(false) }
  }

  const openHit = (h: SearchHit) => {
    const map: Record<string, string> = { task: 'tasks', doc: 'docs', decision: 'decisions' }
    router.push(`${base}/${map[h.type] ?? 'dashboard'}`)
    close()
  }

  // Flat selectable rows: [Ask AI, ...hits, ...nav]
  const rows = useMemo(() => {
    const r: { kind: 'ask' | 'hit' | 'nav'; data?: SearchHit | NavCmd }[] = []
    if (q.trim()) r.push({ kind: 'ask' })
    hits.forEach(h => r.push({ kind: 'hit', data: h }))
    navFiltered.forEach(n => r.push({ kind: 'nav', data: n }))
    return r
  }, [q, hits, navFiltered])

  useEffect(() => { setActive(0) }, [q])

  const runRow = (i: number) => {
    const row = rows[i]
    if (!row) return
    if (row.kind === 'ask') doAsk()
    else if (row.kind === 'hit') openHit(row.data as SearchHit)
    else { router.push((row.data as NavCmd).path); close() }
  }

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive(a => Math.min(a + 1, rows.length - 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(a => Math.max(a - 1, 0)) }
    else if (e.key === 'Enter') { e.preventDefault(); runRow(active) }
    else if (e.key === 'Escape') { e.preventDefault(); close() }
  }

  const hitIcon = (t: string) => t === 'task' ? <CheckSquare size={15} /> : t === 'doc' ? <FileText size={15} /> : <Star size={15} />

  return (
    <div style={{ width: 600, maxWidth: '92vw', display: 'flex', flexDirection: 'column', maxHeight: '70vh' }}>
      {/* Input */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '14px 18px', borderBottom: '1px solid var(--border)' }}>
        <Search size={17} color="var(--muted-2)" />
        <input ref={inputRef} value={q} onChange={e => setQ(e.target.value)} onKeyDown={onKey}
          placeholder="Search tasks, docs, decisions - or ask AI…"
          style={{ flex: 1, border: 'none', outline: 'none', fontSize: 15, color: 'var(--fg)', background: 'transparent' }} />
        {searching && <Loader2 size={15} className="animate-spin" color="var(--muted-2)" />}
        <span style={{ fontSize: 10, padding: '2px 6px', borderRadius: 5, border: '1px solid var(--border)', color: 'var(--muted-2)', fontFamily: 'var(--font-mono)' }}>esc</span>
      </div>

      {/* AI answer */}
      {(answer !== null || asking) && (
        <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--border)', background: 'var(--surface-2)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 6, fontSize: 12, fontWeight: 600, color: 'var(--primary)' }}>
            <Sparkles size={13} /> FlowAI
          </div>
          <div style={{ fontSize: 13.5, color: 'var(--fg-2)', lineHeight: 1.55, whiteSpace: 'pre-wrap' }}>
            {asking && !answer ? <span style={{ color: 'var(--muted-2)' }}>Thinking…</span> : answer}
          </div>
        </div>
      )}

      {/* Results */}
      <div style={{ overflowY: 'auto', padding: 6 }}>
        {rows.map((row, i) => {
          const isActive = i === active
          const common: React.CSSProperties = {
            display: 'flex', alignItems: 'center', gap: 11, width: '100%', padding: '9px 12px',
            borderRadius: 8, cursor: 'pointer', border: 'none', textAlign: 'left',
            background: isActive ? 'var(--primary-soft)' : 'transparent',
          }
          if (row.kind === 'ask') {
            return (
              <button key="ask" onMouseEnter={() => setActive(i)} onClick={() => runRow(i)} style={common}>
                <div style={{ width: 28, height: 28, borderRadius: 7, background: 'linear-gradient(135deg,#16a34a,#14b8a6,#0ea5e9)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <Sparkles size={14} color="#fff" />
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--fg)' }}>Ask AI: <span style={{ color: 'var(--primary)' }}>{q}</span></div>
                  <div style={{ fontSize: 11.5, color: 'var(--muted-2)' }}>Get an answer about your workspace</div>
                </div>
                {asking ? <Loader2 size={14} className="animate-spin" color="var(--primary)" /> : <CornerDownLeft size={13} color="var(--muted-2)" />}
              </button>
            )
          }
          if (row.kind === 'hit') {
            const h = row.data as SearchHit
            return (
              <button key={`h${i}`} onMouseEnter={() => setActive(i)} onClick={() => runRow(i)} style={common}>
                <div style={{ width: 28, height: 28, borderRadius: 7, background: 'var(--surface-3)', color: 'var(--muted)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>{hitIcon(h.type)}</div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13.5, color: 'var(--fg)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{h.title}</div>
                  <div style={{ fontSize: 11.5, color: 'var(--muted-2)', textTransform: 'capitalize' }}>{h.type}{h.subtitle ? ` · ${h.subtitle}` : ''}</div>
                </div>
                <ArrowRight size={13} color="var(--muted-2)" />
              </button>
            )
          }
          const n = row.data as NavCmd
          return (
            <button key={n.id} onMouseEnter={() => setActive(i)} onClick={() => runRow(i)} style={common}>
              <div style={{ width: 28, height: 28, borderRadius: 7, background: 'var(--surface-3)', color: 'var(--muted)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>{n.icon}</div>
              <span style={{ flex: 1, fontSize: 13.5, color: 'var(--fg)' }}>{n.label}</span>
            </button>
          )
        })}
        {rows.length === 0 && <div style={{ padding: '24px', textAlign: 'center', fontSize: 13, color: 'var(--muted-2)' }}>No results.</div>}
      </div>

      <div style={{ display: 'flex', gap: 14, padding: '8px 16px', borderTop: '1px solid var(--border)', fontSize: 11, color: 'var(--muted-2)' }}>
        <span>↑↓ navigate</span><span>⏎ select</span><span>esc close</span>
      </div>
    </div>
  )
}
