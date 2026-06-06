import { apiClient } from '@/lib/api/http'

export interface FeatureRow { feature: string; credits: number; requests: number; tokens: number }
export interface UserRow { user_id: string | null; name: string | null; email: string | null; credits: number; requests: number; tokens: number }
export interface DayRow { date: string; credits: number; requests: number; tokens: number }

export interface Analytics {
  days: number
  period_start: string
  credits_used: number
  credits_limit: number
  tokens_used: number
  requests: number
  active_users: number
  by_feature: FeatureRow[]
  by_user: UserRow[]
  daily: DayRow[]
}

export function getAnalytics(workspaceId: string, days = 30): Promise<Analytics> {
  return apiClient<Analytics>(`/analytics/overview?workspace_id=${workspaceId}&days=${days}`)
}

export const FEATURE_LABELS: Record<string, string> = {
  ai_code: 'AI Code', ai_content: 'Content generation', ai_docs: 'Doc AI edits',
  ai_design: 'AI Design', meeting_summary: 'Meeting summaries', briefing: 'Briefings & Ask AI',
}
