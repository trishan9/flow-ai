import { apiClient } from '@/lib/api/http'

export interface Doc {
  id: string
  title: string
  content: Record<string, unknown>
  icon: string | null
  position: number
  share_token: string | null
  workspace_id: string
  parent_id: string | null
  author_id: string | null
  created_at: string
  updated_at: string | null
}

export interface DocInput {
  title?: string
  content?: Record<string, unknown>
  icon?: string | null
  parent_id?: string | null
  position?: number
}

export function listDocs(workspaceId: string): Promise<Doc[]> {
  return apiClient<Doc[]>(`/docs?workspace_id=${workspaceId}`)
}

export function getDoc(id: string): Promise<Doc> {
  return apiClient<Doc>(`/docs/${id}`)
}

export function createDoc(workspaceId: string, data: DocInput = {}): Promise<Doc> {
  return apiClient<Doc>(`/docs?workspace_id=${workspaceId}`, {
    method: 'POST',
    body: JSON.stringify(data),
  })
}

export function updateDoc(id: string, data: DocInput): Promise<Doc> {
  return apiClient<Doc>(`/docs/${id}`, { method: 'PATCH', body: JSON.stringify(data) })
}

export function deleteDoc(id: string): Promise<void> {
  return apiClient<void>(`/docs/${id}`, { method: 'DELETE' })
}

// ── Publish to web ───────────────────────────────────────────────────────────

export const publishDoc = (id: string) =>
  apiClient<{ share_token: string }>(`/docs/${id}/share`, { method: 'POST' })

export const unpublishDoc = (id: string) =>
  apiClient<void>(`/docs/${id}/share`, { method: 'DELETE' })

export interface PublicDoc {
  title: string
  icon: string | null
  content: Record<string, unknown>
  updated_at: string | null
}

/** Read-only fetch of a published doc - no auth required. */
export const getSharedDoc = (token: string) => apiClient<PublicDoc>(`/docs/shared/${token}`)

// ── Per-document access + comments ───────────────────────────────────────────

export type DocRole = 'view' | 'comment' | 'edit'

export interface DocCollaborator { user_id: string; role: DocRole }

export interface DocAccess {
  visibility: 'workspace' | 'restricted'
  owner_id: string | null
  my_role: DocRole | null
  collaborators: DocCollaborator[]
}

export const getDocAccess = (id: string) => apiClient<DocAccess>(`/docs/${id}/access`)

export const setDocVisibility = (id: string, visibility: 'workspace' | 'restricted') =>
  apiClient<{ visibility: string }>(`/docs/${id}/visibility`, { method: 'PUT', body: JSON.stringify({ visibility }) })

export const setDocCollaborator = (id: string, userId: string, role: DocRole) =>
  apiClient<DocCollaborator>(`/docs/${id}/collaborators`, { method: 'PUT', body: JSON.stringify({ user_id: userId, role }) })

export const removeDocCollaborator = (id: string, userId: string) =>
  apiClient<void>(`/docs/${id}/collaborators/${userId}`, { method: 'DELETE' })

export interface DocComment {
  id: string
  author_id: string | null
  body: string
  block_id: string | null
  resolved: boolean
  created_at: string
}

export const listDocComments = (id: string) => apiClient<DocComment[]>(`/docs/${id}/comments`)

export const addDocComment = (id: string, body: string, blockId?: string | null) =>
  apiClient<DocComment>(`/docs/${id}/comments`, { method: 'POST', body: JSON.stringify({ body, block_id: blockId ?? null }) })

export const resolveDocComment = (id: string, commentId: string, resolved: boolean) =>
  apiClient<DocComment>(`/docs/${id}/comments/${commentId}?resolved=${resolved}`, { method: 'PATCH' })

export const deleteDocComment = (id: string, commentId: string) =>
  apiClient<void>(`/docs/${id}/comments/${commentId}`, { method: 'DELETE' })
