import { apiClient } from '@/lib/api/http'

// ---------------------------------------------------------------------------
// Types (mirror backend/app/schemas/admin.py)
// ---------------------------------------------------------------------------

export interface DailyCount { date: string; count: number }
export interface DailyUsage { date: string; credits: number; requests: number }

export interface AdminStats {
  users_total: number
  users_active: number
  users_verified: number
  users_new_7d: number
  sessions_active_24h: number
  workspaces_total: number
  plan_distribution: Record<string, number>
  projects_total: number
  tasks_total: number
  docs_total: number
  decisions_total: number
  messages_total: number
  meetings_total: number
  files_total: number
  files_bytes: number
  automations_total: number
  automations_active: number
  integrations_total: number
  ai_requests_30d: number
  ai_credits_30d: number
  ai_tokens_30d: number
  payments_paid: number
  revenue: Record<string, number>
  signups_daily: DailyCount[]
  ai_daily: DailyUsage[]
}

export interface AdminUser {
  id: string
  email: string
  name: string | null
  avatar_url: string | null
  is_active: boolean
  is_verified: boolean
  is_superadmin: boolean
  workspace_count: number
  created_at: string
}

export interface Paged<T> { items: T[]; total: number; page: number; per_page: number }

export interface AdminWorkspace {
  id: string
  name: string
  slug: string
  plan: string
  color: string
  icon: string
  icon_kind: string
  icon_name: string | null
  image_url: string | null
  owner_name: string | null
  owner_email: string | null
  member_count: number
  project_count: number
  created_at: string
}

export interface AdminMember {
  user_id: string
  email: string | null
  name: string | null
  avatar_url: string | null
  role: string
  joined_at: string
}

export interface AdminWorkspaceProject {
  id: string
  name: string
  color: string
  task_count: number
  created_at: string
}

export interface AdminPayment {
  id: string
  workspace_id: string
  workspace_name: string | null
  user_email: string | null
  provider: string
  plan: string
  amount: number
  currency: string
  status: string
  created_at: string
}

export interface AdminWorkspaceDetail extends AdminWorkspace {
  members: AdminMember[]
  projects: AdminWorkspaceProject[]
  credits_30d: number
  tokens_30d: number
  payments: AdminPayment[]
}

export interface AdminProject {
  id: string
  name: string
  color: string
  workspace_id: string
  workspace_name: string
  task_count: number
  created_at: string
}

export interface AdminDocument {
  id: string
  title: string
  icon: string | null
  workspace_id: string
  workspace_name: string
  author_name: string | null
  author_email: string | null
  updated_at: string
}

export interface AdminAutomation {
  id: string
  name: string
  workspace_id: string
  workspace_name: string
  is_active: boolean
  runs_total: number
  runs_failed: number
  last_run_at: string | null
  created_at: string
}

export interface AdminIntegration {
  id: string
  provider: string
  workspace_id: string
  workspace_name: string
  account_label: string | null
  connected_by_email: string | null
  created_at: string
}

export interface AdminIntegrationsResponse {
  providers: Record<string, number>
  items: AdminIntegration[]
}

export interface AdminPlan {
  id: string
  name: string
  usd: number
  npr: number
  seats: number
  projects: number
  credits: number
  features: string[]
  workspace_count: number
  revenue: Record<string, number>
}

export interface AdminBilling {
  plans: AdminPlan[]
  payments: AdminPayment[]
  payments_total: number
}

export interface AdminAuditEntry {
  id: string
  verb: string
  object_type: string
  summary: string
  workspace_id: string
  workspace_name: string | null
  actor_name: string | null
  created_at: string
}

export interface AdminAction {
  id: string
  actor_email: string | null
  action: string
  target_type: string
  target_id: string | null
  summary: string
  meta: Record<string, unknown>
  created_at: string
}

export interface AutomationTemplate {
  id: string
  name: string
  description: string | null
  category: string
  is_active: boolean
  position: number
  nodes: unknown[]
  edges: unknown[]
  updated_at: string
}

export interface AdminAIFeatureUsage {
  feature: string
  credits: number
  requests: number
  tokens: number
}

export interface AdminAIConfig {
  enabled: boolean
  provider: string
  model: string
  selectable_models: string[]
  plan_credits: Record<string, number>
  usage_30d: AdminAIFeatureUsage[]
}

export interface PlatformSettings {
  signups_enabled: boolean
  maintenance_message: string
  default_plan: string
}

export interface PlatformStatus {
  signups_enabled: boolean
  maintenance_message: string
}

// ---------------------------------------------------------------------------
// Calls
// ---------------------------------------------------------------------------

const qs = (params: Record<string, string | number | undefined>) => {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') search.set(key, String(value))
  }
  const s = search.toString()
  return s ? `?${s}` : ''
}

export const getAdminStats = () => apiClient<AdminStats>('/admin/stats')

export const listAdminUsers = (params: { q?: string; page?: number; per_page?: number } = {}) =>
  apiClient<Paged<AdminUser>>(`/admin/users${qs(params)}`)

export const updateAdminUser = (
  id: string,
  body: Partial<Pick<AdminUser, 'name' | 'is_active' | 'is_verified' | 'is_superadmin'>>,
) => apiClient<AdminUser>(`/admin/users/${id}`, { method: 'PATCH', body: JSON.stringify(body) })

export const deleteAdminUser = (id: string) =>
  apiClient<void>(`/admin/users/${id}`, { method: 'DELETE' })

export const listAdminWorkspaces = (params: { q?: string; page?: number; per_page?: number } = {}) =>
  apiClient<Paged<AdminWorkspace>>(`/admin/workspaces${qs(params)}`)

export const getAdminWorkspace = (id: string) =>
  apiClient<AdminWorkspaceDetail>(`/admin/workspaces/${id}`)

export const updateAdminWorkspace = (id: string, body: { name?: string; plan?: string }) =>
  apiClient<AdminWorkspace>(`/admin/workspaces/${id}`, { method: 'PATCH', body: JSON.stringify(body) })

export const deleteAdminWorkspace = (id: string) =>
  apiClient<void>(`/admin/workspaces/${id}`, { method: 'DELETE' })

export const updateAdminMember = (workspaceId: string, userId: string, role: string) =>
  apiClient<AdminMember>(`/admin/workspaces/${workspaceId}/members/${userId}`, {
    method: 'PATCH',
    body: JSON.stringify({ role }),
  })

export const removeAdminMember = (workspaceId: string, userId: string) =>
  apiClient<void>(`/admin/workspaces/${workspaceId}/members/${userId}`, { method: 'DELETE' })

export const listAdminProjects = (params: { q?: string; page?: number; per_page?: number } = {}) =>
  apiClient<Paged<AdminProject>>(`/admin/projects${qs(params)}`)

export const deleteAdminProject = (id: string) =>
  apiClient<void>(`/admin/projects/${id}`, { method: 'DELETE' })

export const listAdminDocuments = (params: { q?: string; page?: number; per_page?: number } = {}) =>
  apiClient<Paged<AdminDocument>>(`/admin/documents${qs(params)}`)

export const deleteAdminDocument = (id: string) =>
  apiClient<void>(`/admin/documents/${id}`, { method: 'DELETE' })

export const listAdminAutomations = () => apiClient<AdminAutomation[]>('/admin/automations')

export const toggleAdminAutomation = (id: string, is_active: boolean) =>
  apiClient<AdminAutomation>(`/admin/automations/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ is_active }),
  })

export const listAdminIntegrations = () =>
  apiClient<AdminIntegrationsResponse>('/admin/integrations')

export const disconnectAdminIntegration = (id: string) =>
  apiClient<void>(`/admin/integrations/${id}`, { method: 'DELETE' })

export const getAdminBilling = (params: { page?: number; per_page?: number } = {}) =>
  apiClient<AdminBilling>(`/admin/billing${qs(params)}`)

export const getAdminAudit = (
  params: { workspace_id?: string; q?: string; page?: number; per_page?: number } = {},
) => apiClient<Paged<AdminAuditEntry>>(`/admin/audit${qs(params)}`)

export const getAdminPlatformAudit = (
  params: { q?: string; page?: number; per_page?: number } = {},
) => apiClient<Paged<AdminAction>>(`/admin/audit/platform${qs(params)}`)

export const listAdminTemplates = () =>
  apiClient<AutomationTemplate[]>('/admin/automation-templates')

export const createAdminTemplate = (body: Omit<AutomationTemplate, 'id' | 'updated_at'>) =>
  apiClient<AutomationTemplate>('/admin/automation-templates', {
    method: 'POST',
    body: JSON.stringify(body),
  })

export const updateAdminTemplate = (id: string, body: Partial<Omit<AutomationTemplate, 'id' | 'updated_at'>>) =>
  apiClient<AutomationTemplate>(`/admin/automation-templates/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  })

export const deleteAdminTemplate = (id: string) =>
  apiClient<void>(`/admin/automation-templates/${id}`, { method: 'DELETE' })

export const getAdminAIConfig = () => apiClient<AdminAIConfig>('/admin/ai-config')

export const getPlatformSettings = () => apiClient<PlatformSettings>('/admin/settings')

export const savePlatformSettings = (body: Partial<PlatformSettings>) =>
  apiClient<PlatformSettings>('/admin/settings', { method: 'PUT', body: JSON.stringify(body) })

/** Public (unauthenticated) platform flags - signup gate + maintenance banner. */
export const getPlatformStatus = () => apiClient<PlatformStatus>('/platform/status')

/**
 * Download a CSV report and hand it to the browser as a file. Returns the
 * filename served by the backend. Throws on non-2xx (e.g. session expired).
 */
export async function downloadAdminReport(
  kind: 'users' | 'workspaces' | 'payments' | 'usage' | 'audit',
  params: { days?: number } = {},
): Promise<string> {
  const search = params.days ? `?days=${params.days}` : ''
  const res = await fetch(`/api/v1/admin/reports/${kind}.csv${search}`, { credentials: 'include' })
  if (!res.ok) {
    let detail = res.statusText
    try { detail = (await res.json())?.detail ?? detail } catch { /* non-JSON body */ }
    throw new Error(detail)
  }
  const disposition = res.headers.get('content-disposition') ?? ''
  const filename = /filename="([^"]+)"/.exec(disposition)?.[1] ?? `flowai-${kind}.csv`
  const blob = await res.blob()
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
  return filename
}
