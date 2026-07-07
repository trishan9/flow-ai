'use client'

// Shared skeleton placeholders. They use the `.skeleton` shimmer class defined
// in app/flowai-scope.css, so they must render inside a `.flowai-scope` subtree
// (every FlowAI screen is). Each skeleton is shaped to match the real UI it
// stands in for, so the layout doesn't jump when data arrives.

import React from 'react'

/** A single shimmering placeholder bar. */
export function Skel({
  w = '100%', h = 12, r = 6, style,
}: { w?: number | string; h?: number | string; r?: number; style?: React.CSSProperties }) {
  return <div className="skeleton" style={{ width: w, height: h, borderRadius: r, ...style }} />
}

export function SkelCircle({ size = 32, style }: { size?: number; style?: React.CSSProperties }) {
  return <div className="skeleton" style={{ width: size, height: size, borderRadius: '50%', flexShrink: 0, ...style }} />
}

// ── Generic screen scaffold ──────────────────────────────────────────────────

/** A full-screen loading scaffold: title + toolbar, a KPI row, then list cards.
 *  Shaped to sit in for most dashboard-style screens so the page shows structure
 *  immediately instead of a blank flash while data loads. */
export function ScreenSkeleton({ stats = 4, cards = 3 }: { stats?: number; cards?: number }) {
  return (
    <div style={{ padding: '22px 26px', display: 'flex', flexDirection: 'column', gap: 20, minWidth: 0 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <div style={{ flex: 1 }}>
          <Skel w={190} h={22} r={7} style={{ marginBottom: 8 }} />
          <Skel w={270} h={12} />
        </div>
        <Skel w={120} h={34} r={9} />
      </div>
      {stats > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${stats}, minmax(0,1fr))`, gap: 14 }}>
          {Array.from({ length: stats }).map((_, i) => (
            <div key={i} style={{ border: '1px solid var(--border)', borderRadius: 12, padding: 16 }}>
              <Skel w="55%" h={11} style={{ marginBottom: 12 }} />
              <Skel w="70%" h={22} r={7} style={{ marginBottom: 8 }} />
              <Skel w="40%" h={10} />
            </div>
          ))}
        </div>
      )}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {Array.from({ length: cards }).map((_, i) => (
          <div key={i} style={{ border: '1px solid var(--border)', borderRadius: 12, padding: 18 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14 }}>
              <SkelCircle size={34} />
              <div style={{ flex: 1 }}><Skel w="38%" h={13} style={{ marginBottom: 7 }} /><Skel w="22%" h={10} /></div>
              <Skel w={72} h={26} r={7} />
            </div>
            <Skel w="100%" h={10} style={{ marginBottom: 8 }} />
            <Skel w={`${70 + (i * 9) % 25}%`} h={10} />
          </div>
        ))}
      </div>
    </div>
  )
}

/** A simple stack of list-row placeholders (avatar + two text lines). */
export function SkeletonRows({ rows = 6 }: { rows?: number }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 4px', borderTop: i ? '1px solid var(--border)' : undefined }}>
          <SkelCircle size={30} />
          <div style={{ flex: 1 }}><Skel w={`${40 + (i * 11) % 40}%`} h={12} style={{ marginBottom: 6 }} /><Skel w="25%" h={10} /></div>
          <Skel w={64} h={22} r={6} />
        </div>
      ))}
    </div>
  )
}

// ── Chat ─────────────────────────────────────────────────────────────────────

/** Channel-rail placeholder - section headers + channel rows + DM rows. */
export function ChatChannelSkeleton() {
  return (
    <div style={{ padding: '6px 2px' }}>
      <Skel w={64} h={9} style={{ margin: '6px 8px 10px' }} />
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '0 8px', height: 32 }}>
          <Skel w={12} h={12} r={4} />
          <Skel w={`${52 + ((i * 13) % 38)}%`} h={11} />
        </div>
      ))}
      <Skel w={96} h={9} style={{ margin: '16px 8px 10px' }} />
      {Array.from({ length: 3 }).map((_, i) => (
        <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '0 8px', height: 32 }}>
          <SkelCircle size={22} />
          <Skel w={`${45 + ((i * 17) % 35)}%`} h={11} />
        </div>
      ))}
    </div>
  )
}

/** Message-thread placeholder - avatar + author line + text lines per message. */
export function ChatMessagesSkeleton() {
  const rows: string[][] = [['62%', '40%'], ['48%'], ['80%', '55%', '30%'], ['38%'], ['70%', '52%'], ['45%']]
  return (
    <div style={{ padding: '10px 0' }}>
      {rows.map((lines, i) => (
        <div key={i} style={{ display: 'flex', gap: 10, padding: '9px 20px' }}>
          <SkelCircle size={32} style={{ marginTop: 2 }} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 7 }}>
              <Skel w={90 + (i % 3) * 26} h={11} />
              <Skel w={40} h={9} />
            </div>
            {lines.map((w, j) => <Skel key={j} w={w} h={11} style={{ marginBottom: 6 }} />)}
          </div>
        </div>
      ))}
    </div>
  )
}
