import { apiClient } from '@/lib/api/http'

// Google Drive integration - real OAuth (drive.readonly) + workspace-shared
// file links so the whole team sees the same synced list.

export interface DriveFile {
  id: string
  name: string
  mime_type: string | null
  web_view_link: string | null
  icon_link: string | null
  modified_time: string | null
  size?: string | null
  owner?: string | null
}

export interface DriveLink {
  id: string
  file_id: string
  name: string
  mime_type: string | null
  web_view_link: string | null
  icon_link: string | null
  modified_time: string | null
  linked_by: string | null
  created_at: string | null
  is_google_doc: boolean
}

export const GOOGLE_DOC_MIME = 'application/vnd.google-apps.document'

export function gdriveStatus(): Promise<{ connected: boolean; account_label?: string | null }> {
  return apiClient<{ connected: boolean; account_label?: string | null }>('/gdrive/status')
}

export function gdriveDisconnect(): Promise<void> {
  return apiClient<void>('/gdrive/connection', { method: 'DELETE' })
}

/** Browser navigation target that starts the Drive OAuth consent flow. */
export function gdriveConnectUrl(next: string): string {
  return `/api/v1/gdrive/connect?next=${encodeURIComponent(next)}`
}

export function gdriveSearch(q?: string): Promise<DriveFile[]> {
  return apiClient<DriveFile[]>(`/gdrive/files${q ? `?q=${encodeURIComponent(q)}` : ''}`)
}

export function gdriveLinks(workspaceId: string): Promise<DriveLink[]> {
  return apiClient<DriveLink[]>(`/gdrive/links?workspace_id=${workspaceId}`)
}

export function gdriveLink(workspaceId: string, f: DriveFile): Promise<DriveLink> {
  return apiClient<DriveLink>(`/gdrive/links?workspace_id=${workspaceId}`, {
    method: 'POST',
    body: JSON.stringify({
      file_id: f.id, name: f.name, mime_type: f.mime_type,
      web_view_link: f.web_view_link, icon_link: f.icon_link, modified_time: f.modified_time,
    }),
  })
}

export function gdriveUnlink(linkId: string): Promise<void> {
  return apiClient<void>(`/gdrive/links/${linkId}`, { method: 'DELETE' })
}

export function gdriveImportDoc(workspaceId: string, fileId: string): Promise<{ id: string; title: string; blocks: number }> {
  return apiClient<{ id: string; title: string; blocks: number }>(`/gdrive/import-doc?workspace_id=${workspaceId}`, {
    method: 'POST',
    body: JSON.stringify({ file_id: fileId }),
  })
}
