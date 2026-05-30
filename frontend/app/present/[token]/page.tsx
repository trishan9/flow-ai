'use client'

// Public, no-auth slideshow reached via a deck's share link. Arrow keys / on-screen
// arrows / click-halves advance; F toggles fullscreen. Self-contained styling.

import React from 'react'
import { useParams } from 'next/navigation'
import { AutoScaleSlide } from '@/components/flowai/deck-slide'
import { getShared } from '@/lib/api/design'
import { deckTheme } from '@/lib/deck-theme'
import type { DeckSlide } from '@/lib/api/ai'

export default function PresentPage() {
  const params = useParams<{ token: string }>()
  const token = params?.token
  const [title, setTitle] = React.useState('')
  const [slides, setSlides] = React.useState<DeckSlide[]>([])
  const [themeId, setThemeId] = React.useState('clean')
  const [i, setI] = React.useState(0)
  const [state, setState] = React.useState<'loading' | 'ready' | 'error'>('loading')

  React.useEffect(() => {
    if (!token) return
    getShared(token).then(d => {
      const data = d.data as { slides?: DeckSlide[]; theme?: string }
      setTitle(d.title)
      setSlides(data.slides || [])
      setThemeId(data.theme || 'clean')
      setState('ready')
    }).catch(() => setState('error'))
  }, [token])

  const total = slides.length
  const go = React.useCallback((d: number) => setI(x => Math.min(total - 1, Math.max(0, x + d))), [total])

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'PageDown') { e.preventDefault(); go(1) }
      else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); go(-1) }
      else if (e.key === 'Home') setI(0)
      else if (e.key === 'End') setI(total - 1)
      else if (e.key.toLowerCase() === 'f') { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [go, total])

  const th = deckTheme(themeId)

  if (state === 'loading') {
    return <Center bg="#0a0f0d"><div style={{ color: '#9fb0a8', fontSize: 14 }}>Loading presentation…</div></Center>
  }
  if (state === 'error' || total === 0) {
    return <Center bg="#0a0f0d">
      <div style={{ textAlign: 'center', color: '#9fb0a8' }}>
        <div style={{ fontSize: 40, marginBottom: 12 }}>🔗</div>
        <div style={{ fontSize: 18, fontWeight: 600, color: '#f2f6f4' }}>Presentation not found</div>
        <div style={{ fontSize: 13, marginTop: 6 }}>This share link may have been turned off.</div>
      </div>
    </Center>
  }

  return (
    <div style={{ position: 'fixed', inset: 0, background: '#0a0f0d', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', fontFamily: 'var(--font-inter), Inter, system-ui, sans-serif' }}>
      <div style={{ width: 'min(96vw, 170vh)', position: 'relative' }}>
        <AutoScaleSlide slide={slides[i]} themeId={themeId} index={i} total={total} rounded={14}
          style={{ boxShadow: '0 30px 90px rgba(0,0,0,0.5)' }} />
        {/* click halves */}
        <button onClick={() => go(-1)} aria-label="Previous" style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: '30%', background: 'transparent', border: 'none', cursor: i > 0 ? 'w-resize' : 'default' }} />
        <button onClick={() => go(1)} aria-label="Next" style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: '40%', background: 'transparent', border: 'none', cursor: i < total - 1 ? 'e-resize' : 'default' }} />
      </div>

      {/* controls */}
      <div style={{ position: 'fixed', bottom: 22, left: '50%', transform: 'translateX(-50%)', display: 'flex', alignItems: 'center', gap: 14, padding: '9px 16px', borderRadius: 999, background: 'rgba(255,255,255,0.08)', backdropFilter: 'blur(12px)', border: '1px solid rgba(255,255,255,0.12)' }}>
        <Arrow dir="l" disabled={i === 0} onClick={() => go(-1)} />
        <span style={{ color: '#e7ece9', fontSize: 13, fontVariantNumeric: 'tabular-nums', minWidth: 58, textAlign: 'center' }}>{i + 1} / {total}</span>
        <Arrow dir="r" disabled={i === total - 1} onClick={() => go(1)} />
      </div>
      <div style={{ position: 'fixed', top: 18, left: 22, color: 'rgba(255,255,255,0.5)', fontSize: 12.5 }}>{title}</div>
      <div style={{ position: 'fixed', top: 18, right: 22, color: 'rgba(255,255,255,0.4)', fontSize: 11.5 }}>Press F for fullscreen · ← → to navigate</div>
      {/* progress */}
      <div style={{ position: 'fixed', bottom: 0, left: 0, height: 3, width: `${((i + 1) / total) * 100}%`, background: th.accent, transition: 'width 200ms' }} />
    </div>
  )
}

const Arrow = ({ dir, disabled, onClick }: { dir: 'l' | 'r'; disabled: boolean; onClick: () => void }) => (
  <button onClick={onClick} disabled={disabled} aria-label={dir === 'l' ? 'Previous' : 'Next'}
    style={{ width: 34, height: 34, borderRadius: 999, border: 'none', cursor: disabled ? 'default' : 'pointer', opacity: disabled ? 0.3 : 1, background: 'rgba(255,255,255,0.14)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16 }}>
    {dir === 'l' ? '‹' : '›'}
  </button>
)

const Center = ({ children, bg }: { children: React.ReactNode; bg: string }) => (
  <div style={{ position: 'fixed', inset: 0, background: bg, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{children}</div>
)
