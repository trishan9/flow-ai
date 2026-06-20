import { apiClient, refreshSession } from '@/lib/api/http'

export interface WorkspaceFile {
  id: string
  name: string
  url: string
  content_type: string | null
  size: number
  workspace_id: string
  uploaded_by: string | null
  created_at: string
}

export function listFiles(workspaceId: string): Promise<WorkspaceFile[]> {
  return apiClient<WorkspaceFile[]>(`/files?workspace_id=${workspaceId}`)
}

export function deleteFile(id: string): Promise<void> {
  return apiClient<void>(`/files/${id}`, { method: 'DELETE' })
}

/** Multipart upload - bypasses apiClient's JSON Content-Type but keeps refresh-on-401. */
export async function uploadWorkspaceFile(workspaceId: string, file: File): Promise<WorkspaceFile> {
  const form = new FormData()
  form.append('file', file)
  const send = () =>
    fetch(`/api/v1/files?workspace_id=${workspaceId}`, {
      method: 'POST',
      credentials: 'include',
      body: form,
    })
  let res = await send()
  if (res.status === 401) {
    const refreshed = await refreshSession()
    if (refreshed) res = await send()
  }
  if (!res.ok) {
    let msg = 'Upload failed'
    try { const body = await res.json(); msg = body?.detail ?? body?.message ?? msg } catch { /* ignore */ }
    throw new Error(msg)
  }
  return res.json() as Promise<WorkspaceFile>
}

export function fmtSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}
