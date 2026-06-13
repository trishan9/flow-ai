'use client'

// Meetings - real scheduling + embedded Jitsi video (audio/video/screen-share),
// AI summary on the transcript that extracts decisions & action items (and pushes
// decisions into the Decisions module), plus a printable PDF report.

import React from 'react'
import { Icon, Avatar } from '@/components/flowai/primitives'
import { useToast, useModal } from '@/components/flowai/overlays'
import { useWorkspace } from '@/contexts/workspace-context'
import { getMeClient } from '@/lib/api/profile'
import { listMembers, memberLabel, type Member } from '@/lib/api/members'
import { MeetingRoom } from '@/components/flowai/MeetingRoom'
import { Select } from '@/components/ui/Select'
import { DateTimePicker } from '@/components/ui/DateTimePicker'
import { exportPdfDocument, type PdfSection } from '@/lib/pdf'
import {
  listMeetings, createMeeting, finalizeMeeting, deleteMeeting,
  type Meeting, type MeetingInput, type Recurrence,
} from '@/lib/api/meetings'

function fmtDate(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  return d.toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
}
function fmtDur(s: number | null): string {
  if (!s) return '-'
  const m = Math.round(s / 60)
  return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h ${m % 60}m`
}
function whenLabel(iso: string | null): string {
  if (!iso) return 'Anytime'
  const diff = new Date(iso).getTime() - Date.now()
  if (diff < 0) return 'In progress'
  const mins = Math.round(diff / 60000)
  if (mins < 60) return `Starting in ${mins} min`
  const hrs = Math.round(mins / 60)
  return hrs < 24 ? `In ${hrs}h` : `In ${Math.round(hrs / 24)}d`
}
function AttendeeStack({ names }: { names: string[] }) {
  if (names.length === 0) return <span style={{ fontSize: 12, color: 'var(--muted-2)' }}>No attendees yet</span>
  const shown = names.slice(0, 5)
  return (
    <div style={{ display: 'flex' }}>
      {shown.map((n, i) => <Avatar key={i} name={n} size="sm" style={{ marginLeft: i ? -6 : 0, border: '2px solid white' }} />)}
      {names.length > 5 && <span style={{ width: 22, height: 22, borderRadius: 999, marginLeft: -6, border: '2px solid white', background: 'var(--surface-2)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 9, color: 'var(--muted)', fontWeight: 600 }}>+{names.length - 5}</span>}
    </div>
  )
}

type Line = { who: string; text: string }
function parseTranscript(t: string | null): Line[] {
  if (!t) return []
  return t.split('\n').map(raw => {
    const line = raw.trim()
    const idx = line.indexOf(':')
    if (idx > 0 && idx < 28) return { who: line.slice(0, idx).trim(), text: line.slice(idx + 1).trim() }
    return { who: '', text: line }
  }).filter(l => l.text)
}
const SPEAK_COLORS = ['var(--primary)', 'var(--info)', 'var(--violet)', 'var(--warning)', 'var(--muted)']
const badgeSoft: React.CSSProperties = { display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 999, background: 'var(--surface-2)', color: 'var(--fg-2)', border: '1px solid var(--border)' }
const badgeAi: React.CSSProperties = { display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 999, background: 'var(--ai-grad-soft)', color: 'var(--primary)' }
function speakingContribution(lines: Line[]) {
  const counts: Record<string, number> = {}
  let total = 0
  for (const l of lines) {
    if (!l.who) continue
    const w = l.text.split(/\s+/).filter(Boolean).length
    counts[l.who] = (counts[l.who] || 0) + w
    total += w
  }
  return Object.entries(counts)
    .map(([name, words]) => ({ name, words, pct: total ? Math.round((words / total) * 100) : 0 }))
    .sort((a, b) => b.words - a.words)
}

/* ── Attendee picker: chips + live suggestions from real workspace members ── */
function AttendeePicker({ wsId, value, onChange }: { wsId: string | undefined; value: string[]; onChange: (v: string[]) => void }) {
  const [members, setMembers] = React.useState<Member[]>([])
  const [query, setQuery] = React.useState('')
  const [open, setOpen] = React.useState(false)
  const boxRef = React.useRef<HTMLDivElement>(null)

  React.useEffect(() => {
    if (!wsId) return
    listMembers(wsId).then(setMembers).catch(() => setMembers([]))
  }, [wsId])

  React.useEffect(() => {
    const onDoc = (e: MouseEvent) => { if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [])

  const add = (name: string) => {
    const n = name.trim()
    if (!n || value.some(v => v.toLowerCase() === n.toLowerCase())) { setQuery(''); return }
    onChange([...value, n]); setQuery('')
  }
  const remove = (name: string) => onChange(value.filter(v => v !== name))

  const q = query.trim().toLowerCase()
  const suggestions = members
    .map(m => memberLabel(m))
    .filter(name => !value.some(v => v.toLowerCase() === name.toLowerCase()))
    .filter(name => !q || name.toLowerCase().includes(q))
    .slice(0, 6)

  return (
    <div ref={boxRef} style={{ position: 'relative' }}>
      <div className="input" style={{ display: 'flex', flexWrap: 'wrap', gap: 6, minHeight: 40, height: 'auto', alignItems: 'center', padding: '6px 8px', cursor: 'text' }}
        onClick={() => setOpen(true)}>
        {value.map(name => (
          <span key={name} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '3px 6px 3px 4px', borderRadius: 999, background: 'var(--primary-soft)', color: 'var(--primary)', fontSize: 12, fontWeight: 500 }}>
            <Avatar name={name} size="sm" style={{ width: 18, height: 18, fontSize: 8 }} />{name}
            <button type="button" onClick={e => { e.stopPropagation(); remove(name) }} style={{ display: 'inline-flex', border: 0, background: 'none', cursor: 'pointer', color: 'var(--primary)', padding: 0 }}><Icon name="x" size={11} /></button>
          </span>
        ))}
        <input value={query} onFocus={() => setOpen(true)}
          onChange={e => { setQuery(e.target.value); setOpen(true) }}
          onKeyDown={e => {
            if ((e.key === 'Enter' || e.key === ',') && query.trim()) { e.preventDefault(); add(suggestions[0] ?? query) }
            if (e.key === 'Backspace' && !query && value.length) remove(value[value.length - 1])
          }}
          placeholder={value.length ? '' : 'Type a name…'}
          style={{ flex: 1, minWidth: 100, border: 0, outline: 'none', background: 'transparent', fontSize: 13 }} />
      </div>
      {open && (suggestions.length > 0 || (q && !members.some(m => memberLabel(m).toLowerCase() === q))) && (
        <div style={{ position: 'absolute', top: 'calc(100% + 4px)', left: 0, right: 0, zIndex: 30, background: 'var(--surface)', border: '1px solid var(--border-strong)', borderRadius: 10, boxShadow: 'var(--shadow-lg)', padding: 5, maxHeight: 220, overflowY: 'auto' }}>
          {suggestions.map(name => (
            <button key={name} type="button" onClick={() => add(name)} style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%', padding: '6px 8px', border: 0, background: 'transparent', borderRadius: 7, cursor: 'pointer', textAlign: 'left' }}
              onMouseEnter={e => (e.currentTarget.style.background = 'var(--surface-2)')} onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}>
              <Avatar name={name} size="sm" style={{ width: 22, height: 22 }} /><span style={{ fontSize: 13 }}>{name}</span>
            </button>
          ))}
          {q && !members.some(m => memberLabel(m).toLowerCase() === q) && !value.some(v => v.toLowerCase() === q) && (
            <button type="button" onClick={() => add(query)} style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%', padding: '6px 8px', border: 0, background: 'transparent', borderRadius: 7, cursor: 'pointer', textAlign: 'left', color: 'var(--muted)' }}
              onMouseEnter={e => (e.currentTarget.style.background = 'var(--surface-2)')} onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}>
              <Icon name="plus" size={13} /><span style={{ fontSize: 13 }}>Add “{query.trim()}”</span>
            </button>
          )}
        </div>
      )}
    </div>
  )
}

/* ── Schedule modal ── */
function ScheduleModal({ onCreated }: { onCreated: (m: Meeting) => void }) {
  const { close } = useModal(); const { push } = useToast()
  const { activeWorkspace } = useWorkspace()
  const wsId = activeWorkspace?.id
  const [title, setTitle] = React.useState('')
  const [when, setWhen] = React.useState('')
  const [agenda, setAgenda] = React.useState('')
  const [attendees, setAttendees] = React.useState<string[]>([])
  const [recurrence, setRecurrence] = React.useState<Recurrence>('none')
  const [busy, setBusy] = React.useState(false)

  const create = async () => {
    if (!wsId || !title.trim()) return
    setBusy(true)
    try {
      const input: MeetingInput = {
        title: title.trim(),
        scheduled_at: when ? new Date(when).toISOString() : null,
        agenda: agenda.trim() || null,
        attendees,
        recurrence,
      }
      const m = await createMeeting(wsId, input)
      const rlabel = recurrence !== 'none' ? ` · repeats ${recurrence}` : ''
      push({ kind: 'success', title: 'Meeting scheduled', msg: title.trim() + rlabel })
      onCreated(m); close()
    } catch (e) { push({ kind: 'danger', title: 'Could not schedule', msg: e instanceof Error ? e.message : undefined }); setBusy(false) }
  }

  return (
    <div className="modal" style={{ width: 520 }}>
      <div className="modal-header">
        <div style={{ width: 36, height: 36, borderRadius: 999, background: 'var(--primary-soft)', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="video" size={16} /></div>
        <div><h3 className="modal-title">Schedule a meeting</h3><div className="modal-sub">It gets a video room you can join instantly.</div></div>
        <span className="spacer" /><button className="btn btn-ghost btn-icon btn-sm" onClick={close}><Icon name="x" size={14} /></button>
      </div>
      <div className="modal-body">
        <div className="field"><label className="field-label">Title</label><input className="input" autoFocus value={title} onChange={e => setTitle(e.target.value)} placeholder="Sprint Review" /></div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 160px', gap: 10, marginTop: 12 }}>
          <div className="field"><label className="field-label">Date &amp; time</label><DateTimePicker value={when} onChange={setWhen} /></div>
          <div className="field"><label className="field-label">Repeats</label>
            <Select value={recurrence} onChange={v => setRecurrence(v as Recurrence)} ariaLabel="Recurrence"
              options={[
                { value: 'none', label: "Doesn't repeat" },
                { value: 'daily', label: 'Daily' },
                { value: 'weekly', label: 'Weekly' },
                { value: 'biweekly', label: 'Every 2 weeks' },
                { value: 'monthly', label: 'Monthly' },
              ]} />
          </div>
        </div>
        <div className="field" style={{ marginTop: 12 }}><label className="field-label">Agenda</label><textarea className="input" rows={3} value={agenda} onChange={e => setAgenda(e.target.value)} placeholder={'1. Demo\n2. Blockers\n3. Next sprint'} /></div>
        <div className="field" style={{ marginTop: 12 }}><label className="field-label">Attendees</label><AttendeePicker wsId={wsId} value={attendees} onChange={setAttendees} /></div>
      </div>
      <div className="modal-footer">
        <button className="btn btn-sm" onClick={close} disabled={busy}>Cancel</button>
        <button className="btn btn-primary btn-sm" onClick={create} disabled={busy || !title.trim()}>{busy && <span className="spinner" style={{ borderTopColor: 'white' }} />}{busy ? 'Scheduling…' : 'Schedule meeting'}</button>
      </div>
    </div>
  )
}

/* ── Summarize modal (after a call) ── */
function SummarizeModal({ meeting, onDone }: { meeting: Meeting; onDone: (m: Meeting) => void }) {
  const { close } = useModal(); const { push } = useToast()
  const [transcript, setTranscript] = React.useState(meeting.transcript || '')
  const [busy, setBusy] = React.useState(false)
  const run = async () => {
    if (!transcript.trim()) return
    setBusy(true)
    try {
      const m = await finalizeMeeting(meeting.id, transcript.trim(), meeting.duration_seconds || undefined)
      push({ kind: 'success', title: 'Meeting summarized', msg: `${m.decisions.length} decision(s) added to Decisions` })
      onDone(m); close()
    } catch (e) { push({ kind: 'danger', title: 'Could not summarize', msg: e instanceof Error ? e.message : undefined }); setBusy(false) }
  }
  return (
    <div className="modal" style={{ width: 560 }}>
      <div className="modal-header">
        <div style={{ width: 36, height: 36, borderRadius: 999, background: 'var(--primary-soft)', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="sparkles" size={16} /></div>
        <div><h3 className="modal-title">Summarize “{meeting.title}”</h3><div className="modal-sub">AI extracts a summary, action items &amp; decisions.</div></div>
      </div>
      <div className="modal-body">
        <div className="field"><label className="field-label">Transcript / notes</label>
          <textarea className="input" rows={8} value={transcript} onChange={e => setTranscript(e.target.value)} placeholder="Paste the meeting transcript or your notes here…" />
          <div className="field-hint" style={{ marginTop: 6 }}>Tip: lines like “Decision: …” and “I will …” are detected even without AI.</div>
        </div>
      </div>
      <div className="modal-footer">
        <button className="btn btn-sm" onClick={close} disabled={busy}>Cancel</button>
        <button className="btn btn-primary btn-sm" onClick={run} disabled={busy || !transcript.trim()}>{busy && <span className="spinner" style={{ borderTopColor: 'white' }} />}{busy ? 'Summarizing…' : 'Generate summary'}</button>
      </div>
    </div>
  )
}

/* ── PDF export via print ── */
function exportPdf(m: Meeting) {
  const lines = parseTranscript(m.transcript)
  const sections: PdfSection[] = []
  if (m.summary) sections.push({ title: 'Summary', blocks: [{ type: 'paragraph', text: m.summary }] })
  if (m.decisions.length) sections.push({
    title: 'Key decisions', accent: [124, 58, 237],
    blocks: [{ type: 'items', items: m.decisions.map(d => ({ lead: d.title, detail: d.rationale || undefined })) }],
  })
  if (m.action_items.length) sections.push({
    title: 'Action items', accent: [37, 99, 235],
    blocks: [{ type: 'items', items: m.action_items.map(a => ({ lead: a.task, detail: a.assignee ? `Owner: ${a.assignee}` : undefined, tag: a.priority || undefined })) }],
  })
  if (lines.length) sections.push({
    title: 'Transcript', accent: [14, 165, 233],
    blocks: [{ type: 'transcript', lines: lines.map(l => ({ who: l.who, text: l.text })) }],
  })

  exportPdfDocument({
    kind: 'Meeting report',
    title: m.title,
    subtitle: m.summary ? undefined : 'Meeting notes & transcript',
    meta: [
      m.scheduled_at ? fmtDate(m.scheduled_at) : 'Unscheduled',
      fmtDur(m.duration_seconds),
      `${m.attendees.length} attendee${m.attendees.length === 1 ? '' : 's'}`,
    ],
    chips: m.attendees.slice(0, 12),
    fileName: m.title,
    sections: sections.length ? sections : [{ title: 'Notes', blocks: [{ type: 'paragraph', text: 'No summary or transcript was captured for this meeting yet.' }] }],
  })
}

export function MeetingsScreen() {
  const { activeWorkspace } = useWorkspace()
  const wsId = activeWorkspace?.id
  const { open } = useModal(); const { push } = useToast()
  const [meetings, setMeetings] = React.useState<Meeting[]>([])
  const [loading, setLoading] = React.useState(true)
  const [meName, setMeName] = React.useState('You')
  const [room, setRoom] = React.useState<Meeting | null>(null)
  const [detail, setDetail] = React.useState<Meeting | null>(null)

  const load = React.useCallback(() => {
    if (!wsId) return
    setLoading(true)
    listMeetings(wsId).then(setMeetings).catch(() => setMeetings([])).finally(() => setLoading(false))
  }, [wsId])
  React.useEffect(() => { load() }, [load])
  React.useEffect(() => { getMeClient().then(u => setMeName(u.name || u.email || 'You')).catch(() => {}) }, [])

  const upcoming = meetings.filter(m => m.status !== 'completed')
  const past = meetings.filter(m => m.status === 'completed')
  const next = upcoming[0]

  const join = (m: Meeting) => setRoom(m)
  const onEnded = (updated: Meeting) => {
    setMeetings(prev => prev.map(x => x.id === updated.id ? updated : x).sort((a, b) => (a.status === 'completed' ? 1 : 0) - (b.status === 'completed' ? 1 : 0)))
    setRoom(null)
    if (updated.summary || updated.decisions.length) { setDetail(updated); push({ kind: 'success', title: 'Meeting summarized', msg: `${updated.decisions.length} decision(s) captured` }) }
  }

  const startInstant = async () => {
    if (!wsId) return
    try {
      const m = await createMeeting(wsId, { title: `Instant meeting · ${new Date().toLocaleDateString()}` })
      setMeetings(prev => [m, ...prev]); join(m)
    } catch (e) { push({ kind: 'danger', title: 'Could not start', msg: e instanceof Error ? e.message : undefined }) }
  }

  // Deep link (?meeting=<id>) - e.g. "open source" from a logged decision.
  const deepLinked = React.useRef(false)
  React.useEffect(() => {
    if (deepLinked.current || meetings.length === 0) return
    const id = new URLSearchParams(window.location.search).get('meeting')
    const m = id ? meetings.find(x => x.id === id) : undefined
    if (m) { setDetail(m); deepLinked.current = true }
  }, [meetings])

  // Quick-create deep link (?new=1) → open the schedule modal once.
  React.useEffect(() => {
    if (!wsId) return
    const params = new URLSearchParams(window.location.search)
    if (params.get('new') !== '1') return
    params.delete('new')
    window.history.replaceState(null, '', window.location.pathname + (params.size ? `?${params}` : ''))
    open(<ScheduleModal onCreated={(m) => setMeetings(prev => [...prev, m])} />)
  }, [wsId, open])

  const remove = async (m: Meeting) => {
    try { await deleteMeeting(m.id); setMeetings(prev => prev.filter(x => x.id !== m.id)); if (detail?.id === m.id) setDetail(null) }
    catch { push({ kind: 'danger', title: 'Could not delete' }) }
  }

  if (room) return <MeetingRoom meeting={room} displayName={meName} onEnded={onEnded} onCancel={() => setRoom(null)} />

  if (detail) {
    const m = detail
    const lines = parseTranscript(m.transcript)
    const speak = speakingContribution(lines)
    return (
      <div className="content content-pad" style={{ overflowY: 'auto' }}>
        <button className="btn btn-sm" onClick={() => setDetail(null)} style={{ marginBottom: 16 }}><Icon name="chevron_l" size={12} /> Back to meetings</button>

        {/* Header card */}
        <div className="card" style={{ padding: 22, marginBottom: 18 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span style={badgeSoft}>Ended · {fmtDur(m.duration_seconds)}</span>
            {m.summary && <span style={badgeAi}><Icon name="sparkles" size={9} /> AI-summarized</span>}
            <span style={{ fontSize: 12.5, color: 'var(--muted)' }}>{fmtDate(m.scheduled_at || m.created_at)} · {m.attendees.length} attendees</span>
            <span className="spacer" style={{ flex: 1 }} />
            <button className="btn btn-sm" onClick={() => open(<SummarizeModal meeting={m} onDone={(u) => { setMeetings(prev => prev.map(x => x.id === u.id ? u : x)); setDetail(u) }} />)}><Icon name="refresh" size={11} /> Re-summarize</button>
            <button className="btn btn-sm" onClick={() => exportPdf(m)}><Icon name="download" size={11} /> Export PDF</button>
            <button className="btn btn-primary btn-sm" onClick={() => join(m)}><Icon name="video" size={11} /> Rejoin</button>
          </div>
          <h2 style={{ fontSize: 26, fontWeight: 600, margin: '12px 0 4px', letterSpacing: '-0.015em' }}>{m.title}</h2>
          <p style={{ fontSize: 14, color: 'var(--fg-2)', margin: 0, lineHeight: 1.55 }}>{m.summary || 'No summary yet - join the meeting (transcription runs live) or paste a transcript via Re-summarize.'}</p>
        </div>

        {/* Speaking contribution (derived from the transcript) */}
        {speak.length > 0 && (
          <div className="card" style={{ marginBottom: 18 }}>
            <div className="card-header">
              <div><div className="card-title">Speaking contribution</div><div className="card-sub">{speak.length} speaker{speak.length === 1 ? '' : 's'} · from transcript</div></div>
              <span style={badgeAi}><Icon name="sparkles" size={9} /> AI-analyzed</span>
            </div>
            <div style={{ padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: 12 }}>
              {speak.map((s, i) => (
                <div key={s.name} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <Avatar name={s.name} size="md" style={{ flexShrink: 0 }} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 5 }}>
                      <span style={{ fontSize: 13, fontWeight: 500 }}>{s.name}</span>
                      <span style={{ fontSize: 12, fontFamily: 'var(--font-mono)', color: 'var(--muted)' }}>{s.words} words · {s.pct}%</span>
                    </div>
                    <div style={{ height: 8, borderRadius: 999, background: 'var(--surface-2)', overflow: 'hidden' }}>
                      <div style={{ height: '100%', borderRadius: 999, background: SPEAK_COLORS[i % SPEAK_COLORS.length], width: `${s.pct}%`, transition: 'width 600ms ease' }} />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr', gap: 16 }}>
          {/* Transcript */}
          <div className="card">
            <div className="card-header"><div className="card-title">Transcript</div><span style={badgeAi}>Searchable</span></div>
            <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 14 }}>
              {lines.length === 0 && <div style={{ fontSize: 12.5, color: 'var(--muted)' }}>No transcript captured.</div>}
              {lines.map((l, i) => (
                <div key={i} style={{ display: 'flex', gap: 10 }}>
                  {l.who ? <Avatar name={l.who} size="sm" /> : <span style={{ width: 24, flexShrink: 0 }} />}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    {l.who && <div style={{ fontSize: 11.5, color: 'var(--muted)' }}><b style={{ color: 'var(--fg)', fontWeight: 600 }}>{l.who}</b></div>}
                    <div style={{ fontSize: 13, lineHeight: 1.55, marginTop: 1 }}>{l.text}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Decisions + actions */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="card">
              <div className="card-header"><div className="card-title">Key decisions</div><span style={badgeSoft}>{m.decisions.length}</span></div>
              <div style={{ padding: 14 }}>
                {m.decisions.length === 0 && <div style={{ fontSize: 12.5, color: 'var(--muted)' }}>None extracted.</div>}
                {m.decisions.map((d, i) => (
                  <div key={i} style={{ display: 'flex', gap: 10, padding: '8px 0', borderTop: i ? '1px solid var(--border)' : 0, fontSize: 13, lineHeight: 1.5 }}>
                    <Icon name="sparkles" size={13} style={{ color: 'var(--primary)', marginTop: 2, flexShrink: 0 }} />{d.title}
                  </div>
                ))}
              </div>
            </div>
            <div className="card">
              <div className="card-header"><div className="card-title">Action items</div><span style={badgeSoft}>{m.action_items.length}</span></div>
              <div style={{ padding: 8 }}>
                {m.action_items.length === 0 && <div style={{ fontSize: 12.5, color: 'var(--muted)', padding: '4px 6px' }}>None extracted.</div>}
                {m.action_items.map((a, i) => (
                  <div key={i} className="row-clickable" style={{ padding: '7px 10px', display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ width: 14, height: 14, borderRadius: 4, border: '2px solid var(--border-strong)', flexShrink: 0 }} />
                    {a.assignee ? <Avatar name={a.assignee} size="sm" style={{ width: 20, height: 20, fontSize: 9 }} /> : null}
                    <span style={{ fontSize: 12.5, flex: 1 }}>{a.task}</span>
                    {a.assignee && <span style={{ fontSize: 11.5, color: 'var(--muted)' }}>{a.assignee.split(' ')[0]}</span>}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    )
  }

  const totalUpcomingAttendees = new Set(upcoming.flatMap(m => m.attendees)).size
  const totalActions = past.reduce((s, m) => s + m.action_items.length, 0)

  return (
    <div className="content content-pad" style={{ overflowY: 'auto' }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 18, gap: 12, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
          <div style={{ width: 34, height: 34, borderRadius: 9, background: 'var(--primary-soft)', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="video" size={17} /></div>
          <div><h1 style={{ fontSize: 22, fontWeight: 600, margin: 0, letterSpacing: '-0.015em' }}>Meetings</h1><div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 2 }}>{upcoming.length} upcoming · {past.length} past · AI transcription & summaries</div></div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn btn-sm" onClick={() => open(<ScheduleModal onCreated={(m) => setMeetings(prev => [...prev, m])} />)}><Icon name="calendar" size={12} /> Schedule</button>
          <button className="btn btn-primary btn-sm" onClick={startInstant}><Icon name="video" size={12} /> Start instant meeting</button>
        </div>
      </div>

      {/* Stat tiles */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 12, marginBottom: 18 }}>
        {[
          { icon: 'calendar', color: 'var(--primary)', label: 'Upcoming', value: upcoming.length, sub: next ? whenLabel(next.scheduled_at).toLowerCase() : 'nothing scheduled' },
          { icon: 'users', color: '#2563eb', label: 'People invited', value: totalUpcomingAttendees, sub: 'across upcoming meetings' },
          { icon: 'check', color: '#7c3aed', label: 'Past meetings', value: past.length, sub: 'AI-summarized' },
          { icon: 'sparkles', color: '#d97706', label: 'Action items', value: totalActions, sub: 'captured by FlowAI' },
        ].map(s => (
          <div key={s.label} className="card" style={{ padding: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
              <div style={{ width: 28, height: 28, borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center', background: `color-mix(in oklch, ${s.color} 12%, var(--surface-2))`, color: s.color }}><Icon name={s.icon} size={13} /></div>
              <span style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 500 }}>{s.label}</span>
            </div>
            <div className="mono" style={{ fontSize: 26, fontWeight: 600, letterSpacing: '-0.02em', lineHeight: 1 }}>{loading ? '-' : s.value}</div>
            <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 5 }}>{s.sub}</div>
          </div>
        ))}
      </div>

      {next && (
        <div className="card" style={{ padding: 22, marginBottom: 18, background: 'var(--ai-grad-soft)', border: '1px solid color-mix(in oklch, var(--primary) 22%, transparent)', position: 'relative', overflow: 'hidden' }}>
          <div style={{ position: 'absolute', right: -60, top: -60, width: 200, height: 200, borderRadius: 999, background: 'radial-gradient(circle, color-mix(in oklch, var(--primary) 14%, transparent) 0%, transparent 70%)', pointerEvents: 'none' }} />
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, position: 'relative' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11.5, fontWeight: 600, color: 'var(--primary)', background: 'var(--surface)', border: '1px solid color-mix(in oklch, var(--success) 35%, transparent)', borderRadius: 999, padding: '3px 11px' }}>
              <span className="live-dot" style={{ background: 'var(--success)' }} /> {whenLabel(next.scheduled_at)}
            </span>
            <span style={{ ...badgeAi, background: 'var(--surface)' }}><Icon name="sparkles" size={9} /> Auto-transcribed</span>
          </div>
          <h2 style={{ fontSize: 24, fontWeight: 600, margin: '12px 0 5px', letterSpacing: '-0.015em', position: 'relative' }}>{next.title}</h2>
          <div style={{ fontSize: 13, color: 'var(--muted)', display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', position: 'relative' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><Icon name="clock" size={12} /> {next.scheduled_at ? fmtDate(next.scheduled_at) : 'Anytime'}</span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><Icon name="users" size={12} /> {next.attendees.length} attendee{next.attendees.length === 1 ? '' : 's'}</span>
            {next.recurrence && next.recurrence !== 'none' && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, textTransform: 'capitalize' }}><Icon name="refresh" size={12} /> Repeats {next.recurrence}</span>}
            {next.sprint && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><Icon name="layers" size={12} /> {next.sprint}</span>}
          </div>
          {next.agenda && (
            <div style={{ fontSize: 12.5, color: 'var(--fg-2)', marginTop: 12, padding: '10px 14px', borderRadius: 10, background: 'var(--surface)', border: '1px solid var(--border)', whiteSpace: 'pre-wrap', lineHeight: 1.5, position: 'relative' }}>
              <span style={{ fontSize: 10.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--muted-2)', display: 'block', marginBottom: 4 }}>Agenda</span>
              {next.agenda}
            </div>
          )}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 16, position: 'relative' }}>
            <AttendeeStack names={next.attendees} />
            <span style={{ flex: 1 }} />
            <button className="btn btn-sm" onClick={() => remove(next)}><Icon name="x" size={11} /> Cancel</button>
            <button className="btn btn-primary" onClick={() => join(next)}><Icon name="video" size={13} /> Join meeting</button>
          </div>
        </div>
      )}

      {loading && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="card" style={{ padding: 20 }}>
            <div className="skeleton" style={{ width: 90, height: 18, borderRadius: 999, marginBottom: 12 }} />
            <div className="skeleton" style={{ width: '45%', height: 20, marginBottom: 10 }} />
            <div className="skeleton" style={{ width: 220, height: 12, marginBottom: 14 }} />
            <div style={{ display: 'flex', gap: 6 }}>
              {[0, 1, 2].map(i => <div key={i} className="skeleton" style={{ width: 24, height: 24, borderRadius: 999 }} />)}
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
            {[0, 1].map(c => (
              <div key={c} className="card" style={{ padding: 16 }}>
                <div className="skeleton" style={{ width: 110, height: 13, marginBottom: 14 }} />
                {[0, 1].map(i => (
                  <div key={i} style={{ display: 'flex', gap: 10, alignItems: 'center', padding: '10px 0', borderTop: i ? '1px solid var(--border)' : undefined }}>
                    <div className="skeleton" style={{ width: 34, height: 34, borderRadius: 9 }} />
                    <div style={{ flex: 1 }}>
                      <div className="skeleton" style={{ width: `${70 - i * 12}%`, height: 12, marginBottom: 6 }} />
                      <div className="skeleton" style={{ width: 100, height: 9 }} />
                    </div>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-2" style={{ gridTemplateColumns: '1.4fr 1fr', alignItems: 'start' }}>
        {/* Upcoming */}
        <div className="card" style={{ overflow: 'hidden' }}>
          <div className="card-header"><div className="card-title">Upcoming this week</div><span style={{ fontSize: 12, color: 'var(--muted)' }}>{upcoming.length} meeting{upcoming.length === 1 ? '' : 's'}</span></div>
          <div>
            {!loading && upcoming.length === 0 && (
              <div className="empty-state" style={{ padding: '40px 20px' }}>
                <div className="icon-wrap"><Icon name="video" size={20} /></div>
                <div style={{ fontSize: 13.5, fontWeight: 500, color: 'var(--fg)' }}>Nothing scheduled</div>
                <div style={{ fontSize: 12.5, marginTop: 3 }}>Schedule a meeting or start one instantly.</div>
              </div>
            )}
            {upcoming.map((m, i) => (
              <div key={m.id} className="mtg-row" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 18px', borderTop: i ? '1px solid var(--border)' : 0, transition: 'background 120ms' }}
                onMouseEnter={e => (e.currentTarget.style.background = 'var(--surface-2)')} onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}>
                <div style={{ width: 40, height: 40, borderRadius: 10, background: m.status === 'live' ? 'var(--danger-soft)' : 'var(--surface-2)', color: m.status === 'live' ? 'var(--danger)' : 'var(--fg-2)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}><Icon name="video" size={15} /></div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13.5, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.title}</div>
                  <div style={{ fontSize: 11.5, color: 'var(--muted)', display: 'flex', alignItems: 'center', gap: 6 }}>
                    {m.status === 'live' && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: 'var(--danger)', fontWeight: 600 }}><span className="live-dot" /> Live</span>}
                    <span>{m.scheduled_at ? fmtDate(m.scheduled_at) : 'Anytime'}</span>
                    {m.recurrence && m.recurrence !== 'none' && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, textTransform: 'capitalize' }}><Icon name="refresh" size={10} /> {m.recurrence}</span>}
                  </div>
                </div>
                <AttendeeStack names={m.attendees} />
                <button className="btn btn-primary btn-sm" onClick={() => join(m)}><Icon name="video" size={11} /> Join</button>
                <button className="btn btn-ghost btn-icon btn-sm" title="Cancel" onClick={() => remove(m)}><Icon name="trash" size={12} /></button>
              </div>
            ))}
          </div>
        </div>

        {/* Past meetings */}
        <div className="card" style={{ overflow: 'hidden' }}>
          <div className="card-header"><div><div className="card-title">Past meetings</div><div className="card-sub">AI-summarized · click to review</div></div></div>
          <div>
            {!loading && past.length === 0 && (
              <div className="empty-state" style={{ padding: '40px 20px' }}>
                <div className="icon-wrap"><Icon name="history" size={20} /></div>
                <div style={{ fontSize: 13.5, fontWeight: 500, color: 'var(--fg)' }}>No past meetings yet</div>
                <div style={{ fontSize: 12.5, marginTop: 3 }}>Finished meetings get an AI summary here.</div>
              </div>
            )}
            {past.map((m, i) => (
              <button key={m.id} className="row-clickable" onClick={() => setDetail(m)} style={{ width: '100%', borderRadius: 0, borderTop: i ? '1px solid var(--border)' : 0, padding: '12px 18px', display: 'flex', alignItems: 'center', gap: 10, textAlign: 'left' }}>
                <div style={{ width: 34, height: 34, borderRadius: 9, background: 'var(--ai-grad-soft)', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}><Icon name="check" size={14} /></div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.title}</div>
                  <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>{fmtDate(m.scheduled_at || m.created_at)} · {fmtDur(m.duration_seconds)} · {m.attendees.length} attendee{m.attendees.length === 1 ? '' : 's'}</div>
                </div>
                {m.action_items.length > 0 && <span style={badgeAi}><Icon name="sparkles" size={10} /> {m.action_items.length} action{m.action_items.length === 1 ? '' : 's'}</span>}
                <Icon name="chevron_r" size={12} style={{ color: 'var(--muted-2)' }} />
              </button>
            ))}
          </div>
        </div>
      </div>

    </div>
  )
}
