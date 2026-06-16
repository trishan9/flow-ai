// Real Python execution in the browser via Pyodide (CPython compiled to WASM).
// Pyodide is loaded once from the official CDN on first run (~6MB), then cached
// by the browser. stdout/stderr are captured and streamed; exceptions surface
// with a real Python traceback.

import type { RunEvent } from '@/lib/runner/jsWorker'

const PYODIDE_VERSION = 'v0.28.3'
const PYODIDE_CDN = `https://cdn.jsdelivr.net/pyodide/${PYODIDE_VERSION}/full/`

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Pyodide = any

declare global {
  interface Window {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    loadPyodide?: (opts: { indexURL: string }) => Promise<Pyodide>
  }
}

let pyodidePromise: Promise<Pyodide> | null = null

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    if (document.querySelector(`script[src="${src}"]`)) return resolve()
    const s = document.createElement('script')
    s.src = src
    s.onload = () => resolve()
    s.onerror = () => reject(new Error('Failed to load the Python runtime.'))
    document.head.appendChild(s)
  })
}

async function getPyodide(onEvent: (e: RunEvent) => void): Promise<Pyodide> {
  if (!pyodidePromise) {
    pyodidePromise = (async () => {
      onEvent({ stream: 'system', text: 'Loading Python runtime (first run only)…' })
      await loadScript(`${PYODIDE_CDN}pyodide.js`)
      if (!window.loadPyodide) throw new Error('Python runtime unavailable.')
      const py = await window.loadPyodide({ indexURL: PYODIDE_CDN })
      onEvent({ stream: 'system', text: 'Python ready.' })
      return py
    })().catch((e) => { pyodidePromise = null; throw e })
  }
  return pyodidePromise
}

/** Run Python code, streaming stdout/stderr via onEvent. */
export async function runPython(code: string, onEvent: (e: RunEvent) => void): Promise<void> {
  let py: Pyodide
  try {
    py = await getPyodide(onEvent)
  } catch (e) {
    onEvent({ stream: 'error', text: e instanceof Error ? e.message : 'Could not start Python.' })
    return
  }

  // Route stdout/stderr line-by-line into the output panel.
  py.setStdout({ batched: (s: string) => onEvent({ stream: 'log', text: s }) })
  py.setStderr({ batched: (s: string) => onEvent({ stream: 'warn', text: s }) })

  try {
    const result = await py.runPythonAsync(code)
    if (result !== undefined && result !== null) {
      onEvent({ stream: 'result', text: String(result) })
    }
  } catch (err) {
    // Pyodide raises a JS error whose message is the Python traceback.
    onEvent({ stream: 'error', text: err instanceof Error ? err.message : String(err) })
  }
}
