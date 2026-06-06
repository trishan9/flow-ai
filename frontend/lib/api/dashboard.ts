import { apiClient } from '@/lib/api/http'

export interface DashboardSummary {
  tasks_total: number
  tasks_completed: number
  tasks_in_progress: number
  tasks_overdue: number
  members_count: number
  projects_count: number
  documents_count: number
  decisions_count: number
  upcoming_meetings: number
}

export interface Activity {
  id: string
  verb: string
  object_type: string
  object_id: string | null
  summary: string
  meta: Record<string, unknown>
  actor_id: string | null
  created_at: string
}

export interface SearchHit {
  type: string
  id: string
  title: string
  subtitle: string | null
}

export function getSummary(workspaceId: string): Promise<DashboardSummary> {
  return apiClient<DashboardSummary>(`/dashboard/summary?workspace_id=${workspaceId}`)
}

export function getActivity(workspaceId: string, limit = 20): Promise<Activity[]> {
  return apiClient<Activity[]>(`/activity?workspace_id=${workspaceId}&limit=${limit}`)
}

export function search(workspaceId: string, q: string): Promise<{ query: string; hits: SearchHit[] }> {
  return apiClient(`/search?workspace_id=${workspaceId}&q=${encodeURIComponent(q)}`)
}

// ── Rich dashboard overview (all real, aggregated) ──────────────────────────

export type CreditSlice = { feature: string; credits: number }
export type VelocityPoint = { label: string; planned: number; shipped: number }
export type WeeklyCredit = { label: string; by_feature: Record<string, number>; total: number }
export type ProjectPulse = {
  id: string; name: string; color: string
  todo: number; in_progress: number; in_review: number; done: number; total: number; health: number
}
export type TeamWorkload = {
  user_id: string; name: string | null; email: string | null; avatar_url: string | null
  role: string; open_tasks: number; online: boolean
}
export type DecisionItem = { id: string; code: string; title: string; owner: string | null; category: string; when: string }
export type DocItem = { id: string; title: string; icon: string | null; author: string | null; when: string }
export type ActivityItem = { verb: string; summary: string; actor: string | null; when: string }

export interface DashboardOverview {
  tasks_in_flight: number
  tasks_in_flight_spark: number[]
  tasks_completed: number
  prs_awaiting: number
  decisions_count: number
  upcoming_meetings: number
  members_count: number
  projects_count: number
  docs_count: number
  online_count: number
  credits_total: number
  credits_used: number
  credits_by_feature: CreditSlice[]
  my_credits_used: number
  my_credits_by_feature: CreditSlice[]
  weekly_credits: WeeklyCredit[]
  velocity: VelocityPoint[]
  projects: ProjectPulse[]
  team: TeamWorkload[]
  recent_decisions: DecisionItem[]
  recent_docs: DocItem[]
  activity: ActivityItem[]
  server_time: string
}

export type DayItem = {
  time: string; title: string; project: string | null; priority: string | null
  meeting: boolean; attendees: number; task_id: string | null; done: boolean
}
export interface MyDay { date_label: string; timezone: string; summary: string; items: DayItem[]; ai: boolean }

export function getOverview(workspaceId: string): Promise<DashboardOverview> {
  return apiClient<DashboardOverview>(`/dashboard/overview?workspace_id=${workspaceId}`)
}

export function getMyDay(workspaceId: string, tz: string): Promise<MyDay> {
  return apiClient<MyDay>(`/dashboard/my-day?workspace_id=${workspaceId}&tz=${encodeURIComponent(tz)}`)
}
