import { apiClient, refreshSession } from '@/lib/api/http'
import type { DeckSlide } from '@/lib/api/ai'

// Persistence for AI Design - saved designs & decks, version history, and
// Canva-style public share links. All server-backed (no localStorage).

export interface DesignProjectSummary {
  id: string
  kind: 'design' | 'deck' | string
  title: string
  style: string | null
  share_token: string | null
  created_at: string
  updated_at: string | null
}

export interface DesignProject extends DesignProjectSummary {
  prompt: string | null
  data: Record<string, unknown>
  workspace_id: string
  author_id: string | null
}

export interface DesignVersion {
  id: string
  label: string
  note: string | null
  created_at: string
}
export interface DesignVersionDetail extends DesignVersion {
  data: Record<string, unknown>
}

export const listProjects = (workspaceId: string, kind?: 'design' | 'deck') =>
  apiClient<DesignProjectSummary[]>(`/design/projects?workspace_id=${workspaceId}${kind ? `&kind=${kind}` : ''}`)

export const getProject = (id: string) => apiClient<DesignProject>(`/design/projects/${id}`)

export const createProject = (workspaceId: string, body: {
  kind: string; title: string; prompt?: string | null; style?: string | null; data: unknown; version_label?: string
}) => apiClient<DesignProject>(`/design/projects?workspace_id=${workspaceId}`, { method: 'POST', body: JSON.stringify(body) })

export const updateProject = (id: string, body: {
  title?: string; prompt?: string | null; style?: string | null; data?: unknown; snapshot_label?: string; snapshot_note?: string
}) => apiClient<DesignProject>(`/design/projects/${id}`, { method: 'PUT', body: JSON.stringify(body) })

export const deleteProject = (id: string) => apiClient<void>(`/design/projects/${id}`, { method: 'DELETE' })

export const listVersions = (projectId: string) =>
  apiClient<DesignVersion[]>(`/design/projects/${projectId}/versions`)

export const getVersion = (projectId: string, versionId: string) =>
  apiClient<DesignVersionDetail>(`/design/projects/${projectId}/versions/${versionId}`)

export const shareProject = (id: string) =>
  apiClient<{ share_token: string }>(`/design/projects/${id}/share`, { method: 'POST' })

export const unshareProject = (id: string) =>
  apiClient<void>(`/design/projects/${id}/share`, { method: 'DELETE' })

export interface SharedDeck { title: string; kind: string; data: Record<string, unknown> }
export const getShared = (token: string) => apiClient<SharedDeck>(`/design/shared/${token}`)

/** Render a deck to a real .pptx on the backend and return the file blob. */
export async function deckPptxBlob(workspaceId: string, title: string, slides: DeckSlide[], theme: string): Promise<Blob> {
  const body = JSON.stringify({ workspace_id: workspaceId, title, theme, slides })
  const send = () => fetch('/api/v1/design/deck/pptx', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body })
  let res = await send()
  if (res.status === 401) { const ok = await refreshSession(); if (ok) res = await send() }
  if (!res.ok) {
    let msg = 'PowerPoint export failed'
    try { const j = await res.json(); msg = j?.detail ?? msg } catch { /* non-JSON */ }
    throw new Error(msg)
  }
  return res.blob()
}
