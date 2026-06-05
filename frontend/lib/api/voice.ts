import { apiClient } from '@/lib/api/http'
import { refreshSession } from '@/lib/api/http'

export interface Voice {
  voice_id: string
  name: string
  category: string
  preview_url?: string | null
  labels?: Record<string, string>
}

export interface VoicesResponse {
  enabled: boolean
  voices: Voice[]
}

export const listVoices = () => apiClient<VoicesResponse>('/ai/voices')

export interface VoiceSettings {
  model_id?: string
  stability?: number
  similarity_boost?: number
  style?: number
  use_speaker_boost?: boolean
  speed?: number
}

/**
 * Generate speech from text with the chosen voice and optional advanced
 * settings. Returns an object URL for an MP3 blob (remember to
 * URL.revokeObjectURL when done) plus the raw blob for download. Throws with the
 * backend's message on failure.
 */
export async function generateVoice(
  workspaceId: string,
  text: string,
  voiceId: string,
  settings: VoiceSettings = {},
): Promise<{ url: string; blob: Blob }> {
  const body = JSON.stringify({ workspace_id: workspaceId, text, voice_id: voiceId, ...settings })
  const send = () =>
    fetch('/api/v1/ai/voice', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body,
    })
  let res = await send()
  if (res.status === 401) {
    const refreshed = await refreshSession()
    if (refreshed) res = await send()
  }
  if (!res.ok) {
    let msg = 'Voice generation failed'
    try { const j = await res.json(); msg = j?.detail ?? msg } catch { /* non-JSON */ }
    throw new Error(msg)
  }
  const blob = await res.blob()
  return { url: URL.createObjectURL(blob), blob }
}
