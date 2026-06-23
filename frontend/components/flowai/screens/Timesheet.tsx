'use client'

// Timesheet - week-grid logging with a quick-add row, approval workflow, and
// client-ready reports. The template you pick drives both the preview and the
// exported PDF (lib/timesheet-templates.ts).

import React from 'react'
import { Icon, Avatar, Badge } from '@/components/flowai/primitives'
import { useToast, useModal, Dropdown, MenuItem } from '@/components/flowai/overlays'
import { ConfirmDialog } from '@/components/flowai/modals'
import { Select } from '@/components/ui/Select'
import { BarList } from '@/components/flowai/charts'
import { useWorkspace } from '@/contexts/workspace-context'
import { listMembers, memberLabel, type Member } from '@/lib/api/members'
import { listContacts, type Contact } from '@/lib/api/crm'
import { listTasks, type Task } from '@/lib/api/tasks'
import { TIMESHEET_TEMPLATES, getTimesheetTemplate } from '@/lib/timesheet-templates'
import { exportTimesheetPdf } from '@/lib/timesheet-pdf'
import {
  listEntries, getSummary, createEntry, updateEntry, deleteEntry, bulkStatus, sendTimesheet,
  fmtHours, hoursOf, parseDuration, money, weekStart, iso, STATUS_KIND,
  type TimeEntry, type TimesheetSummary,
} from '@/lib/api/timesheet'

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

export function TimesheetScreen() {
  const { push } = useToast()
  const { open } = useModal()
  const { activeWorkspace, projects } = useWorkspace()
  const wsId = activeWorkspace?.id

  const [anchor, setAnchor] = React.useState(() => weekStart(new Date()))
  const [entries, setEntries] = React.useState<TimeEntry[]>([])
  const [summary, setSummary] = React.useState<TimesheetSummary | null>(null)
  const [members, setMembers] = React.useState<Member[]>([])
  const [contacts, setContacts] = React.useState<Contact[]>([])
  const [tasks, setTasks] = React.useState<Task[]>([])
  const [loading, setLoading] = React.useState(true)
  const [memberFilter, setMemberFilter] = React.useState('')
  const [projectFilter, setProjectFilter] = React.useState('')
  const [selected, setSelected] = React.useState<Set<string>>(new Set())
  const [templateKey, setTemplateKey] = React.useState('client-billing')

  const days = React.useMemo(
    () => Array.from({ length: 7 }, (_, i) => { const d = new Date(anchor); d.setDate(d.getDate() + i); return d }),
    [anchor],
  )
  const range = { start: iso(days[0]), end: iso(days[6]) }
  const periodLabel = `${days[0].toLocaleDateString([], { month: 'short', day: 'numeric' })} - ${days[6].toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}`

  const load = React.useCallback(() => {
    if (!wsId) return
    const f = { ...range, user_id: memberFilter || undefined, project_id: projectFilter || undefined }
    setLoading(true)
    Promise.all([listEntries(wsId, f), getSummary(wsId, f)])
      .then(([e, s]) => { setEntries(e); setSummary(s) })
      .catch(() => {})
      .finally(() => setLoading(false))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wsId, range.start, range.end, memberFilter, projectFilter])

  React.useEffect(() => { load() }, [load])
  React.useEffect(() => {
    if (!wsId) return
    listMembers(wsId).then(setMembers).catch(() => {})
    listContacts(wsId).then(setContacts).catch(() => setContacts([]))
    // Open work only - you log time against things still in flight.
    listTasks(wsId).then(t => setTasks(t.filter(x => x.status !== 'completed'))).catch(() => setTasks([]))
  }, [wsId])

  const memberMap = React.useMemo(() => Object.fromEntries(members.map(m => [m.user_id, m])), [members])
  const projectMap = React.useMemo(() => Object.fromEntries(projects.map(p => [p.id, p])), [projects])

  const add = async (data: Partial<TimeEntry>) => {
    if (!wsId) return
    try {
      const e = await createEntry(wsId, data)
      setEntries(list => [e, ...list])
      getSummary(wsId, { ...range, user_id: memberFilter || undefined, project_id: projectFilter || undefined }).then(setSummary).catch(() => {})
      push({ kind: 'success', title: `Logged ${fmtHours(e.minutes)}` })
    } catch (err) { push({ kind: 'danger', title: 'Could not log time', msg: err instanceof Error ? err.message : undefined }) }
  }

  const patch = async (id: string, data: Partial<TimeEntry>) => {
    if (!wsId) return
    const prev = entries
    setEntries(list => list.map(e => e.id === id ? { ...e, ...data } : e))
    try { const saved = await updateEntry(wsId, id, data); setEntries(list => list.map(e => e.id === id ? saved : e)); load() }
    catch (err) { setEntries(prev); push({ kind: 'danger', title: 'Could not save', msg: err instanceof Error ? err.message : undefined }) }
  }

  const remove = (e: TimeEntry) => {
    if (!wsId) return
    open(<ConfirmDialog title="Delete entry" message={`Delete this ${fmtHours(e.minutes)} entry?`} confirmText="Delete" danger icon="trash"
      onConfirm={async () => {
        try { await deleteEntry(wsId, e.id); setEntries(l => l.filter(x => x.id !== e.id)); load() }
        catch (err) { push({ kind: 'danger', title: 'Could not delete', msg: err instanceof Error ? err.message : undefined }) }
      }} />)
  }

  const applyStatus = async (status: string) => {
    if (!wsId || selected.size === 0) return
    try {
      await bulkStatus(wsId, [...selected], status)
      setSelected(new Set()); load()
      push({ kind: 'success', title: `Marked ${selected.size} entr${selected.size === 1 ? 'y' : 'ies'} ${status}` })
    } catch (err) { push({ kind: 'danger', title: 'Could not update', msg: err instanceof Error ? err.message : undefined }) }
  }

  const buildReport = () => ({
    templateKey,
    workspace: activeWorkspace?.name ?? 'FlowAI',
    periodLabel,
    currency: 'USD',
    rows: entries.map(e => ({
      date: new Date(e.entry_date).toLocaleDateString([], { month: 'short', day: 'numeric' }),
      description: e.description || e.project_name || '-',
      project: e.project_name ?? '',
      member: e.user_id ? memberLabel(memberMap[e.user_id]) : '',
      minutes: e.minutes,
      billable: e.billable,
      rate: e.hourly_rate,
      amount: Math.round((e.minutes / 60) * e.hourly_rate * 100) / 100,
    })),
    byProject: (summary?.by_project ?? []).map(p => ({
      label: p.project_name, minutes: p.minutes, billableMinutes: p.billable_minutes, amount: p.amount, color: p.color,
    })),
    byMember: (summary?.by_member ?? []).map(m => ({
      label: m.user_id ? memberLabel(memberMap[m.user_id]) : 'Unassigned',
      minutes: m.minutes, billableMinutes: m.billable_minutes, amount: m.amount,
    })),
    byDay: summary?.by_day ?? [],
    totalMinutes: summary?.total_minutes ?? 0,
    billableMinutes: summary?.billable_minutes ?? 0,
    amount: summary?.amount ?? 0,
    fileName: `timesheet-${range.start}`,
  })

  const exportPdf = () => exportTimesheetPdf(buildReport())

  const send = () => {
    if (!wsId) return
    open(<SendModal
      contacts={contacts}
      periodLabel={periodLabel}
      totalHours={hoursOf(summary?.total_minutes ?? 0)}
      amount={summary?.amount ?? 0}
      onSend={async (to, message) => {
        try {
          await sendTimesheet(wsId, {
            to, message, period_label: periodLabel,
            total_hours: hoursOf(summary?.total_minutes ?? 0), amount: summary?.amount ?? 0,
          })
          push({ kind: 'success', title: `Timesheet sent to ${to}` })
        } catch (err) { push({ kind: 'danger', title: 'Could not send', msg: err instanceof Error ? err.message : undefined }) }
      }} />)
  }

  const shiftWeek = (n: number) => { const d = new Date(anchor); d.setDate(d.getDate() + n * 7); setAnchor(weekStart(d)) }
  const byDay = (d: Date) => entries.filter(e => e.entry_date === iso(d))
  const dayMinutes = (d: Date) => byDay(d).reduce((s, e) => s + e.minutes, 0)

  const toggleSel = (id: string) =>
    setSelected(s => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })

  return (
    <div className="content" style={{ overflow: 'auto', padding: 0 }}>
      {/* Header */}
      <div style={{ padding: '16px 32px', background: 'var(--surface)', borderBottom: '1px solid var(--border)' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
          <div>
            <h1 style={{ fontSize: 22, fontWeight: 600, margin: 0, letterSpacing: '-0.015em' }}>Timesheet</h1>
            <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 2 }}>
              {summary ? `${fmtHours(summary.total_minutes)} logged · ${fmtHours(summary.billable_minutes)} billable · ${money(summary.amount)}` : 'Log time and send client-ready reports'}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 4, border: '1px solid var(--border)', borderRadius: 8, padding: 2 }}>
              <button className="btn btn-ghost btn-icon btn-sm" onClick={() => shiftWeek(-1)} title="Previous week"><Icon name="chevron_l" size={14} /></button>
              <span style={{ fontSize: 12.5, fontWeight: 500, padding: '0 6px', whiteSpace: 'nowrap' }}>{periodLabel}</span>
              <button className="btn btn-ghost btn-icon btn-sm" onClick={() => shiftWeek(1)} title="Next week"><Icon name="chevron_r" size={14} /></button>
            </div>
            <button className="btn btn-sm" onClick={() => setAnchor(weekStart(new Date()))}>This week</button>
            <button className="btn btn-sm" onClick={exportPdf}><Icon name="download" size={12} /> Export</button>
            <button className="btn btn-primary btn-sm" onClick={send}><Icon name="send" size={12} /> Send to client</button>
          </div>
        </div>
      </div>

      <div style={{ padding: '20px 32px 40px', display: 'grid', gridTemplateColumns: 'minmax(0,1fr) 320px', gap: 20, alignItems: 'start' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Stats */}
          {summary && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 14 }}>
              {[
                { label: 'Total hours', value: fmtHours(summary.total_minutes), sub: `${summary.entry_count} entries` },
                { label: 'Billable', value: fmtHours(summary.billable_minutes), sub: `${summary.total_minutes ? Math.round((summary.billable_minutes / summary.total_minutes) * 100) : 0}% of logged` },
                { label: 'Amount', value: money(summary.amount), sub: 'at entry rates' },
                { label: 'Daily average', value: fmtHours(Math.round(summary.total_minutes / 7)), sub: 'across the week' },
              ].map(s => (
                <div key={s.label} className="card" style={{ padding: 16 }}>
                  <div style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 500 }}>{s.label}</div>
                  <div className="mono" style={{ fontSize: 21, fontWeight: 600, letterSpacing: '-0.02em', marginTop: 4 }}>{s.value}</div>
                  <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>{s.sub}</div>
                </div>
              ))}
            </div>
          )}

          {/* Filters + quick add */}
          <div className="card" style={{ padding: 16 }}>
            <div style={{ display: 'flex', gap: 10, marginBottom: 14, flexWrap: 'wrap' }}>
              <div style={{ width: 180 }}>
                <Select value={memberFilter} onChange={setMemberFilter} searchable ariaLabel="Member"
                  options={[{ value: '', label: 'All members' }, ...members.map(m => ({ value: m.user_id, label: memberLabel(m) }))]} />
              </div>
              <div style={{ width: 180 }}>
                <Select value={projectFilter} onChange={setProjectFilter} searchable ariaLabel="Project"
                  options={[{ value: '', label: 'All projects' }, ...projects.map(p => ({ value: p.id, label: p.name }))]} />
              </div>
              <span className="spacer" />
              {selected.size > 0 && (
                <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <span style={{ fontSize: 12.5, color: 'var(--muted)' }}>{selected.size} selected</span>
                  <button className="btn btn-sm" onClick={() => applyStatus('submitted')}>Submit</button>
                  <button className="btn btn-sm" onClick={() => applyStatus('approved')}>Approve</button>
                  <button className="btn btn-ghost btn-sm" onClick={() => setSelected(new Set())}>Clear</button>
                </div>
              )}
            </div>
            <QuickAdd projects={projects} tasks={tasks} contacts={contacts} onAdd={add} defaultDate={iso(new Date())} />
          </div>

          {/* Week grid */}
          <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', borderBottom: '1px solid var(--border)', background: 'var(--surface-2)' }}>
              {days.map((d, i) => {
                const isToday = iso(d) === iso(new Date())
                return (
                  <div key={i} style={{ padding: '10px 8px', textAlign: 'center', borderRight: i < 6 ? '1px solid var(--border)' : 'none' }}>
                    <div style={{ fontSize: 11, fontWeight: 600, color: isToday ? 'var(--primary)' : 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>{DAYS[i]}</div>
                    <div style={{ fontSize: 13, fontWeight: isToday ? 700 : 500, color: isToday ? 'var(--primary)' : 'var(--fg)' }}>{d.getDate()}</div>
                    <div className="mono" style={{ fontSize: 11, color: dayMinutes(d) ? 'var(--fg-2)' : 'var(--muted-2)', marginTop: 2 }}>{dayMinutes(d) ? fmtHours(dayMinutes(d)) : '-'}</div>
                  </div>
                )
              })}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', minHeight: 220 }}>
              {days.map((d, i) => (
                <div key={i} style={{ borderRight: i < 6 ? '1px solid var(--border)' : 'none', padding: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {loading && <div className="skeleton" style={{ height: 44, borderRadius: 8 }} />}
                  {!loading && byDay(d).map(e => {
                    const proj = e.project_id ? projectMap[e.project_id] : undefined
                    const sel = selected.has(e.id)
                    return (
                      <div key={e.id} onClick={() => toggleSel(e.id)}
                        style={{ border: `1px solid ${sel ? 'var(--primary)' : 'var(--border)'}`, borderLeft: `3px solid ${proj?.color ?? e.project_color ?? '#cbd5e1'}`,
                          borderRadius: 8, padding: '7px 8px', cursor: 'pointer', background: sel ? 'var(--primary-soft)' : 'var(--surface)' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                          <span className="mono" style={{ fontSize: 12, fontWeight: 700 }}>{fmtHours(e.minutes)}</span>
                          {!e.billable && <Icon name="lock" size={9} style={{ color: 'var(--muted-2)' }} />}
                          <span className="spacer" />
                          <div onClick={ev => ev.stopPropagation()}>
                            <Dropdown trigger={({ toggle }: { toggle: () => void }) => (
                              <button className="btn btn-ghost btn-icon btn-sm" onClick={toggle} style={{ width: 20, height: 20 }}><Icon name="more_v" size={11} /></button>
                            )}>
                              <MenuItem icon={e.billable ? 'lock' : 'check'} label={e.billable ? 'Mark non-billable' : 'Mark billable'} onClick={() => patch(e.id, { billable: !e.billable })} />
                              <MenuItem icon="check" label="Approve" onClick={() => patch(e.id, { status: 'approved' })} />
                              <MenuItem icon="trash" label="Delete" danger onClick={() => remove(e)} />
                            </Dropdown>
                          </div>
                        </div>
                        <div style={{ fontSize: 11.5, lineHeight: 1.35, marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {e.description || proj?.name || 'Untitled'}
                        </div>
                        {e.task_name && (
                          <div title={e.task_name} style={{ display: 'flex', alignItems: 'center', gap: 4, marginTop: 3, fontSize: 10.5, color: 'var(--muted)', overflow: 'hidden' }}>
                            <Icon name="checks" size={10} style={{ flexShrink: 0 }} />
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{e.task_name}</span>
                          </div>
                        )}
                        <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginTop: 4 }}>
                          {e.user_id && <Avatar name={memberLabel(memberMap[e.user_id])} url={memberMap[e.user_id]?.avatar_url} size="sm" style={{ width: 15, height: 15, fontSize: 7 }} />}
                          <Badge kind={STATUS_KIND[e.status] ?? 'soft'}>{e.status}</Badge>
                        </div>
                      </div>
                    )
                  })}
                  {!loading && byDay(d).length === 0 && (
                    <div style={{ fontSize: 11, color: 'var(--muted-2)', textAlign: 'center', padding: '14px 0' }}>-</div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Breakdown */}
          {summary && summary.by_project.length > 0 && (
            <div className="card">
              <div className="card-header">
                <div><div className="card-title">Hours by project</div><div className="card-sub">Where the week went</div></div>
              </div>
              <div style={{ padding: 20 }}>
                <BarList
                  rows={summary.by_project.map(p => ({
                    id: p.project_id ?? 'none', label: p.project_name,
                    sub: `${fmtHours(p.billable_minutes)} billable · ${money(p.amount)}`,
                    value: hoursOf(p.minutes), color: p.color,
                  }))}
                  unit="h"
                  emptyText="No time logged this week."
                />
              </div>
            </div>
          )}
        </div>

        {/* Template picker + preview */}
        <div style={{ position: 'sticky', top: 16, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="card" style={{ padding: 16 }}>
            <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 12 }}>Report template</div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              {TIMESHEET_TEMPLATES.map(t => {
                const active = templateKey === t.key
                return (
                  <button key={t.key} onClick={() => setTemplateKey(t.key)} title={t.description}
                    style={{ textAlign: 'left', padding: 9, borderRadius: 9, cursor: 'pointer',
                      border: `1.5px solid ${active ? t.accent : 'var(--border)'}`,
                      background: active ? `color-mix(in oklch, ${t.accent} 8%, var(--surface))` : 'var(--surface)' }}>
                    <TemplateThumb t={t} />
                    <div style={{ fontSize: 11.5, fontWeight: 600, marginTop: 6 }}>{t.name}</div>
                  </button>
                )
              })}
            </div>
            <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 10, lineHeight: 1.5 }}>
              {getTimesheetTemplate(templateKey).description}
            </div>
            <button className="btn btn-sm" style={{ width: '100%', justifyContent: 'center', marginTop: 12 }} onClick={exportPdf}>
              <Icon name="download" size={12} /> Download PDF
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

// ── Quick add row ───────────────────────────────────────────────────────────

function QuickAdd({ projects, tasks, contacts, onAdd, defaultDate }: {
  projects: { id: string; name: string; color: string }[]
  tasks: Task[]
  contacts: Contact[]
  onAdd: (data: Partial<TimeEntry>) => Promise<void>
  defaultDate: string
}) {
  const { push } = useToast()
  const [date, setDate] = React.useState(defaultDate)
  const [dur, setDur] = React.useState('')
  const [desc, setDesc] = React.useState('')
  const [project, setProject] = React.useState('')
  const [task, setTask] = React.useState('')
  const [contact, setContact] = React.useState('')
  const [rate, setRate] = React.useState('')
  const [billable, setBillable] = React.useState(true)
  const [busy, setBusy] = React.useState(false)

  // Only offer tasks from the chosen project, so the two fields can't disagree.
  const taskOptions = React.useMemo(() => {
    const pool = project ? tasks.filter(t => t.project_id === project) : tasks
    return [{ value: '', label: 'No task' }, ...pool.map(t => ({ value: t.id, label: t.name }))]
  }, [tasks, project])
  React.useEffect(() => {
    if (task && !taskOptions.some(o => o.value === task)) setTask('')
  }, [taskOptions, task])

  const submit = async () => {
    const minutes = parseDuration(dur)
    if (minutes == null || minutes <= 0) {
      push({ kind: 'danger', title: 'Enter a duration', msg: 'Try 1:30, 1.5, 90m or 1h30' })
      return
    }
    setBusy(true)
    await onAdd({
      entry_date: date, minutes, description: desc.trim(),
      project_id: project || null, task_id: task || null, contact_id: contact || null,
      billable, hourly_rate: Number(rate) || 0,
    })
    setDur(''); setDesc(''); setTask('')
    setBusy(false)
  }

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '132px 92px minmax(0,1fr) 140px 150px 110px 90px auto', gap: 8, alignItems: 'center' }}>
      <div className="input"><input type="date" value={date} onChange={e => setDate(e.target.value)} style={{ fontSize: 12.5 }} /></div>
      <div className="input">
        <input value={dur} onChange={e => setDur(e.target.value)} placeholder="1:30" className="mono" style={{ fontSize: 12.5 }}
          onKeyDown={e => { if (e.key === 'Enter') submit() }} title="1:30, 1.5, 90m or 1h30" />
      </div>
      <div className="input">
        <input value={desc} onChange={e => setDesc(e.target.value)} placeholder="What did you work on?" style={{ fontSize: 12.5 }}
          onKeyDown={e => { if (e.key === 'Enter') submit() }} />
      </div>
      <Select value={project} onChange={setProject} searchable ariaLabel="Project"
        options={[{ value: '', label: 'No project' }, ...projects.map(p => ({ value: p.id, label: p.name }))]} />
      <Select value={task} onChange={setTask} searchable ariaLabel="Task" options={taskOptions} />
      <Select value={contact} onChange={setContact} searchable ariaLabel="Client"
        options={[{ value: '', label: 'No client' }, ...contacts.map(c => ({ value: c.id, label: c.name }))]} />
      <div className="input"><input type="number" value={rate} onChange={e => setRate(e.target.value)} placeholder="Rate" className="mono" style={{ fontSize: 12.5 }} /></div>
      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
        <button onClick={() => setBillable(b => !b)} title={billable ? 'Billable' : 'Non-billable'}
          style={{ width: 30, height: 30, borderRadius: 7, border: '1px solid var(--border)', cursor: 'pointer',
            background: billable ? 'var(--primary-soft)' : 'var(--surface)', color: billable ? 'var(--primary)' : 'var(--muted-2)' }}>
          <Icon name="card" size={13} />
        </button>
        <button className="btn btn-primary btn-sm" onClick={submit} disabled={busy}>
          {busy ? <span className="spinner" style={{ borderTopColor: 'white' }} /> : <Icon name="plus" size={12} />} Log
        </button>
      </div>
    </div>
  )
}

// ── Template thumbnail ──────────────────────────────────────────────────────

function TemplateThumb({ t }: { t: (typeof TIMESHEET_TEMPLATES)[number] }) {
  const a = t.accent
  const bar = (w: string, c = 'var(--border)') => <div style={{ height: 3, width: w, borderRadius: 2, background: c }} />
  return (
    <div style={{ height: 48, borderRadius: 5, border: '1px solid var(--border)', background: 'var(--surface)', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
      {t.header === 'banner' && <div style={{ height: 12, background: a }} />}
      {t.header === 'dark' && <div style={{ height: 13, background: '#0f172a', borderBottom: `2px solid ${a}` }} />}
      <div style={{ flex: 1, display: 'flex' }}>
        {t.header === 'sidebar' && <div style={{ width: 5, background: a }} />}
        <div style={{ flex: 1, padding: 4, display: 'flex', flexDirection: 'column', gap: 2.5, alignItems: t.header === 'centered' ? 'center' : 'flex-start' }}>
          {t.header === 'grid' && <div style={{ width: '100%', height: 8, border: `1.2px solid ${a}`, borderRadius: 2 }} />}
          {t.header !== 'grid' && bar('55%', t.header === 'minimal' ? 'var(--border-strong)' : a)}
          {/* grouping hint */}
          {t.grouping === 'weekGrid' ? (
            <div style={{ width: '100%', display: 'grid', gridTemplateColumns: 'repeat(7,1fr)', gap: 1.5, marginTop: 2 }}>
              {Array.from({ length: 7 }).map((_, i) => <div key={i} style={{ height: 8, background: i % 3 ? 'var(--border)' : a, borderRadius: 1, opacity: i % 3 ? 1 : 0.6 }} />)}
            </div>
          ) : t.grouping === 'byProject' || t.grouping === 'byMember' ? (
            <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 2, marginTop: 1 }}>
              {[0, 1, 2].map(i => (
                <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
                  <span style={{ width: 4, height: 4, borderRadius: 999, background: a, opacity: 1 - i * 0.25 }} />
                  <div style={{ flex: 1, height: 3, background: 'var(--border)', borderRadius: 2 }} />
                </div>
              ))}
            </div>
          ) : (
            <>{bar('88%')}{bar('76%')}{bar('84%')}</>
          )}
          {t.signature && <div style={{ marginTop: 'auto', width: '46%', height: 1.5, background: 'var(--border-strong)' }} />}
        </div>
      </div>
    </div>
  )
}

// ── Send modal ──────────────────────────────────────────────────────────────

function SendModal({ contacts, periodLabel, totalHours, amount, onSend }: {
  contacts: Contact[]; periodLabel: string; totalHours: number; amount: number
  onSend: (to: string, message: string) => Promise<void>
}) {
  const { close } = useModal()
  const [to, setTo] = React.useState('')
  const [message, setMessage] = React.useState('')
  const [busy, setBusy] = React.useState(false)

  const pick = (id: string) => {
    const c = contacts.find(x => x.id === id)
    if (c?.email) setTo(c.email)
  }

  const submit = async () => {
    if (!to.trim() || busy) return
    setBusy(true)
    await onSend(to.trim(), message.trim())
    setBusy(false); close()
  }

  return (
    <div className="modal" style={{ width: 460 }}>
      <div className="modal-header">
        <div>
          <h3 className="modal-title">Send timesheet</h3>
          <div className="modal-sub">{periodLabel} · {totalHours.toFixed(2)}h{amount ? ` · ${money(amount)}` : ''}</div>
        </div>
      </div>
      <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {contacts.length > 0 && (
          <div>
            <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--fg-2)', marginBottom: 5 }}>Pick a client</div>
            <Select value="" onChange={pick} searchable ariaLabel="Client"
              options={[{ value: '', label: 'Choose from CRM…' }, ...contacts.filter(c => c.email).map(c => ({ value: c.id, label: `${c.name} · ${c.email}` }))]} />
          </div>
        )}
        <div>
          <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--fg-2)', marginBottom: 5 }}>To</div>
          <div className="input"><input value={to} onChange={e => setTo(e.target.value)} placeholder="client@acme.com" autoFocus /></div>
        </div>
        <div>
          <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--fg-2)', marginBottom: 5 }}>Message (optional)</div>
          <textarea className="input" rows={3} value={message} onChange={e => setMessage(e.target.value)} placeholder="Here's this week's summary - happy to walk through it." />
        </div>
        <div style={{ fontSize: 11.5, color: 'var(--muted)', lineHeight: 1.5 }}>
          Sends a branded summary email. Download the PDF separately to attach the full breakdown.
        </div>
      </div>
      <div className="modal-footer">
        <button className="btn btn-sm" onClick={close} disabled={busy}>Cancel</button>
        <button className="btn btn-primary btn-sm" onClick={submit} disabled={!to.trim() || busy}>
          {busy ? <span className="spinner" style={{ borderTopColor: 'white' }} /> : <Icon name="send" size={12} />} Send
        </button>
      </div>
    </div>
  )
}
