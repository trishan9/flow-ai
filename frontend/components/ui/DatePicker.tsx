'use client'

// Date-only picker built on the shadcn Popover (base-ui under the hood), so it
// gets collision flipping, focus management, outside-dismiss and Escape for
// free. Value/onChange use a plain "YYYY-MM-DD" string - the shape the tasks API
// wants - so callers never deal with timezones.
//
// The popup portals OUT of .flowai-scope, so the content is re-wrapped in the
// scope class (with a transparent background) or FlowAI's CSS custom properties
// would not resolve inside it.

import React from 'react'
import { Icon } from '@/components/flowai/primitives'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const DOW = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']

const pad = (n: number) => String(n).padStart(2, '0')
const toKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const parse = (v: string | null) => {
  if (!v) return null
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v)
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null
}

export function DatePicker({ value, onChange, placeholder = 'No due date', clearable = true, ariaLabel }: {
  value: string | null
  onChange: (v: string | null) => void
  placeholder?: string
  clearable?: boolean
  ariaLabel?: string
}) {
  const [open, setOpen] = React.useState(false)
  const selected = parse(value)
  const [view, setView] = React.useState(() => selected ?? new Date())

  React.useEffect(() => { if (open) setView(selected ?? new Date()) }, [open]) // eslint-disable-line react-hooks/exhaustive-deps

  const pick = (d: Date) => { onChange(toKey(d)); setOpen(false) }
  const preset = (offsetDays: number) => {
    const d = new Date(); d.setDate(d.getDate() + offsetDays)
    onChange(toKey(d)); setOpen(false)
  }

  const y = view.getFullYear(), mo = view.getMonth()
  const startPad = new Date(y, mo, 1).getDay()
  const days = new Date(y, mo + 1, 0).getDate()
  const today = new Date()
  const todayKey = toKey(today)
  const cells: (Date | null)[] = [...Array(startPad).fill(null), ...Array.from({ length: days }, (_, i) => new Date(y, mo, i + 1))]

  const overdue = selected != null && value != null && value < todayKey
  const label = selected
    ? selected.toLocaleDateString([], { month: 'short', day: 'numeric', year: selected.getFullYear() === today.getFullYear() ? undefined : 'numeric' })
    : placeholder

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <button type="button" aria-label={ariaLabel ?? 'Pick a date'}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 7, height: 32, padding: '0 10px',
              borderRadius: 8, border: '1px solid var(--border)', background: 'var(--surface)', cursor: 'pointer',
              fontSize: 13, color: selected ? (overdue ? 'var(--danger)' : 'var(--fg)') : 'var(--muted)', fontWeight: selected ? 500 : 400,
            }}>
            <Icon name="calendar" size={13} style={{ color: overdue ? 'var(--danger)' : 'var(--muted-2)' }} />
            {label}
            {clearable && selected && (
              <span role="button" aria-label="Clear date"
                onClick={e => { e.stopPropagation(); onChange(null) }}
                style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 16, height: 16, borderRadius: 4, color: 'var(--muted)' }}>
                <Icon name="x" size={10} />
              </span>
            )}
          </button>
        }
      />

      <PopoverContent align="start" className="flowai-scope" style={{ background: 'transparent', width: 268 }}>
        <div style={{ background: 'var(--surface)', borderRadius: 8, padding: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 10 }}>
            <button type="button" className="btn btn-ghost btn-icon btn-sm" aria-label="Previous month"
              onClick={() => setView(new Date(y, mo - 1, 1))}><Icon name="chevron_l" size={14} /></button>
            <span style={{ flex: 1, textAlign: 'center', fontSize: 13, fontWeight: 600 }}>{MONTHS[mo]} {y}</span>
            <button type="button" className="btn btn-ghost btn-icon btn-sm" aria-label="Next month"
              onClick={() => setView(new Date(y, mo + 1, 1))}><Icon name="chevron_r" size={14} /></button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7,1fr)', gap: 2, marginBottom: 4 }}>
            {DOW.map(d => <div key={d} style={{ textAlign: 'center', fontSize: 10.5, fontWeight: 700, color: 'var(--muted-2)', padding: '2px 0' }}>{d}</div>)}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7,1fr)', gap: 2 }}>
            {cells.map((d, i) => {
              if (!d) return <span key={i} />
              const k = toKey(d)
              const isSel = value === k
              const isToday = k === todayKey
              return (
                <button key={i} type="button" onClick={() => pick(d)}
                  style={{
                    height: 30, borderRadius: 7, border: isToday && !isSel ? '1px solid var(--primary)' : '1px solid transparent',
                    background: isSel ? 'var(--primary)' : 'transparent', color: isSel ? 'white' : 'var(--fg-2)',
                    fontSize: 12.5, fontWeight: isSel || isToday ? 600 : 400, cursor: 'pointer',
                  }}
                  onMouseEnter={e => { if (!isSel) (e.currentTarget as HTMLButtonElement).style.background = 'var(--surface-2)' }}
                  onMouseLeave={e => { if (!isSel) (e.currentTarget as HTMLButtonElement).style.background = 'transparent' }}>
                  {d.getDate()}
                </button>
              )
            })}
          </div>

          <div style={{ display: 'flex', gap: 6, marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--border)' }}>
            <button type="button" className="btn btn-sm" style={{ flex: 1, height: 27 }} onClick={() => preset(0)}>Today</button>
            <button type="button" className="btn btn-sm" style={{ flex: 1, height: 27 }} onClick={() => preset(1)}>Tomorrow</button>
            <button type="button" className="btn btn-sm" style={{ flex: 1, height: 27 }} onClick={() => preset(7)}>Next week</button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  )
}
