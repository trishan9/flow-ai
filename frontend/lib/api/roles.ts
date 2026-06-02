import { apiClient } from '@/lib/api/http'

export interface PermissionDef {
  key: string
  label: string
  category: string
  desc: string
}

export interface Role {
  id: string
  name: string
  color: string
  permissions: string[]
  is_system: boolean
  key: string | null
  position: number
  member_count: number
}

export interface MyPermissions {
  permissions: string[]
  is_owner: boolean
  roles: Role[]
}

export const getPermissionCatalog = () =>
  apiClient<{ permissions: PermissionDef[] }>('/roles/catalog')

export const getRoles = (wsId: string) =>
  apiClient<Role[]>(`/roles?workspace_id=${wsId}`)

export const getMyPermissions = (wsId: string) =>
  apiClient<MyPermissions>(`/roles/my-permissions?workspace_id=${wsId}`)

/** Map of user_id -> role_id[] */
export const getRoleAssignments = (wsId: string) =>
  apiClient<Record<string, string[]>>(`/roles/assignments?workspace_id=${wsId}`)

export const createRole = (wsId: string, data: { name: string; color: string; permissions: string[] }) =>
  apiClient<Role>(`/roles?workspace_id=${wsId}`, { method: 'POST', body: JSON.stringify(data) })

export const updateRole = (wsId: string, roleId: string, data: Partial<{ name: string; color: string; permissions: string[]; position: number }>) =>
  apiClient<Role>(`/roles/${roleId}?workspace_id=${wsId}`, { method: 'PATCH', body: JSON.stringify(data) })

export const deleteRole = (wsId: string, roleId: string) =>
  apiClient<void>(`/roles/${roleId}?workspace_id=${wsId}`, { method: 'DELETE' })

export const assignRole = (wsId: string, userId: string, roleId: string) =>
  apiClient<void>(`/roles/assign?workspace_id=${wsId}`, { method: 'POST', body: JSON.stringify({ user_id: userId, role_id: roleId }) })

export const unassignRole = (wsId: string, userId: string, roleId: string) =>
  apiClient<void>(`/roles/unassign?workspace_id=${wsId}`, { method: 'POST', body: JSON.stringify({ user_id: userId, role_id: roleId }) })
