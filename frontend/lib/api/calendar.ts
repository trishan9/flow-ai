import { apiClient } from '@/lib/api/http'

export interface CalendarEvent {
  id: string
  title: string
  description: string | null
  location: string | null
  start_at: string
  end_at: string
  all_day: boolean
  color: string
  kind: string
  meeting_id: string | null
  attendees: string[]
  created_by: string | null
  created_at: string
  google_event_id: string | null
  synced_at: string | null
  meeting_room: string | null
}

export interface CalendarStatus {
  google_connected: boolean
  google_account: string | null
  google_configured: boolean
}

export interface SyncResult { pushed: number; pulled: number; message: string }

export const EVENT_KINDS = [
  { id: 'meeting', label: 'Meeting', color: '#15803d' },
  { id: 'review', label: 'Review', color: '#7c3aed' },
  { id: 'deadline', label: 'Deadline', color: '#b91c1c' },
  { id: 'holiday', label: 'Holiday', color: '#0891b2' },
  { id: 'general', label: 'General', color: '#2563eb' },
] as const

export const listEvents = (wsId: string, start?: string, end?: string) => {
  const p = new URLSearchParams({ workspace_id: wsId })
  if (start) p.set('start', start)
  if (end) p.set('end', end)
  return apiClient<CalendarEvent[]>(`/calendar/events?${p.toString()}`)
}

export const createEvent = (wsId: string, data: Partial<CalendarEvent> & { create_meeting?: boolean }) =>
  apiClient<CalendarEvent>(`/calendar/events?workspace_id=${wsId}`, { method: 'POST', body: JSON.stringify(data) })

export const updateEvent = (wsId: string, id: string, data: Partial<CalendarEvent>) =>
  apiClient<CalendarEvent>(`/calendar/events/${id}?workspace_id=${wsId}`, { method: 'PATCH', body: JSON.stringify(data) })

export const deleteEvent = (wsId: string, id: string) =>
  apiClient<void>(`/calendar/events/${id}?workspace_id=${wsId}`, { method: 'DELETE' })

export const googleStatus = () => apiClient<CalendarStatus>('/calendar/google/status')

export const googleConnectUrl = (next: string) =>
  `/api/v1/calendar/google/connect?next=${encodeURIComponent(next)}`

export const googleDisconnect = () =>
  apiClient<void>('/calendar/google/connection', { method: 'DELETE' })

export const googleSync = (wsId: string) =>
  apiClient<SyncResult>(`/calendar/google/sync?workspace_id=${wsId}`, { method: 'POST' })
