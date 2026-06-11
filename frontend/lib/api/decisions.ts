import { apiClient } from '@/lib/api/http'

export interface Decision {
  id: string
  title: string
  summary: string | null
  category: string
  status: string
  source: Record<string, unknown>
  rationale: string | null
  /** Verbatim line the AI extracted this from. */
  excerpt: string | null
  /** Options explicitly rejected (e.g. ["MongoDB"]). */
  alternatives: string[]
  /** 0-1 model confidence; < 0.75 lands as "needs-review". */
  confidence: number
  decided_by: string | null
  workspace_id: string
  author_id: string | null
  created_at: string
}

export interface DecisionInput {
  title: string
  summary?: string | null
  category?: string
  status?: string
  rationale?: string | null
  source?: Record<string, unknown>
}

export function listDecisions(workspaceId: string, opts: { category?: string; status?: string } = {}): Promise<Decision[]> {
  const usp = new URLSearchParams({ workspace_id: workspaceId })
  if (opts.category) usp.set('category', opts.category)
  if (opts.status) usp.set('status', opts.status)
  return apiClient<Decision[]>(`/decisions?${usp.toString()}`)
}

export function createDecision(workspaceId: string, data: DecisionInput): Promise<Decision> {
  return apiClient<Decision>(`/decisions?workspace_id=${workspaceId}`, {
    method: 'POST',
    body: JSON.stringify(data),
  })
}

export function updateDecision(id: string, data: Partial<DecisionInput>): Promise<Decision> {
  return apiClient<Decision>(`/decisions/${id}`, { method: 'PATCH', body: JSON.stringify(data) })
}

export interface ScanResult {
  created: Decision[]
  scanned: Record<string, number>
  skipped_duplicates: number
  ai: boolean
  note: string | null
}

/** Read chat, meetings, tasks (+comments) and docs (+comments) and log the
 *  decisions the team actually made. Idempotent - re-scans never duplicate. */
export function scanDecisions(workspaceId: string, sources?: string[]): Promise<ScanResult> {
  return apiClient<ScanResult>(`/decisions/scan?workspace_id=${workspaceId}`, {
    method: 'POST',
    body: JSON.stringify({ sources: sources ?? null }),
  })
}

export function deleteDecision(id: string): Promise<void> {
  return apiClient<void>(`/decisions/${id}`, { method: 'DELETE' })
}
