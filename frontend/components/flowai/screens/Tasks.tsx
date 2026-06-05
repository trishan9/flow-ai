'use client'

// Tasks - a Jira-grade workspace tracker wired to the FastAPI backend.
// Board / Table / Calendar views, drag-to-change-status, a sortable table with
// inline status editing, search + facet filters, Jira/Linear import, CSV export,
// and a full detail slide-over. Shared task vocabulary lives in ./tasks/shared.

import React from 'react'
import { Icon, Avatar } from '@/components/flowai/primitives'
import { Dropdown, MenuItem, useModal, useToast } from '@/components/flowai/overlays'
import { DropdownMenuItem, DropdownMenuSeparator } from '@/components/ui/dropdown-menu'
import { useWorkspace } from '@/contexts/workspace-context'
import { listMembers, memberLabel, type Member } from '@/lib/api/members'
import { createTask, deleteTask, listTasks, moveTask as moveTaskApi, updateTask, type Task } from '@/lib/api/tasks'
import {
  DOW, MONTHS_FULL, Maps, PRIORITIES, PriorityTag, ProjectDot, STATUSES, StatusDot,
  StatusPicker, DueChip, dayKey, prioRank, statusOf, statusRank, BRAND_GREEN,
} from '@/components/flowai/tasks/shared'
import { TaskBoard } from '@/components/flowai/tasks/TaskBoard'
import { TaskDetailSheet } from '@/components/flowai/tasks/TaskDetailSheet'
import { ImportIssuesModal } from '@/components/flowai/tasks/ImportIssuesModal'

// ── Table ────────────────────────────────────────────────────────────────────

type SortKey = 'name' | 'assignee' | 'priority' | 'due' | 'status'
const COLS = '1.9fr 150px 96px 120px 1fr 110px'

const TaskTable = ({ tasks, maps, onOpen, onPatch, sort, setSort }: {
  tasks: Task[]; maps: Maps; onOpen: (t: Task) => void; onPatch: (id: string, d: Partial<Task>) => void
  sort: { key: SortKey; dir: 1 | -1 }; setSort: (s: { key: SortKey; dir: 1 | -1 }) => void
}) => {
  const head = (key: SortKey, label: string) => {
    const on = sort.key === key
    return (
      <button onClick={() => setSort({ key, dir: on && sort.dir === 1 ? -1 : 1 })}
        style={{ display: 'inline-flex', alignItems: 'center', gap: 4, background: 'none', border: 0, padding: 0, cursor: 'pointer', font: 'inherit', fontSize: 11, fontWeight: 700, color: on ? 'var(--fg-2)' : 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
        {label}<Icon name="chevron_d" size={11} style={{ opacity: on ? 0.9 : 0, transform: on && sort.dir === -1 ? 'rotate(180deg)' : undefined, transition: 'transform 120ms' }} />
      </button>
    )
  }
  return (
    <div className="card" style={{ overflow: 'hidden' }}>
      <div style={{ display: 'grid', gridTemplateColumns: COLS, gap: 12, padding: '11px 18px', borderBottom: '1px solid var(--border)', background: 'var(--surface-2)', alignItems: 'center' }}>
        {head('name', 'Task')}{head('assignee', 'Assignee')}{head('priority', 'Priority')}
        {head('due', 'Due')}<span style={{ fontSize: 11, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Project</span>{head('status', 'Status')}
      </div>
      {tasks.map((t, i) => {
        const proj = t.project_id ? maps.projectMap[t.project_id] : undefined
        const assignee = t.assignee_id ? maps.memberMap[t.assignee_id] : undefined
        const s = statusOf(t.status)
        const badges = (t.links?.length ?? 0) + (t.attachments?.length ?? 0)
        return (
          <div key={t.id} onClick={() => onOpen(t)} className="task-row"
            style={{ display: 'grid', gridTemplateColumns: COLS, gap: 12, padding: '0 18px', minHeight: 52, alignItems: 'center', fontSize: 13, borderTop: i ? '1px solid var(--border)' : undefined, cursor: 'pointer' }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
              <StatusDot s={s} />
              <span style={{ fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.name}</span>
              {badges > 0 && (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 11, color: 'var(--muted-2)', flexShrink: 0 }}>
                  <Icon name="paperclip" size={10} />{badges}
                </span>
              )}
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
              {assignee ? <><Avatar name={memberLabel(assignee)} url={assignee?.avatar_url} size="sm" style={{ width: 22, height: 22, fontSize: 9.5 }} /> <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--fg-2)' }}>{memberLabel(assignee).split(' ')[0]}</span></> : <span style={{ color: 'var(--muted-2)' }}>-</span>}
            </span>
            <PriorityTag priority={t.priority} />
            <DueChip t={t} />
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
              {proj ? <><ProjectDot color={proj.color} /><span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--fg-2)' }}>{proj.name}</span></> : <span style={{ color: 'var(--muted-2)' }}>-</span>}
            </span>
            <StatusPicker status={t.status} onPick={id => onPatch(t.id, { status: id })} />
          </div>
        )
      })}
    </div>
  )
}

// ── Calendar ─────────────────────────────────────────────────────────────────

const TaskCalendar = ({ tasks, onOpen }: { tasks: Task[]; onOpen: (t: Task) => void }) => {
  const [month, setMonth] = React.useState(() => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), 1) })
  const firstDow = month.getDay()
  const start = new Date(month); start.setDate(1 - firstDow)
  const weeks = Math.ceil((firstDow + new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()) / 7)
  const cells = Array.from({ length: weeks * 7 }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return d })
  const byDay: Record<string, Task[]> = {}
  for (const t of tasks) { if (t.due_date) (byDay[t.due_date.slice(0, 10)] ||= []).push(t) }
  const today = new Date()
  return (
    <div className="card" style={{ overflow: 'hidden' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '14px 18px', borderBottom: '1px solid var(--border)' }}>
        <span style={{ fontWeight: 600, fontSize: 15, letterSpacing: '-0.01em' }}>{MONTHS_FULL[month.getMonth()]} {month.getFullYear()}</span>
        <span style={{ flex: 1 }} />
        <button className="btn btn-sm" onClick={() => setMonth(new Date(today.getFullYear(), today.getMonth(), 1))}>Today</button>
        <div style={{ display: 'inline-flex', border: '1px solid var(--border)', borderRadius: 8, overflow: 'hidden' }}>
          <button className="btn btn-ghost btn-icon btn-sm" style={{ borderRadius: 0 }} onClick={() => setMonth(m => new Date(m.getFullYear(), m.getMonth() - 1, 1))} aria-label="Previous month"><Icon name="chevron_l" size={14} /></button>
          <span style={{ width: 1, background: 'var(--border)' }} />
          <button className="btn btn-ghost btn-icon btn-sm" style={{ borderRadius: 0 }} onClick={() => setMonth(m => new Date(m.getFullYear(), m.getMonth() + 1, 1))} aria-label="Next month"><Icon name="chevron_r" size={14} /></button>
        </div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7,1fr)', borderBottom: '1px solid var(--border)', background: 'var(--surface-2)' }}>
        {DOW.map(d => <div key={d} style={{ padding: '9px 12px', fontSize: 11, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{d}</div>)}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7,1fr)' }}>
        {cells.map((d, i) => {
          const other = d.getMonth() !== month.getMonth()
          const isToday = d.toDateString() === today.toDateString()
          const items = byDay[dayKey(d)] || []
          return (
            <div key={i} style={{ borderBottom: i < cells.length - 7 ? '1px solid var(--border)' : undefined, borderRight: (i + 1) % 7 !== 0 ? '1px solid var(--border)' : undefined, minHeight: 118, padding: 7, background: other ? 'var(--surface-2)' : 'var(--surface)' }}>
              <div style={{ display: 'flex', justifyContent: isToday ? 'flex-start' : 'flex-end' }}>
                <span className="mono" style={{ fontSize: 12, fontWeight: 600, width: 22, height: 22, borderRadius: 999, background: isToday ? 'var(--primary)' : 'transparent', color: isToday ? 'white' : other ? 'var(--muted-2)' : 'var(--fg-2)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>{d.getDate()}</span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 3, marginTop: 4 }}>
                {items.slice(0, 3).map(t => {
                  const c = statusOf(t.status)
                  return <button key={t.id} onClick={() => onOpen(t)} title={t.name} style={{ textAlign: 'left', padding: '3px 7px', borderRadius: 6, background: c.soft, borderLeft: `2px solid ${c.color}`, fontSize: 11, fontWeight: 500, color: 'var(--fg-2)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', border: 0, borderLeftWidth: 2, borderLeftStyle: 'solid', cursor: 'pointer' }}>{t.name}</button>
                })}
                {items.length > 3 && <span style={{ fontSize: 11, color: 'var(--muted)', padding: '1px 7px' }}>+{items.length - 3} more</span>}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

// ── Filter dropdown ──────────────────────────────────────────────────────────

const FilterMenu = ({ label, icon, value, options, onSelect, onClear, render }: {
  label: string; icon: string; value: string | null; options: { id: string; label: string }[]
  onSelect: (v: string) => void; onClear: () => void; render?: (o: { id: string; label: string }) => React.ReactNode
}) => {
  const active = value ? options.find(o => o.id === value)?.label ?? value : null
  return (
    <Dropdown width={220} trigger={({ toggle }) => (
      <button onClick={toggle} className="btn btn-sm" style={{ height: 32, gap: 6, background: value ? 'var(--primary-soft)' : 'var(--surface)', color: value ? 'var(--primary)' : 'var(--fg-2)', borderColor: value ? 'color-mix(in srgb, var(--primary) 35%, transparent)' : 'var(--border)' }}>
        <Icon name={icon} size={12} style={{ color: value ? 'var(--primary)' : 'var(--muted)' }} />
        {active ?? label}
        {value ? <span onClick={e => { e.stopPropagation(); onClear() }} style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 15, height: 15, borderRadius: 4 }}><Icon name="x" size={10} /></span> : <Icon name="chevron_d" size={10} style={{ color: 'var(--muted)' }} />}
      </button>
    )}>
      <MenuItem label={`All ${label.toLowerCase()}`} onClick={onClear} icon={!value ? 'check' : ''} />
      <DropdownMenuSeparator />
      {options.map(o => (
        <DropdownMenuItem key={o.id} onClick={() => onSelect(o.id)} className="gap-2.5 px-2.5 py-1.5 text-[13px]">
          {render ? render(o) : <span className="flex-1">{o.label}</span>}
          {!render && value === o.id && <Icon name="check" size={12} style={{ color: 'var(--primary)' }} stroke={3} />}
        </DropdownMenuItem>
      ))}
    </Dropdown>
  )
}

// ── Screen ───────────────────────────────────────────────────────────────────

export function TasksScreen() {
  const { push } = useToast()
  const { open: openModal } = useModal()
  const { activeWorkspace, projects, activeProject, setActiveProject } = useWorkspace()
  const wsId = activeWorkspace?.id

  const [tasks, setTasks] = React.useState<Task[]>([])
  const [members, setMembers] = React.useState<Member[]>([])
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)

  const [view, setView] = React.useState<'board' | 'table' | 'calendar'>('board')
  const [search, setSearch] = React.useState('')
  const [openId, setOpenId] = React.useState<string | null>(null)
  const [sort, setSort] = React.useState<{ key: SortKey; dir: 1 | -1 }>({ key: 'status', dir: 1 })

  const [statusFilter, setStatusFilter] = React.useState<string | null>(null)
  const [priorityFilter, setPriorityFilter] = React.useState<string | null>(null)
  const [assigneeFilter, setAssigneeFilter] = React.useState<string | null>(null)
  // Project is a workspace-wide scope (driven from here and the sidebar switcher),
  // not a throwaway filter - new tasks inherit it and every view respects it.

  const maps: Maps = React.useMemo(() => ({
    memberMap: Object.fromEntries(members.map(m => [m.user_id, m])),
    projectMap: Object.fromEntries(projects.map(p => [p.id, { name: p.name, color: p.color || 'var(--primary)' }])),
  }), [members, projects])

  const load = React.useCallback(async () => {
    if (!wsId) return
    setLoading(true); setError(null)
    try {
      const [t, m] = await Promise.all([listTasks(wsId), listMembers(wsId)])
      setTasks(t); setMembers(m)
    } catch (e) { setError(e instanceof Error ? e.message : 'Failed to load tasks') }
    finally { setLoading(false) }
  }, [wsId])
  React.useEffect(() => { load() }, [load])

  // Deep link: /w/{ws}/tasks?task=<id> opens the detail sheet.
  const deepLinked = React.useRef(false)
  React.useEffect(() => {
    if (deepLinked.current || tasks.length === 0) return
    const id = new URLSearchParams(window.location.search).get('task')
    if (id && tasks.some(t => t.id === id)) { setOpenId(id); deepLinked.current = true }
  }, [tasks])

  /** Live preview while a drag is in flight - patches only the ids the board
   *  reports, so a filtered-out task is never dropped from state. */
  const applyLocalOrder = (changes: { id: string; status: string; position: number }[]) => {
    const m = new Map(changes.map(c => [c.id, c]))
    setTasks(ts => ts.map(t => { const c = m.get(t.id); return c ? { ...t, status: c.status, position: c.position } : t }))
  }

  /** Drop `id` into `status` immediately before `beforeId` (null = end of column).
   *  Resolved against the FULL column so it stays correct while filters hide rows. */
  const moveTask = (id: string, status: string, beforeId: string | null) => {
    if (!tasks.some(t => t.id === id)) return
    const prev = tasks
    const column = tasks
      .filter(t => t.status === status && t.id !== id)
      .sort((a, b) => a.position - b.position || b.created_at.localeCompare(a.created_at))
    const found = beforeId ? column.findIndex(t => t.id === beforeId) : -1
    const at = found < 0 ? column.length : found
    const orderedIds = [...column.slice(0, at).map(t => t.id), id, ...column.slice(at).map(t => t.id)]
    const rank = new Map(orderedIds.map((tid, i) => [tid, i]))

    setTasks(ts => ts.map(t => rank.has(t.id) ? { ...t, status, position: rank.get(t.id)! } : t))
    moveTaskApi(id, status, orderedIds).catch(() => {
      setTasks(prev)
      push({ kind: 'danger', title: 'Could not move task' })
    })
  }
  const patchTask = async (id: string, data: Partial<Task>) => {
    const prev = tasks
    setTasks(ts => ts.map(t => t.id === id ? { ...t, ...data } as Task : t))
    try { const updated = await updateTask(id, data); setTasks(ts => ts.map(t => t.id === id ? updated : t)) }
    catch { setTasks(prev); push({ kind: 'danger', title: 'Could not update task' }) }
  }
  const addTask = async (status: string) => {
    if (!wsId) return
    try {
      // Inherit the active project so a new task lands in the scope you're viewing.
      const created = await createTask(wsId, { name: 'New task', status, priority: 'Medium', project_id: activeProject?.id ?? null })
      setTasks(ts => [created, ...ts]); setOpenId(created.id)
    } catch { push({ kind: 'danger', title: 'Could not create task' }) }
  }
  const removeTask = async (id: string) => {
    const prev = tasks
    setOpenId(null); setTasks(ts => ts.filter(t => t.id !== id))
    try { await deleteTask(id); push({ kind: 'success', title: 'Task deleted' }) }
    catch { setTasks(prev); push({ kind: 'danger', title: 'Could not delete task' }) }
  }

  const q = search.trim().toLowerCase()
  const filtered = tasks.filter(t => {
    // Project scope comes first - every view (board/table/calendar) sees only the
    // active project's work; "All projects" (null) shows everything.
    if (activeProject && t.project_id !== activeProject.id) return false
    if (statusFilter && t.status !== statusFilter) return false
    if (priorityFilter && t.priority !== priorityFilter) return false
    if (assigneeFilter && t.assignee_id !== assigneeFilter) return false
    if (q && !(t.name.toLowerCase().includes(q) || (t.description ?? '').toLowerCase().includes(q) || t.id.slice(0, 6).toLowerCase().includes(q))) return false
    return true
  })
  const sorted = React.useMemo(() => {
    const arr = [...filtered]
    const cmp: Record<SortKey, (a: Task, b: Task) => number> = {
      name: (a, b) => a.name.localeCompare(b.name),
      assignee: (a, b) => (maps.memberMap[a.assignee_id ?? '']?.name ?? '~').localeCompare(maps.memberMap[b.assignee_id ?? '']?.name ?? '~'),
      priority: (a, b) => prioRank(b.priority) - prioRank(a.priority),
      due: (a, b) => (a.due_date ?? '9999').localeCompare(b.due_date ?? '9999'),
      status: (a, b) => statusRank(a.status) - statusRank(b.status),
    }
    arr.sort((a, b) => cmp[sort.key](a, b) * sort.dir)
    return arr
  }, [filtered, sort, maps])

  const activeFilters = [statusFilter, priorityFilter, assigneeFilter].filter(Boolean).length
  const clearAll = () => { setStatusFilter(null); setPriorityFilter(null); setAssigneeFilter(null); setSearch('') }
  const open = openId ? tasks.find(t => t.id === openId) ?? null : null

  /** Swap in a task the server just returned (attachments, links, comments). */
  const replaceTask = (t: Task) => setTasks(ts => ts.map(x => x.id === t.id ? t : x))

  /** Export what's currently on screen - respects search + filters + sort. */
  const exportCsv = () => {
    const rows = [
      ['ID', 'Task', 'Status', 'Priority', 'Assignee', 'Project', 'Sprint', 'Points', 'Due', 'Subtasks done', 'Links'],
      ...sorted.map(t => [
        t.id.slice(0, 6).toUpperCase(), t.name, statusOf(t.status).label, t.priority,
        t.assignee_id ? memberLabel(maps.memberMap[t.assignee_id]) : '',
        t.project_id ? maps.projectMap[t.project_id]?.name ?? '' : '',
        t.sprint ?? '', t.story_points ?? '', t.due_date ?? '',
        `${(t.subtasks ?? []).filter(s => s.done).length}/${(t.subtasks ?? []).length}`,
        (t.links ?? []).map(l => l.url).join(' '),
      ]),
    ]
    const csv = rows.map(r => r.map(c => {
      const v = String(c ?? '')
      return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v
    }).join(',')).join('\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url; a.download = `tasks-${new Date().toISOString().slice(0, 10)}.csv`; a.click()
    URL.revokeObjectURL(url)
    push({ kind: 'success', title: `Exported ${sorted.length} tasks` })
  }

  const VIEWS = [{ id: 'board', label: 'Board', icon: 'columns' }, { id: 'table', label: 'Table', icon: 'list' }, { id: 'calendar', label: 'Calendar', icon: 'calendar' }] as const

  return (
    <div className="content" style={{ padding: 0, display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 }}>
      {/* Header */}
      <div style={{ padding: '20px 24px 0', flexShrink: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
          <div>
            <h1 style={{ fontSize: 22, fontWeight: 650, letterSpacing: '-0.02em', margin: 0 }}>Tasks</h1>
            <div style={{ fontSize: 12.5, color: 'var(--muted)', marginTop: 2, display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
              <span>{activeWorkspace?.name ?? 'Workspace'}</span>
              <span style={{ color: 'var(--muted-2)' }}>·</span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontWeight: 500, color: 'var(--fg-2)' }}>
                <span style={{ width: 7, height: 7, borderRadius: '50%', background: activeProject?.color ?? '#94a3b8', flexShrink: 0 }} />
                {activeProject?.name ?? 'All projects'}
              </span>
              <span style={{ color: 'var(--muted-2)' }}>·</span>
              <span>{filtered.length}{filtered.length !== tasks.length ? ` of ${tasks.length}` : ''} task{tasks.length === 1 ? '' : 's'}</span>
            </div>
          </div>
          <span style={{ flex: 1 }} />
          {/* View switcher */}
          <div style={{ display: 'inline-flex', padding: 3, background: 'var(--surface-2)', border: '1px solid var(--border)', borderRadius: 10, gap: 2 }}>
            {VIEWS.map(v => {
              const on = view === v.id
              return (
                <button key={v.id} onClick={() => setView(v.id)} aria-pressed={on}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 6, height: 30, padding: '0 12px', borderRadius: 7, border: 0, cursor: 'pointer', fontSize: 12.5, fontWeight: on ? 600 : 500, background: on ? 'var(--surface)' : 'transparent', color: on ? 'var(--fg)' : 'var(--muted)', boxShadow: on ? 'var(--shadow-sm)' : 'none' }}>
                  <Icon name={v.icon} size={13} style={{ color: on ? 'var(--primary)' : 'var(--muted)' }} /> {v.label}
                </button>
              )
            })}
          </div>
          <Dropdown width={230} trigger={({ toggle }) => (
            <button onClick={toggle} className="btn btn-sm" style={{ height: 34 }} aria-label="Import and export"><Icon name="more" size={14} /></button>
          )}>
            <MenuItem icon="download" label="Import from Jira / Linear" onClick={() => openModal(<ImportIssuesModal onImported={load} />)} />
            <DropdownMenuSeparator />
            <MenuItem icon="table" label={`Export ${sorted.length} tasks as CSV`} onClick={exportCsv} />
          </Dropdown>
          <button className="btn btn-primary btn-sm" style={{ height: 34 }} disabled={!wsId} onClick={() => addTask('todo')}><Icon name="plus" size={13} /> New task</button>
        </div>

        {/* Search + filters */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, paddingBottom: 14, flexWrap: 'wrap' }}>
          <div className="input" style={{ height: 32, padding: '0 10px', width: 260 }}>
            <Icon name="search" size={13} style={{ color: 'var(--muted-2)', marginRight: 7 }} />
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search tasks…" style={{ fontSize: 12.5 }} />
            {search && <button className="btn btn-ghost btn-icon btn-sm" style={{ height: 20, width: 20 }} aria-label="Clear search" onClick={() => setSearch('')}><Icon name="x" size={11} /></button>}
          </div>
          <span style={{ width: 1, height: 22, background: 'var(--border)' }} />
          <FilterMenu label="Status" icon="check" value={statusFilter} onSelect={setStatusFilter} onClear={() => setStatusFilter(null)}
            options={STATUSES.map(s => ({ id: s.id, label: s.label }))}
            render={o => (<><StatusDot s={statusOf(o.id)} /><span className="flex-1">{o.label}</span>{statusFilter === o.id && <Icon name="check" size={12} style={{ color: 'var(--primary)' }} stroke={3} />}</>)} />
          <FilterMenu label="Priority" icon="alert" value={priorityFilter} onSelect={setPriorityFilter} onClear={() => setPriorityFilter(null)}
            options={PRIORITIES.map(p => ({ id: p, label: p }))}
            render={o => (<><PriorityTag priority={o.id} /><span className="flex-1" />{priorityFilter === o.id && <Icon name="check" size={12} style={{ color: 'var(--primary)' }} stroke={3} />}</>)} />
          <FilterMenu label="Assignee" icon="user" value={assigneeFilter} onSelect={setAssigneeFilter} onClear={() => setAssigneeFilter(null)} options={members.map(m => ({ id: m.user_id, label: memberLabel(m) }))} />
          <FilterMenu label="Project" icon="folder" value={activeProject?.id ?? null}
            onSelect={id => { const p = projects.find(x => x.id === id); if (p) setActiveProject(p) }}
            onClear={() => setActiveProject(null)}
            options={projects.map(p => ({ id: p.id, label: p.name }))} />
          {(activeFilters > 0 || search) && (
            <button className="btn btn-ghost btn-sm" style={{ height: 32, color: 'var(--danger)', gap: 5 }} onClick={clearAll}><Icon name="x" size={11} /> Clear</button>
          )}
        </div>
        <div style={{ height: 1, background: 'var(--border)', margin: '0 -24px' }} />
      </div>

      {/* Body */}
      <div style={{ flex: 1, minHeight: 0, overflow: view === 'board' ? 'hidden' : 'auto', padding: view === 'board' ? '16px 24px' : '18px 24px 28px' }}>
        {loading && (
          <div style={{ display: 'flex', gap: 14 }}>
            {STATUSES.map((s, ci) => (
              <div key={s.id} style={{ flex: '1 1 0', minWidth: 210, background: 'var(--surface-2)', border: '1px solid var(--border)', borderRadius: 14, padding: 12, display: 'flex', flexDirection: 'column', gap: 9 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 2 }}><StatusDot s={s} /><span style={{ fontWeight: 600, fontSize: 13 }}>{s.label}</span></div>
                {Array.from({ length: 2 - (ci % 2) }).map((_, i) => (
                  <div key={i} style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 11, padding: 12 }}>
                    <div className="skeleton" style={{ width: `${85 - i * 15}%`, height: 13, marginBottom: 10 }} />
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      <div className="skeleton" style={{ width: 44, height: 12 }} /><span style={{ flex: 1 }} /><div className="skeleton" style={{ width: 22, height: 22, borderRadius: 999 }} />
                    </div>
                  </div>
                ))}
              </div>
            ))}
          </div>
        )}
        {!loading && error && (
          <div style={{ textAlign: 'center', padding: '48px 24px', color: 'var(--danger)' }}>
            <Icon name="alert" size={24} style={{ marginBottom: 8 }} />
            <div style={{ fontSize: 13, marginBottom: 12 }}>{error}</div>
            <button className="btn btn-sm" onClick={load}>Retry</button>
          </div>
        )}
        {!loading && !error && tasks.length === 0 && (
          <div style={{ textAlign: 'center', padding: '64px 24px', color: 'var(--muted)' }}>
            <div style={{ width: 46, height: 46, borderRadius: 13, background: 'var(--surface-2)', border: '1px solid var(--border)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', marginBottom: 14 }}><Icon name="checks" size={22} style={{ color: 'var(--muted-2)' }} /></div>
            <div style={{ fontSize: 15, fontWeight: 600, color: 'var(--fg)', marginBottom: 6 }}>No tasks yet</div>
            <div style={{ fontSize: 13, marginBottom: 18 }}>Create your first task to start tracking work.</div>
            <button className="btn btn-primary btn-sm" disabled={!wsId} onClick={() => addTask('todo')}><Icon name="plus" size={12} /> New task</button>
          </div>
        )}
        {!loading && !error && tasks.length > 0 && filtered.length === 0 && (activeFilters > 0 || search ? (
          <div style={{ textAlign: 'center', padding: '64px 24px', color: 'var(--muted)' }}>
            <Icon name="filter" size={26} style={{ marginBottom: 12, opacity: 0.4 }} />
            <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--fg)', marginBottom: 6 }}>Nothing matches</div>
            <div style={{ fontSize: 13, marginBottom: 16 }}>No tasks match your search and filters.</div>
            <button className="btn btn-sm" onClick={clearAll}>Clear all</button>
          </div>
        ) : (
          <div style={{ textAlign: 'center', padding: '64px 24px', color: 'var(--muted)' }}>
            <div style={{ width: 46, height: 46, borderRadius: 13, background: 'var(--surface-2)', border: '1px solid var(--border)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', marginBottom: 14 }}>
              <span style={{ width: 14, height: 14, borderRadius: '50%', background: activeProject?.color ?? '#94a3b8' }} />
            </div>
            <div style={{ fontSize: 15, fontWeight: 600, color: 'var(--fg)', marginBottom: 6 }}>No tasks in {activeProject?.name ?? 'this project'}</div>
            <div style={{ fontSize: 13, marginBottom: 18 }}>Create the first task for this project, or switch to another project.</div>
            <button className="btn btn-primary btn-sm" disabled={!wsId} onClick={() => addTask('todo')}><Icon name="plus" size={12} /> New task</button>
          </div>
        ))}
        {!loading && !error && filtered.length > 0 && view === 'board' && <TaskBoard tasks={filtered} maps={maps} onOpen={t => setOpenId(t.id)} onAdd={addTask} onMove={moveTask} onReorderLocal={applyLocalOrder} />}
        {!loading && !error && filtered.length > 0 && view === 'table' && <TaskTable tasks={sorted} maps={maps} onOpen={t => setOpenId(t.id)} onPatch={patchTask} sort={sort} setSort={setSort} />}
        {!loading && !error && filtered.length > 0 && view === 'calendar' && <TaskCalendar tasks={filtered} onOpen={t => setOpenId(t.id)} />}
      </div>

      {open && wsId && (
        <TaskDetailSheet task={open} wsId={wsId} maps={maps} members={members}
          projects={projects.map(p => ({ id: p.id, name: p.name, color: p.color || 'var(--primary)' }))}
          onClose={() => setOpenId(null)} onPatch={patchTask} onReplace={replaceTask} onDelete={removeTask} />
      )}
    </div>
  )
}
