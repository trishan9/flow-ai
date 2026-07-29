import { refreshSession } from '@/lib/api/http'

/**
 * POST to an SSE endpoint (proxied via /api/v1) and invoke `onDelta` for each
 * `data: {"delta": "..."}` chunk until `[DONE]`. Refreshes the access token
 * once on a 401 and retries. Returns the full concatenated text.
 */
export async function streamSSE(
  path: string,
  body: unknown,
  onDelta: (text: string, full: string) => void,
  signal?: AbortSignal,
): Promise<string> {
  const send = () =>
    fetch(`/api/v1${path}`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal,
    })

  let res = await send()
  if (res.status === 401) {
    if (await refreshSession()) {
      res = await send()
    } else if (typeof window !== 'undefined') {
      window.location.href = '/login'
      throw new Error('Your session has expired. Please sign in again.')
    }
  }
  if (!res.ok || !res.body) {
    let message = res.statusText
    try {
      const b = await res.json()
      message = b?.detail ?? b?.message ?? message
    } catch {
      /* ignore */
    }
    throw new Error(message)
  }

  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let full = ''

  // eslint-disable-next-line no-constant-condition
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })

    let nl: number
    while ((nl = buffer.indexOf('\n')) !== -1) {
      const line = buffer.slice(0, nl).trimEnd()
      buffer = buffer.slice(nl + 1)
      if (!line.startsWith('data:')) continue
      const payload = line.slice(5).trim()
      if (payload === '[DONE]') return full
      let obj: { delta?: string; error?: string }
      try {
        obj = JSON.parse(payload)
      } catch {
        continue /* ignore malformed keep-alive lines */
      }
      // A distinct error frame: surface it as a thrown error so callers show an
      // error state instead of treating the message as generated content.
      if (obj.error) throw new Error(obj.error)
      const delta = obj.delta ?? ''
      if (delta) {
        full += delta
        onDelta(delta, full)
      }
    }
  }
  return full
}
