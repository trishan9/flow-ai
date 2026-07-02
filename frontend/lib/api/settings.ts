import { apiClient } from '@/lib/api/http'

// Workspace settings (AI preferences, security toggles, integration state) are
// stored as a free-form JSON blob on the workspace and shallow-merged on PATCH.
// Notification preferences live per-user under /auth/me/preferences.

export type SettingsBlob = Record<string, unknown>

export async function getWorkspaceSettings(workspaceId: string): Promise<SettingsBlob> {
  const res = await apiClient<{ settings: SettingsBlob }>(`/workspaces/${workspaceId}/settings`)
  return res.settings ?? {}
}

export async function updateWorkspaceSettings(
  workspaceId: string,
  settings: SettingsBlob,
): Promise<SettingsBlob> {
  const res = await apiClient<{ settings: SettingsBlob }>(`/workspaces/${workspaceId}/settings`, {
    method: 'PATCH',
    body: JSON.stringify({ settings }),
  })
  return res.settings ?? {}
}

export async function getMyPreferences(): Promise<SettingsBlob> {
  const res = await apiClient<{ preferences: SettingsBlob }>(`/auth/me/preferences`)
  return res.preferences ?? {}
}

export async function updateMyPreferences(preferences: SettingsBlob): Promise<SettingsBlob> {
  const res = await apiClient<{ preferences: SettingsBlob }>(`/auth/me/preferences`, {
    method: 'PATCH',
    body: JSON.stringify({ preferences }),
  })
  return res.preferences ?? {}
}
