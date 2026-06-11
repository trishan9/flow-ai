'use client'

// A single deck slide, rendered on a fixed 1280×720 canvas so it looks identical
// in the editor, thumbnails, present mode and the public share link. Themed via
// DECK_THEMES. When `editable`, text/numbers are edited in place and the split
// layout's panel accepts an image. AutoScaleSlide fits it to any container width.

import React from 'react'
import type { DeckSlide, DeckLink } from '@/lib/api/ai'
import { deckTheme, type DeckTheme } from '@/lib/deck-theme'

export const DECK_W = 1280
export const DECK_H = 720

export interface SlideMember { name: string; role?: string; initials?: string }

export const LAYOUT_META: Record<string, { label: string; icon: string }> = {
  hero: { label: 'Title', icon: 'sparkles' },
  agenda: { label: 'Agenda', icon: 'list' },
  split: { label: 'Content', icon: 'panel' },
  stats: { label: 'Stats', icon: 'chart' },
  timeline: { label: 'Timeline', icon: 'history' },
  comparison: { label: 'Comparison', icon: 'layers' },
  quote: { label: 'Quote', icon: 'quote' },
  team: { label: 'Team', icon: 'users' },
  closing: { label: 'Closing', icon: 'check' },
}

// contentEditable text that doesn't fight React: seeds textContent imperatively
// and commits on blur, so the caret never jumps mid-edit.
function Editable({ as = 'span', value, onCommit, style, multiline }: {
  as?: keyof React.JSX.IntrinsicElements; value: string; onCommit: (v: string) => void; style?: React.CSSProperties; multiline?: boolean
}) {
  const ref = React.useRef<HTMLElement | null>(null)
  React.useEffect(() => {
    const el = ref.current
    if (el && document.activeElement !== el && (el.textContent || '') !== value) el.textContent = value
  }, [value])
  return React.createElement(as, {
    ref,
    contentEditable: true,
    suppressContentEditableWarning: true,
    style: { ...style, outline: 'none', cursor: 'text', borderRadius: 4, transition: 'box-shadow 120ms' },
    onFocus: (e: React.FocusEvent<HTMLElement>) => { e.currentTarget.style.boxShadow = '0 0 0 2px color-mix(in oklch, #6366f1 55%, transparent)' },
    onBlur: (e: React.FocusEvent<HTMLElement>) => { e.currentTarget.style.boxShadow = 'none'; onCommit((e.currentTarget.textContent || '').replace(/\n+/g, multiline ? '\n' : ' ').trim()) },
    onKeyDown: (e: React.KeyboardEvent<HTMLElement>) => { if (!multiline && e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur() } },
  })
}

const Sources = ({ links, th }: { links?: DeckLink[]; th: DeckTheme }) => {
  if (!links?.length) return null
  return (
    <div style={{ position: 'absolute', left: 72, bottom: 44, display: 'flex', gap: 10, flexWrap: 'wrap', maxWidth: DECK_W - 200 }}>
      {links.slice(0, 3).map((l, i) => (
        <a key={i} href={l.url} target="_blank" rel="noreferrer"
          style={{ fontSize: 14, color: th.accent2, textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 5, borderBottom: `1px solid ${th.accent2}44` }}>
          ↗ {l.label || l.url}
        </a>
      ))}
    </div>
  )
}

const Num = ({ i, total, th }: { i: number; total: number; th: DeckTheme }) => (
  <div style={{ position: 'absolute', right: 64, bottom: 44, fontSize: 15, color: th.muted, fontVariantNumeric: 'tabular-nums' }}>
    {String(i + 1).padStart(2, '0')} / {String(total).padStart(2, '0')}
  </div>
)

export function SlideView({ slide, themeId, index = 0, total = 1, members = [], editable = false, onChange, onPickImage }: {
  slide: DeckSlide; themeId: string; index?: number; total?: number; members?: SlideMember[]
  editable?: boolean; onChange?: (s: DeckSlide) => void; onPickImage?: () => void
}) {
  const th = deckTheme(themeId)
  const s = slide
  const ed = !!editable
  const base: React.CSSProperties = { position: 'absolute', inset: 0, background: th.bg, color: th.fg, fontFamily: 'var(--font-inter), Inter, system-ui, sans-serif', overflow: 'hidden' }
  const pad = 72
  const set = (p: Partial<DeckSlide>) => onChange?.({ ...s, ...p })
  const setBullet = (i: number, v: string) => set({ bullets: (s.bullets || []).map((b, j) => (j === i ? v : b)) })
  const setStat = (i: number, key: 'value' | 'label', v: string) => set({ stats: (s.stats || []).map((x, j) => (j === i ? { ...x, [key]: v } : x)) })
  // T(): editable element when editing, plain element otherwise.
  const T = (as: keyof React.JSX.IntrinsicElements, value: string, commit: (v: string) => void, style: React.CSSProperties, multiline = false): React.ReactNode =>
    ed ? <Editable as={as} value={value} style={style} multiline={multiline} onCommit={commit} /> : React.createElement(as, { style }, value)

  const eyebrow = (txt: string) => <div style={{ fontSize: 15, fontWeight: 700, letterSpacing: '0.14em', textTransform: 'uppercase', color: th.accent, marginBottom: 20 }}>{txt}</div>

  let body: React.ReactNode = null

  if (s.layout === 'hero' || s.layout === 'closing') {
    body = (
      <div style={{ position: 'absolute', inset: 0, padding: `0 ${pad + 20}px`, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
        {eyebrow(s.layout === 'closing' ? 'Thank you' : 'FlowAI · Deck')}
        {T('h1', s.t, v => set({ t: v }), { fontSize: 76, fontWeight: 800, letterSpacing: '-0.03em', lineHeight: 1.03, margin: 0, maxWidth: 940 })}
        {(s.sub || ed) && T('p', s.sub, v => set({ sub: v }), { fontSize: 26, color: th.muted, marginTop: 26, maxWidth: 820, lineHeight: 1.4 }, true)}
        <div style={{ marginTop: 40, height: 5, width: 90, borderRadius: 999, background: th.accent }} />
      </div>
    )
  } else if (s.layout === 'quote') {
    body = (
      <div style={{ position: 'absolute', inset: 0, padding: `0 ${pad + 40}px`, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
        <div style={{ fontSize: 120, lineHeight: 0.6, color: th.accent, fontFamily: 'Georgia, serif' }}>“</div>
        {T('h2', s.sub || s.t, v => set({ sub: v }), { fontSize: 46, fontWeight: 600, letterSpacing: '-0.02em', lineHeight: 1.25, margin: '10px 0 0', maxWidth: 980 }, true)}
        {T('div', `- ${s.t}`, v => set({ t: v.replace(/^-\s*/, '') }), { fontSize: 20, color: th.muted, marginTop: 28, fontWeight: 600 })}
      </div>
    )
  } else if (s.layout === 'stats') {
    const stats = s.stats?.length ? s.stats : [{ value: '-', label: 'no data' }]
    body = (
      <div style={{ position: 'absolute', inset: 0, padding: `${pad + 20}px ${pad}px` }}>
        {T('h2', s.t, v => set({ t: v }), { fontSize: 48, fontWeight: 800, letterSpacing: '-0.025em', margin: 0, maxWidth: 1000 })}
        {(s.sub || ed) && T('p', s.sub, v => set({ sub: v }), { fontSize: 20, color: th.muted, marginTop: 12, maxWidth: 900 }, true)}
        <div style={{ display: 'flex', gap: 28, marginTop: 60 }}>
          {stats.map((st, i) => (
            <div key={i} style={{ flex: 1, background: th.panel, borderRadius: 20, padding: '30px 28px' }}>
              {T('div', st.value, v => setStat(i, 'value', v), { fontSize: 66, fontWeight: 800, color: th.accent, letterSpacing: '-0.03em', lineHeight: 1 })}
              {T('div', st.label, v => setStat(i, 'label', v), { fontSize: 17, color: th.muted, marginTop: 14, lineHeight: 1.35 }, true)}
            </div>
          ))}
        </div>
      </div>
    )
  } else if (s.layout === 'agenda') {
    const items = s.bullets?.length ? s.bullets : [s.sub]
    body = (
      <div style={{ position: 'absolute', inset: 0, padding: `${pad + 20}px ${pad}px` }}>
        {eyebrow('Agenda')}
        {T('h2', s.t, v => set({ t: v }), { fontSize: 48, fontWeight: 800, letterSpacing: '-0.025em', margin: '0 0 40px' })}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '22px 60px' }}>
          {items.map((b, i) => (
            <div key={i} style={{ display: 'flex', gap: 18, alignItems: 'center' }}>
              <div style={{ width: 44, height: 44, borderRadius: 12, background: th.panel, color: th.accent, fontWeight: 800, fontSize: 20, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>{i + 1}</div>
              {T('div', b, v => setBullet(i, v), { fontSize: 22, fontWeight: 500, flex: 1 })}
            </div>
          ))}
        </div>
      </div>
    )
  } else if (s.layout === 'timeline') {
    const items = s.bullets?.length ? s.bullets : []
    body = (
      <div style={{ position: 'absolute', inset: 0, padding: `${pad + 20}px ${pad}px` }}>
        {T('h2', s.t, v => set({ t: v }), { fontSize: 46, fontWeight: 800, letterSpacing: '-0.025em', margin: 0 })}
        {(s.sub || ed) && T('p', s.sub, v => set({ sub: v }), { fontSize: 19, color: th.muted, marginTop: 10 }, true)}
        <div style={{ marginTop: 46, display: 'flex', flexDirection: 'column', gap: 0 }}>
          {items.map((b, i) => {
            const [head, ...rest] = b.split(/ [--] |: /)
            const detail = rest.join(' - ')
            return (
              <div key={i} style={{ display: 'flex', gap: 22, alignItems: 'flex-start', paddingBottom: 22 }}>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', alignSelf: 'stretch' }}>
                  <div style={{ width: 18, height: 18, borderRadius: 999, background: th.accent, flexShrink: 0, marginTop: 4 }} />
                  {i < items.length - 1 && <div style={{ width: 2, flex: 1, background: `${th.accent}44`, marginTop: 4 }} />}
                </div>
                <div style={{ paddingBottom: 4, flex: 1 }}>
                  {ed
                    ? <Editable value={b} style={{ fontSize: 22, fontWeight: 700 }} onCommit={v => setBullet(i, v)} />
                    : <><div style={{ fontSize: 22, fontWeight: 700 }}>{head}</div>{detail && <div style={{ fontSize: 17, color: th.muted, marginTop: 3 }}>{detail}</div>}</>}
                </div>
              </div>
            )
          })}
        </div>
      </div>
    )
  } else if (s.layout === 'comparison') {
    const items = s.bullets?.length ? s.bullets : []
    const mid = Math.ceil(items.length / 2)
    const cols = [items.slice(0, mid), items.slice(mid)]
    const heads = ['With FlowAI', 'The old way']
    body = (
      <div style={{ position: 'absolute', inset: 0, padding: `${pad + 20}px ${pad}px` }}>
        {T('h2', s.t, v => set({ t: v }), { fontSize: 46, fontWeight: 800, letterSpacing: '-0.025em', margin: 0 })}
        {(s.sub || ed) && T('p', s.sub, v => set({ sub: v }), { fontSize: 19, color: th.muted, marginTop: 10 }, true)}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 28, marginTop: 40 }}>
          {cols.map((col, ci) => (
            <div key={ci} style={{ background: ci === 0 ? th.panel : 'transparent', border: `2px solid ${ci === 0 ? 'transparent' : th.panel}`, borderRadius: 20, padding: 28 }}>
              <div style={{ fontSize: 17, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: ci === 0 ? th.accent : th.muted, marginBottom: 18 }}>{heads[ci]}</div>
              {col.map((b, i) => {
                const idx = ci === 0 ? i : mid + i
                return (
                  <div key={i} style={{ display: 'flex', gap: 12, fontSize: 19, marginBottom: 14, lineHeight: 1.4 }}>
                    <span style={{ color: ci === 0 ? th.accent : th.muted, fontWeight: 800 }}>{ci === 0 ? '✓' : '·'}</span>
                    {T('span', b, v => setBullet(idx, v), { flex: 1 })}
                  </div>
                )
              })}
            </div>
          ))}
        </div>
      </div>
    )
  } else if (s.layout === 'team') {
    body = (
      <div style={{ position: 'absolute', inset: 0, padding: `${pad + 20}px ${pad}px` }}>
        {T('h2', s.t, v => set({ t: v }), { fontSize: 48, fontWeight: 800, letterSpacing: '-0.025em', margin: 0 })}
        {(s.sub || ed) && T('p', s.sub, v => set({ sub: v }), { fontSize: 20, color: th.muted, marginTop: 12 }, true)}
        <div style={{ display: 'flex', gap: 34, marginTop: 50, flexWrap: 'wrap' }}>
          {(members.length ? members.slice(0, 5) : (s.bullets || []).map(b => ({ name: b } as SlideMember))).map((m, i) => (
            <div key={i} style={{ textAlign: 'center', width: 160 }}>
              <div style={{ width: 96, height: 96, borderRadius: 999, margin: '0 auto', background: th.accent, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 34, fontWeight: 700 }}>
                {m.initials || m.name?.[0]?.toUpperCase() || '?'}
              </div>
              <div style={{ fontSize: 20, fontWeight: 700, marginTop: 16 }}>{m.name}</div>
              {m.role && <div style={{ fontSize: 15, color: th.muted, marginTop: 2, textTransform: 'capitalize' }}>{m.role}</div>}
            </div>
          ))}
        </div>
      </div>
    )
  } else {
    // split (default)
    body = (
      <div style={{ position: 'absolute', inset: 0, padding: `${pad + 10}px ${pad}px`, display: 'grid', gridTemplateColumns: '1.15fr 0.85fr', gap: 56, alignItems: 'center' }}>
        <div>
          {T('h2', s.t, v => set({ t: v }), { fontSize: 46, fontWeight: 800, letterSpacing: '-0.025em', lineHeight: 1.08, margin: 0 })}
          {(s.sub || ed) && T('p', s.sub, v => set({ sub: v }), { fontSize: 20, color: th.muted, marginTop: 16, lineHeight: 1.5 }, true)}
          {!!s.bullets?.length && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16, marginTop: 30 }}>
              {s.bullets.map((b, i) => (
                <div key={i} style={{ display: 'flex', gap: 14, fontSize: 20, lineHeight: 1.4 }}>
                  <span style={{ width: 26, height: 26, borderRadius: 999, background: `${th.accent}1f`, color: th.accent, fontWeight: 800, fontSize: 14, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, marginTop: 2 }}>✓</span>
                  {T('span', b, v => setBullet(i, v), { flex: 1 })}
                </div>
              ))}
            </div>
          )}
        </div>
        <ImagePanel image={s.image} th={th} editable={ed} onPickImage={onPickImage} title={s.t} />
      </div>
    )
  }

  return (
    <div style={base}>
      <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 8, background: th.accent }} />
      {body}
      <Sources links={s.links} th={th} />
      <Num i={index} total={total} th={th} />
    </div>
  )
}

function ImagePanel({ image, th, editable, onPickImage, title }: { image?: string | null; th: DeckTheme; editable: boolean; onPickImage?: () => void; title: string }) {
  if (image) {
    return (
      <div style={{ aspectRatio: '1', borderRadius: 28, overflow: 'hidden', position: 'relative', boxShadow: `0 30px 60px ${th.accent}22` }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={image} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
        {editable && (
          <button onClick={onPickImage} style={{ position: 'absolute', right: 14, bottom: 14, padding: '8px 14px', borderRadius: 10, border: 'none', cursor: 'pointer', fontSize: 15, fontWeight: 600, background: 'rgba(0,0,0,0.55)', color: '#fff', backdropFilter: 'blur(6px)' }}>Change image</button>
        )}
      </div>
    )
  }
  return (
    <div style={{ aspectRatio: '1', borderRadius: 28, background: `linear-gradient(150deg, ${th.accent}, ${th.accent2})`, position: 'relative', overflow: 'hidden', boxShadow: `0 30px 60px ${th.accent}33` }}>
      <div style={{ position: 'absolute', inset: 0, opacity: 0.16, backgroundImage: 'radial-gradient(circle at 30% 30%, #fff 2px, transparent 2px)', backgroundSize: '26px 26px' }} />
      {editable ? (
        <button onClick={onPickImage} style={{ position: 'absolute', inset: 0, border: 'none', background: 'transparent', cursor: 'pointer', color: '#fff', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12 }}>
          <div style={{ fontSize: 46 }}>＋</div>
          <div style={{ fontSize: 20, fontWeight: 600 }}>Add an image</div>
        </button>
      ) : (
        <div style={{ position: 'absolute', left: 34, bottom: 34, right: 34, color: '#fff' }}>
          <div style={{ fontSize: 40 }}>✦</div>
          <div style={{ fontSize: 22, fontWeight: 600, marginTop: 12, opacity: 0.95, lineHeight: 1.3 }}>{title}</div>
        </div>
      )}
    </div>
  )
}

// Fits a 1280×720 SlideView to the container's width, keeping 16:9.
export function AutoScaleSlide(props: {
  slide: DeckSlide; themeId: string; index?: number; total?: number; members?: SlideMember[]
  editable?: boolean; onChange?: (s: DeckSlide) => void; onPickImage?: () => void
  style?: React.CSSProperties; className?: string; rounded?: number
}) {
  const ref = React.useRef<HTMLDivElement | null>(null)
  const [w, setW] = React.useState(0)
  React.useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(entries => setW(entries[0].contentRect.width))
    ro.observe(el)
    setW(el.clientWidth)
    return () => ro.disconnect()
  }, [])
  const scale = w / DECK_W
  return (
    <div ref={ref} className={props.className} style={{ width: '100%', aspectRatio: '16 / 9', position: 'relative', overflow: 'hidden', borderRadius: props.rounded ?? 0, ...props.style }}>
      {w > 0 && (
        <div style={{ position: 'absolute', top: 0, left: 0, width: DECK_W, height: DECK_H, transform: `scale(${scale})`, transformOrigin: 'top left' }}>
          <SlideView slide={props.slide} themeId={props.themeId} index={props.index} total={props.total} members={props.members}
            editable={props.editable} onChange={props.onChange} onPickImage={props.onPickImage} />
        </div>
      )}
    </div>
  )
}
