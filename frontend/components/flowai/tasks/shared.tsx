'use client'

// Shared task vocabulary - the status/priority model plus the small visual
// primitives the board, table, calendar and detail sheet all render. Kept in one
// place so a status colour or priority rank can never drift between views.
//
// Every colour here is a LITERAL hex, never var(): dropdown menus portal out of
// .flowai-scope, where the CSS custom properties do not resolve.

import React from 'react'
import { Icon } from '@/components/flowai/primitives'
import { Dropdown } from '@/components/flowai/overlays'
import { DropdownMenuItem } from '@/components/ui/dropdown-menu'
import type { Member } from '@/lib/api/members'
import type { Task } from '@/lib/api/tasks'

export interface Status { id: string; label: string; color: string; soft: string; filled?: boolean }

export const STATUSES: Status[] = [
  { id: 'backlog',     label: 'Backlog',     color: '#8b5cf6', soft: 'var(--violet-soft)' },
  { id: 'todo',        label: 'To do',       color: '#64748b', soft: '#f4f6f8' },
  { id: 'in_progress', label: 'In progress', color: '#2563eb', soft: 'var(--info-soft)' },
  { id: 'in_review',   label: 'In review',   color: '#d97706', soft: '#fffaeb' },
  { id: 'completed',   label: 'Done',        color: '#16a34a', soft: '#f0fdf4', filled: true },
]
export const statusOf = (id: string) => STATUSES.find(s => s.id === id) ?? STATUSES[1]
export const statusRank = (id: string) => { const i = STATUSES.findIndex(s => s.id === id); return i < 0 ? 99 : i }

export const PRIORITIES = ['Low', 'Medium', 'High', 'Urgent']
export const PRIO: Record<string, { color: string; bars: number }> = {
  Low:    { color: '#64748b', bars: 1 },
  Medium: { color: '#d97706', bars: 2 },
  High:   { color: '#ea580c', bars: 3 },
  Urgent: { color: '#dc2626', bars: 3 },
}
const PRIO_RANK: Record<string, number> = { Low: 0, Medium: 1, High: 2, Urgent: 3 }
export const prioRank = (p: string) => PRIO_RANK[p] ?? 1

export const BRAND_GREEN = 'var(--primary)'

export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export const MONTHS_FULL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
export const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

export const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

export function fmtDate(d: string | null): string {
  if (!d) return ''
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d)
  return m ? `${MONTHS[Number(m[2]) - 1]} ${Number(m[3])}` : d
}
export function isOverdue(t: Task): boolean {
  if (!t.due_date || t.status === 'completed') return false
  return t.due_date.slice(0, 10) < dayKey(new Date())
}
export function relTime(iso: string): string {
  const m = Math.floor((Date.now() - new Date(iso).getTime()) / 60000)
  if (m < 1) return 'just now'
  if (m < 60) return `${m}m ago`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}h ago`
  return `${Math.floor(h / 24)}d ago`
}
export function fmtBytes(n: number | null): string {
  if (!n) return ''
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`
  return `${(n / (1024 * 1024)).toFixed(1)} MB`
}

export interface Maps {
  memberMap: Record<string, Member>
  projectMap: Record<string, { name: string; color: string }>
}

// ── Visual primitives ────────────────────────────────────────────────────────

export const StatusDot = ({ s, size = 9 }: { s: Status; size?: number }) => (
  <span style={{ width: size, height: size, borderRadius: 999, flexShrink: 0, border: `2px solid ${s.color}`, background: s.filled ? s.color : 'transparent', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
    {s.filled && <Icon name="check" size={Math.round(size * 0.62)} style={{ color: 'white' }} stroke={3} />}
  </span>
)

export const StatusTag = ({ s, chevron, big }: { s: Status; chevron?: boolean; big?: boolean }) => (
  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: big ? '5px 11px' : '3px 9px', borderRadius: big ? 8 : 7, background: s.soft, color: s.color, fontSize: big ? 12.5 : 12, fontWeight: 600, whiteSpace: 'nowrap' }}>
    <StatusDot s={s} size={8} /> {s.label}
    {chevron && <Icon name="chevron_d" size={10} style={{ opacity: 0.7, marginLeft: -1 }} />}
  </span>
)

export const StatusPicker = ({ status, onPick, big }: { status: string; onPick: (id: string) => void; big?: boolean }) => {
  const s = statusOf(status)
  return (
    <Dropdown width={210} trigger={({ toggle }) => (
      <button onClick={e => { e.stopPropagation(); toggle() }} aria-label={`Status: ${s.label}`}
        style={{ border: 0, background: 'transparent', padding: 0, cursor: 'pointer', borderRadius: 8 }}>
        <StatusTag s={s} chevron big={big} />
      </button>
    )}>
      {STATUSES.map(x => (
        <DropdownMenuItem key={x.id} onClick={() => onPick(x.id)} className="gap-2.5 px-2.5 py-1.5 text-[13px]">
          <StatusDot s={x} /> <span className="flex-1">{x.label}</span>
          {status === x.id && <Icon name="check" size={12} style={{ color: BRAND_GREEN }} stroke={3} />}
        </DropdownMenuItem>
      ))}
    </Dropdown>
  )
}

export const PriorityTag = ({ priority, compact }: { priority: string; compact?: boolean }) => {
  const p = PRIO[priority] ?? PRIO.Medium
  return (
    <span title={`${priority} priority`} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
      <span style={{ display: 'inline-flex', alignItems: 'flex-end', gap: 1.5, height: 12, color: p.color }}>
        {[0, 1, 2].map(i => (
          <span key={i} style={{ width: 3, borderRadius: 1, height: 4 + i * 4, background: i < p.bars ? p.color : 'color-mix(in srgb, currentColor 18%, transparent)' }} />
        ))}
      </span>
      {!compact && <span style={{ fontSize: 12.5, fontWeight: 500, color: 'var(--fg-2)' }}>{priority}</span>}
    </span>
  )
}

export const DueChip = ({ t, mono = true }: { t: Task; mono?: boolean }) => {
  if (!t.due_date) return <span style={{ color: 'var(--muted-2)', fontSize: 12 }}>-</span>
  const over = isOverdue(t)
  return (
    <span className={mono ? 'mono' : undefined} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12, fontWeight: 500, color: over ? 'var(--danger)' : 'var(--muted)' }}>
      {over && <Icon name="alert" size={11} />}{fmtDate(t.due_date)}
    </span>
  )
}

export const ProjectDot = ({ color }: { color: string }) => (
  <span style={{ width: 10, height: 10, borderRadius: 3, background: color, flexShrink: 0 }} />
)

/** Uniform trigger for every field dropdown in the detail sheet - this is what
 *  makes the fields read as a real form instead of loose text buttons. */
export const FieldButton = React.forwardRef<HTMLButtonElement, {
  onClick?: (e: React.MouseEvent) => void; children: React.ReactNode; placeholder?: boolean; ariaLabel?: string
}>(function FieldButton({ onClick, children, placeholder, ariaLabel }, ref) {
  return (
    <button ref={ref} type="button" onClick={onClick} aria-label={ariaLabel} className="field-btn"
      style={{
        display: 'inline-flex', alignItems: 'center', gap: 7, minHeight: 32, width: '100%', padding: '0 10px',
        borderRadius: 8, border: '1px solid var(--border)', background: 'var(--surface)', cursor: 'pointer',
        fontSize: 13, color: placeholder ? 'var(--muted)' : 'var(--fg)', textAlign: 'left',
      }}>
      {children}
      <span style={{ flex: 1 }} />
      <Icon name="chevron_d" size={11} style={{ color: 'var(--muted-2)', flexShrink: 0 }} />
    </button>
  )
})
