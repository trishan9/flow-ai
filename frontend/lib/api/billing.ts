import { apiClient } from '@/lib/api/http'

export interface Plan {
  id: string
  name: string
  npr: number
  usd: number
  seats: number
  projects: number
  credits: number
  storage_mb: number
  max_file_mb: number
  features: string[]
  caps: string[]
}

export interface CreditPack {
  id: string
  credits: number
  usd: number
  npr: number
}

export interface LinkedCard {
  brand: string
  last4: string
  exp: string
}

export interface BillingOverview {
  plan: string
  plan_name: string
  seats: number
  seats_used: number
  projects: number
  projects_used: number
  storage_mb: number
  storage_used_mb: number
  max_file_mb: number
  credits: number
  status: string
  available_providers: string[]
  overage_enabled: boolean
  pay_as_you_go: boolean
  credits_used: number
  overage_credits: number
  purchased_credits: number
  credits_available: number
  overage_owed: number
  card: LinkedCard | null
  can_manage: boolean
}

export interface Invoice {
  id: string
  provider: string
  kind: string
  plan: string
  credits: number
  amount: number
  currency: string
  status: string
  created_at: string
}

export interface CheckoutResponse {
  payment_id: string
  kind: 'form' | 'redirect'
  url?: string | null
  action_url?: string | null
  fields?: Record<string, string> | null
}

export interface Usage {
  total: number
  limit: number
  by_feature: Record<string, number>
  period_start: string
  overage_enabled: boolean
  overage_credits: number
  purchased_credits: number
  credits_available: number
}

export interface MemberUsage {
  user_id: string
  credits: number
  requests: number
  tokens: number
}

export const getPlans = () => apiClient<Plan[]>('/billing/plans')
export const getCreditPacks = () => apiClient<CreditPack[]>('/billing/credit-packs')
export const getBillingOverview = (wsId: string) => apiClient<BillingOverview>(`/billing/overview?workspace_id=${wsId}`)
export const getInvoices = (wsId: string) => apiClient<Invoice[]>(`/billing/invoices?workspace_id=${wsId}`)
export const getUsage = (wsId: string) => apiClient<Usage>(`/billing/usage?workspace_id=${wsId}`)
export const getMembersUsage = (wsId: string) => apiClient<MemberUsage[]>(`/billing/members-usage?workspace_id=${wsId}`)

/** Downgrade to a lower paid tier (immediate, no payment). */
export const changePlan = (wsId: string, plan: string) =>
  apiClient<BillingOverview>('/billing/change-plan', { method: 'POST', body: JSON.stringify({ workspace_id: wsId, plan }) })

/** Cancel the paid subscription → drop to Free (ends the Stripe subscription). */
export const cancelSubscription = (wsId: string) =>
  apiClient<BillingOverview>('/billing/cancel', { method: 'POST', body: JSON.stringify({ workspace_id: wsId }) })

/** Pay-as-you-go on/off (enabling needs a linked card). */
export const setOverage = (wsId: string, enabled: boolean) =>
  apiClient<BillingOverview>('/billing/overage', { method: 'PATCH', body: JSON.stringify({ workspace_id: wsId, enabled }) })

/** Start Stripe's hosted setup to save a card; returns a redirect URL. */
export const linkCard = (wsId: string) =>
  apiClient<{ url: string }>('/billing/link-card', { method: 'POST', body: JSON.stringify({ workspace_id: wsId }) })

export const unlinkCard = (wsId: string) =>
  apiClient<BillingOverview>('/billing/unlink-card', { method: 'POST', body: JSON.stringify({ workspace_id: wsId }) })

/** Charge the linked card for accumulated pay-as-you-go overage. */
export const settleOverage = (wsId: string) =>
  apiClient<BillingOverview>('/billing/settle', { method: 'POST', body: JSON.stringify({ workspace_id: wsId }) })

export const FEATURE_LABEL: Record<string, string> = {
  ai_code: 'AI Code',
  ai_content: 'Content generation',
  ai_docs: 'Doc AI edits',
  ai_design: 'AI Design',
  meeting_summary: 'Meeting summaries',
  briefing: 'Morning briefings',
}

export const startCheckout = (wsId: string, plan: string, provider: string) =>
  apiClient<CheckoutResponse>('/billing/checkout', {
    method: 'POST',
    body: JSON.stringify({ workspace_id: wsId, plan, provider }),
  })

export const buyCredits = (wsId: string, pack: string, provider: string) =>
  apiClient<CheckoutResponse>('/billing/buy-credits', {
    method: 'POST',
    body: JSON.stringify({ workspace_id: wsId, pack, provider }),
  })

/**
 * Hand off to the provider's hosted checkout. Redirect providers (Stripe,
 * Khalti) navigate directly; eSewa requires a signed form POST, so we build a
 * hidden form and submit it. Either way the user leaves for the provider page -
 * we never collect card/wallet credentials ourselves.
 */
export function performCheckout(res: CheckoutResponse): void {
  if (res.kind === 'redirect' && res.url) {
    window.location.href = res.url
    return
  }
  if (res.kind === 'form' && res.action_url && res.fields) {
    const form = document.createElement('form')
    form.method = 'POST'
    form.action = res.action_url
    for (const [name, value] of Object.entries(res.fields)) {
      const input = document.createElement('input')
      input.type = 'hidden'
      input.name = name
      input.value = String(value)
      form.appendChild(input)
    }
    document.body.appendChild(form)
    form.submit()
  }
}

export const PROVIDER_LABEL: Record<string, string> = {
  esewa: 'eSewa',
  khalti: 'Khalti',
  stripe: 'Card (Stripe)',
  lemonsqueezy: 'Lemon Squeezy',
}

/** Providers that settle in NPR vs international USD. */
export const PROVIDER_CURRENCY: Record<string, 'NPR' | 'USD'> = {
  esewa: 'NPR', khalti: 'NPR', stripe: 'USD', lemonsqueezy: 'USD',
}
