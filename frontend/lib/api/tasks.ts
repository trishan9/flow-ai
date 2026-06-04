import { apiClient } from '@/lib/api/http'

export interface Subtask {
  id: string
  text: string
  done: boolean
}

export interface TaskComment {
  id: string
  author_id: string
  author_name: string
  text: string
  created_at: string
}

export interface TaskAttachment {
  id: string
  name: string
  url: string
  mime: string | null
  size: number | null
  uploaded_by: string | null
  created_at: string
}

/** Outside work a task is tied to - a GitHub PR, an imported issue, or a URL. */
export interface TaskLink {
  id: string
  kind: 'github_pr' | 'jira' | 'linear' | 'url'
  url: string
  title: string
  number: number | null
  repo: string | null
  state: string | null
  author: string | null
  created_at: string
}

export interface Task {
  id: string
  name: string
  description: string | null
  status: string
  priority: string
  story_points: number | null
  sprint: string | null
  due_date: string | null
  workspace_id: string
  project_id: string | null
  assignee_id: string | null
  reporter_id: string | null
  position: number
  ai_summary: string | null
  subtasks: Subtask[]
  comments: TaskComment[]
  attachments: TaskAttachment[]
  links: TaskLink[]
  created_at: string
  updated_at: string | null
}

export interface TaskActivity {
  id: string
  verb: string
  object_type: string
  object_id: string | null
  summary: string
  meta: Record<string, unknown>
  actor_id: string | null
  created_at: string
}

export interface TaskFilters {
  status?: string
  priority?: string
  assignee_id?: string
  project_id?: string
  due_before?: string
}

export interface TaskInput {
  name: string
  description?: string | null
  status?: string
  priority?: string
  story_points?: number | null
  sprint?: string | null
  due_date?: string | null
  project_id?: string | null
  assignee_id?: string | null
}

function qs(params: Record<string, string | undefined>): string {
  const usp = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) {
    if (v) usp.set(k, v)
  }
  const s = usp.toString()
  return s ? `?${s}` : ''
}

export function listTasks(workspaceId: string, filters: TaskFilters = {}): Promise<Task[]> {
  return apiClient<Task[]>(`/tasks${qs({ workspace_id: workspaceId, ...filters })}`)
}

export function createTask(workspaceId: string, data: TaskInput): Promise<Task> {
  return apiClient<Task>(`/tasks${qs({ workspace_id: workspaceId })}`, {
    method: 'POST',
    body: JSON.stringify(data),
  })
}

/** Drag-and-drop: set status AND re-index the target column so the card lands
 *  exactly where it was dropped. `orderedIds` is the column front-to-back. */
export function moveTask(id: string, status: string, orderedIds: string[]): Promise<Task> {
  return apiClient<Task>(`/tasks/${id}/move`, {
    method: 'POST',
    body: JSON.stringify({ status, ordered_ids: orderedIds }),
  })
}

export function updateTask(id: string, data: Partial<TaskInput> & { subtasks?: Subtask[]; ai_summary?: string | null }): Promise<Task> {
  return apiClient<Task>(`/tasks/${id}`, { method: 'PATCH', body: JSON.stringify(data) })
}

export function addTaskComment(id: string, text: string): Promise<Task> {
  return apiClient<Task>(`/tasks/${id}/comments`, { method: 'POST', body: JSON.stringify({ text }) })
}

export function listTaskActivity(workspaceId: string, taskId: string): Promise<TaskActivity[]> {
  return apiClient<TaskActivity[]>(`/activity?workspace_id=${workspaceId}&object_id=${taskId}&limit=30`)
}

export function deleteTask(id: string): Promise<void> {
  return apiClient<void>(`/tasks/${id}`, { method: 'DELETE' })
}

// ── Attachments ──────────────────────────────────────────────────────────────

export interface AttachmentInput {
  name: string
  url: string
  mime?: string | null
  size?: number | null
}

export function addTaskAttachment(id: string, data: AttachmentInput): Promise<Task> {
  return apiClient<Task>(`/tasks/${id}/attachments`, { method: 'POST', body: JSON.stringify(data) })
}

export function removeTaskAttachment(id: string, attachmentId: string): Promise<Task> {
  return apiClient<Task>(`/tasks/${id}/attachments/${attachmentId}`, { method: 'DELETE' })
}

// ── Links (GitHub PRs, imported issues, URLs) ────────────────────────────────

export interface LinkInput {
  kind: TaskLink['kind']
  url: string
  title: string
  number?: number | null
  repo?: string | null
  state?: string | null
  author?: string | null
}

export function addTaskLink(id: string, data: LinkInput): Promise<Task> {
  return apiClient<Task>(`/tasks/${id}/links`, { method: 'POST', body: JSON.stringify(data) })
}

export function removeTaskLink(id: string, linkId: string): Promise<Task> {
  return apiClient<Task>(`/tasks/${id}/links/${linkId}`, { method: 'DELETE' })
}
