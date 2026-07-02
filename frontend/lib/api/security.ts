import { apiClient } from '@/lib/api/http'

export interface Session {
  id: string
  device: string | null
  ip: string | null
  last_seen_at: string
  created_at: string
  current: boolean
}

export interface AuditEvent {
  id: string
  verb: string
  summary: string
  meta: Record<string, unknown>
  actor_id: string | null
  created_at: string
}

/** Change the signed-in user's password (verifies the current one server-side). */
export const changePassword = (current_password: string, new_password: string) =>
  apiClient<{ message: string }>('/auth/change-password', {
    method: 'POST',
    body: JSON.stringify({ current_password, new_password }),
  })

export interface ConnectedAccount {
  id: string
  provider: string        // google | github | gdrive
  account_label: string | null
  connected_at: string | null
}

export const getConnectedAccounts = () => apiClient<ConnectedAccount[]>('/auth/connected-accounts')

export const getSessions = () => apiClient<Session[]>('/auth/sessions')
export const revokeSession = (id: string) => apiClient<void>(`/auth/sessions/${id}`, { method: 'DELETE' })
export const revokeOtherSessions = () => apiClient<{ message: string }>('/auth/sessions/revoke-others', { method: 'POST' })

// The audit log reuses the workspace activity feed.
export const getAuditLog = (workspaceId: string) =>
  apiClient<AuditEvent[]>(`/activity?workspace_id=${workspaceId}&limit=30`)
