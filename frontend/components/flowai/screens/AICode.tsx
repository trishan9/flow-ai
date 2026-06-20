'use client'

// AI Code - a real in-browser IDE: CodeMirror editor (syntax highlighting,
// autocomplete, multi-language), a genuine code runner (JavaScript in a
// sandboxed Web Worker, Python via Pyodide/CPython-WASM) with a live output
// console, plus an AI assistant that streams from Gemini and can apply code
// straight into the editor (Cursor-style).

import React from 'react'
import dynamic from 'next/dynamic'
import { javascript } from '@codemirror/lang-javascript'
import { python } from '@codemirror/lang-python'
import { oneDark } from '@codemirror/theme-one-dark'
import type { EditorView } from '@codemirror/view'
import { Icon } from '@/components/flowai/primitives'
import { streamSSE } from '@/lib/api/stream'
import { useWorkspace } from '@/contexts/workspace-context'
import { runJavaScript, type RunEvent } from '@/lib/runner/jsWorker'
import { runPython } from '@/lib/runner/pyodide'
import { codeComplete, codeEditSelection } from '@/lib/api/aicode'
import { aiEditorExtensions, applyEdit } from '@/lib/codemirror/aiEditor'

// CodeMirror touches browser APIs - load it client-only.
const CodeMirror = dynamic(() => import('@uiw/react-codemirror'), {
  ssr: false,
  loading: () => <div style={{ padding: 16, color: '#52525b', fontSize: 12, fontFamily: 'var(--font-mono)' }}>Loading editor…</div>,
})

interface FileTreeFile { type: 'file'; name: string; lang: string }
interface FileTreeFolder { type: 'folder'; name: string; open?: boolean; kids: FileTreeNode[] }
type FileTreeNode = FileTreeFile | FileTreeFolder

// Runnable starter files first, then a small illustrative source tree.
const CODE_FILE_TREE: FileTreeNode[] = [
  { type: 'folder', name: 'examples', open: true, kids: [
    { type: 'file', name: 'main.js', lang: 'js' },
    { type: 'file', name: 'main.py', lang: 'py' },
  ] },
  { type: 'folder', name: 'src', open: false, kids: [
    { type: 'folder', name: 'auth', open: false, kids: [
      { type: 'file', name: 'refresh.ts', lang: 'ts' },
    ] },
    { type: 'file', name: 'App.tsx', lang: 'ts' },
  ] },
  { type: 'file', name: 'scratch.js', lang: 'js' },
]

const STARTER_JS = `// JavaScript runs in a sandboxed Web Worker. Press Run ▶ (or Ctrl/Cmd+Enter).
function fib(n) {
  return n < 2 ? n : fib(n - 1) + fib(n - 2)
}

for (let i = 0; i < 10; i++) {
  console.log("fib(" + i + ") =", fib(i))
}

const nums = [5, 3, 8, 1, 9, 2]
console.log("sorted:", [...nums].sort((a, b) => a - b))
console.log("sum:", nums.reduce((a, b) => a + b, 0))
`

const STARTER_PY = `# Real Python via Pyodide (CPython compiled to WebAssembly). Press Run ▶
def fib(n):
    return n if n < 2 else fib(n - 1) + fib(n - 2)

for i in range(10):
    print(f"fib({i}) = {fib(i)}")

nums = [5, 3, 8, 1, 9, 2]
print("sorted:", sorted(nums))
print("sum:", sum(nums))
`

const REFRESH_TS = `import { signJWT, verifyJWT } from './tokens'

export async function refreshSession(token: string) {
  const payload = await verifyJWT(token)
  if (!payload.userId) return { ok: false, reason: 'invalid-token' }
  const lock = await acquireLock(\`refresh:\${payload.userId}\`)
  try {
    const session = await rotateTokens(payload)
    return { ok: true, session }
  } finally {
    await lock.release()
  }
}
`

const STARTERS: Record<string, string> = {
  'examples/main.js': STARTER_JS,
  'examples/main.py': STARTER_PY,
  'src/auth/refresh.ts': REFRESH_TS,
  'src/App.tsx': '// A React component scratchpad.\nexport function App() {\n  return null\n}\n',
  'scratch.js': '// Scratch buffer - write anything and Run it.\nconsole.log("hello from FlowAI")\n',
}

type Lang = 'javascript' | 'typescript' | 'python' | 'text'

function langOf(file: string): Lang {
  const ext = file.split('.').pop()?.toLowerCase()
  if (ext === 'py') return 'python'
  if (ext === 'ts' || ext === 'tsx') return 'typescript'
  if (ext === 'js' || ext === 'jsx' || ext === 'mjs') return 'javascript'
  return 'text'
}

function cmExtensions(file: string) {
  const l = langOf(file)
  if (l === 'python') return [python()]
  if (l === 'javascript' || l === 'typescript') return [javascript({ jsx: true, typescript: l === 'typescript' })]
  return []
}

/** Run supports genuine execution for JavaScript and Python. */
function runnableLang(file: string): 'javascript' | 'python' | null {
  const l = langOf(file)
  return l === 'javascript' ? 'javascript' : l === 'python' ? 'python' : null
}

const LANG_LABEL: Record<Lang, string> = { javascript: 'JavaScript', typescript: 'TypeScript', python: 'Python', text: 'Plain text' }

function flattenFiles(nodes: FileTreeNode[], base: string): string[] {
  return nodes.flatMap(n => n.type === 'folder'
    ? flattenFiles(n.kids, base ? `${base}/${n.name}` : n.name)
    : [base ? `${base}/${n.name}` : n.name])
}

const CodeTreeBranch = ({ nodes, depth, base = '', activeFile, setActiveFile }: { nodes: FileTreeNode[]; depth: number; base?: string; activeFile: string; setActiveFile: (name: string) => void }) => (
  <>
    {nodes.map(n => <CodeTreeNode key={n.name + depth} node={n} depth={depth} base={base} activeFile={activeFile} setActiveFile={setActiveFile} />)}
  </>
)

const CodeTreeNode = ({ node, depth, base = '', activeFile, setActiveFile }: { node: FileTreeNode; depth: number; base?: string; activeFile: string; setActiveFile: (name: string) => void }) => {
  const [open, setOpen] = React.useState((node as FileTreeFolder).open || false)
  const pl = 8 + depth * 12
  const path = base ? `${base}/${node.name}` : node.name
  if (node.type === 'folder') {
    return (
      <>
        <div onClick={() => setOpen(o => !o)} style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '2px 8px', paddingLeft: pl, cursor: 'pointer', color: '#d4d4d8' }}
          onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,255,255,0.04)'}
          onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
          <Icon name={open ? 'chevron_d' : 'chevron_r'} size={9} style={{ color: '#71717a' }} />
          <Icon name="folder" size={11} style={{ color: open ? '#a78bfa' : '#71717a' }} />
          <span style={{ fontSize: 12.5 }}>{node.name}</span>
        </div>
        {open && <CodeTreeBranch nodes={node.kids} depth={depth + 1} base={path} activeFile={activeFile} setActiveFile={setActiveFile} />}
      </>
    )
  }
  const isActive = activeFile === path
  const langColor: Record<string, string> = { ts: '#3b82f6', js: '#f7df1e', py: '#3b82f6', json: '#f59e0b', md: '#a855f7' }
  const color = langColor[node.lang] || '#71717a'
  return (
    <div onClick={() => setActiveFile(path)} style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '2px 8px', paddingLeft: pl, cursor: 'pointer', background: isActive ? 'rgba(168,85,247,0.12)' : 'transparent', color: isActive ? '#e4e4e7' : '#a1a1aa' }}
      onMouseEnter={e => { if (!isActive) e.currentTarget.style.background = 'rgba(255,255,255,0.04)' }}
      onMouseLeave={e => { if (!isActive) e.currentTarget.style.background = 'transparent' }}>
      <span style={{ width: 10 }} />
      <span style={{ width: 10, height: 10, borderRadius: 2, background: color, flexShrink: 0 }} />
      <span style={{ flex: 1, fontSize: 12.5 }}>{node.name}</span>
    </div>
  )
}

/** Pull the first fenced code block out of an assistant message (for Apply). */
function firstCodeBlock(text: string): string | null {
  const m = text.match(/```[a-zA-Z0-9+]*\n([\s\S]*?)```/)
  return m ? m[1].replace(/\n$/, '') : null
}

const STREAM_COLOR: Record<RunEvent['stream'], string> = {
  log: '#e4e4e7', info: '#7dd3fc', warn: '#fbbf24', error: '#fca5a5', result: '#86efac', system: '#71717a',
}

export function AICodeScreen() {
  const wsId = useWorkspace().activeWorkspace?.id
  const [activeFile, setActiveFile] = React.useState<string>('examples/main.js')
  const [aiPanel, setAiPanel] = React.useState<boolean>(true)
  const [input, setInput] = React.useState<string>('')
  const [search, setSearch] = React.useState('')
  const [searchOpen, setSearchOpen] = React.useState(false)

  const [buffers, setBuffers] = React.useState<Record<string, string>>({ ...STARTERS })
  const fileContent = buffers[activeFile] ?? ''
  const setFileContent = (v: string) => setBuffers(b => ({ ...b, [activeFile]: v }))
  const openFile = (name: string) => {
    setActiveFile(name)
    setBuffers(b => (b[name] != null ? b : { ...b, [name]: `// ${name}\n` }))
  }

  // ── AI editor: ghost-text completion + Cmd/Ctrl+K inline edit ──
  const [aiComplete, setAiComplete] = React.useState(true)
  const viewRef = React.useRef<EditorView | null>(null)
  const wsRef = React.useRef<string | undefined>(wsId)
  const fileRef = React.useRef<string>(activeFile)
  React.useEffect(() => { wsRef.current = wsId; fileRef.current = activeFile }, [wsId, activeFile])
  const aiCompleteRef = React.useRef(aiComplete)
  React.useEffect(() => { aiCompleteRef.current = aiComplete }, [aiComplete])

  const [cmdk, setCmdk] = React.useState<{ from: number; to: number; text: string } | null>(null)
  const [cmdkInstruction, setCmdkInstruction] = React.useState('')
  const [cmdkBusy, setCmdkBusy] = React.useState(false)
  const [cmdkError, setCmdkError] = React.useState<string | null>(null)

  const runCmdK = async () => {
    if (!cmdk || !wsRef.current || !cmdkInstruction.trim() || cmdkBusy) return
    setCmdkBusy(true)
    setCmdkError(null)
    try {
      const { code } = await codeEditSelection(
        wsRef.current, langOf(fileRef.current), cmdk.text, cmdkInstruction.trim(), fileContent,
      )
      if (viewRef.current) applyEdit(viewRef.current, cmdk.from, cmdk.to, code)
      setCmdk(null); setCmdkInstruction('')
    } catch (e) {
      setCmdkError(e instanceof Error ? e.message : 'Edit failed')
    } finally {
      setCmdkBusy(false)
    }
  }

  const cmExtensionsAi = React.useMemo(() => aiEditorExtensions({
    fetchCompletion: async (prefix, suffix, signal) => {
      if (!wsRef.current) return ''
      const r = await codeComplete(wsRef.current, langOf(fileRef.current), prefix, suffix, signal)
      return r.completion
    },
    completionEnabled: () => aiCompleteRef.current,
    onCmdK: (sel) => { setCmdk(sel); setCmdkInstruction(''); setCmdkError(null) },
  }), [])

  // ── Runner ──
  const [output, setOutput] = React.useState<RunEvent[]>([])
  const [running, setRunning] = React.useState(false)
  const [showConsole, setShowConsole] = React.useState(true)
  const outEndRef = React.useRef<HTMLDivElement>(null)
  React.useEffect(() => { outEndRef.current?.scrollIntoView({ block: 'end' }) }, [output])

  const runLang = runnableLang(activeFile)
  const run = React.useCallback(async () => {
    if (!runLang || running) return
    setRunning(true)
    setShowConsole(true)
    setOutput([{ stream: 'system', text: `Running ${activeFile}…` }])
    const push = (e: RunEvent) => setOutput(o => [...o, e])
    const t0 = performance.now()
    try {
      if (runLang === 'javascript') await runJavaScript(fileContent, push)
      else await runPython(fileContent, push)
      push({ stream: 'system', text: `Finished in ${Math.round(performance.now() - t0)}ms` })
    } finally {
      setRunning(false)
    }
  }, [runLang, running, activeFile, fileContent])

  // ── AI assistant ──
  const [messages, setMessages] = React.useState<{ role: 'user' | 'assistant'; content: string }[]>([])
  const [streamingText, setStreamingText] = React.useState('')
  const [busy, setBusy] = React.useState(false)
  const msgEndRef = React.useRef<HTMLDivElement>(null)
  React.useEffect(() => { msgEndRef.current?.scrollIntoView({ behavior: 'smooth' }) }, [messages, streamingText])

  const send = async (preset?: string) => {
    const text = (preset ?? input).trim()
    if (!text || busy) return
    setInput('')
    const next = [...messages, { role: 'user' as const, content: text }]
    setMessages(next)
    setBusy(true)
    setStreamingText('')
    try {
      const full = await streamSSE(
        '/ai/code/chat',
        { messages: next, file_content: fileContent, file_name: activeFile, workspace_id: wsId },
        (_d, acc) => setStreamingText(acc),
      )
      setMessages(m => [...m, { role: 'assistant', content: full }])
    } catch (e) {
      setMessages(m => [...m, { role: 'assistant', content: `⚠️ ${e instanceof Error ? e.message : 'Request failed'}` }])
    } finally {
      setStreamingText('')
      setBusy(false)
    }
  }

  const applyToEditor = (code: string) => {
    setFileContent(code)
    setOutput([{ stream: 'system', text: 'Applied AI code to the editor.' }])
  }

  const files = flattenFiles(CODE_FILE_TREE, '')

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, background: '#0E1115', color: '#e4e4e7' }}
      onKeyDown={e => { if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') { e.preventDefault(); run() } }}>
      <div style={{ height: 44, padding: '0 14px', borderBottom: '1px solid #1F2530', display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
        <div style={{ width: 24, height: 24, borderRadius: 7, background: 'var(--ai-grad)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="sparkles" size={12} style={{ color: 'white' }} />
        </div>
        <span style={{ fontWeight: 600, fontSize: 13 }}>AI Code</span>
        <span style={{ fontSize: 11.5, color: '#71717a', fontFamily: 'var(--font-mono)' }}>editor · run · assistant</span>
        <span style={{ flex: 1 }} />
        <button onClick={run} disabled={!runLang || running} title={runLang ? 'Run (Ctrl/Cmd+Enter)' : 'Run supports JavaScript and Python files'}
          style={{ height: 28, padding: '0 12px', borderRadius: 6, fontSize: 11.5, fontWeight: 600, background: runLang && !running ? 'var(--primary)' : '#16161A', color: runLang && !running ? '#fff' : '#52525b', border: 'none', display: 'inline-flex', alignItems: 'center', gap: 5, cursor: runLang && !running ? 'pointer' : 'default' }}>
          {running ? <span className="spinner" style={{ borderTopColor: 'white' }} /> : <Icon name="play" size={11} />} {running ? 'Running' : 'Run'}
        </button>
        <button onClick={() => setAiPanel(o => !o)} style={{ height: 28, padding: '0 10px', borderRadius: 6, fontSize: 11.5, background: aiPanel ? 'rgba(168,85,247,0.15)' : 'transparent', border: `1px solid ${aiPanel ? 'rgba(168,85,247,0.4)' : '#27272a'}`, color: aiPanel ? '#a855f7' : '#a1a1aa', display: 'inline-flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}>
          <Icon name="sparkles" size={11} /> Assistant
        </button>
      </div>

      <div style={{ flex: 1, display: 'grid', gridTemplateColumns: `210px 1fr${aiPanel ? ' 380px' : ''}`, minHeight: 0 }}>
        {/* File tree */}
        <div style={{ borderRight: '1px solid #1F2530', display: 'flex', flexDirection: 'column', minHeight: 0, background: '#0B0E12' }}>
          <div style={{ padding: '8px 12px', borderBottom: '1px solid #1F2530', display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 10.5, fontWeight: 600, color: '#71717a', textTransform: 'uppercase', letterSpacing: '0.06em', flex: 1 }}>Explorer</span>
            <button style={{ color: searchOpen ? '#a855f7' : '#52525b', cursor: 'pointer' }} onClick={() => { setSearchOpen(o => !o); if (searchOpen) setSearch('') }}><Icon name="search" size={12} /></button>
          </div>
          {searchOpen && (
            <div style={{ padding: '6px 10px', borderBottom: '1px solid #1F2530' }}>
              <input autoFocus value={search} onChange={e => setSearch(e.target.value)} placeholder="Filter files…"
                style={{ width: '100%', background: '#0E1115', border: '1px solid #1F2530', borderRadius: 6, padding: '4px 8px', fontSize: 11.5, color: '#e4e4e7', outline: 'none', fontFamily: 'var(--font-mono)' }} />
            </div>
          )}
          <div style={{ flex: 1, overflowY: 'auto', padding: '6px 0', fontSize: 12.5 }}>
            {search
              ? files.filter(f => f.toLowerCase().includes(search.toLowerCase())).map(f => (
                <div key={f} onClick={() => openFile(f)} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '3px 12px', cursor: 'pointer', color: activeFile === f ? '#e4e4e7' : '#a1a1aa', background: activeFile === f ? 'rgba(168,85,247,0.12)' : 'transparent', fontSize: 12 }}>
                  <Icon name="code" size={10} style={{ color: '#52525b' }} /> {f}
                </div>
              ))
              : <CodeTreeBranch nodes={CODE_FILE_TREE} depth={0} activeFile={activeFile} setActiveFile={openFile} />}
          </div>
          <div style={{ borderTop: '1px solid #1F2530', padding: '10px 12px', fontSize: 11.5, color: '#71717a', lineHeight: 1.5 }}>
            JavaScript runs in a sandboxed worker; Python runs on Pyodide (CPython&nbsp;· WASM).
          </div>
        </div>

        {/* Editor + console */}
        <div style={{ display: 'flex', flexDirection: 'column', minHeight: 0, minWidth: 0 }}>
          <div style={{ height: 34, borderBottom: '1px solid #1F2530', display: 'flex', alignItems: 'center', background: '#0B0E12', flexShrink: 0, paddingRight: 8 }}>
            <div style={{ padding: '0 14px', height: '100%', display: 'inline-flex', alignItems: 'center', gap: 6, borderRight: '1px solid #1F2530', fontSize: 12, background: '#0E1115', color: '#e4e4e7', borderBottom: '2px solid var(--primary)' }}>
              <Icon name="code" size={11} style={{ color: 'var(--primary)' }} />
              {activeFile.split('/').pop()}
            </div>
            <span style={{ flex: 1 }} />
            <span style={{ fontSize: 10, color: '#52525b', fontFamily: 'var(--font-mono)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <kbd style={{ padding: '1px 5px', borderRadius: 4, background: '#16161A', border: '1px solid #27272a', color: '#a1a1aa' }}>⌘K</kbd> edit
              <kbd style={{ padding: '1px 5px', borderRadius: 4, background: '#16161A', border: '1px solid #27272a', color: '#a1a1aa', marginLeft: 4 }}>Tab</kbd> accept
            </span>
            <button onClick={() => setAiComplete(v => !v)} title="Toggle AI autocomplete (ghost text)"
              style={{ fontSize: 10.5, padding: '3px 8px', borderRadius: 5, marginLeft: 8, display: 'inline-flex', alignItems: 'center', gap: 4, background: aiComplete ? 'rgba(168,85,247,0.15)' : '#16161A', border: `1px solid ${aiComplete ? 'rgba(168,85,247,0.4)' : '#27272a'}`, color: aiComplete ? '#c084fc' : '#71717a', cursor: 'pointer' }}>
              <Icon name="sparkles" size={9} /> AI complete
            </button>
            <span style={{ fontSize: 10.5, color: '#71717a', fontFamily: 'var(--font-mono)', padding: '2px 8px', borderRadius: 5, background: '#16161A', border: '1px solid #27272a', marginLeft: 8 }}>{LANG_LABEL[langOf(activeFile)]}</span>
          </div>

          <div style={{ flex: 1, minHeight: 0, overflow: 'auto', background: '#282c34', position: 'relative' }}>
            <CodeMirror
              value={fileContent}
              height="100%"
              theme={oneDark}
              extensions={[...cmExtensions(activeFile), ...cmExtensionsAi]}
              onChange={setFileContent}
              onCreateEditor={(view) => { viewRef.current = view }}
              basicSetup={{ lineNumbers: true, highlightActiveLine: true, bracketMatching: true, closeBrackets: true, autocompletion: true, foldGutter: true, highlightActiveLineGutter: true }}
              style={{ fontSize: 13, height: '100%' }}
            />

            {/* Cmd/Ctrl+K inline AI edit prompt */}
            {cmdk && (
              <div style={{ position: 'absolute', top: 10, left: '50%', transform: 'translateX(-50%)', width: 480, maxWidth: 'calc(100% - 24px)', background: '#0E1115', border: '1px solid rgba(168,85,247,0.5)', borderRadius: 10, boxShadow: '0 12px 40px rgba(0,0,0,0.5)', zIndex: 10, padding: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 8, fontSize: 11.5, color: '#a855f7', fontWeight: 600 }}>
                  <Icon name="sparkles" size={12} /> Edit {cmdk.from === cmdk.to ? 'line' : `${cmdk.text.length} chars`} with AI
                  <span style={{ flex: 1 }} />
                  <button onClick={() => setCmdk(null)} style={{ color: '#71717a', cursor: 'pointer' }}><Icon name="x" size={12} /></button>
                </div>
                <input autoFocus value={cmdkInstruction} onChange={e => setCmdkInstruction(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); runCmdK() } if (e.key === 'Escape') setCmdk(null) }}
                  placeholder="e.g. add error handling, convert to async, add types…"
                  style={{ width: '100%', background: '#16161A', border: '1px solid #27272a', borderRadius: 7, padding: '8px 10px', fontSize: 12.5, color: '#e4e4e7', outline: 'none', fontFamily: 'var(--font-mono)' }} />
                {cmdkError && <div style={{ fontSize: 11.5, color: '#fca5a5', marginTop: 6 }}>{cmdkError}</div>}
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8 }}>
                  <span style={{ fontSize: 10.5, color: '#52525b' }}>Enter to apply · Esc to cancel</span>
                  <span style={{ flex: 1 }} />
                  <button onClick={runCmdK} disabled={!cmdkInstruction.trim() || cmdkBusy}
                    style={{ padding: '5px 12px', borderRadius: 6, fontSize: 11.5, fontWeight: 600, background: cmdkInstruction.trim() && !cmdkBusy ? 'var(--ai-grad)' : '#16161A', color: cmdkInstruction.trim() && !cmdkBusy ? 'white' : '#52525b', border: 0, display: 'inline-flex', alignItems: 'center', gap: 5, cursor: cmdkInstruction.trim() && !cmdkBusy ? 'pointer' : 'default' }}>
                    {cmdkBusy ? <span className="spinner" style={{ borderTopColor: 'white' }} /> : <Icon name="sparkles" size={11} />} {cmdkBusy ? 'Editing…' : 'Apply edit'}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Output console */}
          <div style={{ borderTop: '1px solid #1F2530', background: '#0A0A0C', flexShrink: 0 }}>
            <div style={{ height: 30, padding: '0 12px', display: 'flex', alignItems: 'center', gap: 10, fontSize: 11, color: '#71717a', fontFamily: 'var(--font-mono)' }}>
              <button onClick={() => setShowConsole(s => !s)} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: '#a1a1aa', cursor: 'pointer' }}>
                <Icon name={showConsole ? 'chevron_d' : 'chevron_r'} size={10} /> Output
              </button>
              {output.length > 0 && <span style={{ color: '#52525b' }}>{output.length} lines</span>}
              <span style={{ flex: 1 }} />
              <button onClick={() => setOutput([])} disabled={output.length === 0} style={{ color: output.length ? '#a1a1aa' : '#3f3f46', cursor: output.length ? 'pointer' : 'default', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <Icon name="trash" size={10} /> Clear
              </button>
            </div>
            {showConsole && (
              <div style={{ height: 168, overflowY: 'auto', padding: '4px 12px 10px', fontFamily: 'var(--font-mono)', fontSize: 12, lineHeight: 1.6 }}>
                {output.length === 0 && <div style={{ color: '#3f3f46' }}>Press Run to execute {runLang ? activeFile.split('/').pop() : 'a JavaScript or Python file'}.</div>}
                {output.map((e, i) => (
                  <div key={i} style={{ whiteSpace: 'pre-wrap', color: STREAM_COLOR[e.stream], fontStyle: e.stream === 'system' ? 'italic' : 'normal' }}>
                    {e.stream === 'error' ? '✖ ' : e.stream === 'result' ? '⇒ ' : ''}{e.text}
                  </div>
                ))}
                <div ref={outEndRef} />
              </div>
            )}
          </div>
        </div>

        {/* AI Panel */}
        {aiPanel && (
          <div style={{ borderLeft: '1px solid #1F2530', display: 'flex', flexDirection: 'column', minHeight: 0, background: '#0A0A0C' }}>
            <div style={{ padding: '10px 14px', borderBottom: '1px solid #1F2530', display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
              <div style={{ width: 24, height: 24, borderRadius: 7, background: 'var(--ai-grad)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="sparkles" size={12} style={{ color: 'white' }} />
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 13, fontWeight: 600 }}>Assistant</div>
                <div style={{ fontSize: 10.5, color: '#71717a' }}>{activeFile.split('/').pop()} · Gemini 2.5 Flash</div>
              </div>
              <button onClick={() => setAiPanel(false)} style={{ color: '#71717a', padding: 4 }}><Icon name="x" size={12} /></button>
            </div>

            <div style={{ flex: 1, overflowY: 'auto', padding: 12, display: 'flex', flexDirection: 'column', gap: 10, minHeight: 0 }}>
              {messages.length === 0 && !busy && (
                <div style={{ margin: 'auto', textAlign: 'center', color: '#52525b', fontSize: 12, padding: '24px 12px' }}>
                  <Icon name="sparkles" size={20} style={{ color: '#a855f7', marginBottom: 8 }} />
                  <div>Ask about <span style={{ color: '#a1a1aa' }}>{activeFile.split('/').pop()}</span> - explain, find bugs, refactor, generate tests, or write code to run.</div>
                </div>
              )}
              {messages.map((m, i) => {
                if (m.role === 'user') {
                  return <div key={i} style={{ alignSelf: 'flex-end', maxWidth: '88%', padding: '8px 12px', borderRadius: 10, background: '#1F2530', color: '#e4e4e7', fontSize: 12.5, lineHeight: 1.55, whiteSpace: 'pre-wrap' }}>{m.content}</div>
                }
                const code = firstCodeBlock(m.content)
                return (
                  <div key={i} style={{ padding: 12, borderRadius: 10, background: '#0E1115', border: '1px solid #1F2530' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                      <div style={{ width: 18, height: 18, borderRadius: 5, background: 'var(--ai-grad)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="sparkles" size={9} style={{ color: 'white' }} /></div>
                      <span style={{ fontSize: 11.5, fontWeight: 600 }}>FlowAI</span>
                      <span style={{ flex: 1 }} />
                      {code && (
                        <button onClick={() => applyToEditor(code)} style={{ fontSize: 10.5, padding: '2px 8px', borderRadius: 5, background: 'rgba(21,128,61,0.18)', color: '#4ade80', border: '1px solid rgba(21,128,61,0.4)', display: 'inline-flex', alignItems: 'center', gap: 4, cursor: 'pointer' }}>
                          <Icon name="check" size={9} /> Apply to editor
                        </button>
                      )}
                    </div>
                    <div style={{ fontSize: 12.5, lineHeight: 1.6, color: '#d4d4d8', whiteSpace: 'pre-wrap' }}>{m.content}</div>
                  </div>
                )
              })}
              {busy && (
                <div style={{ padding: 12, borderRadius: 10, background: '#0E1115', border: '1px solid #1F2530' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                    <div style={{ width: 18, height: 18, borderRadius: 5, background: 'var(--ai-grad)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="sparkles" size={9} style={{ color: 'white' }} /></div>
                    <span style={{ fontSize: 11.5, fontWeight: 600 }}>FlowAI</span>
                    <span className="typing-dots" style={{ marginLeft: 6, color: '#a855f7' }}><span /><span /><span /></span>
                  </div>
                  <div style={{ fontSize: 12.5, lineHeight: 1.6, color: '#d4d4d8', whiteSpace: 'pre-wrap' }}>{streamingText}<span className="caret" style={{ color: '#a855f7' }}>▍</span></div>
                </div>
              )}
              <div ref={msgEndRef} />
            </div>

            <div style={{ padding: 12, flexShrink: 0, borderTop: '1px solid #1F2530' }}>
              <div style={{ display: 'flex', gap: 5, marginBottom: 8, flexWrap: 'wrap' }}>
                {[
                  ['Explain', 'Explain what this file does.'],
                  ['Find bugs', 'Review this file and list any bugs or edge cases.'],
                  ['Generate tests', 'Write unit tests for this file.'],
                  ['Refactor', 'Refactor this file and return the full updated code in one code block.'],
                ].map(([label, q]) => (
                  <button key={label} disabled={busy} onClick={() => send(q)} style={{ padding: '3px 8px', borderRadius: 5, background: '#13171E', color: '#a1a1aa', border: '1px solid #27272a', fontSize: 10.5, cursor: busy ? 'default' : 'pointer' }}
                    onMouseEnter={e => { if (!busy) e.currentTarget.style.background = '#1F2530' }}
                    onMouseLeave={e => e.currentTarget.style.background = '#13171E'}>{label}</button>
                ))}
              </div>
              <div style={{ background: '#0E1115', border: '1px solid #2A2A30', borderRadius: 10, padding: 10 }}>
                <textarea value={input} onChange={e => setInput(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send() } }}
                  rows={2} placeholder="Ask anything, or ask it to write code…"
                  style={{ width: '100%', background: 'transparent', color: '#e4e4e7', fontSize: 12.5, outline: 'none', resize: 'none', border: 0, lineHeight: 1.55 }}
                />
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 6 }}>
                  <span style={{ fontSize: 11, color: '#a1a1aa', padding: '3px 8px', borderRadius: 5, border: '1px solid #27272a', display: 'inline-flex', alignItems: 'center', gap: 4, background: '#16161A' }}>
                    <Icon name="cpu" size={9} /> Gemini 2.5 Flash
                  </span>
                  <span style={{ flex: 1 }} />
                  <button onClick={() => send()} disabled={!input.trim() || busy} style={{ padding: '5px 12px', borderRadius: 6, fontSize: 11.5, fontWeight: 500, background: input.trim() && !busy ? 'var(--ai-grad)' : '#16161A', color: input.trim() && !busy ? 'white' : '#52525b', display: 'inline-flex', alignItems: 'center', gap: 4, border: 0, cursor: input.trim() && !busy ? 'pointer' : 'default' }}>
                    <Icon name="send" size={10} /> Send
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
