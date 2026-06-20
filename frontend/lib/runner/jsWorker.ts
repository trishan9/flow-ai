// Sandboxed JavaScript runner. The user's code executes inside a Web Worker
// (its own global scope, no DOM, no access to the page), with console.* and
// uncaught errors streamed back as structured output events. A hard timeout
// terminates runaway code.

export interface RunEvent {
  stream: 'log' | 'info' | 'warn' | 'error' | 'result' | 'system'
  text: string
}

const WORKER_SOURCE = `
self.onmessage = (e) => {
  const code = e.data
  const send = (stream, args) => {
    const text = args.map((a) => {
      if (typeof a === 'string') return a
      try { return JSON.stringify(a, null, 2) } catch { return String(a) }
    }).join(' ')
    self.postMessage({ stream, text })
  }
  const console = {
    log: (...a) => send('log', a),
    info: (...a) => send('info', a),
    warn: (...a) => send('warn', a),
    error: (...a) => send('error', a),
    debug: (...a) => send('log', a),
  }
  ;(async () => {
    try {
      const fn = new Function('console', 'return (async () => {' + code + '\\n})()')
      const result = await fn(console)
      if (result !== undefined) send('result', [result])
      self.postMessage({ stream: 'system', text: '__DONE__' })
    } catch (err) {
      send('error', [err && err.stack ? err.stack : String(err)])
      self.postMessage({ stream: 'system', text: '__DONE__' })
    }
  })()
}
`

/** Run JS code, streaming output via onEvent. Resolves when finished/timed out. */
export function runJavaScript(
  code: string,
  onEvent: (e: RunEvent) => void,
  timeoutMs = 8000,
): Promise<void> {
  return new Promise((resolve) => {
    let blobUrl: string | null = null
    let worker: Worker | null = null
    let done = false

    const finish = (systemMsg?: string) => {
      if (done) return
      done = true
      if (systemMsg) onEvent({ stream: 'system', text: systemMsg })
      clearTimeout(timer)
      worker?.terminate()
      if (blobUrl) URL.revokeObjectURL(blobUrl)
      resolve()
    }

    const timer = setTimeout(() => finish(`Execution timed out after ${timeoutMs / 1000}s (possible infinite loop).`), timeoutMs)

    try {
      blobUrl = URL.createObjectURL(new Blob([WORKER_SOURCE], { type: 'application/javascript' }))
      worker = new Worker(blobUrl)
      worker.onmessage = (e: MessageEvent<RunEvent>) => {
        if (e.data.stream === 'system' && e.data.text === '__DONE__') return finish()
        onEvent(e.data)
      }
      worker.onerror = (e) => { onEvent({ stream: 'error', text: e.message || 'Worker error' }); finish() }
      worker.postMessage(code)
    } catch (err) {
      onEvent({ stream: 'error', text: err instanceof Error ? err.message : String(err) })
      finish()
    }
  })
}
