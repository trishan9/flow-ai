'use client'

// Kanban board built on dnd-kit - the maintained standard for React 19 DnD
// (react-beautiful-dnd is archived and React-18-only).
//
// dnd-kit gives us the part native HTML5 drag can't: neighbouring cards animate
// out of the way with a real transform transition, the lifted card follows the
// cursor in a DragOverlay, and a cancelled drag springs back.
//
// Ordering contract: `onMove(id, status, index)` re-indexes the whole target
// column server-side, so what you see after the drop is what's stored.

import React from 'react'
import {
  DndContext, DragOverlay, KeyboardSensor, PointerSensor, closestCorners,
  useDroppable, useSensor, useSensors,
  type DragEndEvent, type DragOverEvent, type DragStartEvent,
} from '@dnd-kit/core'
import {
  SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { Icon, Avatar } from '@/components/flowai/primitives'
import { memberLabel } from '@/lib/api/members'
import type { Task } from '@/lib/api/tasks'
import { DueChip, Maps, PriorityTag, ProjectDot, STATUSES, StatusDot } from './shared'

// ── Card ─────────────────────────────────────────────────────────────────────

const CardBody = ({ t, maps }: { t: Task; maps: Maps }) => {
  const proj = t.project_id ? maps.projectMap[t.project_id] : undefined
  const assignee = t.assignee_id ? maps.memberMap[t.assignee_id] : undefined
  const subs = t.subtasks ?? []
  const done = subs.filter(s => s.done).length
  const comments = t.comments?.length ?? 0
  const files = t.attachments?.length ?? 0
  const prs = t.links?.length ?? 0
  return (
    <>
      <div style={{ fontSize: 13, fontWeight: 550, lineHeight: 1.4, color: 'var(--fg)', display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{t.name}</div>
      {(proj || t.sprint) && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 9 }}>
          {proj && <ProjectDot color={proj.color} />}
          <span style={{ fontSize: 11.5, color: 'var(--muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{[proj?.name, t.sprint].filter(Boolean).join(' · ')}</span>
        </div>
      )}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 11 }}>
        <PriorityTag priority={t.priority} compact />
        <DueChip t={t} />
        {subs.length > 0 && (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11.5, color: done === subs.length ? 'var(--success)' : 'var(--muted)', fontWeight: 500 }}>
            <Icon name="checks" size={12} /> {done}/{subs.length}
          </span>
        )}
        {prs > 0 && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 11.5, color: 'var(--muted)' }}><Icon name="pr" size={11} /> {prs}</span>}
        {files > 0 && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 11.5, color: 'var(--muted)' }}><Icon name="paperclip" size={11} /> {files}</span>}
        {comments > 0 && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 11.5, color: 'var(--muted)' }}><Icon name="msg" size={11} /> {comments}</span>}
        <span style={{ flex: 1 }} />
        {assignee
          ? <Avatar name={memberLabel(assignee)} url={assignee?.avatar_url} size="sm" style={{ width: 22, height: 22, fontSize: 9.5 }} />
          : <span style={{ width: 22, height: 22, borderRadius: 999, border: '1.5px dashed var(--border-strong)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', color: 'var(--muted-2)' }}><Icon name="user" size={11} /></span>}
      </div>
    </>
  )
}

const SortableCard = ({ t, maps, onOpen }: { t: Task; maps: Maps; onOpen: (t: Task) => void }) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: t.id })
  return (
    <div
      ref={setNodeRef}
      data-task-id={t.id}
      className="task-card"
      // `transition` is what animates the neighbours sliding out of the way.
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 11,
        padding: '11px 12px', cursor: 'grab', touchAction: 'none',
        // Leave a ghost gap where the card came from while it's in the overlay.
        opacity: isDragging ? 0.35 : 1,
      }}
      onClick={() => { if (!isDragging) onOpen(t) }}
      {...attributes}
      {...listeners}
    >
      <CardBody t={t} maps={maps} />
    </div>
  )
}

// ── Column ───────────────────────────────────────────────────────────────────

const Column = ({ col, tasks, maps, onOpen, onAdd, isOver }: {
  col: typeof STATUSES[number]; tasks: Task[]; maps: Maps
  onOpen: (t: Task) => void; onAdd: (status: string) => void; isOver: boolean
}) => {
  const { setNodeRef } = useDroppable({ id: col.id })
  return (
    <div
      style={{
        flex: '1 1 0', minWidth: 210, display: 'flex', flexDirection: 'column', minHeight: 0,
        background: isOver ? col.soft : 'var(--surface-2)',
        border: `1px solid ${isOver ? col.color : 'var(--border)'}`,
        borderRadius: 14, transition: 'background 140ms, border-color 140ms',
      }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '12px 12px 10px', flexShrink: 0 }}>
        <StatusDot s={col} />
        <span style={{ fontWeight: 600, fontSize: 13, color: 'var(--fg)' }}>{col.label}</span>
        <span style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--muted)', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 999, minWidth: 20, height: 19, padding: '0 6px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>{tasks.length}</span>
        <span style={{ flex: 1 }} />
        <button className="btn btn-ghost btn-icon btn-sm" style={{ width: 24, height: 24 }} onClick={() => onAdd(col.id)} aria-label={`Add task to ${col.label}`}><Icon name="plus" size={13} /></button>
      </div>
      <div ref={setNodeRef} data-droplist style={{ flex: 1, overflowY: 'auto', overflowX: 'hidden', padding: '0 10px 10px', display: 'flex', flexDirection: 'column', gap: 9 }}>
        <SortableContext items={tasks.map(t => t.id)} strategy={verticalListSortingStrategy}>
          {tasks.map(t => <SortableCard key={t.id} t={t} maps={maps} onOpen={onOpen} />)}
        </SortableContext>
        {tasks.length === 0 && (
          <button onClick={() => onAdd(col.id)} style={{ marginTop: 2, padding: '14px 8px', textAlign: 'center', color: 'var(--muted-2)', fontSize: 12, border: '1px dashed var(--border-strong)', borderRadius: 10, background: 'transparent', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
            <Icon name="plus" size={12} /> {isOver ? 'Drop here' : 'Add task'}
          </button>
        )}
      </div>
    </div>
  )
}

// ── Board ────────────────────────────────────────────────────────────────────

const byPosition = (a: Task, b: Task) => a.position - b.position || b.created_at.localeCompare(a.created_at)

export function TaskBoard({ tasks, maps, onOpen, onAdd, onMove, onReorderLocal }: {
  tasks: Task[]
  maps: Maps
  onOpen: (t: Task) => void
  onAdd: (status: string) => void
  /** Persist: put `id` in `status` directly BEFORE `beforeId` (null = last).
   *  An id, not an index, so it still resolves correctly when the board is
   *  filtered and only part of the column is on screen. */
  onMove: (id: string, status: string, beforeId: string | null) => void
  /** Live preview while dragging across columns - patches only these ids. */
  onReorderLocal: (changes: { id: string; status: string; position: number }[]) => void
}) {
  const [activeId, setActiveId] = React.useState<string | null>(null)
  const [overCol, setOverCol] = React.useState<string | null>(null)
  // Snapshot of where every card started, so a cancelled drag springs back.
  const startRef = React.useRef<{ id: string; status: string; position: number }[] | null>(null)

  const sensors = useSensors(
    // A small distance threshold keeps plain clicks (open the task) working.
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const columns = React.useMemo(() => {
    const map: Record<string, Task[]> = {}
    for (const s of STATUSES) map[s.id] = []
    for (const t of tasks) (map[t.status] ??= []).push(t)
    for (const k of Object.keys(map)) map[k].sort(byPosition)
    return map
  }, [tasks])

  const active = activeId ? tasks.find(t => t.id === activeId) ?? null : null

  /** Which column an id belongs to - `over` may be a card OR an empty column. */
  const columnOf = (id: string): string | null => {
    if (STATUSES.some(s => s.id === id)) return id
    return tasks.find(t => t.id === id)?.status ?? null
  }

  const onDragStart = (e: DragStartEvent) => {
    startRef.current = tasks.map(t => ({ id: t.id, status: t.status, position: t.position }))
    setActiveId(String(e.active.id))
  }

  // Moving across columns mid-drag: reflect it locally so the card visibly
  // joins the new column and its neighbours animate apart.
  const onDragOver = (e: DragOverEvent) => {
    const { active, over } = e
    if (!over) return
    const from = columnOf(String(active.id))
    const to = columnOf(String(over.id))
    setOverCol(to)
    if (!from || !to || from === to) return

    const moving = tasks.find(t => t.id === active.id)
    if (!moving) return
    const target = columns[to] ?? []
    const overIdx = target.findIndex(t => t.id === over.id)
    const at = overIdx < 0 ? target.length : overIdx
    const rest = target.filter(t => t.id !== active.id)
    const ordered = [...rest.slice(0, at), { ...moving, status: to }, ...rest.slice(at)]
    onReorderLocal(ordered.map((t, i) => ({ id: t.id, status: to, position: i })))
  }

  const onDragEnd = (e: DragEndEvent) => {
    const { active, over } = e
    setActiveId(null); setOverCol(null)
    if (!over) { if (startRef.current) onReorderLocal(startRef.current); return }

    const to = columnOf(String(over.id))
    if (!to) return
    const column = columns[to] ?? []
    const oldIdx = column.findIndex(t => t.id === active.id)
    const overIdx = column.findIndex(t => t.id === over.id)
    const newIdx = overIdx < 0 ? (oldIdx < 0 ? column.length : oldIdx) : overIdx

    const orderedIds = oldIdx < 0
      ? [...column.slice(0, newIdx).map(t => t.id), String(active.id), ...column.slice(newIdx).map(t => t.id)]
      : arrayMove(column, oldIdx, newIdx).map(t => t.id)

    // The visible card that ends up after ours anchors the drop.
    const at = orderedIds.indexOf(String(active.id))
    onMove(String(active.id), to, orderedIds[at + 1] ?? null)
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragEnd={onDragEnd}
      onDragCancel={() => { setActiveId(null); setOverCol(null); if (startRef.current) onReorderLocal(startRef.current) }}
    >
      <div className="task-board" style={{ display: 'flex', gap: 14, height: '100%', minHeight: 0, overflowX: 'auto', overflowY: 'hidden', padding: '2px 2px 8px' }}>
        {STATUSES.map(col => (
          <Column key={col.id} col={col} tasks={columns[col.id] ?? []} maps={maps}
            onOpen={onOpen} onAdd={onAdd} isOver={overCol === col.id} />
        ))}
      </div>

      {/* The lifted card - follows the cursor, tilted so it reads as "picked up". */}
      <DragOverlay dropAnimation={{ duration: 200, easing: 'cubic-bezier(0.18, 0.67, 0.6, 1.22)' }}>
        {active ? (
          <div className="task-card" style={{ background: 'var(--surface)', border: '1px solid var(--border-strong)', borderRadius: 11, padding: '11px 12px', boxShadow: 'var(--shadow-lg)', transform: 'rotate(2deg)', cursor: 'grabbing' }}>
            <CardBody t={active} maps={maps} />
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  )
}
