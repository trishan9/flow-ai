'use client'

// Shared building blocks for the /admin panel screens. Mirrors the FlowAI
// design language (cards, badges, skeletons) used across the workspace app.

import React from 'react'
import { Icon } from '@/components/flowai/primitives'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export const fmtDate = (iso: string) => {
  const d = new Date(iso)
  return `${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`
}

export const fmtDateTime = (iso: string) => {
  const d = new Date(iso)
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  return `${MONTHS[d.getMonth()]} ${d.getDate()} · ${hh}:${mm}`
}

export const fmtNum = (n: number) => n.toLocaleString('en-US')

export const fmtBytes = (n: number) => {
  if (n < 1024) return `${n} B`
  if (n < 1024 ** 2) return `${(n / 1024).toFixed(1)} KB`
  if (n < 1024 ** 3) return `${(n / 1024 ** 2).toFixed(1)} MB`
  return `${(n / 1024 ** 3).toFixed(2)} GB`
}

export function PageHeader({ title, sub, actions }: {
  title: string; sub?: React.ReactNode; actions?: React.ReactNode
}) {
  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 20, gap: 12 }}>
      <div>
        <h1 style={{ fontSize: 22, fontWeight: 600, margin: 0, letterSpacing: '-0.015em' }}>{title}</h1>
        {sub != null && <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 3 }}>{sub}</div>}
      </div>
      {actions}
    </div>
  )
}

export function StatTile({ icon, color, label, value, sub }: {
  icon: string; color: string; label: string; value: React.ReactNode; sub?: React.ReactNode
}) {
  return (
    <div className="card" style={{ padding: 16 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
        <div style={{ width: 30, height: 30, borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center', background: `color-mix(in oklch,${color} 12%,var(--surface-2))`, color }}>
          <Icon name={icon} size={13} />
        </div>
        <span style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 500 }}>{label}</span>
      </div>
      <div style={{ fontFamily: 'var(--font-mono)', fontSize: 26, fontWeight: 600, letterSpacing: '-0.02em' }}>{value}</div>
      {sub != null && <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 4 }}>{sub}</div>}
    </div>
  )
}

export function SearchBox({ value, onChange, placeholder, width = 260 }: {
  value: string; onChange: (v: string) => void; placeholder: string; width?: number
}) {
  return (
    <div className="input" style={{ width, height: 32 }}>
      <Icon name="search" size={12} style={{ color: 'var(--muted)', marginRight: 6 }} />
      <input value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} style={{ fontSize: 12.5 }} />
    </div>
  )
}

/** Uppercase column header row for a grid-based table card. */
export function TableHead({ columns, template }: { columns: string[]; template: string }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: template, gap: 8, padding: '10px 20px', background: 'var(--surface-2)', borderBottom: '1px solid var(--border)', fontSize: 11, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
      {columns.map((c, i) => <span key={i}>{c}</span>)}
    </div>
  )
}

export function TableSkeleton({ template, rows = 4 }: { template: string; rows?: number }) {
  const cols = template.split(' ').length
  return (
    <>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} style={{ display: 'grid', gridTemplateColumns: template, gap: 8, alignItems: 'center', padding: '12px 20px', borderTop: i ? '1px solid var(--border)' : undefined }}>
          {Array.from({ length: cols }).map((_, j) => (
            <div key={j} className="skeleton" style={{ width: `${55 + ((i * 17 + j * 29) % 40)}%`, height: 12 }} />
          ))}
        </div>
      ))}
    </>
  )
}

export function TableError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div style={{ padding: 24, color: 'var(--danger)', fontSize: 13 }}>
      {message} <button className="btn btn-sm" style={{ marginLeft: 8 }} onClick={onRetry}>Retry</button>
    </div>
  )
}

export function EmptyState({ icon, message }: { icon: string; message: string }) {
  return (
    <div style={{ padding: '32px 20px', textAlign: 'center', color: 'var(--muted)' }}>
      <Icon name={icon} size={22} style={{ marginBottom: 8, opacity: 0.4 }} />
      <div style={{ fontSize: 13 }}>{message}</div>
    </div>
  )
}

export function Pager({ page, perPage, total, onPage }: {
  page: number; perPage: number; total: number; onPage: (p: number) => void
}) {
  const pages = Math.max(1, Math.ceil(total / perPage))
  if (pages <= 1) return null
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 8, marginTop: 12 }}>
      <span style={{ fontSize: 12, color: 'var(--muted)' }}>
        Page {page} of {pages} · {fmtNum(total)} total
      </span>
      <button className="btn btn-sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>
        <Icon name="chevron_l" size={11} /> Prev
      </button>
      <button className="btn btn-sm" disabled={page >= pages} onClick={() => onPage(page + 1)}>
        Next <Icon name="chevron_r" size={11} />
      </button>
    </div>
  )
}

/** Tiny CSS bar chart for a daily time series. */
export function MiniBars({ data, color, height = 64, title }: {
  data: { label: string; value: number }[]; color: string; height?: number; title?: string
}) {
  const max = Math.max(1, ...data.map(d => d.value))
  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', gap: 2, height }} role="img" aria-label={title}>
      {data.map((d, i) => (
        <div
          key={i}
          title={`${d.label}: ${fmtNum(d.value)}`}
          style={{
            flex: 1, minWidth: 3, borderRadius: 2,
            height: `${Math.max(3, (d.value / max) * 100)}%`,
            background: d.value ? color : 'var(--surface-2)',
            transition: 'height 400ms ease',
          }}
        />
      ))}
    </div>
  )
}

/** Fill gaps so a daily series spans the whole window (charts read left→right in time). */
export function fillDays<T extends { date: string }>(
  rows: T[], days: number, empty: (date: string) => T,
): T[] {
  const byDate = new Map(rows.map(r => [r.date, r]))
  const out: T[] = []
  const now = new Date()
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now)
    d.setDate(d.getDate() - i)
    const key = d.toISOString().slice(0, 10)
    out.push(byDate.get(key) ?? empty(key))
  }
  return out
}
