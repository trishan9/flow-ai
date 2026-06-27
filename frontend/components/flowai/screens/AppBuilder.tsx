'use client'

// AI Code - Lovable-style app builder. Describe an app, GPT writes the files,
// Sandpack bundles and runs them live. Layout: chat rail · dark code workbench
// · framed live-preview card, all floating panels on the app background.

import React from 'react'
import {
  SandpackProvider, SandpackCodeEditor, SandpackPreview,
  SandpackFileExplorer, useSandpackNavigation,
} from '@codesandbox/sandpack-react'
import { atomDark } from '@codesandbox/sandpack-themes'
import { Icon } from '@/components/flowai/primitives'
import { useToast } from '@/components/flowai/overlays'
import { useWorkspace } from '@/contexts/workspace-context'
import { appBuild } from '@/lib/api/ai'

type Turn = { prompt: string; note: string }
type View = 'preview' | 'split' | 'code'

const EXAMPLES = [
  'A landing page for a coffee shop with a menu and contact form',
  'A kanban board with add/move/delete tasks',
  'A pomodoro timer with work/break cycles and stats',
  'A personal portfolio with a projects grid and dark hero',
]

const BUILD_STAGES = ['Thinking through the layout…', 'Writing components…', 'Styling with Tailwind…', 'Wiring interactions…', 'Almost there…']

const THEME = {
  ...atomDark,
  colors: { ...atomDark.colors, surface1: '#0d1117', surface2: '#161b22', surface3: '#1c2128' },
  font: {
    body: 'var(--font-inter), "Inter", system-ui, sans-serif',
    mono: 'var(--font-space-mono), "Space Mono", ui-monospace, Menlo, monospace',
    size: '13px',
    lineHeight: '1.7',
  },
}

/** Slim light chrome above the preview iframe (refresh lives here). */
const PreviewBar = () => {
  const { refresh } = useSandpackNavigation()
  return (
    <div style={{ height: 38, display: 'flex', alignItems: 'center', gap: 8, padding: '0 12px', borderBottom: '1px solid var(--border)', background: 'var(--surface-2)', borderRadius: '13px 13px 0 0', flexShrink: 0 }}>
      <span style={{ display: 'flex', gap: 5 }}>
        <span style={{ width: 9, height: 9, borderRadius: 999, background: '#fca5a5' }} />
        <span style={{ width: 9, height: 9, borderRadius: 999, background: '#fcd34d' }} />
        <span style={{ width: 9, height: 9, borderRadius: 999, background: '#86efac' }} />
      </span>
      <span style={{ flex: 1, textAlign: 'center' }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11.5, color: 'var(--muted)', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 6, padding: '3px 14px', fontFamily: 'var(--font-mono)' }}>
          <span style={{ width: 6, height: 6, borderRadius: 999, background: 'var(--success)' }} /> localhost:preview
        </span>
      </span>
      <button className="btn btn-ghost btn-icon btn-sm" title="Refresh preview" style={{ width: 26, height: 26 }} onClick={() => refresh()}>
        <Icon name="refresh" size={12} />
      </button>
    </div>
  )
}

export function AppBuilderScreen() {
  const { activeWorkspace } = useWorkspace()
  const wsId = activeWorkspace?.id
  const { push } = useToast()

  const [files, setFiles] = React.useState<Record<string, string> | null>(null)
  const [turns, setTurns] = React.useState<Turn[]>([])
  const [prompt, setPrompt] = React.useState('')
  const [building, setBuilding] = React.useState(false)
  const [stage, setStage] = React.useState(0)
  const [view, setView] = React.useState<View>('split')

  React.useEffect(() => {
    if (!building) return
    setStage(0)
    const id = setInterval(() => setStage(s => Math.min(s + 1, BUILD_STAGES.length - 1)), 3500)
    return () => clearInterval(id)
  }, [building])

  const build = async (text?: string) => {
    const p = (text ?? prompt).trim()
    if (!p || !wsId || building) return
    setBuilding(true)
    try {
      const res = await appBuild(wsId, p, files ?? undefined)
      setFiles(res.files)
      setTurns(ts => [...ts, { prompt: p, note: res.note }])
      setPrompt('')
    } catch (e) {
      push({ kind: 'danger', title: 'Generation failed', msg: e instanceof Error ? e.message : undefined })
    } finally {
      setBuilding(false)
    }
  }

  const reset = () => { setFiles(null); setTurns([]); setPrompt('') }

  // ── Empty state: the big Lovable-style prompt ──
  if (!files) {
    return (
      <div className="content" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg)' }}>
        <div style={{ width: 660, maxWidth: 'calc(100vw - 48px)', textAlign: 'center' }}>
          <div style={{ width: 56, height: 56, borderRadius: 16, background: 'var(--ai-grad)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', marginBottom: 18, boxShadow: '0 10px 30px rgba(21,128,61,0.3)' }}>
            <Icon name="sparkles" size={26} style={{ color: 'white' }} />
          </div>
          <h1 style={{ fontSize: 30, fontWeight: 700, letterSpacing: '-0.03em', margin: 0 }}>What should we build?</h1>
          <p style={{ fontSize: 14.5, color: 'var(--muted)', margin: '10px 0 24px' }}>
            Describe an app - AI writes the files and it runs live right here. Keep prompting to refine it.
          </p>
          <div style={{ background: 'var(--surface)', border: '1px solid var(--border-strong)', borderRadius: 18, boxShadow: 'var(--shadow-lg)', padding: 8, textAlign: 'left', transition: 'box-shadow 150ms' }}>
            <textarea
              value={prompt} onChange={e => setPrompt(e.target.value)} rows={3} autoFocus
              onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); build() } }}
              placeholder="A landing page for my coffee shop with a hero, menu cards and a contact form…"
              style={{ width: '100%', border: 0, outline: 'none', resize: 'none', padding: '14px 16px', fontSize: 15, lineHeight: 1.6, background: 'transparent', fontFamily: 'inherit' }}
            />
            <div style={{ display: 'flex', alignItems: 'center', padding: '4px 10px 10px' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11.5, color: 'var(--muted-2)' }}>
                <Icon name="cpu" size={11} /> React + Tailwind · runs in your browser
              </span>
              <span className="spacer" />
              <button className="btn btn-ai" disabled={!prompt.trim() || building} onClick={() => build()} style={{ gap: 7, height: 38, padding: '0 18px', borderRadius: 10 }}>
                {building ? <><span className="spinner" style={{ borderTopColor: 'white' }} /> {BUILD_STAGES[stage]}</> : <><Icon name="sparkles" size={14} /> Build it</>}
              </button>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center', marginTop: 20 }}>
            {EXAMPLES.map(ex => (
              <button key={ex} className="btn btn-sm" disabled={building} onClick={() => { setPrompt(ex); build(ex) }}
                style={{ fontSize: 12, color: 'var(--fg-2)', borderRadius: 999, background: 'var(--surface)' }}>
                {ex}
              </button>
            ))}
          </div>
        </div>
      </div>
    )
  }

  // ── Builder workspace ──
  return (
    <div className="content" style={{ padding: 0, display: 'flex', minHeight: 0, background: 'var(--bg)' }}>
      {/* Chat rail */}
      <div style={{ width: 300, flexShrink: 0, borderRight: '1px solid var(--border)', display: 'flex', flexDirection: 'column', minHeight: 0, background: 'var(--surface)' }}>
        <div style={{ height: 52, padding: '0 14px', display: 'flex', alignItems: 'center', gap: 9, borderBottom: '1px solid var(--border)', flexShrink: 0 }}>
          <div style={{ width: 28, height: 28, borderRadius: 9, background: 'var(--ai-grad)', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 2px 8px rgba(21,128,61,0.25)' }}>
            <Icon name="sparkles" size={14} style={{ color: 'white' }} />
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 600, fontSize: 13.5, lineHeight: 1.2 }}>App Builder</div>
            <div style={{ fontSize: 10.5, color: 'var(--muted)' }}>GPT-4o mini · live</div>
          </div>
          <button className="btn btn-sm" style={{ height: 28, fontSize: 11.5, gap: 4 }} onClick={reset}><Icon name="plus" size={11} /> New</button>
        </div>
        <div style={{ flex: 1, overflowY: 'auto', padding: 14, display: 'flex', flexDirection: 'column', gap: 14 }}>
          {turns.map((t, i) => (
            <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
              <div style={{ alignSelf: 'flex-end', maxWidth: '92%', background: 'var(--primary)', color: 'white', borderRadius: '14px 14px 4px 14px', padding: '9px 13px', fontSize: 12.5, lineHeight: 1.55, boxShadow: '0 2px 8px rgba(21,128,61,0.2)' }}>
                {t.prompt}
              </div>
              {t.note && (
                <div style={{ display: 'flex', gap: 8, maxWidth: '94%' }}>
                  <div style={{ width: 22, height: 22, borderRadius: 7, background: 'var(--ai-grad)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, marginTop: 2 }}>
                    <Icon name="sparkles" size={11} style={{ color: 'white' }} />
                  </div>
                  <div style={{ background: 'var(--surface-2)', border: '1px solid var(--border)', borderRadius: '4px 14px 14px 14px', padding: '9px 12px', fontSize: 12.5, lineHeight: 1.55, color: 'var(--fg-2)' }}>{t.note}</div>
                </div>
              )}
            </div>
          ))}
          {building && (
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 12.5, color: 'var(--muted)', padding: '4px 2px' }}>
              <span className="typing-dots" style={{ color: 'var(--primary)' }}><span /><span /><span /></span>
              {BUILD_STAGES[stage]}
            </div>
          )}
        </div>
        <div style={{ padding: 12, borderTop: '1px solid var(--border)' }}>
          <div style={{ border: '1px solid var(--border-strong)', borderRadius: 14, background: 'var(--surface)', boxShadow: 'var(--shadow-sm)' }}>
            <textarea value={prompt} onChange={e => setPrompt(e.target.value)} rows={2}
              onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); build() } }}
              placeholder="Refine it… e.g. add a dark navbar"
              style={{ width: '100%', border: 0, outline: 'none', resize: 'none', padding: '10px 13px', fontSize: 13, background: 'transparent', fontFamily: 'inherit', lineHeight: 1.5 }} />
            <div style={{ display: 'flex', justifyContent: 'flex-end', padding: '0 8px 8px' }}>
              <button className="btn btn-ai btn-sm" disabled={!prompt.trim() || building} onClick={() => build()} style={{ gap: 5, borderRadius: 8 }}>
                {building ? <span className="spinner" style={{ borderTopColor: 'white' }} /> : <Icon name="send" size={11} />} Update
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Workbench: toolbar + floating panels */}
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
        <div style={{ height: 52, padding: '0 16px', display: 'flex', alignItems: 'center', gap: 10, borderBottom: '1px solid var(--border)', background: 'var(--surface)', flexShrink: 0 }}>
          <div style={{ display: 'inline-flex', padding: 3, background: 'var(--surface-3)', borderRadius: 10, gap: 2 }}>
            {(['preview', 'split', 'code'] as View[]).map(v => (
              <button key={v} onClick={() => setView(v)}
                style={{ height: 28, padding: '0 14px', borderRadius: 8, fontSize: 12.5, textTransform: 'capitalize', fontWeight: view === v ? 600 : 400, background: view === v ? 'var(--surface-2)' : 'transparent', color: view === v ? 'var(--fg)' : 'var(--muted)', border: 'none', cursor: 'pointer', boxShadow: view === v ? 'var(--shadow-sm)' : 'none', transition: 'all 150ms' }}>
                {v}
              </button>
            ))}
          </div>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11.5, color: 'var(--muted)' }}>
            <span style={{ width: 6, height: 6, borderRadius: 999, background: 'var(--success)' }} />
            {Object.keys(files).length} files · live
          </span>
          <span className="spacer" />
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, color: 'var(--muted)', background: 'var(--surface-2)', border: '1px solid var(--border)', borderRadius: 999, padding: '3px 10px' }}>
            <Icon name="cpu" size={10} /> GPT-4o mini
          </span>
        </div>

        <SandpackProvider
          template="react"
          files={files}
          options={{
            externalResources: ['https://cdn.tailwindcss.com'],
            bundlerTimeOut: 120000,
            visibleFiles: Object.keys(files),
            activeFile: '/App.js',
          }}
          theme={THEME}
          style={{ height: '100%', flex: 1, minHeight: 0, display: 'flex' }}
        >
          <div style={{ flex: 1, minHeight: 0, display: 'flex', gap: 14, padding: 14 }}>
            {/* Dark code workbench */}
            {view !== 'preview' && (
              <div style={{ flex: view === 'code' ? 1 : 1.15, minWidth: 0, display: 'flex', borderRadius: 14, overflow: 'hidden', border: '1px solid #21262d', boxShadow: 'var(--shadow-md)', background: '#0d1117' }}>
                <SandpackFileExplorer autoHiddenFiles style={{ height: '100%', width: 170, flexShrink: 0, borderRight: '1px solid #21262d' }} />
                <SandpackCodeEditor showLineNumbers showTabs closableTabs={false} wrapContent style={{ height: '100%', flex: 1, minWidth: 0 }} />
              </div>
            )}
            {/* Framed live preview */}
            {view !== 'code' && (
              <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', borderRadius: 14, border: '1px solid var(--border)', boxShadow: 'var(--shadow-md)', background: 'var(--surface)', overflow: 'hidden' }}>
                <PreviewBar />
                <SandpackPreview
                  showNavigator={false} showOpenInCodeSandbox={false} showRefreshButton={false}
                  style={{ flex: 1, height: '100%', background: 'var(--surface)' }}
                />
              </div>
            )}
          </div>
        </SandpackProvider>
      </div>
    </div>
  )
}
