'use client'

// Lightweight SVG charts for usage/analytics surfaces. No chart library - these
// are a handful of marks, and hand-rolling keeps the bundle small and the styling
// on FlowAI's tokens.
//
// Palette note: CATEGORICAL below is validated (lightness band, chroma floor,
// adjacent-pair CVD separation, normal-vision floor, contrast ≥3:1 on a light
// surface). The order matters - adjacent slots are the pairs that must stay
// distinguishable - so append new hues at the end rather than reordering.

import React from 'react'

export const CATEGORICAL = ['var(--primary)', '#7c3aed', 'var(--warning)', '#2563eb', '#db2777', '#0891b2']

/** Magnitude of one measure → a single hue, not a categorical rainbow. */
const BRAND = 'var(--primary)'
const GRID = 'var(--border)'
const MUTED = 'var(--muted)'

const nf = (n: number) => n.toLocaleString()

// ── Daily credits - area + line with crosshair tooltip ──────────────────────

export interface DayPoint { date: string; credits: number }

export function DailyCreditsChart({ data, height = 180 }: { data: DayPoint[]; height?: number }) {
  const [hover, setHover] = React.useState<number | null>(null)
  const wrapRef = React.useRef<HTMLDivElement>(null)
  const [w, setW] = React.useState(720)

  React.useEffect(() => {
    const el = wrapRef.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setW(Math.max(320, e.contentRect.width)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const PAD = { l: 44, r: 12, t: 12, b: 24 }
  const innerW = Math.max(1, w - PAD.l - PAD.r)
  const innerH = Math.max(1, height - PAD.t - PAD.b)
  const max = Math.max(1, ...data.map(d => d.credits))
  // Round the axis top to a friendly number so gridlines read cleanly.
  const niceMax = (() => {
    const pow = Math.pow(10, Math.floor(Math.log10(max)))
    return Math.ceil(max / pow) * pow
  })()

  const x = (i: number) => PAD.l + (data.length <= 1 ? innerW / 2 : (i / (data.length - 1)) * innerW)
  const y = (v: number) => PAD.t + innerH - (v / niceMax) * innerH

  if (!data.length) {
    return <div style={{ height, display: 'flex', alignItems: 'center', justifyContent: 'center', color: MUTED, fontSize: 13 }}>No usage recorded yet.</div>
  }

  const line = data.map((d, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(d.credits).toFixed(1)}`).join(' ')
  const area = `${line} L${x(data.length - 1).toFixed(1)},${PAD.t + innerH} L${x(0).toFixed(1)},${PAD.t + innerH} Z`
  const ticks = [0, 0.5, 1].map(t => Math.round(niceMax * t))

  const onMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    const px = e.clientX - rect.left
    const i = Math.round(((px - PAD.l) / innerW) * (data.length - 1))
    setHover(i >= 0 && i < data.length ? i : null)
  }

  const hv = hover != null ? data[hover] : null
  const fmtDay = (iso: string) => { const d = new Date(iso); return d.toLocaleDateString([], { month: 'short', day: 'numeric' }) }

  return (
    <div ref={wrapRef} style={{ position: 'relative', width: '100%' }}>
      <svg width={w} height={height} onMouseMove={onMove} onMouseLeave={() => setHover(null)} style={{ display: 'block', cursor: 'crosshair' }}>
        <defs>
          <linearGradient id="creditsFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={BRAND} stopOpacity="0.20" />
            <stop offset="100%" stopColor={BRAND} stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {/* Recessive grid + y labels */}
        {ticks.map(t => (
          <g key={t}>
            <line x1={PAD.l} x2={w - PAD.r} y1={y(t)} y2={y(t)} stroke={GRID} strokeWidth="1" />
            <text x={PAD.l - 8} y={y(t) + 3.5} textAnchor="end" fontSize="10.5" fill={MUTED} className="mono">{nf(t)}</text>
          </g>
        ))}

        <path d={area} fill="url(#creditsFill)" />
        <path d={line} fill="none" stroke={BRAND} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />

        {/* First / last date labels only - never a label on every point. */}
        <text x={PAD.l} y={height - 6} fontSize="10.5" fill={MUTED}>{fmtDay(data[0].date)}</text>
        {data.length > 1 && <text x={w - PAD.r} y={height - 6} textAnchor="end" fontSize="10.5" fill={MUTED}>{fmtDay(data[data.length - 1].date)}</text>}

        {hv && (
          <g>
            <line x1={x(hover!)} x2={x(hover!)} y1={PAD.t} y2={PAD.t + innerH} stroke={BRAND} strokeWidth="1" strokeDasharray="3 3" opacity="0.6" />
            {/* 2px surface ring keeps the marker legible over the line. */}
            <circle cx={x(hover!)} cy={y(hv.credits)} r="5" fill={BRAND} stroke="var(--surface)" strokeWidth="2" />
          </g>
        )}
      </svg>

      {hv && (
        <div style={{
          position: 'absolute', left: Math.min(Math.max(0, x(hover!) - 60), w - 130), top: 0,
          background: 'var(--fg)', color: 'white', borderRadius: 7, padding: '6px 9px', fontSize: 11.5,
          pointerEvents: 'none', whiteSpace: 'nowrap', boxShadow: '0 4px 12px rgba(11,20,16,0.18)',
        }}>
          <div style={{ opacity: 0.75 }}>{fmtDay(hv.date)}</div>
          <div style={{ fontWeight: 600 }}>{nf(hv.credits)} credits</div>
        </div>
      )}
    </div>
  )
}

// ── Ranked horizontal bars (per-user / per-feature magnitude) ───────────────

export interface BarRow { id: string; label: string; value: number; sub?: string; color?: string }

export function BarList({ rows, total, unit = 'credits', emptyText = 'No usage yet.', showShare = true }: {
  rows: BarRow[]
  total?: number
  unit?: string
  emptyText?: string
  showShare?: boolean
}) {
  const [hover, setHover] = React.useState<string | null>(null)
  const max = Math.max(1, ...rows.map(r => r.value))
  const sum = total ?? rows.reduce((a, r) => a + r.value, 0)

  if (!rows.length) {
    return <div style={{ padding: '20px 0', color: MUTED, fontSize: 13, textAlign: 'center' }}>{emptyText}</div>
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {rows.map(r => {
        const pct = (r.value / max) * 100
        const share = sum ? Math.round((r.value / sum) * 100) : 0
        const color = r.color ?? BRAND
        return (
          <div key={r.id} onMouseEnter={() => setHover(r.id)} onMouseLeave={() => setHover(null)}
            style={{ display: 'grid', gridTemplateColumns: 'minmax(120px, 1.4fr) 1fr auto', alignItems: 'center', gap: 12 }}>
            <div style={{ minWidth: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ width: 8, height: 8, borderRadius: 2, background: color, flexShrink: 0 }} />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.label}</div>
                {r.sub && <div style={{ fontSize: 11, color: MUTED, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.sub}</div>}
              </div>
            </div>
            {/* Thin track; 4px rounded data-end anchored to the baseline. */}
            <div style={{ height: 8, borderRadius: 999, background: 'var(--surface-2)', overflow: 'hidden' }}>
              <div style={{
                width: `${pct}%`, height: '100%', borderRadius: 999, background: color,
                opacity: hover && hover !== r.id ? 0.55 : 1, transition: 'width 220ms ease, opacity 120ms ease',
              }} />
            </div>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, justifyContent: 'flex-end', minWidth: 96 }}>
              <span className="mono tnum" style={{ fontSize: 12.5, fontWeight: 600 }}>{nf(r.value)}</span>
              <span style={{ fontSize: 11, color: MUTED }}>{unit}</span>
              {showShare && <span className="mono" style={{ fontSize: 11, color: MUTED, width: 32, textAlign: 'right' }}>{share}%</span>}
            </div>
          </div>
        )
      })}
    </div>
  )
}

// ── Donut for a single ratio (e.g. credits consumed) ────────────────────────

export function RatioDonut({ used, total, size = 132, label = 'used' }: {
  used: number; total: number; size?: number; label?: string
}) {
  const pct = total > 0 ? Math.min(100, (used / total) * 100) : 0
  const stroke = 12
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  // Warn as the allowance runs out - status colors, reserved and never reused.
  const color = pct >= 100 ? 'var(--danger)' : pct >= 80 ? 'var(--warning)' : BRAND

  return (
    <div style={{ position: 'relative', width: size, height: size, flexShrink: 0 }}>
      <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface-2)" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke}
          strokeDasharray={`${(pct / 100) * c} ${c}`} strokeLinecap="round"
          style={{ transition: 'stroke-dasharray 320ms ease' }} />
      </svg>
      <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
        <div className="mono" style={{ fontSize: 22, fontWeight: 600, letterSpacing: '-0.02em', color }}>{Math.round(pct)}%</div>
        <div style={{ fontSize: 10.5, color: MUTED }}>{label}</div>
      </div>
    </div>
  )
}
