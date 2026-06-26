import { apiClient } from '@/lib/api/http'

export interface EmailTemplate {
  id: string
  name: string
  subject: string
  design: string
  accent: string
  category: string
  values: Record<string, string>
  created_at: string
}

export interface EmailMessage {
  id: string
  to_email: string
  to_name: string | null
  subject: string
  design: string
  status: string
  error: string | null
  sent_at: string | null
  created_at: string
  template_id: string | null
  contact_id: string | null
}

export interface EmailStats {
  sent_count: number
  failed_count: number
  template_count: number
  configured: boolean
}

export interface GmailStatus {
  connected: boolean
  address: string | null
  configured: boolean
}

export interface SendPayload {
  to_email: string
  to_name?: string | null
  subject: string
  body_html: string
  design?: string
  template_id?: string | null
  contact_id?: string | null
  /** 'resend' = shared sender; 'gmail' = the connected account's own address. */
  via?: 'resend' | 'gmail'
}

export const listTemplates = (wsId: string) =>
  apiClient<EmailTemplate[]>(`/email/templates?workspace_id=${wsId}`)

export const createTemplate = (wsId: string, data: Partial<EmailTemplate>) =>
  apiClient<EmailTemplate>(`/email/templates?workspace_id=${wsId}`, { method: 'POST', body: JSON.stringify(data) })

export const updateTemplate = (wsId: string, id: string, data: Partial<EmailTemplate>) =>
  apiClient<EmailTemplate>(`/email/templates/${id}?workspace_id=${wsId}`, { method: 'PATCH', body: JSON.stringify(data) })

export const deleteTemplate = (wsId: string, id: string) =>
  apiClient<void>(`/email/templates/${id}?workspace_id=${wsId}`, { method: 'DELETE' })

export const sendEmail = (wsId: string, data: SendPayload) =>
  apiClient<EmailMessage>(`/email/send?workspace_id=${wsId}`, { method: 'POST', body: JSON.stringify(data) })

export const sendBulk = (wsId: string, recipients: SendPayload[]) =>
  apiClient<EmailMessage[]>(`/email/send-bulk?workspace_id=${wsId}`, { method: 'POST', body: JSON.stringify({ recipients }) })

export const listMessages = (wsId: string) =>
  apiClient<EmailMessage[]>(`/email/messages?workspace_id=${wsId}`)

export const getMessageHtml = (wsId: string, id: string) =>
  apiClient<{ html: string; subject: string; to_email: string }>(`/email/messages/${id}/html?workspace_id=${wsId}`)

export const getEmailStats = (wsId: string) =>
  apiClient<EmailStats>(`/email/stats?workspace_id=${wsId}`)

export const MSG_STATUS_KIND: Record<string, string> = {
  sent: 'success', failed: 'danger', queued: 'soft',
}

// ── Gmail connection ────────────────────────────────────────────────────────
export const gmailStatus = () => apiClient<GmailStatus>('/email/gmail/status')

export const gmailConnectUrl = (next: string) =>
  `/api/v1/email/gmail/connect?next=${encodeURIComponent(next)}`

export const gmailDisconnect = () =>
  apiClient<void>('/email/gmail/connection', { method: 'DELETE' })

// ── AI drafting ─────────────────────────────────────────────────────────────
export interface ComposeResult {
  subject: string
  values: Record<string, string>
  design: string
}

export const aiCompose = (data: {
  prompt: string; design: string; tone?: string; audience?: string; workspace_id?: string
}) => apiClient<ComposeResult>('/ai/email/compose', { method: 'POST', body: JSON.stringify(data) })
