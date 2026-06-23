import { apiClient } from '@/lib/api/http'

export interface InvoiceItem {
  id?: string
  description: string
  quantity: number
  unit_price: number
  amount?: number
  position?: number
}

export interface Invoice {
  id: string
  number: string
  contact_id: string | null
  client_name: string
  client_email: string | null
  client_address: string | null
  status: string            // draft | sent | paid | overdue | void
  template: string
  accent: string
  currency: string
  issue_date: string | null
  due_date: string | null
  tax_rate: number
  discount: number
  subtotal: number
  total: number
  notes: string | null
  terms: string | null
  from_details: Record<string, string>
  sent_at: string | null
  paid_at: string | null
  created_at: string
  items: InvoiceItem[]
}

export interface InvoiceStats {
  draft_count: number
  sent_count: number
  paid_count: number
  overdue_count: number
  outstanding: number
  paid_total: number
  draft_total: number
}

export const STATUS_KIND: Record<string, string> = {
  draft: 'soft', sent: 'ai', paid: 'success', overdue: 'danger', void: 'soft',
}

export const listInvoices = (wsId: string) =>
  apiClient<Invoice[]>(`/invoices?workspace_id=${wsId}`)

export const getInvoice = (wsId: string, id: string) =>
  apiClient<Invoice>(`/invoices/${id}?workspace_id=${wsId}`)

export const getInvoiceStats = (wsId: string) =>
  apiClient<InvoiceStats>(`/invoices/stats?workspace_id=${wsId}`)

export const createInvoice = (wsId: string, data: Partial<Invoice> & { items?: InvoiceItem[] }) =>
  apiClient<Invoice>(`/invoices?workspace_id=${wsId}`, { method: 'POST', body: JSON.stringify(data) })

export const updateInvoice = (wsId: string, id: string, data: Partial<Invoice> & { items?: InvoiceItem[] }) =>
  apiClient<Invoice>(`/invoices/${id}?workspace_id=${wsId}`, { method: 'PATCH', body: JSON.stringify(data) })

export const deleteInvoice = (wsId: string, id: string) =>
  apiClient<void>(`/invoices/${id}?workspace_id=${wsId}`, { method: 'DELETE' })

export const duplicateInvoice = (wsId: string, id: string) =>
  apiClient<Invoice>(`/invoices/${id}/duplicate?workspace_id=${wsId}`, { method: 'POST' })

/** Email the invoice to the client and flip it to `sent`. */
export const sendInvoice = (wsId: string, id: string, data: { to?: string; message?: string } = {}) =>
  apiClient<Invoice>(`/invoices/${id}/send?workspace_id=${wsId}`, { method: 'POST', body: JSON.stringify(data) })

export const money = (v: number, currency = 'USD') =>
  currency === 'NPR'
    ? `Rs. ${v.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    : `$${v.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

/** Subtotal/tax/total from line items - mirrors the server-side maths. */
export function computeTotals(items: InvoiceItem[], taxRate = 0, discount = 0) {
  const subtotal = items.reduce((s, i) => s + (Number(i.quantity) || 0) * (Number(i.unit_price) || 0), 0)
  const taxAmount = (subtotal - discount) * (taxRate / 100)
  return {
    subtotal: Math.round(subtotal * 100) / 100,
    taxAmount: Math.round(taxAmount * 100) / 100,
    total: Math.max(0, Math.round((subtotal - discount + taxAmount) * 100) / 100),
  }
}
