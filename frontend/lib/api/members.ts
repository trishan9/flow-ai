import { apiClient } from '@/lib/api/http'

export interface Member {
  user_id: string
  role: string
  joined_at: string
  name: string | null
  email: string | null
  avatar_url: string | null
}

export function listMembers(workspaceId: string): Promise<Member[]> {
  return apiClient<Member[]>(`/workspaces/${workspaceId}/members`)
}

export function updateMemberRole(workspaceId: string, userId: string, role: string): Promise<Member> {
  return apiClient<Member>(`/workspaces/${workspaceId}/members/${userId}`, {
    method: 'PATCH',
    body: JSON.stringify({ role }),
  })
}

export function removeMember(workspaceId: string, userId: string): Promise<void> {
  return apiClient<void>(`/workspaces/${workspaceId}/members/${userId}`, { method: 'DELETE' })
}

/** Display name for a member, falling back to the email local-part. */
export function memberLabel(m: Member | undefined, fallback = 'Unassigned'): string {
  if (!m) return fallback
  return m.name || m.email?.split('@')[0] || 'Member'
}
