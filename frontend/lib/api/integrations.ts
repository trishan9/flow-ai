import { apiClient } from '@/lib/api/http'

// Token-authenticated workspace integrations: Linear, Jira, Figma, Slack.
// Tokens are validated live against each platform at connect time and are
// never returned to the browser - only connection status.

export type Provider = 'linear' | 'jira' | 'figma' | 'slack' | 'discord' | 'notion'

export interface IntegrationStatus {
  provider: Provider
  connected: boolean
  account_label: string | null
  extra_public?: { site?: string } | null
}

export interface IntegrationItem {
  id: string
  title: string
  subtitle?: string | null
  url?: string | null
  thumbnail?: string | null
  raw_title?: string
  description?: string | null
}

export function listIntegrations(workspaceId: string): Promise<IntegrationStatus[]> {
  return apiClient<IntegrationStatus[]>(`/integrations?workspace_id=${workspaceId}`)
}

export function connectIntegration(
  workspaceId: string, provider: Provider, token: string, extra?: Record<string, string>,
): Promise<IntegrationStatus> {
  return apiClient<IntegrationStatus>(`/integrations/${provider}/connect?workspace_id=${workspaceId}`, {
    method: 'POST',
    body: JSON.stringify({ token, extra }),
  })
}

export function disconnectIntegration(workspaceId: string, provider: Provider): Promise<void> {
  return apiClient<void>(`/integrations/${provider}?workspace_id=${workspaceId}`, { method: 'DELETE' })
}

export function integrationItems(workspaceId: string, provider: Provider): Promise<IntegrationItem[]> {
  return apiClient<IntegrationItem[]>(`/integrations/${provider}/items?workspace_id=${workspaceId}`)
}

export function importIssueAsTask(
  workspaceId: string, provider: 'linear' | 'jira', item: IntegrationItem,
): Promise<{ task_id: string; name: string }> {
  return apiClient(`/integrations/${provider}/import-task?workspace_id=${workspaceId}`, {
    method: 'POST',
    body: JSON.stringify({ id: item.id, title: item.raw_title || item.title, description: item.description, url: item.url }),
  })
}

export function createLinearIssue(
  workspaceId: string, title: string, description?: string,
): Promise<{ id: string; url: string }> {
  return apiClient(`/integrations/linear/create-issue?workspace_id=${workspaceId}`, {
    method: 'POST',
    body: JSON.stringify({ title, description }),
  })
}

export function figmaAddFile(workspaceId: string, url: string): Promise<IntegrationItem> {
  return apiClient(`/integrations/figma/add-file?workspace_id=${workspaceId}`, {
    method: 'POST',
    body: JSON.stringify({ url }),
  })
}

export function slackSend(workspaceId: string, channel: string, text: string): Promise<{ sent: boolean }> {
  return apiClient(`/integrations/slack/send?workspace_id=${workspaceId}`, {
    method: 'POST',
    body: JSON.stringify({ channel, text }),
  })
}

export function discordSend(workspaceId: string, text: string): Promise<{ sent: boolean }> {
  return apiClient(`/integrations/discord/send?workspace_id=${workspaceId}`, {
    method: 'POST',
    body: JSON.stringify({ text }),
  })
}
