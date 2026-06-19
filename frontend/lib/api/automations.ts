import { apiClient } from '@/lib/api/http'

export interface Automation {
  id: string
  name: string
  description: string | null
  is_active: boolean
  nodes: unknown[]
  edges: unknown[]
  webhook_key: string
  workspace_id: string
  created_at: string
  updated_at: string | null
}

export interface AutomationRun {
  id: string
  automation_id: string
  status: string
  log: { node?: string; type?: string; status?: string; detail?: string; at?: string }[]
  created_at: string
}

export interface AutomationInput {
  name: string
  description?: string | null
  nodes?: unknown[]
  edges?: unknown[]
  is_active?: boolean
}

export interface WorkflowTemplate {
  id: string
  name: string
  description: string | null
  category: string
  nodes: unknown[]
  edges: unknown[]
}

/** Active platform templates for the builder's "Start from template" picker. */
export function listAutomationTemplates(workspaceId: string): Promise<WorkflowTemplate[]> {
  return apiClient<WorkflowTemplate[]>(`/automations/templates?workspace_id=${workspaceId}`)
}

export function listAutomations(workspaceId: string): Promise<Automation[]> {
  return apiClient<Automation[]>(`/automations?workspace_id=${workspaceId}`)
}

export function createAutomation(workspaceId: string, data: AutomationInput): Promise<Automation> {
  return apiClient<Automation>(`/automations?workspace_id=${workspaceId}`, {
    method: 'POST',
    body: JSON.stringify(data),
  })
}

export function updateAutomation(id: string, data: Partial<AutomationInput>): Promise<Automation> {
  return apiClient<Automation>(`/automations/${id}`, { method: 'PATCH', body: JSON.stringify(data) })
}

export function runAutomation(id: string, payload?: Record<string, unknown>): Promise<AutomationRun> {
  return apiClient<AutomationRun>(`/automations/${id}/run`, {
    method: 'POST',
    body: JSON.stringify(payload ?? {}),
  })
}

/** Real model list straight from the provider, using the node's own key. */
export function listProviderModels(provider: 'openai' | 'claude' | 'gemini', apiKey = ''): Promise<{ provider: string; models: string[] }> {
  return apiClient<{ provider: string; models: string[] }>('/automations/models', {
    method: 'POST',
    body: JSON.stringify({ provider, api_key: apiKey }),
  })
}

/** Seal a user-supplied provider key before it is stored in the workflow. */
export function encryptCredential(provider: 'openai' | 'claude' | 'gemini', apiKey: string): Promise<{ api_key: string; masked: string }> {
  return apiClient<{ api_key: string; masked: string }>('/automations/credentials/encrypt', {
    method: 'POST',
    body: JSON.stringify({ provider, api_key: apiKey }),
  })
}

export function listRuns(id: string): Promise<AutomationRun[]> {
  return apiClient<AutomationRun[]>(`/automations/${id}/runs`)
}
