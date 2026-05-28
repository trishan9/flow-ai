'use client'

// A compact calendar + time picker (shadcn date-picker pattern) styled with the
// FlowAI design tokens. Value/onChange use a `datetime-local`-style string
// ("YYYY-MM-DDTHH:mm") so callers can `new Date(value)` directly.

import React from 'react'
import { createPortal } from 'react-dom'
import { Icon } from '@/components/flowai/primitives'
import { Select } from '@/components/ui/Select'

const PANEL_W = 300
const PANEL_H = 396  // approx; used only to decide flip direction

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const DOW = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']

const pad = (n: number) => String(n).padStart(2, '0')
const toLocal = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()

// 30-minute time options for the day.
const TIME_OPTS = Array.from({ length: 48 }, (_, i) => {
  const h = Math.floor(i / 2), m = i % 2 ? 30 : 0
  const ampm = h < 12 ? 'AM' : 'PM'
  const h12 = h % 12 === 0 ? 12 : h % 12
  return { value: `${pad(h)}:${pad(m)}`, label: `${h12}:${pad(m)} ${ampm}` }
})

export function DateTimePicker({ value, onChange, placeholder = 'Pick a date & time' }: {
  value: string
  onChange: (v: string) => void
  placeholder?: string
}) {
  const [open, setOpen] = React.useState(false)
  const ref = React.useRef<HTMLDivElement>(null)
  const panelRef = React.useRef<HTMLDivElement>(null)
  const selected = value ? new Date(value) : null
  const [view, setView] = React.useState(() => selected ?? new Date())
  // Fixed viewport coords - the panel portals to <body> so it is never clipped
  // by an ancestor's overflow (e.g. `.modal { overflow: hidden }`).
  const [pos, setPos] = React.useState<{ left: number; top: number } | null>(null)

  const place = React.useCallback(() => {
    const el = ref.current
    if (!el) return
    const r = el.getBoundingClientRect()
    const spaceBelow = window.innerHeight - r.bottom
    // Flip above when there isn't room below (and there is room above).
    const openUp = spaceBelow < PANEL_H + 12 && r.top > spaceBelow
    const top = openUp ? Math.max(8, r.top - PANEL_H - 6) : Math.min(r.bottom + 6, window.innerHeight - PANEL_H - 8)
    const left = Math.min(Math.max(8, r.left), window.innerWidth - PANEL_W - 8)
    setPos({ left, top: Math.max(8, top) })
  }, [])

  React.useLayoutEffect(() => { if (open) place() }, [open, place])

  React.useEffect(() => {
    if (!open) return
    const onDoc = (e: MouseEvent) => {
      const t = e.target as Node
      if (ref.current?.contains(t) || panelRef.current?.contains(t)) return
      setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false) } }
    const onReflow = () => place()
    document.addEventListener('mousedown', onDoc)
    document.addEventListener('keydown', onKey)
    window.addEventListener('resize', onReflow)
    // Reposition while any ancestor scrolls (capture catches nested scrollers).
    window.addEventListener('scroll', onReflow, true)
    return () => {
      document.removeEventListener('mousedown', onDoc)
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('resize', onReflow)
      window.removeEventListener('scroll', onReflow, true)
    }
  }, [open, place])

  const time = selected ? `${pad(selected.getHours())}:${pad(selected.getMinutes())}` : '09:00'

  const pickDay = (day: Date) => {
    const [h, m] = time.split(':').map(Number)
    day.setHours(h, m, 0, 0)
    onChange(toLocal(day))
  }
  const pickTime = (t: string) => {
    const [h, m] = t.split(':').map(Number)
    const base = selected ?? new Date()
    base.setHours(h, m, 0, 0)
    onChange(toLocal(base))
  }
  const preset = (offsetDays: number) => {
    const d = new Date(); d.setDate(d.getDate() + offsetDays); d.setHours(9, 0, 0, 0)
    onChange(toLocal(d)); setView(d)
  }

  // Build the month grid.
  const y = view.getFullYear(), mo = view.getMonth()
  const first = new Date(y, mo, 1)
  const startPad = first.getDay()
  const days = new Date(y, mo + 1, 0).getDate()
  const today = new Date()
  const cells: (Date | null)[] = [...Array(startPad).fill(null), ...Array.from({ length: days }, (_, i) => new Date(y, mo, i + 1))]

  const label = selected
    ? selected.toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
    : placeholder

  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button type="button" onClick={() => setOpen(o => !o)}
        className="input" style={{ width: '100%', height: 38, justifyContent: 'flex-start', gap: 8, cursor: 'pointer', color: selected ? 'var(--fg)' : 'var(--muted-2)' }}>
        <Icon name="calendar" size={14} style={{ color: 'var(--muted)', flexShrink: 0 }} />
        <span style={{ flex: 1, textAlign: 'left', fontSize: 13 }}>{label}</span>
        {selected && <span onClick={e => { e.stopPropagation(); onChange('') }} style={{ color: 'var(--muted-2)', display: 'flex' }}><Icon name="x" size={12} /></span>}
        <Icon name="chevron_d" size={12} style={{ color: 'var(--muted)', flexShrink: 0 }} />
      </button>

      {open && pos && typeof document !== 'undefined' && createPortal(
        <div className="flowai-scope" ref={panelRef} style={{ position: 'fixed', top: pos.top, left: pos.left, zIndex: 400, width: PANEL_W, background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, boxShadow: 'var(--shadow-lg)', padding: 12, animation: 'scaleIn 140ms cubic-bezier(0.16,1,0.3,1)' }}>
          {/* Presets */}
          <div style={{ display: 'flex', gap: 6, marginBottom: 10 }}>
            {[['Today', 0], ['Tomorrow', 1], ['Next week', 7]].map(([lbl, off]) => (
              <button key={lbl} type="button" onClick={() => preset(off as number)}
                style={{ flex: 1, padding: '5px 0', borderRadius: 7, fontSize: 11.5, fontWeight: 500, border: '1px solid var(--border)', background: 'var(--surface-2)', color: 'var(--fg-2)', cursor: 'pointer' }}>{lbl}</button>
            ))}
          </div>
          {/* Month header */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
            <button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={() => setView(new Date(y, mo - 1, 1))}><Icon name="chevron_l" size={13} /></button>
            <span style={{ fontSize: 13, fontWeight: 600 }}>{MONTHS[mo]} {y}</span>
            <button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={() => setView(new Date(y, mo + 1, 1))}><Icon name="chevron_r" size={13} /></button>
          </div>
          {/* Weekdays */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7,1fr)', marginBottom: 4 }}>
            {DOW.map(d => <span key={d} style={{ textAlign: 'center', fontSize: 10.5, fontWeight: 600, color: 'var(--muted-2)', padding: '2px 0' }}>{d}</span>)}
          </div>
          {/* Days */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7,1fr)', gap: 2 }}>
            {cells.map((d, i) => {
              if (!d) return <span key={i} />
              const isSel = selected && sameDay(d, selected)
              const isToday = sameDay(d, today)
              const past = d < new Date(today.getFullYear(), today.getMonth(), today.getDate())
              return (
                <button key={i} type="button" disabled={past} onClick={() => pickDay(new Date(d))}
                  style={{ height: 30, borderRadius: 7, fontSize: 12.5, cursor: past ? 'not-allowed' : 'pointer',
                    fontWeight: isSel || isToday ? 600 : 400,
                    color: isSel ? 'white' : past ? 'var(--muted-2)' : isToday ? 'var(--primary)' : 'var(--fg)',
                    background: isSel ? 'var(--primary)' : 'transparent', opacity: past ? 0.45 : 1,
                    border: isToday && !isSel ? '1px solid var(--primary-soft-2)' : '1px solid transparent' }}
                  onMouseEnter={e => { if (!isSel && !past) e.currentTarget.style.background = 'var(--surface-2)' }}
                  onMouseLeave={e => { if (!isSel) e.currentTarget.style.background = 'transparent' }}>
                  {d.getDate()}
                </button>
              )
            })}
          </div>
          {/* Time */}
          <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: 8 }}>
            <Icon name="clock" size={13} style={{ color: 'var(--muted)', flexShrink: 0 }} />
            <div style={{ flex: 1 }}>
              <Select value={time} onChange={pickTime} searchable ariaLabel="Time" options={TIME_OPTS} />
            </div>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setOpen(false)}>Done</button>
          </div>
        </div>,
        document.body,
      )}
    </div>
  )
}
