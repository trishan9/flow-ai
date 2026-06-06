import { apiClient } from '@/lib/api/http'

/** Another workspace member's public profile - a colleague card, never an
 *  admin view. The server enforces that both parties share the workspace. */
export interface PublicProfile {
  id: string
  name: string | null
  email: string | null
  avatar_url: string | null
  cover_url: string | null
  job_title: string | null
  bio: string | null
  location: string | null
  role: string | null
  joined_at: string | null
  open_tasks: number
  completed_tasks: number
  is_self: boolean
}

export function getMemberProfile(userId: string, workspaceId: string): Promise<PublicProfile> {
  return apiClient<PublicProfile>(`/users/${userId}/profile?workspace_id=${workspaceId}`)
}
