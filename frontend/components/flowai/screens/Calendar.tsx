'use client'

// Calendar - FullCalendar (month / week / day / list) over real workspace events.
// Events can carry a FlowAI Meet room so they're joinable in one click, and the
// whole window syncs two-way with Google Calendar when connected.

import React from 'react'
import { useRouter } from 'next/navigation'
import FullCalendar from '@fullcalendar/react'
import dayGridPlugin from '@fullcalendar/daygrid'
import timeGridPlugin from '@fullcalendar/timegrid'
import listPlugin from '@fullcalendar/list'
import interactionPlugin from '@fullcalendar/interaction'
import type { EventClickArg, EventDropArg, DateSelectArg } from '@fullcalendar/core'

import { Icon, Avatar, Badge } from '@/components/flowai/primitives'
import { ScreenSkeleton } from '@/components/flowai/Skeletons'
import { useToast, useModal } from '@/components/flowai/overlays'
import { ConfirmDialog } from '@/components/flowai/modals'
import { Select } from '@/components/ui/Select'
import { useWorkspace } from '@/contexts/workspace-context'
import { listMembers, memberLabel, type Member } from '@/lib/api/members'
import {
  listEvents, createEvent, updateEvent, deleteEvent,
  googleStatus, googleConnectUrl, googleDisconnect, googleSync,
  EVENT_KINDS, type CalendarEvent, type CalendarStatus,
} from '@/lib/api/calendar'

type ViewName = 'dayGridMonth' | 'timeGridWeek' | 'timeGridDay' | 'listMonth'

const toLocalInput = (iso: string) => {
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function CalendarScreen() {
  const { push } = useToast()
  const { open } = useModal()
  const router = useRouter()
  const { activeWorkspace } = useWorkspace()
  const wsId = activeWorkspace?.id
  const calRef = React.useRef<FullCalendar | null>(null)

  const [events, setEvents] = React.useState<CalendarEvent[]>([])
  const [members, setMembers] = React.useState<Member[]>([])
  const [status, setStatus] = React.useState<CalendarStatus | null>(null)
  const [view, setView] = React.useState<ViewName>('dayGridMonth')
  const [kindFilter, setKindFilter] = React.useState('')
  const [syncing, setSyncing] = React.useState(false)
  const [title, setTitle] = React.useState('')
  // Off by default so the grid runs full width; remembered per browser.
  const [showAgenda, setShowAgenda] = React.useState(false)
  React.useEffect(() => {
    try { setShowAgenda(localStorage.getItem('flowai:cal-agenda') === '1') } catch { /* private mode */ }
  }, [])
  React.useEffect(() => {
    try { localStorage.setItem('flowai:cal-agenda', showAgenda ? '1' : '0') } catch { /* private mode */ }
    // The grid's width changed, so FullCalendar must re-measure.
    setTimeout(() => calRef.current?.getApi()?.updateSize(), 0)
  }, [showAgenda])

  const [loading, setLoading] = React.useState(true)
  const load = React.useCallback(() => {
    if (!wsId) return
    listEvents(wsId).then(setEvents).catch(() => {}).finally(() => setLoading(false))
  }, [wsId])

  React.useEffect(() => { load() }, [load])
  React.useEffect(() => {
    if (!wsId) return
    listMembers(wsId).then(setMembers).catch(() => {})
    googleStatus().then(setStatus).catch(() => setStatus(null))
  }, [wsId])

  // Surface the ?gcalendar=connected|error redirect from the OAuth callback.
  React.useEffect(() => {
    const p = new URLSearchParams(window.location.search)
    const g = p.get('gcalendar')
    if (!g) return
    if (g === 'connected') push({ kind: 'success', title: 'Google Calendar connected' })
    if (g === 'error') push({ kind: 'danger', title: 'Could not connect Google Calendar' })
    window.history.replaceState({}, '', window.location.pathname)
    googleStatus().then(setStatus).catch(() => {})
  }, [push])

  const shown = React.useMemo(
    () => events.filter(e => !kindFilter || e.kind === kindFilter),
    [events, kindFilter],
  )

  const fcEvents = React.useMemo(() => shown.map(e => ({
    id: e.id,
    title: e.title,
    start: e.start_at,
    end: e.end_at,
    allDay: e.all_day,
    backgroundColor: e.color,
    borderColor: e.color,
    extendedProps: { raw: e },
  })), [shown])

  const api = () => calRef.current?.getApi()
  const syncTitle = () => setTitle(api()?.view?.title ?? '')
  React.useEffect(() => { syncTitle() }, [view, events])

  const changeView = (v: ViewName) => { setView(v); api()?.changeView(v); setTimeout(syncTitle, 0) }
  const nav = (dir: 'prev' | 'next' | 'today') => {
    const a = api(); if (!a) return
    if (dir === 'prev') a.prev(); else if (dir === 'next') a.next(); else a.today()
    setTimeout(syncTitle, 0)
  }

  const openEditor = (initial?: Partial<CalendarEvent>, existing?: CalendarEvent) => {
    open(<EventModal
      members={members}
      initial={initial}
      existing={existing}
      onSave={async (data, createMeeting) => {
        if (!wsId) return
        try {
          if (existing) {
            const saved = await updateEvent(wsId, existing.id, data)
            setEvents(list => list.map(x => x.id === saved.id ? saved : x))
            push({ kind: 'success', title: 'Event updated' })
          } else {
            const saved = await createEvent(wsId, { ...data, create_meeting: createMeeting })
            setEvents(list => [...list, saved])
            push({ kind: 'success', title: 'Event created', msg: saved.meeting_room ? 'A FlowAI Meet room was attached.' : undefined })
          }
        } catch (e) { push({ kind: 'danger', title: 'Could not save event', msg: e instanceof Error ? e.message : undefined }) }
      }}
      onDelete={existing ? () => {
        open(<ConfirmDialog title="Delete event" message={`Delete "${existing.title}"?`} confirmText="Delete" danger icon="trash"
          onConfirm={async () => {
            if (!wsId) return
            try { await deleteEvent(wsId, existing.id); setEvents(l => l.filter(x => x.id !== existing.id)); push({ kind: 'success', title: 'Event deleted' }) }
            catch (e) { push({ kind: 'danger', title: 'Could not delete', msg: e instanceof Error ? e.message : undefined }) }
          }} />)
      } : undefined}
      onJoin={existing?.meeting_room ? () => router.push(`/w/${wsId}/meetings`) : undefined}
    />)
  }

  const onSelect = (sel: DateSelectArg) => {
    openEditor({ start_at: sel.start.toISOString(), end_at: sel.end.toISOString(), all_day: sel.allDay })
    api()?.unselect()
  }
  const onEventClick = (arg: EventClickArg) => {
    const raw = arg.event.extendedProps.raw as CalendarEvent
    openEditor(undefined, raw)
  }
  // Drag/resize writes straight through - the grid is the editor.
  const onEventChange = async (arg: EventDropArg | { event: EventDropArg['event']; revert: () => void }) => {
    if (!wsId) return
    const ev = arg.event
    const raw = ev.extendedProps.raw as CalendarEvent
    try {
      const saved = await updateEvent(wsId, raw.id, {
        start_at: ev.start?.toISOString() ?? raw.start_at,
        end_at: (ev.end ?? ev.start)?.toISOString() ?? raw.end_at,
        all_day: ev.allDay,
      })
      setEvents(list => list.map(x => x.id === saved.id ? saved : x))
    } catch (e) {
      arg.revert()
      push({ kind: 'danger', title: 'Could not move event', msg: e instanceof Error ? e.message : undefined })
    }
  }

  const doSync = async () => {
    if (!wsId || syncing) return
    setSyncing(true)
    try {
      const r = await googleSync(wsId)
      push({ kind: 'success', title: 'Synced with Google Calendar', msg: r.message })
      load()
    } catch (e) { push({ kind: 'danger', title: 'Sync failed', msg: e instanceof Error ? e.message : undefined }) }
    finally { setSyncing(false) }
  }

  const disconnect = async () => {
    try { await googleDisconnect(); setStatus(s => s ? { ...s, google_connected: false, google_account: null } : s); push({ kind: 'success', title: 'Google Calendar disconnected' }) }
    catch (e) { push({ kind: 'danger', title: 'Could not disconnect', msg: e instanceof Error ? e.message : undefined }) }
  }

  const now = Date.now()
  const upcoming = shown.filter(e => new Date(e.end_at).getTime() >= now)
    .sort((a, b) => +new Date(a.start_at) - +new Date(b.start_at)).slice(0, 6)
  const past = shown.filter(e => new Date(e.end_at).getTime() < now)
    .sort((a, b) => +new Date(b.start_at) - +new Date(a.start_at)).slice(0, 6)

  if (loading) return <div className="content" style={{ overflow: 'auto' }}><ScreenSkeleton stats={3} cards={3} /></div>

  return (
    <div className="content flowai-calendar" style={{ padding: 0, display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0, overflow: 'hidden' }}>
      {/* Header */}
      <div style={{ padding: '14px 24px', background: 'var(--surface)', borderBottom: '1px solid var(--border)', flexShrink: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', border: '1px solid var(--border)', borderRadius: 8, overflow: 'hidden' }}>
            <button className="btn btn-ghost btn-icon btn-sm" style={{ borderRadius: 0 }} onClick={() => nav('prev')} aria-label="Previous"><Icon name="chevron_l" size={14} /></button>
            <span style={{ width: 1, background: 'var(--border)', alignSelf: 'stretch' }} />
            <button className="btn btn-ghost btn-sm" style={{ borderRadius: 0 }} onClick={() => nav('today')}>Today</button>
            <span style={{ width: 1, background: 'var(--border)', alignSelf: 'stretch' }} />
            <button className="btn btn-ghost btn-icon btn-sm" style={{ borderRadius: 0 }} onClick={() => nav('next')} aria-label="Next"><Icon name="chevron_r" size={14} /></button>
          </div>
          <h1 style={{ fontSize: 19, fontWeight: 650, margin: 0, letterSpacing: '-0.02em', minWidth: 170 }}>{title || 'Calendar'}</h1>

          <span className="spacer" />

          <div className="segment">
            {([['dayGridMonth', 'Month'], ['timeGridWeek', 'Week'], ['timeGridDay', 'Day'], ['listMonth', 'List']] as const).map(([v, l]) => (
              <button key={v} className={view === v ? 'active' : ''} onClick={() => changeView(v as ViewName)}>{l}</button>
            ))}
          </div>
          <div style={{ width: 148 }}>
            <Select value={kindFilter} onChange={setKindFilter} ariaLabel="Filter by type"
              options={[{ value: '', label: 'All types' }, ...EVENT_KINDS.map(k => ({ value: k.id, label: k.label }))]} />
          </div>

          {status?.google_connected ? (
            <>
              <button className="btn btn-sm" onClick={doSync} disabled={syncing}>
                {syncing ? <span className="spinner" /> : <Icon name="refresh" size={12} />} Sync Google
              </button>
              <button className="btn btn-ghost btn-sm" onClick={disconnect} title={status.google_account ?? ''}>Disconnect</button>
            </>
          ) : status?.google_configured ? (
            <a className="btn btn-sm" href={googleConnectUrl(typeof window !== 'undefined' ? window.location.pathname : '/')} style={{ textDecoration: 'none' }}>
              <Icon name="external" size={12} /> Connect Google
            </a>
          ) : null}

          {/* The agenda rail is opt-in, so the grid gets the full width by default. */}
          <button className="btn btn-sm" aria-pressed={showAgenda} onClick={() => setShowAgenda(v => !v)}
            style={{ background: showAgenda ? 'var(--primary-soft)' : undefined, color: showAgenda ? 'var(--primary)' : undefined, borderColor: showAgenda ? 'color-mix(in srgb, var(--primary) 35%, transparent)' : undefined }}>
            <Icon name="panel" size={12} /> Agenda
          </button>
          <button className="btn btn-primary btn-sm" onClick={() => openEditor()}><Icon name="plus" size={12} /> New event</button>
        </div>
        {status && !status.google_connected && status.google_configured && (
          <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 8 }}>
            Connecting Google Calendar asks for the <span className="mono">calendar.events</span> scope - separate from your Drive connection.
          </div>
        )}
      </div>

      {/* Body: the grid fills every remaining pixel; FullCalendar scrolls internally. */}
      <div style={{ flex: 1, minHeight: 0, display: 'flex' }}>
        <div style={{ flex: 1, minWidth: 0, minHeight: 0, padding: '14px 16px 16px 24px' }}>
          <FullCalendar
            ref={calRef}
            plugins={[dayGridPlugin, timeGridPlugin, listPlugin, interactionPlugin]}
            initialView="dayGridMonth"
            headerToolbar={false}
            height="100%"
            events={fcEvents}
            selectable
            selectMirror
            editable
            dayMaxEvents
            nowIndicator
            firstDay={1}
            expandRows
            select={onSelect}
            eventClick={onEventClick}
            eventDrop={onEventChange}
            eventResize={onEventChange}
            datesSet={syncTitle}
            eventTimeFormat={{ hour: 'numeric', minute: '2-digit', meridiem: 'short' }}
          />
        </div>

        {showAgenda && (
          <div style={{ width: 288, flexShrink: 0, borderLeft: '1px solid var(--border)', overflowY: 'auto', padding: 16, display: 'flex', flexDirection: 'column', gap: 14, background: 'var(--surface)' }}>
            <EventList title="Upcoming" events={upcoming} empty="Nothing scheduled." onOpen={e => openEditor(undefined, e)}
              onJoin={() => router.push(`/w/${wsId}/meetings`)} />
            <EventList title="Past" events={past} empty="No past events." muted onOpen={e => openEditor(undefined, e)} />
          </div>
        )}
      </div>

      {/* FullCalendar theming - scoped so it inherits FlowAI tokens. */}
      <style>{`
        .flowai-calendar .fc {
          --fc-border-color: var(--border);
          --fc-today-bg-color: color-mix(in srgb, var(--primary) 6%, transparent);
          --fc-neutral-bg-color: var(--surface-2);
          --fc-page-bg-color: var(--surface);
          --fc-now-indicator-color: var(--danger);
          font-size: 13px; height: 100%;
        }
        /* Round the outer frame so the grid reads as one surface. */
        .flowai-calendar .fc .fc-scrollgrid { border-radius: 12px; overflow: hidden; border-color: var(--border); }
        .flowai-calendar .fc .fc-scrollgrid-section > * { border-color: var(--border); }
        .flowai-calendar .fc .fc-col-header-cell { background: var(--surface-2); padding: 9px 0; }
        .flowai-calendar .fc .fc-col-header-cell-cushion {
          color: var(--muted); text-decoration: none; font-weight: 700;
          font-size: 11px; text-transform: uppercase; letter-spacing: 0.05em;
        }
        .flowai-calendar .fc .fc-daygrid-day-number { color: var(--fg-2); text-decoration: none; font-weight: 500; padding: 6px 8px; }
        .flowai-calendar .fc .fc-daygrid-day.fc-day-other { background: var(--surface-2); }
        .flowai-calendar .fc .fc-daygrid-day.fc-day-other .fc-daygrid-day-number { color: var(--muted-2); }
        /* Today's number as a filled pill, matching the Tasks calendar. */
        .flowai-calendar .fc .fc-day-today .fc-daygrid-day-number {
          background: var(--primary); color: #fff; font-weight: 700; border-radius: 999px;
          min-width: 22px; height: 22px; padding: 0 6px; margin: 5px 6px;
          display: inline-flex; align-items: center; justify-content: center;
        }
        .flowai-calendar .fc .fc-daygrid-day-frame:hover { background: color-mix(in srgb, var(--primary) 4%, transparent); }
        .flowai-calendar .fc-event {
          border-radius: 6px; padding: 2px 6px; font-size: 11.5px; font-weight: 500;
          cursor: pointer; border: none; transition: filter .12s ease;
        }
        .flowai-calendar .fc-event:hover { filter: brightness(0.93); }
        .flowai-calendar .fc .fc-daygrid-more-link { font-size: 11px; color: var(--muted); font-weight: 600; padding: 0 6px; }
        .flowai-calendar .fc .fc-timegrid-slot { height: 2.6em; }
        .flowai-calendar .fc .fc-timegrid-axis-cushion,
        .flowai-calendar .fc .fc-timegrid-slot-label-cushion { color: var(--muted-2); font-size: 11px; }
        .flowai-calendar .fc-list { border-radius: 12px; overflow: hidden; }
        .flowai-calendar .fc-list-event:hover td { background: var(--surface-2); }
        .flowai-calendar .fc .fc-list-day-cushion { background: var(--surface-2); }
        .flowai-calendar .fc .fc-list-empty { background: var(--surface); color: var(--muted); }
      `}</style>
    </div>
  )
}

function EventList({ title, events, empty, muted, onOpen, onJoin }: {
  title: string; events: CalendarEvent[]; empty: string; muted?: boolean
  onOpen: (e: CalendarEvent) => void; onJoin?: () => void
}) {
  return (
    <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
      <div style={{ padding: '12px 14px', borderBottom: '1px solid var(--border)', fontSize: 13, fontWeight: 600 }}>{title}</div>
      {events.length === 0 && <div style={{ padding: 14, fontSize: 12.5, color: 'var(--muted)' }}>{empty}</div>}
      {events.map(e => (
        <div key={e.id} onClick={() => onOpen(e)}
          style={{ padding: '10px 14px', borderTop: '1px solid var(--border)', cursor: 'pointer', opacity: muted ? 0.75 : 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
            <span style={{ width: 8, height: 8, borderRadius: 999, background: e.color, flexShrink: 0 }} />
            <span style={{ fontSize: 12.5, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{e.title}</span>
          </div>
          <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 3 }}>
            {new Date(e.start_at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
          </div>
          <div style={{ display: 'flex', gap: 5, marginTop: 5, alignItems: 'center' }}>
            {e.google_event_id && <Badge kind="soft">Google</Badge>}
            {e.meeting_room && onJoin && (
              <button className="btn btn-ai btn-sm" style={{ height: 22, fontSize: 11 }}
                onClick={ev => { ev.stopPropagation(); onJoin() }}>
                <Icon name="video" size={10} /> Join
              </button>
            )}
          </div>
        </div>
      ))}
    </div>
  )
}

// ── Event modal ─────────────────────────────────────────────────────────────

function EventModal({ members, initial, existing, onSave, onDelete, onJoin }: {
  members: Member[]
  initial?: Partial<CalendarEvent>
  existing?: CalendarEvent
  onSave: (data: Partial<CalendarEvent>, createMeeting: boolean) => Promise<void>
  onDelete?: () => void
  onJoin?: () => void
}) {
  const { close } = useModal()
  const src = existing ?? initial ?? {}
  const now = new Date()
  const in1h = new Date(now.getTime() + 3600_000)

  const [title, setTitle] = React.useState(src.title ?? '')
  const [description, setDescription] = React.useState(src.description ?? '')
  const [location, setLocation] = React.useState(src.location ?? '')
  const [start, setStart] = React.useState(toLocalInput(src.start_at ?? now.toISOString()))
  const [end, setEnd] = React.useState(toLocalInput(src.end_at ?? in1h.toISOString()))
  const [allDay, setAllDay] = React.useState(!!src.all_day)
  const [kind, setKind] = React.useState(src.kind ?? 'meeting')
  const [attendees, setAttendees] = React.useState<string[]>(src.attendees ?? [])
  const [createMeeting, setCreateMeeting] = React.useState(false)
  const [busy, setBusy] = React.useState(false)

  const color = EVENT_KINDS.find(k => k.id === kind)?.color ?? 'var(--primary)'

  const submit = async () => {
    if (!title.trim() || busy) return
    setBusy(true)
    await onSave({
      title: title.trim(), description: description || null, location: location || null,
      start_at: new Date(start).toISOString(), end_at: new Date(end).toISOString(),
      all_day: allDay, kind, color, attendees,
    }, createMeeting)
    setBusy(false); close()
  }

  const toggleAttendee = (id: string) =>
    setAttendees(a => a.includes(id) ? a.filter(x => x !== id) : [...a, id])

  return (
    <div className="modal" style={{ width: 500 }}>
      <div className="modal-header">
        <div style={{ minWidth: 0 }}>
          <h3 className="modal-title">{existing ? 'Edit event' : 'New event'}</h3>
          {existing?.google_event_id && <div className="modal-sub">Synced with Google Calendar</div>}
        </div>
        {existing?.meeting_room && onJoin && (
          <button className="btn btn-ai btn-sm" onClick={() => { onJoin(); close() }}><Icon name="video" size={12} /> Join Meet</button>
        )}
      </div>
      <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <Field label="Title">
          <div className="input"><input value={title} onChange={e => setTitle(e.target.value)} placeholder="Sprint review" autoFocus /></div>
        </Field>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <Field label="Starts">
            <div className="input"><input type="datetime-local" value={start} onChange={e => setStart(e.target.value)} /></div>
          </Field>
          <Field label="Ends">
            <div className="input"><input type="datetime-local" value={end} onChange={e => setEnd(e.target.value)} /></div>
          </Field>
          <Field label="Type">
            <Select value={kind} onChange={setKind} ariaLabel="Type"
              options={EVENT_KINDS.map(k => ({ value: k.id, label: k.label }))} />
          </Field>
          <Field label="Location">
            <div className="input"><input value={location} onChange={e => setLocation(e.target.value)} placeholder="Room 2 / link" /></div>
          </Field>
        </div>
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, cursor: 'pointer' }}>
          <input type="checkbox" checked={allDay} onChange={e => setAllDay(e.target.checked)} /> All day
        </label>
        {!existing && (
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, cursor: 'pointer' }}>
            <input type="checkbox" checked={createMeeting} onChange={e => setCreateMeeting(e.target.checked)} />
            Attach a FlowAI Meet room (joinable from the calendar)
          </label>
        )}
        <Field label="Description">
          <textarea className="input" rows={3} value={description} onChange={e => setDescription(e.target.value)} placeholder="Agenda, context…" />
        </Field>
        <div>
          <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--fg-2)', marginBottom: 6 }}>Attendees</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {members.map(m => {
              const on = attendees.includes(m.user_id)
              return (
                <button key={m.user_id} onClick={() => toggleAttendee(m.user_id)}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '4px 9px 4px 4px', borderRadius: 999, cursor: 'pointer', fontSize: 12,
                    border: `1px solid ${on ? 'var(--primary)' : 'var(--border)'}`, background: on ? 'var(--primary-soft)' : 'var(--surface)' }}>
                  <Avatar name={memberLabel(m)} url={m?.avatar_url} size="sm" style={{ width: 18, height: 18, fontSize: 8 }} />
                  {memberLabel(m).split(' ')[0]}
                </button>
              )
            })}
            {members.length === 0 && <span style={{ fontSize: 12.5, color: 'var(--muted)' }}>No members yet.</span>}
          </div>
        </div>
      </div>
      <div className="modal-footer">
        {onDelete && <button className="btn btn-ghost btn-sm" style={{ color: 'var(--danger)' }} onClick={() => { onDelete(); close() }}><Icon name="trash" size={12} /> Delete</button>}
        <span className="spacer" />
        <button className="btn btn-sm" onClick={close} disabled={busy}>Cancel</button>
        <button className="btn btn-primary btn-sm" onClick={submit} disabled={!title.trim() || busy}>
          {busy && <span className="spinner" style={{ borderTopColor: 'white' }} />} {existing ? 'Save' : 'Create event'}
        </button>
      </div>
    </div>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--fg-2)', marginBottom: 5 }}>{label}</div>
      {children}
    </div>
  )
}
