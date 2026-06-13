import { apiClient } from '@/lib/api/http'

export interface ActionItem { task: string; assignee?: string; priority?: string }
export interface MeetingDecision { title: string; category?: string; rationale?: string | null }

export interface Meeting {
  id: string
  title: string
  sprint: string | null
  agenda: string | null
  scheduled_at: string | null
  room_name: string | null
  transcript: string | null
  summary: string | null
  duration_seconds: number | null
  status: string
  recurrence: string
  action_items: ActionItem[]
  decisions: MeetingDecision[]
  attendees: string[]
  workspace_id: string
  created_at: string
}

export type Recurrence = 'none' | 'daily' | 'weekly' | 'biweekly' | 'monthly'

export interface MeetingInput {
  title: string
  sprint?: string | null
  agenda?: string | null
  scheduled_at?: string | null
  attendees?: string[]
  recurrence?: Recurrence
}

export function getMeeting(id: string): Promise<Meeting> {
  return apiClient<Meeting>(`/meetings/${id}`)
}

export function finalizeMeeting(id: string, transcript: string, durationSeconds?: number): Promise<Meeting> {
  return apiClient<Meeting>(`/meetings/${id}/finalize`, {
    method: 'POST',
    body: JSON.stringify({ transcript, duration_seconds: durationSeconds ?? null }),
  })
}

export interface MeetingToken { url: string; token: string; room: string }

/** Mint a LiveKit token. Throws (503) when live video isn't configured. */
export function getMeetingToken(id: string): Promise<MeetingToken> {
  return apiClient<MeetingToken>(`/meetings/${id}/token`)
}

/** Append a live speech-to-text line to the transcript (persisted). */
export function appendTranscript(id: string, speaker: string, text: string): Promise<Meeting> {
  return apiClient<Meeting>(`/meetings/${id}/transcript-append`, {
    method: 'POST',
    body: JSON.stringify({ speaker, text }),
  })
}

/** End the meeting; the backend AUTO-generates the summary from the live transcript. */
export function endMeeting(id: string): Promise<Meeting> {
  return apiClient<Meeting>(`/meetings/${id}/end`, { method: 'POST' })
}

export function deleteMeeting(id: string): Promise<void> {
  return apiClient<void>(`/meetings/${id}`, { method: 'DELETE' })
}

export function listMeetings(workspaceId: string): Promise<Meeting[]> {
  return apiClient<Meeting[]>(`/meetings?workspace_id=${workspaceId}`)
}

export function createMeeting(workspaceId: string, data: MeetingInput): Promise<Meeting> {
  return apiClient<Meeting>(`/meetings?workspace_id=${workspaceId}`, {
    method: 'POST',
    body: JSON.stringify(data),
  })
}

export function uploadTranscript(id: string, transcript: string): Promise<Meeting> {
  return apiClient<Meeting>(`/meetings/${id}/transcript`, {
    method: 'POST',
    body: JSON.stringify({ transcript }),
  })
}
