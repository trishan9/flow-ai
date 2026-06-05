import { apiClient } from '@/lib/api/http'

export interface Notification {
  id: string
  type: string
  title: string
  body: string | null
  is_read: boolean
  actor_id: string | null
  created_at: string
}

export function listNotifications(workspaceId: string, opts: { type?: string; unread?: boolean } = {}): Promise<Notification[]> {
  const usp = new URLSearchParams({ workspace_id: workspaceId })
  if (opts.type) usp.set('type', opts.type)
  if (opts.unread) usp.set('unread', 'true')
  return apiClient<Notification[]>(`/notifications?${usp.toString()}`)
}

export function markRead(id: string): Promise<Notification> {
  return apiClient<Notification>(`/notifications/${id}/read`, { method: 'PATCH' })
}

export function markAllRead(workspaceId: string): Promise<{ message: string }> {
  return apiClient(`/notifications/read-all?workspace_id=${workspaceId}`, { method: 'POST' })
}
