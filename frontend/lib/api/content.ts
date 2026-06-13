import { apiClient } from '@/lib/api/http'

// The AI Content Studio's saved library - written drafts and voice scripts that
// the user chose to keep. Fully persisted server-side (no localStorage).

export interface ContentItem {
  id: string
  title: string
  body: string
  kind: string // 'text' | 'voice'
  template: string | null
  tone: string | null
  length: string | null
  audience: string | null
  word_count: number
  meta: Record<string, unknown>
  workspace_id: string
  author_id: string | null
  created_at: string
  updated_at: string | null
}

export interface SaveContentInput {
  title: string
  body: string
  kind?: string
  template?: string | null
  tone?: string | null
  length?: string | null
  audience?: string | null
  meta?: Record<string, unknown>
}

export const listContentItems = (workspaceId: string, kind?: string) =>
  apiClient<ContentItem[]>(`/ai/content/items?workspace_id=${workspaceId}${kind ? `&kind=${encodeURIComponent(kind)}` : ''}`)

export const saveContentItem = (workspaceId: string, data: SaveContentInput) =>
  apiClient<ContentItem>(`/ai/content/items?workspace_id=${workspaceId}`, {
    method: 'POST',
    body: JSON.stringify(data),
  })

export const deleteContentItem = (id: string) =>
  apiClient<void>(`/ai/content/items/${id}`, { method: 'DELETE' })
