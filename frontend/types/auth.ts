export type UserPreferences = {
  timezone?: string
  locale?: string
  region?: string
  [key: string]: unknown
}

export type User = {
  id: string
  email: string
  name: string | null
  is_verified: boolean
  is_superadmin?: boolean
  avatar_url: string | null
  cover_url?: string | null
  job_title?: string | null
  bio?: string | null
  location?: string | null
  preferences?: UserPreferences
  created_at: string
}

export type AuthResponse = {
  user: User
  message?: string
}
