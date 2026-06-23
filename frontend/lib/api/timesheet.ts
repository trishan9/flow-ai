import { apiClient } from '@/lib/api/http'

export interface TimeEntry {
  id: string
  user_id: string | null
  entry_date: string
  minutes: number
  description: string
  project_id: string | null
  task_id: string | null
  task_name?: string | null
  contact_id: string | null
  billable: boolean
  hourly_rate: number
  status: string
  created_at: string
  project_name: string | null
  project_color: string | null
  contact_name: string | null
}

export interface ProjectBreakdown {
  project_id: string | null
  project_name: string
  color: string
  minutes: number
  billable_minutes: number
  amount: number
}

export interface MemberBreakdown {
  user_id: string | null
  minutes: number
  billable_minutes: number
  amount: number
}

export interface TimesheetSummary {
  total_minutes: number
  billable_minutes: number
  amount: number
  entry_count: number
  by_project: ProjectBreakdown[]
  by_member: MemberBreakdown[]
  by_day: { day: string; minutes: number }[]
}

export const STATUS_KIND: Record<string, string> = {
  draft: 'soft', submitted: 'ai', approved: 'success', rejected: 'danger', invoiced: 'warning',
}

interface EntryFilters {
  start?: string
  end?: string
  user_id?: string
  project_id?: string
  status?: string
}

const qs = (wsId: string, f: EntryFilters = {}) => {
  const p = new URLSearchParams({ workspace_id: wsId })
  for (const [k, v] of Object.entries(f)) if (v) p.set(k, v)
  return p.toString()
}

export const listEntries = (wsId: string, f: EntryFilters = {}) =>
  apiClient<TimeEntry[]>(`/timesheet/entries?${qs(wsId, f)}`)

export const getSummary = (wsId: string, f: EntryFilters = {}) =>
  apiClient<TimesheetSummary>(`/timesheet/summary?${qs(wsId, f)}`)

export const createEntry = (wsId: string, data: Partial<TimeEntry>) =>
  apiClient<TimeEntry>(`/timesheet/entries?workspace_id=${wsId}`, { method: 'POST', body: JSON.stringify(data) })

export const updateEntry = (wsId: string, id: string, data: Partial<TimeEntry>) =>
  apiClient<TimeEntry>(`/timesheet/entries/${id}?workspace_id=${wsId}`, { method: 'PATCH', body: JSON.stringify(data) })

export const deleteEntry = (wsId: string, id: string) =>
  apiClient<void>(`/timesheet/entries/${id}?workspace_id=${wsId}`, { method: 'DELETE' })

export const bulkStatus = (wsId: string, ids: string[], status: string) =>
  apiClient<TimeEntry[]>(`/timesheet/entries/bulk-status?workspace_id=${wsId}`, {
    method: 'POST', body: JSON.stringify({ ids, status }),
  })

export const sendTimesheet = (wsId: string, data: {
  to: string; subject?: string; message?: string; period_label?: string
  total_hours?: number; amount?: number
}) =>
  apiClient<void>(`/timesheet/send?workspace_id=${wsId}`, { method: 'POST', body: JSON.stringify(data) })

// ── helpers ─────────────────────────────────────────────────────────────────

export const hoursOf = (minutes: number) => Math.round((minutes / 60) * 100) / 100
export const fmtHours = (minutes: number) => `${hoursOf(minutes).toFixed(2)}h`

/** "1:30", "1.5", "90m", "1h30" → minutes. Returns null when unparseable. */
export function parseDuration(input: string): number | null {
  const s = input.trim().toLowerCase()
  if (!s) return null
  let m: RegExpExecArray | null
  if ((m = /^(\d+):(\d{1,2})$/.exec(s))) return Number(m[1]) * 60 + Number(m[2])
  if ((m = /^(\d+(?:\.\d+)?)\s*h(?:\s*(\d+)\s*m?)?$/.exec(s))) {
    return Math.round(Number(m[1]) * 60) + (m[2] ? Number(m[2]) : 0)
  }
  if ((m = /^(\d+)\s*m$/.exec(s))) return Number(m[1])
  if ((m = /^(\d+(?:\.\d+)?)$/.exec(s))) return Math.round(Number(m[1]) * 60)
  return null
}

export const money = (v: number, currency = 'USD') =>
  currency === 'NPR'
    ? `Rs. ${v.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    : `$${v.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

/** Monday of the week containing `d` (ISO weeks). */
export function weekStart(d: Date): Date {
  const x = new Date(d)
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7))
  x.setHours(0, 0, 0, 0)
  return x
}

export const iso = (d: Date) => d.toISOString().slice(0, 10)
