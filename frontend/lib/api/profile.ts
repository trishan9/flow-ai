import type { User } from '@/types/auth'
import { apiClient } from '@/lib/api/http'

export type ProfileUpdate = {
  name?: string
  avatar_url?: string | null
  cover_url?: string | null
  job_title?: string | null
  bio?: string | null
  location?: string | null
  timezone?: string
  locale?: string
  region?: string
}

/** Read the signed-in user (client-side). */
export async function getMeClient(): Promise<User> {
  return apiClient<User>('/auth/me')
}

/** Update the signed-in user's profile. */
export async function updateProfile(data: ProfileUpdate): Promise<User> {
  return apiClient<User>('/auth/me', {
    method: 'PATCH',
    body: JSON.stringify(data),
  })
}
