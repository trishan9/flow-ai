'use client'

// Decisions - wired to the FastAPI backend, matching the reference design
// (FlowAI/src/app/components/decisions.tsx): two-pane list + detail with ID
// chips, source icons, search, skeleton loading, optimistic create/update,
// a real activity timeline, and create-task / copy-link actions.

import React from 'react'
import { Icon, Avatar, Badge } from '@/components/flowai/primitives'
import { Dropdown, MenuItem, useToast } from '@/components/flowai/overlays'
import { DropdownMenuItem, DropdownMenuSeparator } from '@/components/ui/dropdown-menu'
import { Select } from '@/components/ui/Select'
import { useWorkspace } from '@/contexts/workspace-context'
import { listMembers, memberLabel, type Member } from '@/lib/api/members'
import { createTask, listTaskActivity, type TaskActivity } from '@/lib/api/tasks'
import {
  createDecision, deleteDecision, listDecisions, scanDecisions, updateDecision, type Decision,
} from '@/lib/api/decisions'

const STATUS_STYLE: Record<string, { kind: string; label: string }> = {
  approved:       { kind: 'success', label: 'Approved' },
  proposed:       { kind: 'info',    label: 'Proposed' },
  'needs-review': { kind: 'warning', label: 'Needs review' },
  rejected:       { kind: 'danger',  label: 'Rejected' },
}
// Per-status accent + soft tint. Every tint is near-white so the panel stays light.
// `hex` is the same colour spelled literally: dropdown menus portal OUT of
// .flowai-scope, so var(--info) & co. resolve to nothing inside a popup.
const STATUS_TONE: Record<string, { fg: string; soft: string; ico: string; hex: string }> = {
  proposed:       { fg: 'var(--info)',    soft: 'var(--info-soft)',    ico: 'clock', hex: 'var(--info)' },
  approved:       { fg: 'var(--success)', soft: 'var(--success-soft)', ico: 'check', hex: 'var(--primary)' },
  'needs-review': { fg: 'var(--warning)', soft: 'var(--warning-soft)', ico: 'alert', hex: 'var(--warning)' },
  rejected:       { fg: 'var(--danger)',  soft: 'var(--danger-soft)',  ico: 'x',     hex: '#c2410c' },
}
// Literal equivalents of --muted / --muted-2 / --primary, for the same reason.
const MENU_MUTED = 'var(--muted)'
const MENU_MUTED_2 = 'var(--muted-2)'
const MENU_PRIMARY = 'var(--primary)'
// What each status actually means, spelled out in the status menu.
const STATUS_HINT: Record<string, string> = {
  proposed: 'On the table - not locked in yet',
  approved: 'Agreed and in effect',
  'needs-review': 'The AI wasn’t sure - a human should confirm',
  rejected: 'Considered and turned down',
}
const STATUS_TABS = [
  { id: 'all', label: 'All' },
  { id: 'proposed', label: 'Proposed' },
  { id: 'approved', label: 'Approved' },
  { id: 'needs-review', label: 'Needs review' },
  { id: 'rejected', label: 'Rejected' },
]
const CATEGORIES = ['Backend', 'Frontend', 'Design', 'API', 'Scope', 'Infra', 'Product', 'AI', 'Engineering', 'Security', 'Process', 'Other']

// Where a decision was captured from - mirrors the extractor's collectors.
const SOURCE_FILTERS = [
  { id: 'all', label: 'All', ico: 'layers' },
  { id: 'chat', label: 'Chat', ico: 'msg' },
  { id: 'meeting', label: 'Meetings', ico: 'video' },
  { id: 'task', label: 'Tasks', ico: 'check' },
  { id: 'doc', label: 'Docs', ico: 'doc' },
  { id: 'manual', label: 'Manual', ico: 'user' },
]

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
function fmtWhen(iso: string): string {
  const d = new Date(iso)
  return `${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`
}
function shortId(id: string): string {
  return `D-${id.replace(/-/g, '').slice(0, 4).toUpperCase()}`
}
// Where a decision came from, and how to get back there.
const SOURCE_META: Record<string, { label: string; ico: string; path: (id: string) => string }> = {
  chat:    { label: 'Chat',    ico: 'thread', path: id => `chat?channel=${id}` },
  meeting: { label: 'Meeting', ico: 'video',  path: id => `meetings?meeting=${id}` },
  task:    { label: 'Task',    ico: 'check',  path: id => `tasks?task=${id}` },
  doc:     { label: 'Doc',     ico: 'doc',    path: id => `docs?doc=${id}` },
  manual:  { label: 'Manual',  ico: 'user',   path: () => '' },
}
function sourceMeta(d: Decision) {
  return SOURCE_META[(d.source?.kind as string) || ''] ?? { label: 'AI scan', ico: 'smart', path: () => '' }
}
function sourceIcon(d: Decision): string {
  return sourceMeta(d).ico
}
/** Deep link back to the message / meeting / task / doc this came from. */
function sourceHref(wsId: string, d: Decision): string | null {
  const id = d.source?.id as string | undefined
  const sub = id ? sourceMeta(d).path(id) : ''
  return sub ? `/w/${wsId}/${sub}` : null
}

/** A borderless textarea that grows with its content - no scrollbar, no resize grip. */
const AutoTextarea = ({ value, onChange, onBlur, placeholder, ariaLabel, style }: {
  value: string; onChange: (v: string) => void; onBlur: () => void
  placeholder?: string; ariaLabel?: string; style?: React.CSSProperties
}) => {
  const ref = React.useRef<HTMLTextAreaElement>(null)
  const fit = React.useCallback(() => {
    const el = ref.current
    if (el) { el.style.height = 'auto'; el.style.height = `${el.scrollHeight}px` }
  }, [])
  React.useEffect(fit, [fit, value])
  return (
    <textarea ref={ref} value={value} aria-label={ariaLabel} placeholder={placeholder}
      onChange={e => { onChange(e.target.value); fit() }} onBlur={onBlur} rows={1}
      style={{ width: '100%', border: 0, background: 'transparent', outline: 'none', resize: 'none', overflow: 'hidden', fontFamily: 'inherit', display: 'block', ...style }} />
  )
}

const ListSkeleton = () => (
  <>
    {[0, 1, 2, 3, 4].map(i => (
      <div key={i} style={{ padding: '14px 20px', borderBottom: '1px solid var(--border)', display: 'flex', gap: 10 }}>
        <div className="skeleton" style={{ width: 28, height: 28, borderRadius: 7, flexShrink: 0 }} />
        <div style={{ flex: 1 }}>
          <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
            <div className="skeleton" style={{ width: 64, height: 16, borderRadius: 999 }} />
            <div className="skeleton" style={{ width: 48, height: 16, borderRadius: 999 }} />
          </div>
          <div className="skeleton" style={{ width: `${85 - i * 9}%`, height: 14, marginBottom: 6 }} />
          <div className="skeleton" style={{ width: 130, height: 10 }} />
        </div>
      </div>
    ))}
  </>
)

export function DecisionsScreen() {
  const { activeWorkspace } = useWorkspace()
  const wsId = activeWorkspace?.id
  const { push } = useToast()

  const [decisions, setDecisions] = React.useState<Decision[]>([])
  const [members, setMembers] = React.useState<Member[]>([])
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)
  const [filter, setFilter] = React.useState('all')
  const [sourceFilter, setSourceFilter] = React.useState('all')
  const [search, setSearch] = React.useState('')
  const [activeId, setActiveId] = React.useState<string | null>(null)
  const [scanning, setScanning] = React.useState(false)

  const memberMap = React.useMemo(() => Object.fromEntries(members.map(m => [m.user_id, m])), [members])

  const load = React.useCallback(async () => {
    if (!wsId) return
    setLoading(true); setError(null)
    try {
      const [d, m] = await Promise.all([listDecisions(wsId), listMembers(wsId)])
      setDecisions(d); setMembers(m)
      setActiveId(prev => (prev && d.some(x => x.id === prev)) ? prev : d[0]?.id ?? null)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load decisions')
    } finally {
      setLoading(false)
    }
  }, [wsId])

  React.useEffect(() => { load() }, [load])

  // Deep link: ?decision=<id> (used by "Copy link")
  const deepLinked = React.useRef(false)
  React.useEffect(() => {
    if (deepLinked.current || decisions.length === 0) return
    const id = new URLSearchParams(window.location.search).get('decision')
    if (id && decisions.some(d => d.id === id)) { setActiveId(id); deepLinked.current = true }
  }, [decisions])

  const patch = async (id: string, data: Partial<Decision>) => {
    const prev = decisions
    setDecisions(ds => ds.map(d => d.id === id ? { ...d, ...data } as Decision : d))
    try {
      const updated = await updateDecision(id, data as Record<string, never>)
      setDecisions(ds => ds.map(d => d.id === id ? updated : d))
    } catch {
      setDecisions(prev)
      push({ kind: 'danger', title: 'Could not update decision' })
    }
  }

  /** Ask the AI to read the workspace's activity and log what it finds. */
  const runScan = async () => {
    if (!wsId || scanning) return
    setScanning(true)
    try {
      const r = await scanDecisions(wsId)
      const where = Object.entries(r.scanned).filter(([, n]) => n > 0).map(([k, n]) => `${n} ${k}`).join(', ')
      if (!r.ai) {
        push({ kind: 'warning', title: 'AI unavailable', msg: r.note ?? undefined })
      } else if (r.created.length === 0) {
        push({
          kind: 'info',
          title: 'No new decisions found',
          msg: r.skipped_duplicates > 0
            ? `${r.skipped_duplicates} already logged. Scanned ${where || 'nothing'}.`
            : `Scanned ${where || 'nothing new'}.`,
        })
      } else {
        setDecisions(prev => [...r.created, ...prev])
        setActiveId(r.created[0].id)
        push({
          kind: 'success',
          title: `Logged ${r.created.length} decision${r.created.length === 1 ? '' : 's'}`,
          msg: `From ${where}.${r.skipped_duplicates ? ` ${r.skipped_duplicates} already known.` : ''}`,
        })
      }
    } catch (e) {
      push({ kind: 'danger', title: 'Scan failed', msg: e instanceof Error ? e.message : undefined })
    } finally { setScanning(false) }
  }

  // Optimistic create: the new decision appears and opens instantly.
  const addDecision = async () => {
    if (!wsId) return
    const tempId = 'tmp-' + Math.random().toString(36).slice(2)
    const optimistic: Decision = {
      id: tempId, title: 'New decision', summary: null, category: 'Other', status: 'proposed',
      source: { kind: 'manual' }, rationale: null, excerpt: null, alternatives: [], confidence: 1,
      decided_by: null, workspace_id: wsId, author_id: null, created_at: new Date().toISOString(),
    }
    setDecisions(ds => [optimistic, ...ds])
    setActiveId(tempId)
    try {
      const created = await createDecision(wsId, { title: 'New decision', category: 'Other', status: 'proposed' })
      setDecisions(ds => ds.map(d => d.id === tempId ? created : d))
      setActiveId(prev => prev === tempId ? created.id : prev)
    } catch {
      setDecisions(ds => ds.filter(d => d.id !== tempId))
      setActiveId(prev => prev === tempId ? null : prev)
      push({ kind: 'danger', title: 'Could not log decision' })
    }
  }

  const remove = async (id: string) => {
    const prev = decisions
    setDecisions(ds => ds.filter(d => d.id !== id))
    setActiveId(null)
    try { await deleteDecision(id); push({ kind: 'success', title: 'Decision deleted' }) }
    catch { setDecisions(prev); push({ kind: 'danger', title: 'Could not delete decision' }) }
  }

  const q = search.trim().toLowerCase()
  const filtered = decisions.filter(d =>
    (filter === 'all' ? true : d.status === filter) &&
    (sourceFilter === 'all' ? true : (d.source?.kind as string) === sourceFilter) &&
    (!q || d.title.toLowerCase().includes(q) || (d.summary ?? '').toLowerCase().includes(q) ||
      d.category.toLowerCase().includes(q) || (d.excerpt ?? '').toLowerCase().includes(q)))
  const active = activeId ? decisions.find(d => d.id === activeId) ?? null : null

  const counts = {
    all: decisions.length,
    proposed: decisions.filter(d => d.status === 'proposed').length,
    approved: decisions.filter(d => d.status === 'approved').length,
    'needs-review': decisions.filter(d => d.status === 'needs-review').length,
    rejected: decisions.filter(d => d.status === 'rejected').length,
  }
  const activeSource = SOURCE_FILTERS.find(f => f.id === sourceFilter) ?? SOURCE_FILTERS[0]

  return (
    <div className="content content-pad" style={{ padding: 0 }}>
      <div style={{ display: 'grid', gridTemplateColumns: '1.05fr 1fr', height: '100%', minHeight: 0 }}>
        {/* List */}
        <div style={{ borderRight: '1px solid var(--border)', display: 'flex', flexDirection: 'column', minHeight: 0, background: 'var(--surface)' }}>
          <div style={{ padding: '16px 20px 12px', borderBottom: '1px solid var(--border)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Icon name="smart" size={16} style={{ color: 'var(--primary)' }} />
              <h2 style={{ margin: 0, fontSize: 16, fontWeight: 600, letterSpacing: '-0.01em' }}>Decisions</h2>
              <Badge kind="success">{decisions.length} captured</Badge>
              <span className="spacer" />
              <button className="btn btn-ai btn-sm" disabled={!wsId || scanning} onClick={runScan}
                title="Read chat, meetings, tasks and docs and log the decisions found">
                {scanning ? <><span className="spinner" style={{ borderTopColor: 'white' }} /> Scanning…</> : <><Icon name="sparkles" size={11} /> Find decisions</>}
              </button>
              <button className="btn btn-sm" disabled={!wsId} onClick={addDecision}><Icon name="plus" size={11} /> Log</button>
            </div>
            <div style={{ fontSize: 12.5, color: 'var(--muted)', marginTop: 4 }}>
              Every choice your team made - AI reads chat, meetings, tasks and docs so nothing gets lost.
            </div>
          </div>

          {/* Status tabs - an underline rail, not a row of boxes */}
          <div style={{ display: 'flex', alignItems: 'stretch', gap: 2, padding: '0 20px', borderBottom: '1px solid var(--border)' }}>
            {STATUS_TABS.map(f => {
              const on = filter === f.id
              const n = counts[f.id as keyof typeof counts]
              return (
                <button key={f.id} onClick={() => setFilter(f.id)} aria-pressed={on}
                  style={{
                    position: 'relative', padding: '11px 3px', marginRight: 16, background: 'none', border: 0,
                    cursor: 'pointer', fontSize: 13, fontWeight: on ? 600 : 500,
                    color: on ? 'var(--fg)' : 'var(--muted)', display: 'inline-flex', alignItems: 'center', gap: 7,
                  }}>
                  {f.id !== 'all' && <span style={{ width: 6, height: 6, borderRadius: 999, background: STATUS_TONE[f.id].fg, opacity: on ? 1 : 0.45 }} />}
                  {f.label}
                  <span style={{ fontSize: 11, fontWeight: 600, padding: '1px 6px', borderRadius: 999, background: on ? 'var(--primary-soft)' : 'var(--surface-2)', color: on ? 'var(--primary)' : 'var(--muted-2)' }}>{n}</span>
                  <span style={{ position: 'absolute', left: 0, right: 0, bottom: -1, height: 2, borderRadius: 2, background: on ? 'var(--primary)' : 'transparent' }} />
                </button>
              )
            })}
          </div>

          {/* Search + source, one quiet row */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 20px', borderBottom: '1px solid var(--border)' }}>
            <div className="input" style={{ height: 30, padding: '0 10px', flex: 1 }}>
              <Icon name="search" size={12} style={{ color: 'var(--muted-2)', marginRight: 7 }} />
              <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search decisions, quotes, categories…" style={{ fontSize: 12.5 }} />
              {search && <button className="btn btn-ghost btn-icon btn-sm" aria-label="Clear search" onClick={() => setSearch('')} style={{ height: 20, width: 20 }}><Icon name="x" size={11} /></button>}
            </div>
            <Dropdown width={196} trigger={({ open }) => (
              <button className="btn btn-sm" aria-label="Filter by source" style={{ height: 30, flexShrink: 0, color: sourceFilter === 'all' ? undefined : 'var(--primary)', borderColor: sourceFilter === 'all' ? undefined : 'var(--primary)' }}>
                <Icon name={activeSource.ico} size={11} />
                {sourceFilter === 'all' ? 'All sources' : activeSource.label}
                <Icon name="chevron_d" size={11} style={{ opacity: 0.6, transform: open ? 'rotate(180deg)' : undefined }} />
              </button>
            )}>
              {SOURCE_FILTERS.map(f => {
                const n = f.id === 'all' ? decisions.length : decisions.filter(d => (d.source?.kind as string) === f.id).length
                return (
                  <DropdownMenuItem key={f.id} onClick={() => setSourceFilter(f.id)} className="gap-2.5 px-2.5 py-1.5 text-[13px]">
                    <Icon name={f.ico} size={14} className="ico shrink-0 opacity-70" />
                    <span className="flex-1">{f.label}</span>
                    <span className="mono" style={{ fontSize: 11, color: MENU_MUTED_2 }}>{n}</span>
                    {sourceFilter === f.id && <Icon name="check" size={12} style={{ color: MENU_PRIMARY }} />}
                  </DropdownMenuItem>
                )
              })}
            </Dropdown>
          </div>
          <div style={{ overflow: 'auto', flex: 1 }}>
            {loading && <ListSkeleton />}
            {!loading && error && <div style={{ padding: 24, color: 'var(--danger)', fontSize: 13 }}>{error} <button className="btn btn-sm" onClick={load} style={{ marginLeft: 8 }}>Retry</button></div>}
            {!loading && !error && decisions.length === 0 && (
              <div style={{ padding: '48px 32px', textAlign: 'center', color: 'var(--muted)' }}>
                <div style={{ width: 44, height: 44, borderRadius: 12, background: 'var(--ai-grad)', color: 'white', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', marginBottom: 12 }}>
                  <Icon name="sparkles" size={20} />
                </div>
                <div style={{ fontSize: 14.5, fontWeight: 600, color: 'var(--fg)', marginBottom: 6 }}>No decisions logged yet</div>
                <div style={{ fontSize: 12.5, lineHeight: 1.6, maxWidth: 330, margin: '0 auto 16px' }}>
                  Let the AI read your chat, meetings, tasks and docs - it pulls out what the team actually decided, with the exact line it came from.
                </div>
                <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
                  <button className="btn btn-ai btn-sm" disabled={!wsId || scanning} onClick={runScan}>
                    {scanning ? <><span className="spinner" style={{ borderTopColor: 'white' }} /> Scanning…</> : <><Icon name="sparkles" size={11} /> Find decisions</>}
                  </button>
                  <button className="btn btn-sm" disabled={!wsId} onClick={addDecision}>Log one manually</button>
                </div>
              </div>
            )}
            {!loading && !error && filtered.map(d => {
              const t = STATUS_TONE[d.status] ?? STATUS_TONE.proposed
              const owner = d.author_id ? memberMap[d.author_id] : undefined
              const isActive = active?.id === d.id
              return (
                <button key={d.id} onClick={() => setActiveId(d.id)} className="decision-row" aria-current={isActive}
                  style={{
                    display: 'block', width: '100%', textAlign: 'left', padding: '13px 20px 13px 17px',
                    borderBottom: '1px solid var(--border)',
                    background: isActive ? 'var(--primary-soft)' : 'transparent',
                    borderLeft: `3px solid ${isActive ? 'var(--primary)' : 'transparent'}`, cursor: 'pointer',
                  }}>
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: 11 }}>
                    <div style={{ width: 30, height: 30, borderRadius: 9, background: 'var(--surface)', border: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--muted)', flexShrink: 0, marginTop: 1 }}>
                      <Icon name={sourceIcon(d)} size={13} />
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                        <span title={STATUS_STYLE[d.status]?.label} style={{ width: 7, height: 7, borderRadius: 999, background: t.fg, flexShrink: 0 }} />
                        <span style={{ fontSize: 13.5, fontWeight: 550, lineHeight: 1.35, color: 'var(--fg)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{d.title}</span>
                        <span className="spacer" />
                        <span className="mono" style={{ fontSize: 10.5, color: 'var(--muted-2)', flexShrink: 0 }}>{shortId(d.id)}</span>
                      </div>
                      {d.excerpt && (
                        <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 5, lineHeight: 1.5, display: '-webkit-box', WebkitLineClamp: 1, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                          “{d.excerpt}”
                        </div>
                      )}
                      <div style={{ fontSize: 11.5, color: 'var(--muted-2)', marginTop: 7, display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
                        <span style={{ fontWeight: 600, color: 'var(--muted)', flexShrink: 0 }}>{d.category}</span>
                        <span>·</span>
                        {owner && <><span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, flexShrink: 0 }}><Avatar name={memberLabel(owner)} url={owner?.avatar_url} size="sm" style={{ width: 15, height: 15, fontSize: 7.5 }} /> {memberLabel(owner).split(' ')[0]}</span><span>·</span></>}
                        <span style={{ flexShrink: 0 }}>{fmtWhen(d.created_at)}</span>
                        {d.source?.name ? <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>· {d.source.name as string}</span> : null}
                        <span className="spacer" />
                        <ConfidenceChip value={d.confidence} />
                      </div>
                    </div>
                  </div>
                </button>
              )
            })}
            {!loading && !error && decisions.length > 0 && filtered.length === 0 && (
              <div style={{ padding: '24px', textAlign: 'center', color: 'var(--muted)', fontSize: 13 }}>No matching decisions.</div>
            )}
          </div>
        </div>

        {/* Detail */}
        <div style={{ overflow: 'auto', padding: '0 32px 32px', background: 'var(--surface)' }}>
          {loading ? (
            <div style={{ maxWidth: 900, margin: '0 auto', paddingTop: 28 }}>
              <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
                <div className="skeleton" style={{ width: 52, height: 18 }} />
                <div className="skeleton" style={{ width: 80, height: 18, borderRadius: 999 }} />
              </div>
              <div className="skeleton" style={{ width: '75%', height: 24, marginBottom: 10 }} />
              <div className="skeleton" style={{ width: '100%', height: 60, marginBottom: 16 }} />
              <div className="skeleton" style={{ width: '100%', height: 120 }} />
            </div>
          ) : active ? (
            <DecisionDetail key={active.id} d={active} wsId={wsId!} owner={active.author_id ? memberMap[active.author_id] : undefined}
              memberMap={memberMap} onPatch={patch} onDelete={remove} push={push} />
          ) : (
            <div style={{ color: 'var(--muted)', fontSize: 13, padding: '52px 24px', textAlign: 'center' }}>Select a decision to view details.</div>
          )}
        </div>
      </div>
    </div>
  )
}

const DecisionDetail = ({ d, wsId, owner, memberMap, onPatch, onDelete, push }: {
  d: Decision; wsId: string; owner: Member | undefined; memberMap: Record<string, Member>
  onPatch: (id: string, data: Partial<Decision>) => void; onDelete: (id: string) => void
  push: (t: { kind?: 'success' | 'info' | 'warning' | 'danger' | 'ai'; title: string; msg?: string }) => void
}) => {
  const [title, setTitle] = React.useState(d.title)
  const [summary, setSummary] = React.useState(d.summary ?? '')
  const [rationale, setRationale] = React.useState(d.rationale ?? '')
  const [activity, setActivity] = React.useState<TaskActivity[] | null>(null)
  const [creatingTask, setCreatingTask] = React.useState(false)
  React.useEffect(() => { setTitle(d.title); setSummary(d.summary ?? ''); setRationale(d.rationale ?? '') }, [d.id, d.title, d.summary, d.rationale])
  React.useEffect(() => {
    if (d.id.startsWith('tmp-')) { setActivity([]); return }
    setActivity(null)
    listTaskActivity(wsId, d.id).then(setActivity).catch(() => setActivity([]))
  }, [wsId, d.id])

  const copyLink = () => {
    const url = `${window.location.origin}/w/${wsId}/decisions?decision=${d.id}`
    navigator.clipboard.writeText(url).then(
      () => push({ kind: 'success', title: 'Decision link copied' }),
      () => push({ kind: 'danger', title: 'Could not copy link' }),
    )
  }

  const makeTask = async () => {
    setCreatingTask(true)
    try {
      await createTask(wsId, { name: `Implement: ${d.title}`, status: 'todo', description: d.summary ?? undefined })
      push({ kind: 'success', title: 'Task created', msg: `Implement: ${d.title}` })
    } catch { push({ kind: 'danger', title: 'Could not create task' }) }
    finally { setCreatingTask(false) }
  }

  const actorName = (a: TaskActivity) =>
    (a.actor_id && memberMap[a.actor_id] && memberLabel(memberMap[a.actor_id])) ||
    (typeof a.meta?.actor_name === 'string' && a.meta.actor_name) || 'Someone'

  const href = sourceHref(wsId, d)
  const src = sourceMeta(d)
  const byAi = Boolean(d.source?.by_ai)
  const isManual = !byAi && ((d.source?.kind as string) ?? 'manual') === 'manual'
  const decider = d.decided_by ? memberMap[d.decided_by] : undefined
  const tone = STATUS_TONE[d.status] ?? STATUS_TONE.proposed

  return (
    <div style={{ maxWidth: 820, margin: '0 auto' }}>
      {/* Toolbar - identity and actions, pinned to the top of the white canvas */}
      <div style={{
        position: 'sticky', top: 0, zIndex: 2, margin: '0 -32px', padding: '16px 32px 14px',
        background: 'color-mix(in srgb, var(--surface) 92%, transparent)', backdropFilter: 'blur(10px)',
        display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap',
      }}>
        <span className="mono" style={{ fontSize: 11.5, color: 'var(--muted-2)', letterSpacing: '0.02em' }}>{shortId(d.id)}</span>

        {/* Status lives in one pill you click, not a row of buttons */}
        <Dropdown width={244} align="left" trigger={({ open }) => (
          <button aria-label={`Status: ${STATUS_STYLE[d.status]?.label ?? d.status}`}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 7, height: 28, padding: '0 10px', borderRadius: 999,
              border: `1px solid ${tone.fg}`, background: tone.soft, color: tone.fg, fontSize: 12.5, fontWeight: 600, cursor: 'pointer',
            }}>
            <span style={{ width: 7, height: 7, borderRadius: 999, background: tone.fg }} />
            {STATUS_STYLE[d.status]?.label ?? d.status}
            <Icon name="chevron_d" size={11} style={{ opacity: 0.65, transform: open ? 'rotate(180deg)' : undefined }} />
          </button>
        )}>
          {(['proposed', 'approved', 'needs-review', 'rejected'] as const).map(st => (
            <DropdownMenuItem key={st} className="gap-2.5 px-2.5 py-2 text-[13px]"
              onClick={() => { if (st !== d.status) { onPatch(d.id, { status: st }); push({ kind: st === 'rejected' ? 'warning' : 'success', title: `Marked ${STATUS_STYLE[st].label.toLowerCase()}` }) } }}>
              <span style={{ width: 8, height: 8, borderRadius: 999, background: STATUS_TONE[st].hex, flexShrink: 0 }} />
              <span className="flex-1">
                <span style={{ display: 'block', fontWeight: 500 }}>{STATUS_STYLE[st].label}</span>
                <span style={{ display: 'block', fontSize: 11.5, color: MENU_MUTED, marginTop: 1 }}>{STATUS_HINT[st]}</span>
              </span>
              {d.status === st && <Icon name="check" size={13} style={{ color: MENU_PRIMARY, flexShrink: 0 }} />}
            </DropdownMenuItem>
          ))}
        </Dropdown>

        {byAi && (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, fontWeight: 600, padding: '3px 9px', borderRadius: 999, background: 'var(--ai-grad)', WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent', border: '1px solid color-mix(in srgb, var(--emerald) 30%, transparent)' }}>
            <Icon name="sparkles" size={10} style={{ color: 'var(--emerald)' }} /> Captured by AI
          </span>
        )}
        <span className="spacer" />
        <div style={{ width: 148 }}>
          <Select value={d.category} onChange={v => onPatch(d.id, { category: v })} ariaLabel="Category"
            options={(CATEGORIES.includes(d.category) ? CATEGORIES : [d.category, ...CATEGORIES]).map(c => ({ value: c, label: c }))} />
        </div>
        <Dropdown trigger={({ toggle }) => (
          <button className="btn btn-ghost btn-icon btn-sm" onClick={toggle} aria-label="Decision actions"><Icon name="more" size={14} /></button>
        )}>
          <MenuItem icon="copy" label="Copy link" onClick={copyLink} />
          <MenuItem icon="plus" label="Create task" onClick={makeTask} />
          {href && <MenuItem icon="external" label={`Open ${src.label.toLowerCase()}`} onClick={() => { window.location.href = href }} />}
          <DropdownMenuSeparator />
          <MenuItem icon="trash" label="Delete decision" danger onClick={() => onDelete(d.id)} />
        </Dropdown>
      </div>

      <input value={title} onChange={e => setTitle(e.target.value)} onBlur={() => { const v = title.trim(); if (v && v !== d.title) onPatch(d.id, { title: v }) }}
        aria-label="Decision title"
        style={{ width: '100%', fontSize: 26, fontWeight: 650, letterSpacing: '-0.025em', border: 0, outline: 'none', background: 'transparent', lineHeight: 1.2, color: 'var(--fg)', padding: 0, marginTop: 4 }} />

      <AutoTextarea value={summary} onChange={setSummary} onBlur={() => { if (summary !== (d.summary ?? '')) onPatch(d.id, { summary }) }}
        placeholder="Add a short summary of what was decided…" ariaLabel="Summary"
        style={{ marginTop: 10, fontSize: 15, color: 'var(--fg-2)', lineHeight: 1.6, padding: 0 }} />


      {/* Provenance - the AI's receipt: where it came from, the exact words, a way back */}
      <div className={byAi ? 'ai-border' : undefined} style={{ marginTop: 22, ...(byAi ? {} : { border: '1px solid var(--border)', borderRadius: 12 }) }}>
        <div className={byAi ? 'inner' : undefined} style={{ background: 'var(--surface)', borderRadius: byAi ? 11 : 12, padding: 18 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
            <div style={{ width: 34, height: 34, borderRadius: 10, background: byAi ? 'var(--ai-grad)' : 'var(--primary-soft)', color: byAi ? 'white' : 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              <Icon name={src.ico} size={15} />
            </div>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--muted-2)', textTransform: 'uppercase', letterSpacing: '0.07em' }}>
                {isManual ? 'Source' : `Captured from ${src.label}`}
              </div>
              <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--fg)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginTop: 1 }}>
                {isManual ? 'Logged by hand' : ((d.source?.name as string) || 'Unknown')}
              </div>
            </div>
            <ConfidenceChip value={d.confidence} />
            {href && <a className="btn btn-sm" href={href} style={{ textDecoration: 'none', flexShrink: 0 }}><Icon name="external" size={11} /> Open</a>}
          </div>
          {d.excerpt && (
            <div style={{ position: 'relative', marginTop: 16, paddingLeft: 18 }}>
              <span style={{ position: 'absolute', left: 0, top: 2, bottom: 2, width: 3, borderRadius: 999, background: 'var(--ai-grad)' }} />
              <div style={{ fontSize: 15, lineHeight: 1.65, color: 'var(--fg)', fontWeight: 450 }}>“{d.excerpt}”</div>
            </div>
          )}
        </div>
      </div>

      {/* The choice itself - what won, and what lost */}
      {d.alternatives?.length > 0 && (
        <Section icon="layers" title="Options weighed">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 600, padding: '6px 13px', borderRadius: 999, background: 'var(--primary-soft)', color: 'var(--primary)', border: '1px solid color-mix(in srgb, var(--primary) 35%, transparent)' }}>
              <Icon name="check" size={11} /> Chosen
            </span>
            {d.alternatives.map(a => (
              <span key={a} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, padding: '6px 13px', borderRadius: 999, background: 'var(--surface)', color: 'var(--muted-2)', border: '1px solid var(--border)' }}>
                <Icon name="x" size={10} /> <span style={{ textDecoration: 'line-through' }}>{a}</span>
              </span>
            ))}
          </div>
        </Section>
      )}

      <Section icon="sparkles" title="Why this was decided" ai>
        <AutoTextarea value={rationale} onChange={setRationale} onBlur={() => { if (rationale !== (d.rationale ?? '')) onPatch(d.id, { rationale }) }}
          placeholder="Why was this decided? (optional)" ariaLabel="Rationale"
          style={{ fontSize: 14, lineHeight: 1.65, color: 'var(--fg-2)' }} />
      </Section>

      <Section icon="info" title="Details">
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 20 }}>
          <MetaCell label="Decided by">
            {decider
              ? <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}><Avatar name={memberLabel(decider)} url={decider?.avatar_url} size="sm" /><span style={{ fontSize: 13.5, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{memberLabel(decider)}</span></div>
              : <span style={{ fontSize: 13.5, color: 'var(--muted-2)' }}>Unattributed</span>}
          </MetaCell>
          <MetaCell label="Logged by">
            {owner
              ? <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}><Avatar name={memberLabel(owner)} url={owner?.avatar_url} size="sm" /><span style={{ fontSize: 13.5, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{memberLabel(owner)}</span></div>
              : <span style={{ fontSize: 13.5, color: 'var(--muted-2)' }}>-</span>}
          </MetaCell>
          <MetaCell label="Logged"><div style={{ fontSize: 13.5 }}>{fmtWhen(d.created_at)}</div></MetaCell>
        </div>
      </Section>

      {/* Activity timeline - real entries for this decision */}
      <Section icon="history" title="Activity">
        {activity === null && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="skeleton" style={{ width: '65%', height: 14 }} />
            <div className="skeleton" style={{ width: '45%', height: 14 }} />
          </div>
        )}
        {activity?.length === 0 && <div style={{ fontSize: 12.5, color: 'var(--muted-2)' }}>No activity recorded yet.</div>}
        {(activity ?? []).length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {(activity ?? []).map((a, i) => {
              const ai = a.verb.startsWith('summarized') || (typeof a.meta?.by_ai === 'boolean' && a.meta.by_ai)
              return (
                <div key={a.id} style={{ display: 'flex', gap: 12, position: 'relative' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', flexShrink: 0 }}>
                    <div style={{ width: 22, height: 22, borderRadius: 999, background: ai ? 'var(--ai-grad)' : 'var(--surface)', border: ai ? 0 : '1px solid var(--border)', color: ai ? 'white' : 'var(--muted)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginTop: 2, flexShrink: 0 }}>
                      <Icon name={ai ? 'sparkles' : 'user'} size={10} />
                    </div>
                    {i < (activity ?? []).length - 1 && <div style={{ width: 2, flex: 1, background: 'var(--border)' }} />}
                  </div>
                  <div style={{ flex: 1, paddingBottom: 14 }}>
                    <div style={{ fontSize: 12.5, display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <b>{ai ? 'FlowAI' : actorName(a)}</b>
                      <span style={{ color: 'var(--muted)', fontSize: 11.5 }}>· {fmtWhen(a.created_at)}</span>
                    </div>
                    <div style={{ fontSize: 13, color: 'var(--fg-2)', marginTop: 3, lineHeight: 1.5 }}>{a.summary}</div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </Section>

      <div style={{ display: 'flex', gap: 8, marginTop: 24, paddingTop: 20, borderTop: '1px solid var(--border)', flexWrap: 'wrap' }}>
        {d.status !== 'approved' && <button className="btn btn-primary btn-sm" onClick={() => { onPatch(d.id, { status: 'approved' }); push({ kind: 'success', title: 'Decision approved' }) }}><Icon name="check" size={12} /> Approve decision</button>}
        <button className="btn btn-sm" disabled={creatingTask} onClick={makeTask}>{creatingTask ? <span className="spinner" /> : <Icon name="plus" size={12} />} Create task</button>
        <button className="btn btn-sm" onClick={copyLink}><Icon name="share" size={12} /> Share</button>
        {href && <a className="btn btn-sm" href={href} style={{ textDecoration: 'none' }}><Icon name="external" size={12} /> Open {src.label.toLowerCase()}</a>}
        <span className="spacer" />
        <button className="btn btn-sm" style={{ color: 'var(--danger)' }} onClick={() => onDelete(d.id)}><Icon name="trash" size={12} /> Delete</button>
      </div>
    </div>
  )
}

/** A titled block on the white canvas - a hairline rule instead of a filled card. */
const Section = ({ icon, title, ai, children }: { icon: string; title: string; ai?: boolean; children: React.ReactNode }) => (
  <div style={{ marginTop: 24, paddingTop: 22, borderTop: '1px solid var(--border)' }}>
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
      {ai
        ? <span style={{ width: 22, height: 22, borderRadius: 7, background: 'var(--ai-grad)', color: 'white', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}><Icon name={icon} size={11} /></span>
        : <Icon name={icon} size={13} style={{ color: 'var(--muted-2)' }} />}
      <div style={{ fontWeight: 600, fontSize: 13.5, color: 'var(--fg)' }}>{title}</div>
    </div>
    {children}
  </div>
)

/** How sure the extractor was - low confidence is why a row lands in needs-review. */
const ConfidenceChip = ({ value }: { value: number }) => {
  if (value == null || value >= 1) return null
  const pct = Math.round(value * 100)
  const tone = value >= 0.85 ? 'var(--emerald)' : value >= 0.7 ? 'var(--warning)' : 'var(--muted-2)'
  return (
    <span title={`AI confidence ${pct}%`} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11, fontWeight: 600, color: tone, flexShrink: 0 }}>
      <span style={{ width: 32, height: 4, borderRadius: 999, background: 'var(--border)', overflow: 'hidden', display: 'inline-block' }}>
        <span style={{ display: 'block', width: `${pct}%`, height: '100%', borderRadius: 999, background: tone }} />
      </span>
      {pct}%
    </span>
  )
}

const MetaCell = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div style={{ minWidth: 0 }}>
    <div style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--muted-2)', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 7 }}>{label}</div>
    {children}
  </div>
)
