import { apiClient } from '@/lib/api/http'

export interface Contact {
  id: string
  name: string
  email: string | null
  phone: string | null
  company: string | null
  title: string | null
  website: string | null
  notes: string | null
  tags: string[]
  owner_id: string | null
  created_at: string
  deal_count: number
}

export interface Deal {
  id: string
  title: string
  contact_id: string | null
  value: number
  currency: string
  stage: string
  position: number
  probability: number
  expected_close: string | null
  notes: string | null
  tags: string[]
  owner_id: string | null
  created_at: string
  contact_name: string | null
  contact_company: string | null
}

export interface DealActivity {
  id: string
  deal_id: string
  kind: string
  body: string
  actor_id: string | null
  created_at: string
}

export interface StageStat { stage: string; count: number; value: number }

export interface PipelineStats {
  total_open_value: number
  won_value: number
  lost_value: number
  open_count: number
  won_count: number
  lost_count: number
  win_rate: number
  by_stage: StageStat[]
}

/** Pipeline stages - must match STAGES in backend endpoints/crm.py. */
export const STAGES = [
  { id: 'lead', label: 'Lead', color: '#6a7570' },
  { id: 'qualified', label: 'Qualified', color: '#2563eb' },
  { id: 'proposal', label: 'Proposal', color: '#7c3aed' },
  { id: 'negotiation', label: 'Negotiation', color: '#b45309' },
  { id: 'won', label: 'Won', color: '#15803d' },
  { id: 'lost', label: 'Lost', color: '#b91c1c' },
] as const

export const STAGE_LABEL: Record<string, string> =
  Object.fromEntries(STAGES.map(s => [s.id, s.label]))

// ── Contacts ────────────────────────────────────────────────────────────────
export const listContacts = (wsId: string) =>
  apiClient<Contact[]>(`/crm/contacts?workspace_id=${wsId}`)

export const createContact = (wsId: string, data: Partial<Contact> & { name: string }) =>
  apiClient<Contact>(`/crm/contacts?workspace_id=${wsId}`, { method: 'POST', body: JSON.stringify(data) })

export const updateContact = (wsId: string, id: string, data: Partial<Contact>) =>
  apiClient<Contact>(`/crm/contacts/${id}?workspace_id=${wsId}`, { method: 'PATCH', body: JSON.stringify(data) })

export const deleteContact = (wsId: string, id: string) =>
  apiClient<void>(`/crm/contacts/${id}?workspace_id=${wsId}`, { method: 'DELETE' })

// ── Deals ───────────────────────────────────────────────────────────────────
export const listDeals = (wsId: string) =>
  apiClient<Deal[]>(`/crm/deals?workspace_id=${wsId}`)

export const createDeal = (wsId: string, data: Partial<Deal> & { title: string }) =>
  apiClient<Deal>(`/crm/deals?workspace_id=${wsId}`, { method: 'POST', body: JSON.stringify(data) })

export const updateDeal = (wsId: string, id: string, data: Partial<Deal>) =>
  apiClient<Deal>(`/crm/deals/${id}?workspace_id=${wsId}`, { method: 'PATCH', body: JSON.stringify(data) })

/** Drag-and-drop: move to a stage and re-index that column. */
export const moveDeal = (wsId: string, id: string, stage: string, orderedIds: string[]) =>
  apiClient<Deal>(`/crm/deals/${id}/move?workspace_id=${wsId}`, {
    method: 'POST', body: JSON.stringify({ stage, ordered_ids: orderedIds }),
  })

export const deleteDeal = (wsId: string, id: string) =>
  apiClient<void>(`/crm/deals/${id}?workspace_id=${wsId}`, { method: 'DELETE' })

// ── Activities & stats ──────────────────────────────────────────────────────
export const listDealActivities = (wsId: string, dealId: string) =>
  apiClient<DealActivity[]>(`/crm/deals/${dealId}/activities?workspace_id=${wsId}`)

export const addDealActivity = (wsId: string, dealId: string, kind: string, body: string) =>
  apiClient<DealActivity>(`/crm/deals/${dealId}/activities?workspace_id=${wsId}`, {
    method: 'POST', body: JSON.stringify({ kind, body }),
  })

export const getPipelineStats = (wsId: string) =>
  apiClient<PipelineStats>(`/crm/stats?workspace_id=${wsId}`)

export const money = (v: number, currency = 'USD') =>
  currency === 'NPR' ? `Rs. ${v.toLocaleString()}` : `$${v.toLocaleString()}`
