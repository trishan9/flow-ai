import type { Workspace, Project, WorkspaceIcon } from '@/types/workspace'
import { apiClient } from '@/lib/api/http'

const SERVER_BASE = process.env.API_URL ?? 'http://localhost:8000'

// ---------------------------------------------------------------------------
// Workspaces - client-side
// ---------------------------------------------------------------------------

export async function getWorkspaces(): Promise<Workspace[]> {
  return apiClient<Workspace[]>('/workspaces')
}

export type WorkspaceCreate = { name: string; color: string } & WorkspaceIcon

export async function createWorkspace(data: WorkspaceCreate): Promise<Workspace> {
  return apiClient<Workspace>('/workspaces', {
    method: 'POST',
    body: JSON.stringify(data),
  })
}

export async function getWorkspace(id: string): Promise<Workspace> {
  return apiClient<Workspace>(`/workspaces/${id}`)
}

export async function updateWorkspace(
  id: string,
  data: Partial<{ name: string; color: string; plan: string }> & WorkspaceIcon
): Promise<Workspace> {
  return apiClient<Workspace>(`/workspaces/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(data),
  })
}

export async function deleteWorkspace(id: string): Promise<void> {
  await apiClient<void>(`/workspaces/${id}`, { method: 'DELETE' })
}

export async function transferOwnership(workspaceId: string, userId: string): Promise<Workspace> {
  return apiClient<Workspace>(`/workspaces/${workspaceId}/transfer-ownership`, {
    method: 'POST',
    body: JSON.stringify({ user_id: userId }),
  })
}

// ---------------------------------------------------------------------------
// Invites & join
// ---------------------------------------------------------------------------

export interface InviteCode {
  invite_code: string
  invite_link: string
}

export interface InviteResult extends InviteCode {
  role: string
  invited: number
  created_accounts: number
}

export interface PendingInvite {
  id: string
  email: string
  role: string
  status: string
  created_at: string
}

export interface JoinPreview {
  id: string
  name: string
  icon: string
  icon_kind: string
  icon_name: string | null
  image_url: string | null
  color: string
  members_count: number
  already_member: boolean
}

export async function getInviteCode(workspaceId: string): Promise<InviteCode> {
  return apiClient<InviteCode>(`/workspaces/${workspaceId}/invites`)
}

export async function resetInviteCode(workspaceId: string): Promise<InviteCode> {
  return apiClient<InviteCode>(`/workspaces/${workspaceId}/invites/reset-code`, { method: 'POST' })
}

export async function listPendingInvites(workspaceId: string): Promise<PendingInvite[]> {
  return apiClient<PendingInvite[]>(`/workspaces/${workspaceId}/invites/pending`)
}

export async function createInvites(
  workspaceId: string,
  emails: string[],
  role: string
): Promise<InviteResult> {
  return apiClient<InviteResult>(`/workspaces/${workspaceId}/invites`, {
    method: 'POST',
    body: JSON.stringify({ emails, role }),
  })
}

export async function revokeInvite(workspaceId: string, invitationId: string): Promise<void> {
  await apiClient<void>(`/workspaces/${workspaceId}/invites/${invitationId}`, { method: 'DELETE' })
}

export async function joinPreview(code: string): Promise<JoinPreview> {
  return apiClient<JoinPreview>(`/workspaces/join/${code}/preview`)
}

export async function joinByCode(code: string): Promise<Workspace> {
  return apiClient<Workspace>(`/workspaces/join/${code}`, { method: 'POST' })
}

// ---------------------------------------------------------------------------
// Projects - client-side
// ---------------------------------------------------------------------------

export async function getProjects(workspaceId: string): Promise<Project[]> {
  return apiClient<Project[]>(`/workspaces/${workspaceId}/projects`)
}

export async function createProject(
  workspaceId: string,
  data: { name: string; color: string }
): Promise<Project> {
  return apiClient<Project>(`/workspaces/${workspaceId}/projects`, {
    method: 'POST',
    body: JSON.stringify(data),
  })
}

export async function updateProject(
  id: string,
  data: Partial<{ name: string; color: string }>
): Promise<Project> {
  return apiClient<Project>(`/projects/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(data),
  })
}

export async function deleteProject(id: string): Promise<void> {
  await apiClient<void>(`/projects/${id}`, { method: 'DELETE' })
}

// ---------------------------------------------------------------------------
// Server-side (Server Components - uses API_URL + cookie forwarding)
// ---------------------------------------------------------------------------

async function serverFetch<T>(path: string): Promise<T> {
  const { cookies } = await import('next/headers')
  const cookieStore = await cookies()
  const cookieHeader = cookieStore
    .getAll()
    .map((c) => `${c.name}=${c.value}`)
    .join('; ')

  const res = await fetch(`${SERVER_BASE}/api/v1${path}`, {
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookieHeader,
    },
    cache: 'no-store',
  })

  if (!res.ok) {
    let message = res.statusText
    try {
      const body = await res.json()
      message = body?.detail ?? body?.message ?? message
    } catch {
      // ignore
    }
    throw new Error(message)
  }

  return res.json() as Promise<T>
}

export async function getWorkspacesServer(): Promise<Workspace[]> {
  try {
    return await serverFetch<Workspace[]>('/workspaces')
  } catch {
    return []
  }
}

export async function getProjectsServer(workspaceId: string): Promise<Project[]> {
  try {
    return await serverFetch<Project[]>(`/workspaces/${workspaceId}/projects`)
  } catch {
    return []
  }
}
