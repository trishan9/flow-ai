'use client'

// Billing - full workspace billing surface wired to the real backend:
// plan upgrades (eSewa NPR / Stripe international), credit packs, pay-as-you-go
// with a linked card, per-member AI usage, real PDF invoices, cancel & unlink.
// Only the workspace owner (overview.can_manage) sees management actions.

import React from 'react'
import { useRouter } from 'next/navigation'
import { Icon, Avatar, Badge } from '@/components/flowai/primitives'
import { ScreenSkeleton } from '@/components/flowai/Skeletons'
import { Brand } from '@/components/flowai/brand-logos'
import { InviteModal, ConfirmDialog } from '@/components/flowai/modals'
import { useToast, useModal, Dropdown, MenuItem, Tip } from '@/components/flowai/overlays'
import { DropdownMenuSeparator } from '@/components/ui/dropdown-menu'
import { exportInvoicePdf } from '@/lib/pdf'
import { DailyCreditsChart, BarList, RatioDonut, CATEGORICAL } from '@/components/flowai/charts'
import { getAnalytics, type Analytics } from '@/lib/api/analytics'
import { useWorkspace } from '@/contexts/workspace-context'
import {
  getBillingOverview, getPlans, getCreditPacks, getInvoices, getUsage, getMembersUsage,
  startCheckout, buyCredits, performCheckout, changePlan, cancelSubscription, setOverage,
  linkCard, unlinkCard, settleOverage,
  PROVIDER_LABEL, PROVIDER_CURRENCY, FEATURE_LABEL,
  type BillingOverview, type Plan, type CreditPack, type Invoice, type Usage, type MemberUsage,
} from '@/lib/api/billing'
import { listMembers, memberLabel, updateMemberRole, removeMember, type Member } from '@/lib/api/members'

interface BillingData {
  overview: BillingOverview | null
  plan: Plan | null
  plans: Plan[]
  packs: CreditPack[]
  invoices: Invoice[]
  usage: Usage | null
  members: Member[]
  memberUsage: Record<string, MemberUsage>
  analytics: Analytics | null
  reload: () => void
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const nextChargeLabel = () => { const d = new Date(); const n = new Date(d.getFullYear(), d.getMonth() + 1, 1); return `${MONTHS[n.getMonth()]} ${n.getDate()}` }
const fmtInvDate = (iso: string) => { const d = new Date(iso); return `${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}` }
const money = (amount: number, currency: string) => currency === 'NPR' ? `Rs. ${amount.toLocaleString()}` : `$${amount.toLocaleString()}`

export const BillingScreen = () => {
  const [checkout, setCheckout] = React.useState<boolean>(false)
  const [tab, setTab] = React.useState<string>('overview')
  const { open } = useModal()
  const { push } = useToast()
  const { activeWorkspace } = useWorkspace()
  const wsId = activeWorkspace?.id

  const [overview, setOverview] = React.useState<BillingOverview | null>(null)
  const [plans, setPlans] = React.useState<Plan[]>([])
  const [packs, setPacks] = React.useState<CreditPack[]>([])
  const [invoices, setInvoices] = React.useState<Invoice[]>([])
  const [usage, setUsage] = React.useState<Usage | null>(null)
  const [members, setMembers] = React.useState<Member[]>([])
  const [memberUsage, setMemberUsage] = React.useState<Record<string, MemberUsage>>({})
  const [analytics, setAnalytics] = React.useState<Analytics | null>(null)

  const reload = React.useCallback(() => {
    if (!wsId) return
    getBillingOverview(wsId).then(setOverview).catch(() => {})
    getPlans().then(setPlans).catch(() => {})
    getCreditPacks().then(setPacks).catch(() => {})
    getInvoices(wsId).then(setInvoices).catch(() => {})
    getUsage(wsId).then(setUsage).catch(() => {})
    listMembers(wsId).then(setMembers).catch(() => {})
    getMembersUsage(wsId).then(rows => {
      setMemberUsage(Object.fromEntries(rows.map(r => [r.user_id, r])))
    }).catch(() => {})
    getAnalytics(wsId, 30).then(setAnalytics).catch(() => {})
  }, [wsId])
  React.useEffect(() => { reload() }, [reload])

  // Return from a provider redirect (?billing=success|failed|canceled|card_linked&tab=…).
  React.useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const r = params.get('billing')
    const t = params.get('tab')
    if (t) setTab(t)
    if (!r) return
    if (r === 'success') push({ kind: 'success', title: 'Payment successful', msg: 'Your workspace has been updated.' })
    else if (r === 'card_linked') push({ kind: 'success', title: 'Card linked', msg: 'Pay-as-you-go is now available.' })
    else if (r === 'processing') push({ kind: 'info', title: 'Payment processing', msg: 'We’ll update your plan once it’s confirmed.' })
    else if (r === 'failed') push({ kind: 'danger', title: 'Payment failed', msg: 'No charge was made.' })
    else if (r === 'canceled') push({ kind: 'info', title: 'Checkout canceled' })
    window.history.replaceState({}, '', window.location.pathname)
    reload()
  }, [push, reload])

  const plan = plans.find(p => p.id === overview?.plan) ?? null
  const data: BillingData = { overview, plan, plans, packs, invoices, usage, members, memberUsage, analytics, reload }

  if (checkout) return <Checkout data={data} onClose={() => { setCheckout(false); reload() }} />

  // Show a structured skeleton until the core billing overview lands.
  if (!overview) return <div className="content" style={{ overflow: 'auto' }}><ScreenSkeleton stats={4} cards={2} /></div>

  const canManage = overview?.can_manage ?? false
  const subtitle = overview
    ? `${activeWorkspace?.name ?? 'Workspace'} · ${overview.plan_name} plan${plan && plan.usd > 0 ? ` · $${plan.usd}/mo` : ''}`
    : (activeWorkspace?.name ?? 'Workspace')

  return (
    <div className="content" style={{ overflow: 'auto', padding: 0 }}>
      <div style={{ padding: '16px 32px', background: 'var(--surface)', borderBottom: '1px solid var(--border)' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 14 }}>
          <div>
            <h1 style={{ fontSize: 22, fontWeight: 600, margin: 0, letterSpacing: '-0.015em' }}>Billing</h1>
            <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 2 }}>{subtitle}</div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            {!canManage && overview && (
              <Badge kind="soft"><Icon name="lock" size={10} /> Owner manages billing</Badge>
            )}
            <button className="btn btn-primary btn-sm" onClick={() => open(<InviteModal />)}><Icon name="plus" size={11} /> Invite teammate</button>
          </div>
        </div>
        <div className="tabs">
          <button className={`tab ${tab === 'overview' ? 'active' : ''}`} onClick={() => setTab('overview')}>Overview</button>
          <button className={`tab ${tab === 'users' ? 'active' : ''}`} onClick={() => setTab('users')}>Users <span className="count">{members.length}</span></button>
          <button className={`tab ${tab === 'credits' ? 'active' : ''}`} onClick={() => setTab('credits')}>AI credits</button>
          <button className={`tab ${tab === 'invoices' ? 'active' : ''}`} onClick={() => setTab('invoices')}>Invoices</button>
          <button className={`tab ${tab === 'payment' ? 'active' : ''}`} onClick={() => setTab('payment')}>Payment methods</button>
        </div>
      </div>

      <div style={{ padding: '24px 32px' }}>
        {tab === 'overview' && <OverviewTab data={data} onCheckout={() => setCheckout(true)} onTab={setTab} openModal={open} />}
        {tab === 'users' && <UsersTab data={data} onInvite={() => open(<InviteModal />)} />}
        {tab === 'credits' && <CreditsTab data={data} onCheckout={() => setCheckout(true)} />}
        {tab === 'invoices' && <InvoicesTab data={data} />}
        {tab === 'payment' && <PaymentTab data={data} />}
      </div>
    </div>
  )
}

const USAGE_ROWS = [
  { key: 'ai_code', name: 'AI Code suggestions', c: 'var(--primary)' },
  { key: 'ai_content', name: 'Content generation', c: '#0ea5e9' },
  { key: 'ai_docs', name: 'Doc AI edits', c: '#8b5cf6' },
  { key: 'meeting_summary', name: 'Meeting summaries', c: '#a855f7' },
  { key: 'ai_design', name: 'AI Design', c: '#f59e0b' },
  { key: 'briefing', name: 'Morning briefings', c: '#ec4899' },
]

// ── Small shared bits ────────────────────────────────────────────────────────

const StatCard = ({ icon, label, children }: { icon: React.ReactNode; label: string; children: React.ReactNode }) => (
  <div className="card" style={{ padding: 20 }}>
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
      {icon}
      <span style={{ fontSize: 12.5, color: 'var(--muted)', fontWeight: 500 }}>{label}</span>
    </div>
    {children}
  </div>
)

// ── Overview tab ─────────────────────────────────────────────────────────────

interface OverviewProps {
  data: BillingData
  onCheckout: () => void
  onTab: (tab: string) => void
  openModal: (content: React.ReactNode) => void
}

const OverviewTab = ({ data, onCheckout, onTab, openModal }: OverviewProps) => {
  const { push } = useToast()
  const { activeWorkspace } = useWorkspace()
  const wsId = activeWorkspace?.id
  const { overview, plan, members, usage } = data
  const canManage = overview?.can_manage ?? false
  const isPaid = overview && overview.plan !== 'free'

  const cancel = async () => {
    if (!wsId) return
    try { await cancelSubscription(wsId); push({ kind: 'success', title: 'Subscription canceled', msg: 'You’re now on the Free plan.' }); data.reload() }
    catch (e) { push({ kind: 'danger', title: 'Could not cancel', msg: e instanceof Error ? e.message : undefined }) }
  }
  const downgrade = async (target: string, label: string) => {
    if (!wsId) return
    try { await changePlan(wsId, target); push({ kind: 'success', title: `Downgraded to ${label}` }); data.reload() }
    catch (e) { push({ kind: 'danger', title: 'Could not change plan', msg: e instanceof Error ? e.message : undefined }) }
  }

  const seatsUsed = overview?.seats_used ?? members.length
  const seats = overview?.seats ?? 0
  const seatsLeft = Math.max(0, seats - seatsUsed)
  const projUsed = overview?.projects_used ?? 0
  const projects = overview?.projects ?? 0
  const used = usage?.total ?? overview?.credits_used ?? 0
  const limit = usage?.limit ?? overview?.credits ?? 0
  const pool = overview?.purchased_credits ?? 0
  const available = overview?.credits_available ?? Math.max(0, limit - used)
  const pct = limit ? Math.min(100, (used / limit) * 100) : 0
  const maxRow = Math.max(1, ...USAGE_ROWS.map(r => usage?.by_feature?.[r.key] ?? 0))
  const card = overview?.card

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* ── Current plan hero (top of page, deliberately prominent) ── */}
      <div className="card" style={{
        padding: 0, overflow: 'hidden', position: 'relative',
        border: '1px solid color-mix(in oklch, var(--primary) 35%, var(--border))',
      }}>
        <div style={{ height: 4, background: 'var(--ai-grad)' }} />
        <div style={{ padding: 22, display: 'flex', alignItems: 'center', gap: 22, flexWrap: 'wrap' }}>
          <div style={{
            width: 54, height: 54, borderRadius: 14, background: 'var(--ai-grad)', color: 'white',
            display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
          }}>
            <Icon name="sparkles" size={24} />
          </div>
          <div style={{ minWidth: 200 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Badge kind="ai">CURRENT PLAN</Badge>
              {isPaid ? <Badge kind="success"><Icon name="check" size={9} /> Active</Badge> : <Badge kind="soft">Free tier</Badge>}
            </div>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginTop: 8 }}>
              <span style={{ fontSize: 28, fontWeight: 700, letterSpacing: '-0.02em' }}>FlowAI {overview?.plan_name ?? '-'}</span>
              <span className="mono" style={{ fontSize: 15, color: 'var(--muted)' }}>
                {plan && plan.usd > 0 ? `$${plan.usd}/mo · Rs. ${plan.npr.toLocaleString()}` : 'Free forever'}
              </span>
            </div>
            <div style={{ fontSize: 12.5, color: 'var(--muted)', marginTop: 4 }}>
              {plan ? plan.features.join(' · ') : ''}
            </div>
          </div>

          <span className="spacer" />

          {/* Inline allowance summary so the plan's value is legible at a glance. */}
          <div style={{ display: 'flex', gap: 26, alignItems: 'center' }}>
            {[
              { label: 'Seats', used: seatsUsed.toLocaleString(), cap: seats.toLocaleString() },
              { label: 'Projects', used: projUsed.toLocaleString(), cap: projects.toLocaleString() },
              { label: 'Credits', used: used.toLocaleString(), cap: limit.toLocaleString() },
              { label: 'Storage', used: `${overview?.storage_used_mb ?? 0}MB`, cap: `${overview?.storage_mb ?? 0}MB` },
            ].map(s => (
              <div key={s.label} style={{ textAlign: 'right' }}>
                <div style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 500 }}>{s.label}</div>
                <div className="mono" style={{ fontSize: 17, fontWeight: 600 }}>
                  {s.used}<span style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 400 }}> / {s.cap}</span>
                </div>
              </div>
            ))}
          </div>

          {canManage && (
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn btn-ai" onClick={onCheckout} style={{ height: 38 }}>
                <Icon name="bolt" size={13} /> {overview?.plan === 'business' ? 'Manage plan' : 'Upgrade plan'}
              </button>
              <Dropdown trigger={({ toggle }: { toggle: () => void }) => (
                <button className="btn btn-ghost btn-icon" onClick={toggle} style={{ height: 38 }}><Icon name="more_v" size={15} /></button>
              )}>
                <MenuItem icon="card" label="Compare plans" onClick={() => onTab('credits')} />
                <MenuItem icon="bolt" label="Buy credit pack" onClick={() => onTab('credits')} />
                {isPaid && overview?.plan === 'business' && (
                  <MenuItem icon="arrow_u" label="Downgrade to Pro"
                    onClick={() => openModal(<ConfirmDialog title="Downgrade to Pro" message="Move to the Pro plan. Applies immediately." confirmText="Downgrade to Pro" onConfirm={() => downgrade('pro', 'Pro')} icon="card" />)} />
                )}
                {isPaid && <>
                  <DropdownMenuSeparator />
                  <MenuItem icon="x" label="Cancel subscription" danger
                    onClick={() => openModal(<ConfirmDialog
                      title="Cancel subscription"
                      message={`This ends the ${overview?.plan_name} subscription and drops ${activeWorkspace?.name ?? 'the workspace'} to Free immediately. Remove any members/projects over the Free limits first.`}
                      confirmText="Cancel & downgrade to Free" onConfirm={cancel} danger icon="card" />)} />
                </>}
              </Dropdown>
            </div>
          )}
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 16 }}>
        {/* Seats */}
        <StatCard icon={<Icon name="users" size={14} style={{ color: 'var(--primary)' }} />} label="Active seats">
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
            <div className="mono" style={{ fontSize: 32, fontWeight: 600, letterSpacing: '-0.02em' }}>{seatsUsed}</div>
            <div style={{ fontSize: 13, color: 'var(--muted)' }}>/ {seats}</div>
          </div>
          <div style={{ display: 'flex', marginTop: 12, alignItems: 'center', gap: 8 }}>
            {members.slice(0, 5).map((m, i) => (
              <div key={m.user_id} style={{ position: 'relative', marginLeft: i ? -8 : 0 }}>
                <Avatar name={memberLabel(m)} url={m?.avatar_url} size="md" style={{ border: '2px solid white' }} />
              </div>
            ))}
            {members.length > 5 && <span style={{ width: 28, height: 28, borderRadius: 999, marginLeft: -6, border: '2px solid white', background: 'var(--surface-2)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, color: 'var(--muted)', fontWeight: 600 }}>+{members.length - 5}</span>}
            <span className="spacer" />
            <button className="btn btn-sm" onClick={() => onTab('users')}>Manage</button>
          </div>
          <div style={{ marginTop: 12, fontSize: 12, color: 'var(--fg-2)' }}><b>{seatsLeft}</b> seat{seatsLeft === 1 ? '' : 's'} left</div>
        </StatCard>

        {/* Projects */}
        <StatCard icon={<Icon name="folder" size={14} style={{ color: 'var(--primary)' }} />} label="Projects">
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
            <div className="mono" style={{ fontSize: 32, fontWeight: 600, letterSpacing: '-0.02em' }}>{projUsed}</div>
            <div style={{ fontSize: 13, color: 'var(--muted)' }}>/ {projects}</div>
          </div>
          <div className="progress" style={{ marginTop: 14, height: 8 }}>
            <div className="fill" style={{ width: `${projects ? Math.min(100, (projUsed / projects) * 100) : 0}%`, background: 'var(--primary)' }} />
          </div>
          <div style={{ marginTop: 12, fontSize: 12, color: 'var(--fg-2)' }}><b>{Math.max(0, projects - projUsed)}</b> more available</div>
        </StatCard>

        {/* AI credits */}
        <StatCard icon={<div style={{ width: 15, height: 15, borderRadius: 4, background: 'var(--ai-grad)' }} />} label="AI credits available">
          <div className="mono" style={{ fontSize: 32, fontWeight: 600, letterSpacing: '-0.02em' }}>{available.toLocaleString()}</div>
          <div style={{ fontSize: 12, color: 'var(--muted)' }}>
            {Math.max(0, limit - used).toLocaleString()} of {limit.toLocaleString()} monthly{pool > 0 ? ` + ${pool.toLocaleString()} packs` : ''}
          </div>
          <div className="progress ai" style={{ marginTop: 12 }}>
            <div className="fill" style={{ width: `${pct}%` }} />
          </div>
          <button className="btn btn-ai btn-sm" style={{ marginTop: 12, width: '100%', justifyContent: 'center' }} onClick={() => onTab('credits')}>
            <Icon name="bolt" size={12} /> Buy more credits
          </button>
        </StatCard>

        {/* Plan / next charge */}
        <div className="card" style={{ padding: 20 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
            <Icon name="card" size={14} style={{ color: 'var(--primary)' }} />
            <span style={{ fontSize: 12.5, color: 'var(--muted)', fontWeight: 500 }}>Current plan</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
            <div style={{ fontSize: 22, fontWeight: 600 }}>{overview?.plan_name ?? '-'}</div>
            <div className="mono" style={{ fontSize: 13, color: 'var(--muted)' }}>{plan && plan.usd > 0 ? `$${plan.usd}/mo` : 'Free'}</div>
          </div>
          {isPaid && <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>Renews {nextChargeLabel()}</div>}
          <div style={{ marginTop: 12, padding: 10, borderRadius: 7, background: 'var(--surface-2)', display: 'flex', alignItems: 'center', gap: 10 }}>
            {card ? <Icon name="card" size={18} style={{ color: 'var(--primary)' }} /> : <Brand name="esewa" size={20} />}
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 12.5, fontWeight: 500, textTransform: 'capitalize' }}>{card ? `${card.brand} •••• ${card.last4}` : 'eSewa / Stripe'}</div>
              <div style={{ fontSize: 11, color: 'var(--muted)' }}>{card ? `Expires ${card.exp}` : 'Choose at checkout'}</div>
            </div>
          </div>
          {canManage && (
            <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
              <button className="btn btn-primary btn-sm" style={{ flex: 1, justifyContent: 'center' }} onClick={onCheckout}>{overview?.plan === 'business' ? 'Manage' : 'Upgrade'}</button>
              {isPaid && (
                <button className="btn btn-ghost btn-sm" style={{ color: 'var(--danger)' }}
                  onClick={() => openModal(<ConfirmDialog
                    title="Cancel subscription"
                    message={`This ends the ${overview?.plan_name} subscription and drops ${activeWorkspace?.name ?? 'the workspace'} to Free immediately. Remove any members/projects over the Free limits first.`}
                    confirmText="Cancel & downgrade to Free" onConfirm={cancel} danger icon="card" />)}>
                  Cancel
                </button>
              )}
            </div>
          )}
          {canManage && isPaid && overview?.plan === 'business' && (
            <button className="btn btn-ghost btn-sm" style={{ width: '100%', marginTop: 8, justifyContent: 'center' }}
              onClick={() => openModal(<ConfirmDialog title="Downgrade to Pro" message="Move to the Pro plan. Applies immediately." confirmText="Downgrade to Pro" onConfirm={() => downgrade('pro', 'Pro')} icon="card" />)}>
              Downgrade to Pro
            </button>
          )}
        </div>
      </div>

      {/* Pay-as-you-go */}
      <PayAsYouGoCard data={data} onTab={onTab} />

      {/* Credits used over time */}
      <div className="card">
        <div className="card-header">
          <div>
            <div className="card-title">Credits used over time</div>
            <div className="card-sub">Daily AI credit consumption · last 30 days</div>
          </div>
          <Badge kind="ai"><Icon name="sparkles" size={9} /> AI-tracked</Badge>
        </div>
        <div style={{ padding: '16px 20px 8px' }}>
          <DailyCreditsChart data={(data.analytics?.daily ?? []).map(d => ({ date: d.date, credits: d.credits }))} />
        </div>
      </div>

      {/* Consumption + per-feature breakdown */}
      <div style={{ display: 'grid', gridTemplateColumns: '320px 1fr', gap: 16 }}>
        <div className="card">
          <div className="card-header"><div className="card-title">This month</div></div>
          <div style={{ padding: 20, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 }}>
            <RatioDonut used={used} total={limit} label="of monthly" />
            <div style={{ display: 'flex', gap: 18, textAlign: 'center' }}>
              <div>
                <div className="mono" style={{ fontSize: 16, fontWeight: 600 }}>{used.toLocaleString()}</div>
                <div style={{ fontSize: 11, color: 'var(--muted)' }}>used</div>
              </div>
              <div>
                <div className="mono" style={{ fontSize: 16, fontWeight: 600 }}>{available.toLocaleString()}</div>
                <div style={{ fontSize: 11, color: 'var(--muted)' }}>available</div>
              </div>
            </div>
            {pool > 0 && <Badge kind="soft">+{pool.toLocaleString()} from packs</Badge>}
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <div className="card-title">Usage by feature</div>
              <div className="card-sub">{used.toLocaleString()} of {limit.toLocaleString()} credits used ({limit ? Math.round((used / limit) * 100) : 0}%)</div>
            </div>
          </div>
          <div style={{ padding: 20 }}>
            <BarList
              rows={USAGE_ROWS.map((row, i) => ({
                id: row.key, label: row.name,
                value: usage?.by_feature?.[row.key] ?? 0,
                color: CATEGORICAL[i % CATEGORICAL.length],
              })).filter(r => r.value > 0)}
              total={used}
              emptyText="No AI usage recorded yet this month."
            />
          </div>
        </div>
      </div>

      {/* Per-member usage */}
      <div className="card">
        <div className="card-header">
          <div>
            <div className="card-title">Credits by member</div>
            <div className="card-sub">Who is using AI in this workspace, this period</div>
          </div>
          <button className="btn btn-sm" onClick={() => onTab('users')}>View all</button>
        </div>
        <div style={{ padding: 20 }}>
          <BarList
            rows={members
              .map(m => ({
                id: m.user_id,
                label: memberLabel(m),
                sub: m.email ?? undefined,
                value: data.memberUsage[m.user_id]?.credits ?? 0,
              }))
              .filter(r => r.value > 0)
              .sort((a, b) => b.value - a.value)}
            emptyText="No member has used AI credits yet this month."
          />
        </div>
      </div>
    </div>
  )
}

const PayAsYouGoCard = ({ data, onTab }: { data: BillingData; onTab: (t: string) => void }) => {
  const { push } = useToast()
  const { activeWorkspace } = useWorkspace()
  const wsId = activeWorkspace?.id
  const { overview } = data
  const canManage = overview?.can_manage ?? false
  const hasCard = !!overview?.card
  const on = overview?.pay_as_you_go ?? false
  const owed = overview?.overage_owed ?? 0
  const [busy, setBusy] = React.useState(false)

  const toggle = async () => {
    if (!wsId || busy) return
    if (!hasCard && !on) { onTab('payment'); push({ kind: 'info', title: 'Link a card first', msg: 'Pay-as-you-go needs a card to bill overage.' }); return }
    setBusy(true)
    try { await setOverage(wsId, !on); push({ kind: 'success', title: !on ? 'Pay-as-you-go enabled' : 'Pay-as-you-go disabled' }); data.reload() }
    catch (e) { push({ kind: 'danger', title: 'Could not update', msg: e instanceof Error ? e.message : undefined }) }
    finally { setBusy(false) }
  }
  const settle = async () => {
    if (!wsId) return
    setBusy(true)
    try { await settleOverage(wsId); push({ kind: 'success', title: 'Overage settled', msg: 'Your card was charged for the balance.' }); data.reload() }
    catch (e) { push({ kind: 'danger', title: 'Could not settle', msg: e instanceof Error ? e.message : undefined }) }
    finally { setBusy(false) }
  }

  return (
    <div className="card" style={{ padding: 18, display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
      <div style={{ width: 34, height: 34, borderRadius: 9, background: on ? 'var(--primary-soft)' : 'var(--surface-2)', color: on ? 'var(--primary)' : 'var(--muted)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
        <Icon name="bolt" size={16} />
      </div>
      <div style={{ flex: 1, minWidth: 200 }}>
        <div style={{ fontSize: 13.5, fontWeight: 600 }}>Pay-as-you-go</div>
        <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>
          {on
            ? 'On - AI keeps working past your credits; overage bills to your linked card.'
            : 'Off - AI stops when your monthly credits + packs run out (recommended default).'}
          {owed > 0 && <b style={{ color: 'var(--warning)' }}> {owed.toLocaleString()} credits owed.</b>}
          {!hasCard && !on && <span> Link a card to enable.</span>}
        </div>
      </div>
      {canManage && owed > 0 && <button className="btn btn-sm" disabled={busy} onClick={settle}>Settle now</button>}
      {canManage && (
        <button onClick={toggle} disabled={busy}
          style={{ width: 40, height: 23, borderRadius: 999, background: on ? 'var(--primary)' : 'var(--border-strong)', position: 'relative', transition: 'background 120ms', flexShrink: 0, opacity: busy ? 0.6 : 1 }}>
          <span style={{ position: 'absolute', top: 3, left: on ? 20 : 3, width: 17, height: 17, borderRadius: 999, background: 'var(--surface)', boxShadow: 'var(--shadow-sm)', transition: 'left 120ms' }} />
        </button>
      )}
    </div>
  )
}

// ── Users tab ────────────────────────────────────────────────────────────────

const ROLE_LABELS: Record<string, string> = { owner: 'Owner', admin: 'Admin', member: 'Member', viewer: 'Viewer' }

const UsersTab = ({ data, onInvite }: { data: BillingData; onInvite: () => void }) => {
  const { push } = useToast()
  const { open } = useModal()
  const router = useRouter()
  const { activeWorkspace } = useWorkspace()
  const wsId = activeWorkspace?.id
  const { members, overview, memberUsage } = data
  const seats = overview?.seats ?? 0
  const canManage = overview?.can_manage ?? false
  const [query, setQuery] = React.useState('')

  const setRole = async (m: Member, role: string) => {
    if (!wsId) return
    try { await updateMemberRole(wsId, m.user_id, role); push({ kind: 'success', title: `Role updated to ${role}` }); data.reload() }
    catch { push({ kind: 'danger', title: 'Could not change role' }) }
  }
  const remove = (m: Member) => {
    if (!wsId) return
    open(<ConfirmDialog title="Remove from workspace" message={`Remove ${memberLabel(m)}?`} confirmText="Remove" danger icon="x"
      onConfirm={async () => { try { await removeMember(wsId, m.user_id); push({ kind: 'danger', title: 'Member removed' }); data.reload() } catch { push({ kind: 'danger', title: 'Could not remove' }) } }} />)
  }
  const sendMessage = (m: Member) => { router.push(`/w/${wsId}/chat`); push({ kind: 'info', title: `Opening chat with ${memberLabel(m).split(' ')[0]}` }) }
  const viewProfile = (m: Member) => open(<MemberProfileModal m={m} usage={memberUsage[m.user_id]} />)

  const shown = members.filter(m => !query || `${memberLabel(m)} ${m.email}`.toLowerCase().includes(query.toLowerCase()))
  const totalCredits = Object.values(memberUsage).reduce((a, u) => a + u.credits, 0)

  return (
    <div className="card tbl-card">
      <div className="card-header">
        <div>
          <div className="card-title">Users & AI usage</div>
          <div className="card-sub">{members.length} of {seats} seats · {Math.max(0, seats - members.length)} available · {totalCredits.toLocaleString()} credits used this month</div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <div className="input" style={{ height: 32, width: 220 }}>
            <Icon name="search" size={12} style={{ color: 'var(--muted)', marginRight: 6 }} />
            <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search members…" style={{ fontSize: 12.5 }} />
          </div>
          <button className="btn btn-primary btn-sm" onClick={onInvite}><Icon name="plus" size={11} /> Invite</button>
        </div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1.4fr 1fr 50px', padding: '10px 20px', fontSize: 11, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.04em', background: 'var(--surface-2)', borderBottom: '1px solid var(--border)' }}>
        <span>Member</span><span>Role</span><span>AI usage (mo)</span><span>Joined</span><span></span>
      </div>
      {shown.map((m, i) => {
        const u = memberUsage[m.user_id]
        return (
          <div key={m.user_id} style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1.4fr 1fr 50px', alignItems: 'center', padding: '12px 20px', borderBottom: i < shown.length - 1 ? '1px solid var(--border)' : 0, fontSize: 13 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
              <Avatar name={memberLabel(m)} url={m?.avatar_url} size="md" />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{memberLabel(m)}</div>
                <div style={{ fontSize: 11.5, color: 'var(--muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.email}</div>
              </div>
            </div>
            {m.role === 'owner' || !canManage ? (
              <span><Badge kind="soft">{ROLE_LABELS[m.role] ?? m.role}</Badge></span>
            ) : (
              <Dropdown trigger={({ toggle }: { toggle: () => void }) => (
                <button className="btn btn-sm" onClick={toggle} style={{ height: 26, width: 'fit-content' }}>{ROLE_LABELS[m.role] ?? m.role} <Icon name="chevron_d" size={11} /></button>
              )}>
                <MenuItem icon="user" label="Member" onClick={() => setRole(m, 'member')} />
                <MenuItem icon="settings" label="Admin" onClick={() => setRole(m, 'admin')} />
                <MenuItem icon="lock" label="Viewer" onClick={() => setRole(m, 'viewer')} />
                <DropdownMenuSeparator />
                <MenuItem icon="x" label="Remove from workspace" danger onClick={() => remove(m)} />
              </Dropdown>
            )}
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span className="mono" style={{ fontWeight: 500 }}>{(u?.credits ?? 0).toLocaleString()}</span>
              <span style={{ fontSize: 11, color: 'var(--muted)' }}>credits</span>
              {u && u.requests > 0 && <span style={{ fontSize: 11, color: 'var(--muted)' }}>· {u.requests} req</span>}
            </div>
            <span style={{ color: 'var(--muted)' }}>{m.joined_at ? new Date(m.joined_at).toLocaleDateString() : '-'}</span>
            <Dropdown trigger={({ toggle }: { toggle: () => void }) => (
              <button className="btn btn-ghost btn-icon btn-sm" onClick={toggle}><Icon name="more_v" size={13} /></button>
            )}>
              <MenuItem icon="msg" label="Send message" onClick={() => sendMessage(m)} />
              <MenuItem icon="user" label="View profile" onClick={() => viewProfile(m)} />
              {canManage && m.role !== 'owner' && <>
                <DropdownMenuSeparator />
                <MenuItem icon="x" label="Remove from workspace" danger onClick={() => remove(m)} />
              </>}
            </Dropdown>
          </div>
        )
      })}
      <div style={{ padding: 14, background: 'var(--surface-2)', borderTop: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: 10 }}>
        <Icon name="alert" size={12} style={{ color: 'var(--primary)' }} />
        <span style={{ fontSize: 12.5 }}>Each member counts as one seat. Upgrade the plan to add more.</span>
        <span className="spacer" />
        <button className="btn btn-primary btn-sm" onClick={onInvite}><Icon name="plus" size={11} /> Invite members</button>
      </div>
    </div>
  )
}

const MemberProfileModal = ({ m, usage }: { m: Member; usage?: MemberUsage }) => {
  const { close } = useModal()
  const stats = [
    { label: 'Credits', value: (usage?.credits ?? 0).toLocaleString() },
    { label: 'Requests', value: (usage?.requests ?? 0).toLocaleString() },
    { label: 'Tokens', value: (usage?.tokens ?? 0).toLocaleString() },
  ]
  return (
    <div className="modal" style={{ width: 420 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '20px 20px 16px' }}>
        <Avatar name={memberLabel(m)} url={m?.avatar_url} size="lg" />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 16, fontWeight: 600 }}>{memberLabel(m)}</div>
          <div style={{ fontSize: 12.5, color: 'var(--muted)' }}>{m.email}</div>
        </div>
        <Badge kind="soft">{ROLE_LABELS[m.role] ?? m.role}</Badge>
      </div>
      <div style={{ padding: '0 20px 8px' }}>
        <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 8 }}>AI usage this month</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
          {stats.map(s => (
            <div key={s.label} style={{ padding: 12, borderRadius: 8, background: 'var(--surface-2)', textAlign: 'center' }}>
              <div className="mono" style={{ fontSize: 18, fontWeight: 600 }}>{s.value}</div>
              <div style={{ fontSize: 11, color: 'var(--muted)' }}>{s.label}</div>
            </div>
          ))}
        </div>
        <div style={{ marginTop: 12, fontSize: 12, color: 'var(--muted)' }}>Joined {m.joined_at ? new Date(m.joined_at).toLocaleDateString() : '-'}</div>
      </div>
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, padding: 16, borderTop: '1px solid var(--border)' }}>
        <button className="btn btn-sm" onClick={close}>Close</button>
      </div>
    </div>
  )
}

// ── AI credits tab ───────────────────────────────────────────────────────────

const CreditsTab = ({ data, onCheckout }: { data: BillingData; onCheckout: () => void }) => {
  const { open } = useModal()
  const { usage, plans, packs, overview } = data
  const canManage = overview?.can_manage ?? false
  const used = usage?.total ?? 0
  const limit = usage?.limit ?? 0
  const pool = overview?.purchased_credits ?? 0
  const available = overview?.credits_available ?? 0

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Balance */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 16 }}>
        {[
          { label: 'Used this month', value: used.toLocaleString(), sub: `of ${limit.toLocaleString()} monthly` },
          { label: 'Monthly remaining', value: Math.max(0, limit - used).toLocaleString(), sub: `resets ${nextChargeLabel()}` },
          { label: 'Credit-pack balance', value: pool.toLocaleString(), sub: 'never expires' },
          { label: 'Total available', value: available.toLocaleString(), sub: 'monthly + packs' },
        ].map(s => (
          <div key={s.label} className="card" style={{ padding: 18 }}>
            <div style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 500 }}>{s.label}</div>
            <div className="mono" style={{ fontSize: 26, fontWeight: 600, letterSpacing: '-0.02em', marginTop: 4 }}>{s.value}</div>
            <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>{s.sub}</div>
          </div>
        ))}
      </div>

      {/* Credit packs */}
      <div className="card">
        <div className="card-header">
          <div>
            <div className="card-title">Buy credit packs</div>
            <div className="card-sub">One-off top-ups · consumed after your monthly allowance · never expire</div>
          </div>
        </div>
        <div style={{ padding: 16, display: 'grid', gridTemplateColumns: `repeat(${Math.max(packs.length, 1)}, 1fr)`, gap: 12 }}>
          {packs.map(p => (
            <div key={p.id} className="card" style={{ padding: 18, border: '1px solid var(--border)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <div style={{ width: 15, height: 15, borderRadius: 4, background: 'var(--ai-grad)' }} />
                <span className="mono" style={{ fontSize: 20, fontWeight: 600 }}>{p.credits.toLocaleString()}</span>
                <span style={{ fontSize: 12, color: 'var(--muted)' }}>credits</span>
              </div>
              <div className="mono" style={{ fontSize: 15, fontWeight: 600, marginTop: 10 }}>${p.usd} <span style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 400 }}>/ Rs. {p.npr.toLocaleString()}</span></div>
              <button className="btn btn-ai btn-sm" style={{ width: '100%', justifyContent: 'center', marginTop: 12 }}
                disabled={!canManage} onClick={() => open(<BuyPackModal pack={p} providers={overview?.available_providers ?? ['esewa']} />)}>
                <Icon name="bolt" size={12} /> Buy pack
              </button>
            </div>
          ))}
          {packs.length === 0 && <div style={{ padding: 20, color: 'var(--muted)', fontSize: 13 }}>No credit packs available.</div>}
        </div>
      </div>

      {/* Plan comparison */}
      <div className="card">
        <div className="card-header">
          <div>
            <div className="card-title">Compare plans</div>
            <div className="card-sub">Upgrading raises seats, projects and monthly AI credits</div>
          </div>
        </div>
        <div style={{ padding: 16, display: 'grid', gridTemplateColumns: `repeat(${Math.max(plans.length, 1)}, 1fr)`, gap: 12 }}>
          {plans.map(p => {
            const current = overview?.plan === p.id
            return (
              <div key={p.id} className="card" style={{ padding: 18, border: current ? '2px solid var(--primary)' : '1px solid var(--border)', background: current ? 'var(--primary-soft)' : 'var(--surface)', position: 'relative' }}>
                {current && <Badge kind="success" style={{ position: 'absolute', top: -10, left: 14, background: 'var(--primary)', color: 'white', border: '1px solid var(--primary)' }}>Current</Badge>}
                <div style={{ fontSize: 14, fontWeight: 600 }}>{p.name}</div>
                <div className="mono" style={{ fontSize: 20, fontWeight: 600, marginTop: 6 }}>{p.usd > 0 ? `$${p.usd}` : 'Free'}<span style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 400 }}>{p.usd > 0 ? '/mo' : ''}</span></div>
                <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>{p.usd > 0 ? `Rs. ${p.npr.toLocaleString()}/mo` : ' '}</div>
                <ul style={{ listStyle: 'none', padding: 0, margin: '12px 0 0', display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {p.features.map(f => (
                    <li key={f} style={{ fontSize: 12, color: 'var(--fg-2)', display: 'flex', gap: 6 }}>
                      <Icon name="check" size={12} style={{ color: 'var(--primary)', flexShrink: 0, marginTop: 2 }} /> {f}
                    </li>
                  ))}
                </ul>
                {!current && p.usd > 0 && canManage && (
                  <button className="btn btn-primary btn-sm" style={{ width: '100%', justifyContent: 'center', marginTop: 14 }} onClick={onCheckout}>Upgrade</button>
                )}
              </div>
            )
          })}
        </div>
      </div>

      {/* Usage detail */}
      <div className="card">
        <div className="card-header">
          <div><div className="card-title">AI usage detail</div><div className="card-sub">This billing period</div></div>
          <Badge kind="ai">live</Badge>
        </div>
        <div style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 8 }}>
          {Object.entries(usage?.by_feature ?? {}).sort((a, b) => b[1] - a[1]).map(([feat, c]) => (
            <div key={feat} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5 }}>
              <span>{FEATURE_LABEL[feat] ?? feat}</span>
              <span className="mono" style={{ color: 'var(--muted)' }}>{c.toLocaleString()}</span>
            </div>
          ))}
          {used === 0 && <div style={{ fontSize: 12.5, color: 'var(--muted)' }}>No AI usage recorded yet this month.</div>}
        </div>
      </div>
    </div>
  )
}

const BuyPackModal = ({ pack, providers }: { pack: CreditPack; providers: string[] }) => {
  const { close } = useModal()
  const { push } = useToast()
  const { activeWorkspace } = useWorkspace()
  const wsId = activeWorkspace?.id
  const [provider, setProvider] = React.useState(providers[0] ?? 'esewa')
  const [busy, setBusy] = React.useState(false)
  const currency = PROVIDER_CURRENCY[provider] ?? 'USD'
  const price = currency === 'NPR' ? `Rs. ${pack.npr.toLocaleString()}` : `$${pack.usd}`

  const buy = async () => {
    if (!wsId || busy) return
    setBusy(true)
    try {
      const res = await buyCredits(wsId, pack.id, provider)
      performCheckout(res)
    } catch (e) { push({ kind: 'danger', title: 'Could not start checkout', msg: e instanceof Error ? e.message : undefined }); setBusy(false) }
  }

  return (
    <div className="modal" style={{ width: 420 }}>
      <div style={{ padding: '20px 20px 12px' }}>
        <div style={{ fontSize: 16, fontWeight: 600 }}>Buy {pack.credits.toLocaleString()} AI credits</div>
        <div style={{ fontSize: 12.5, color: 'var(--muted)', marginTop: 2 }}>Added to your balance immediately after payment. Credits never expire.</div>
      </div>
      <div style={{ padding: '0 20px 12px' }}>
        <div style={{ fontSize: 12, fontWeight: 500, color: 'var(--fg-2)', marginBottom: 8 }}>Pay with</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {providers.map(prov => (
            <button key={prov} onClick={() => setProvider(prov)}
              style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '11px 12px', borderRadius: 10, border: `2px solid ${provider === prov ? 'var(--primary)' : 'var(--border)'}`, background: provider === prov ? 'var(--primary-soft)' : 'var(--surface)' }}>
              <Brand name={prov} size={20} />
              <span style={{ fontWeight: 500, fontSize: 13 }}>{PROVIDER_LABEL[prov] ?? prov}</span>
              <span className="spacer" />
              <span className="mono" style={{ fontSize: 12.5, color: 'var(--muted)' }}>{PROVIDER_CURRENCY[prov] === 'NPR' ? `Rs. ${pack.npr.toLocaleString()}` : `$${pack.usd}`}</span>
              {provider === prov && <Icon name="check" size={14} style={{ color: 'var(--primary)' }} stroke={3} />}
            </button>
          ))}
        </div>
      </div>
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, padding: 16, borderTop: '1px solid var(--border)' }}>
        <button className="btn btn-sm" onClick={close} disabled={busy}>Cancel</button>
        <button className="btn btn-ai btn-sm" onClick={buy} disabled={busy}>
          {busy ? <span className="spinner" style={{ borderTopColor: 'white' }} /> : <Icon name="lock" size={12} />} Pay {price}
        </button>
      </div>
    </div>
  )
}

// ── Invoices tab ─────────────────────────────────────────────────────────────

const STATUS_BADGE: Record<string, string> = { paid: 'success', pending: 'warning', failed: 'danger', canceled: 'soft' }
const KIND_LABEL: Record<string, string> = { subscription: 'Subscription', credit_pack: 'Credit pack', overage: 'Pay-as-you-go' }

function invoiceLabel(row: Invoice): string {
  if (row.kind === 'credit_pack') return `${row.credits.toLocaleString()} AI credits`
  if (row.kind === 'overage') return `Pay-as-you-go · ${row.credits.toLocaleString()} credits`
  return `${row.plan.charAt(0).toUpperCase() + row.plan.slice(1)} plan`
}

function downloadInvoicePdf(row: Invoice, workspace: string, billedToEmail?: string) {
  const detail = row.kind === 'credit_pack'
    ? 'One-off AI credit top-up. Purchased credits never expire and are consumed after the monthly plan allowance.'
    : row.kind === 'overage'
      ? 'Pay-as-you-go AI usage beyond the included monthly allowance and purchased packs.'
      : `FlowAI ${row.plan} plan - monthly subscription.`

  exportInvoicePdf({
    invoiceNumber: `INV-${row.id.slice(0, 8).toUpperCase()}`,
    issuedAt: row.created_at,
    status: row.status,
    currency: row.currency,
    billedTo: { name: workspace, lines: billedToEmail ? [billedToEmail] : [] },
    lines: [{
      description: invoiceLabel(row),
      detail,
      qty: 1,
      unitPrice: row.amount,
      amount: row.amount,
    }],
    paymentMethod: PROVIDER_LABEL[row.provider] ?? row.provider,
    reference: row.id,
    notes: row.status === 'paid'
      ? 'Paid in full - no action required.'
      : row.status === 'pending'
        ? 'Awaiting confirmation from the payment provider.'
        : undefined,
    fileName: `invoice-${row.id.slice(0, 8)}`,
  })
}

function exportInvoicesCsv(invoices: Invoice[]) {
  const rows = [
    ['id', 'date', 'kind', 'plan', 'credits', 'provider', 'status', 'amount', 'currency'],
    ...invoices.map(r => [r.id, r.created_at, r.kind, r.plan, String(r.credits), r.provider, r.status, String(r.amount), r.currency]),
  ]
  const csv = rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
  a.download = 'flowai-invoices.csv'
  a.click()
  URL.revokeObjectURL(a.href)
}

const InvoicesTab = ({ data }: { data: BillingData }) => {
  const { activeWorkspace } = useWorkspace()
  const ws = activeWorkspace?.name ?? 'Workspace'
  return (
    <div className="card tbl-card">
      <div className="card-header">
        <div className="card-title">Invoices</div>
        <button className="btn btn-sm" disabled={data.invoices.length === 0} onClick={() => exportInvoicesCsv(data.invoices)}><Icon name="download" size={11} /> Export CSV</button>
      </div>
      {data.invoices.length === 0 && <div style={{ padding: '32px 20px', textAlign: 'center', color: 'var(--muted)', fontSize: 13 }}>No invoices yet. Purchases and upgrades appear here.</div>}
      {data.invoices.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: '130px 1.6fr 1fr 100px 110px 44px', padding: '10px 20px', fontSize: 11, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.04em', background: 'var(--surface-2)', borderBottom: '1px solid var(--border)' }}>
          <span>Date</span><span>Description</span><span>Provider</span><span>Status</span><span style={{ textAlign: 'right' }}>Amount</span><span></span>
        </div>
      )}
      {data.invoices.map((row, i) => (
        <div key={row.id} style={{ display: 'grid', gridTemplateColumns: '130px 1.6fr 1fr 100px 110px 44px', alignItems: 'center', padding: '12px 20px', borderBottom: i < data.invoices.length - 1 ? '1px solid var(--border)' : 0, fontSize: 13, gap: 10 }}>
          <span className="mono" style={{ fontSize: 12 }}>{fmtInvDate(row.created_at)}</span>
          <div style={{ minWidth: 0 }}>
            <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{invoiceLabel(row)}</div>
            <div className="mono" style={{ fontSize: 11, color: 'var(--muted)' }}>{KIND_LABEL[row.kind] ?? row.kind} · {row.id.slice(0, 8)}</div>
          </div>
          <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}><Brand name={row.provider} size={16} /> <span style={{ fontSize: 12.5 }}>{PROVIDER_LABEL[row.provider] ?? row.provider}</span></span>
          <Badge kind={STATUS_BADGE[row.status] ?? 'soft'}>{row.status}</Badge>
          <span style={{ fontWeight: 500, textAlign: 'right' }} className="mono">{money(row.amount, row.currency)}</span>
          <Tip label="Download PDF"><button className="btn btn-ghost btn-icon btn-sm" style={{ justifySelf: 'end' }} aria-label="Download PDF invoice" onClick={() => downloadInvoicePdf(row, ws)}><Icon name="download" size={13} /></button></Tip>
        </div>
      ))}
    </div>
  )
}

// ── Payment methods tab ──────────────────────────────────────────────────────

const PaymentTab = ({ data }: { data: BillingData }) => {
  const { push } = useToast()
  const { open } = useModal()
  const { activeWorkspace } = useWorkspace()
  const wsId = activeWorkspace?.id
  const { overview } = data
  const canManage = overview?.can_manage ?? false
  const card = overview?.card
  const providers = overview?.available_providers ?? ['esewa']
  const stripeReady = providers.includes('stripe')
  const [busy, setBusy] = React.useState(false)

  const link = async () => {
    if (!wsId || busy) return
    setBusy(true)
    try { const { url } = await linkCard(wsId); window.location.href = url }
    catch (e) { push({ kind: 'danger', title: 'Could not start card setup', msg: e instanceof Error ? e.message : undefined }); setBusy(false) }
  }
  const unlink = () => {
    if (!wsId) return
    open(<ConfirmDialog title="Unlink card" message="Remove the saved card? Pay-as-you-go will be turned off." confirmText="Unlink card" danger icon="card"
      onConfirm={async () => { try { await unlinkCard(wsId); push({ kind: 'success', title: 'Card unlinked' }); data.reload() } catch (e) { push({ kind: 'danger', title: 'Could not unlink', msg: e instanceof Error ? e.message : undefined }) } }} />)
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Saved card (Stripe) */}
      <div className="card">
        <div className="card-header">
          <div>
            <div className="card-title">Saved card</div>
            <div className="card-sub">Used for pay-as-you-go overage charges</div>
          </div>
        </div>
        <div style={{ padding: 18 }}>
          {card ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: 16, borderRadius: 10, border: '1px solid var(--border)', background: 'var(--surface-2)' }}>
              <div style={{ width: 46, height: 32, borderRadius: 6, background: 'var(--ai-grad)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white' }}><Icon name="card" size={18} /></div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 13.5, fontWeight: 600, textTransform: 'capitalize' }}>{card.brand} •••• {card.last4}</div>
                <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>Expires {card.exp || '-'}</div>
              </div>
              {canManage && <button className="btn btn-ghost btn-sm" style={{ color: 'var(--danger)' }} onClick={unlink}>Unlink</button>}
            </div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: 18, borderRadius: 10, border: '1px dashed var(--border-strong)' }}>
              <div style={{ width: 40, height: 40, borderRadius: 9, background: 'var(--surface-2)', color: 'var(--muted)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="card" size={18} /></div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 13.5, fontWeight: 600 }}>No card linked</div>
                <div style={{ fontSize: 12, color: 'var(--muted)' }}>{stripeReady ? 'Link a card to enable pay-as-you-go beyond your credits.' : 'Set STRIPE_SECRET_KEY on the backend to enable card linking.'}</div>
              </div>
              {canManage && <button className="btn btn-primary btn-sm" disabled={busy || !stripeReady} onClick={link}>{busy ? <span className="spinner" style={{ borderTopColor: 'white' }} /> : <Icon name="plus" size={11} />} Link card</button>}
            </div>
          )}
        </div>
      </div>

      {/* Available providers */}
      <div className="card">
        <div className="card-header">
          <div>
            <div className="card-title">Checkout methods</div>
            <div className="card-sub">Choose at checkout - eSewa/Khalti settle in NPR, Stripe in USD</div>
          </div>
        </div>
        <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
          {[
            { brand: 'esewa', label: 'eSewa', sub: 'Digital wallet · NPR', on: providers.includes('esewa') },
            { brand: 'khalti', label: 'Khalti', sub: 'Digital wallet · NPR', on: providers.includes('khalti') },
            { brand: 'stripe', label: 'Card (Stripe)', sub: 'Visa / Mastercard · USD', on: providers.includes('stripe') },
          ].map((c, i) => (
            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 14, padding: 14, borderRadius: 10, border: '1px solid var(--border)', opacity: c.on ? 1 : 0.5 }}>
              <div style={{ width: 44, height: 44, borderRadius: 8, background: 'var(--surface)', border: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Brand name={c.brand} size={24} />
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 13.5, fontWeight: 600 }}>{c.label}</div>
                <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>{c.sub}</div>
              </div>
              <Badge kind={c.on ? 'success' : 'soft'}>{c.on ? 'Available' : 'Not configured'}</Badge>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

// ── Checkout (plan upgrade) ──────────────────────────────────────────────────

const Checkout = ({ data, onClose }: { data: BillingData; onClose: () => void }) => {
  const { push } = useToast()
  const { activeWorkspace } = useWorkspace()
  const wsId = activeWorkspace?.id
  const { plans, overview } = data

  const paid = plans.filter(p => p.usd > 0)
  const defaultPlan = paid.find(p => p.id !== overview?.plan) ?? paid[0] ?? null
  const [planId, setPlanId] = React.useState<string>(defaultPlan?.id ?? 'pro')
  const providers = overview?.available_providers ?? ['esewa']
  const [provider, setProvider] = React.useState<string>(providers[0])
  const [busy, setBusy] = React.useState(false)
  const plan = plans.find(p => p.id === planId) ?? defaultPlan
  const currency = PROVIDER_CURRENCY[provider] ?? 'USD'
  const price = plan ? (currency === 'NPR' ? `Rs. ${plan.npr.toLocaleString()}` : `$${plan.usd}`) : '-'
  const isStripe = provider === 'stripe'

  const pay = async () => {
    if (!wsId || !plan) return
    setBusy(true)
    try {
      const res = await startCheckout(wsId, plan.id, provider)
      performCheckout(res)
    } catch (e) {
      push({ kind: 'danger', title: 'Could not start checkout', msg: e instanceof Error ? e.message : undefined })
      setBusy(false)
    }
  }

  return (
    <div className="content" style={{ padding: 0, display: 'flex', flexDirection: 'column', background: 'linear-gradient(180deg, #f0fdf4 0%, #fafafa 50%)' }}>
      <div style={{ height: 56, background: 'var(--surface)', borderBottom: '1px solid var(--border)', padding: '0 24px', display: 'flex', alignItems: 'center', gap: 12 }}>
        <button className="btn btn-ghost btn-icon btn-sm" onClick={onClose}><Icon name="chevron_l" size={14} /></button>
        <span style={{ fontSize: 13, color: 'var(--muted)' }}>Billing /</span>
        <span style={{ fontSize: 13, fontWeight: 500 }}>Checkout</span>
        <span className="spacer" />
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--muted)' }}>
          <Icon name="lock" size={12} /> Secured by the provider
        </span>
      </div>

      <div style={{ flex: 1, overflow: 'auto', padding: '32px 24px' }}>
        <div style={{ maxWidth: 980, margin: '0 auto' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr', gap: 20 }}>
            <div className="card" style={{ padding: 28 }}>
              <h2 style={{ fontSize: 20, fontWeight: 600, letterSpacing: '-0.01em', margin: 0 }}>Confirm your plan</h2>
              <p style={{ fontSize: 13, color: 'var(--muted)', marginTop: 4 }}>You&apos;re subscribing to FlowAI {plan?.name} · {price} / month</p>

              <div style={{ marginTop: 18, display: 'flex', gap: 10 }}>
                {paid.map(p => (
                  <button key={p.id} onClick={() => setPlanId(p.id)}
                    style={{ flex: 1, textAlign: 'left', padding: 14, borderRadius: 10, border: `2px solid ${planId === p.id ? 'var(--primary)' : 'var(--border)'}`, background: planId === p.id ? 'var(--primary-soft)' : 'var(--surface)' }}>
                    <div style={{ fontWeight: 600, fontSize: 14 }}>{p.name}</div>
                    <div className="mono" style={{ fontSize: 13, color: 'var(--muted)', marginTop: 2 }}>${p.usd} · Rs. {p.npr.toLocaleString()}/mo</div>
                    <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 4 }}>{p.seats} seats · {p.credits.toLocaleString()} credits</div>
                  </button>
                ))}
              </div>

              <div style={{ marginTop: 22 }}>
                <div style={{ fontSize: 12, fontWeight: 500, color: 'var(--fg-2)', marginBottom: 8 }}>Pay with</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {providers.map(prov => (
                    <button key={prov} onClick={() => setProvider(prov)}
                      style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px', borderRadius: 10, border: `2px solid ${provider === prov ? 'var(--primary)' : 'var(--border)'}`, background: provider === prov ? 'var(--primary-soft)' : 'var(--surface)' }}>
                      <Brand name={prov} size={22} />
                      <span style={{ fontWeight: 500, fontSize: 13.5 }}>{PROVIDER_LABEL[prov] ?? prov}</span>
                      <span style={{ fontSize: 11.5, color: 'var(--muted)' }}>{PROVIDER_CURRENCY[prov] === 'NPR' ? 'NPR' : 'USD'}</span>
                      <span className="spacer" />
                      {provider === prov && <Icon name="check" size={15} style={{ color: 'var(--primary)' }} stroke={3} />}
                    </button>
                  ))}
                </div>
              </div>

              {isStripe && (
                <div style={{ marginTop: 14, padding: 12, borderRadius: 8, background: 'var(--surface-2)', fontSize: 11.5, color: 'var(--fg-2)', lineHeight: 1.5 }}>
                  <b>Stripe test mode:</b> use card <span className="mono">4242 4242 4242 4242</span>, any future expiry, any CVC/ZIP.
                </div>
              )}

              <button className="btn btn-primary" disabled={busy || !plan}
                style={{ marginTop: 20, width: '100%', height: 44, borderRadius: 8, fontWeight: 600, justifyContent: 'center', opacity: busy ? 0.7 : 1 }}
                onClick={pay}>
                {busy ? <span className="spinner" style={{ borderTopColor: 'white' }} /> : <Icon name="lock" size={14} />}
                {busy ? 'Redirecting…' : `Pay ${price} with ${PROVIDER_LABEL[provider] ?? provider}`}
              </button>
              <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 10, textAlign: 'center' }}>
                You&apos;ll complete payment on {PROVIDER_LABEL[provider] ?? provider}&apos;s secure page. We never see your card or wallet credentials.
              </div>
            </div>

            <div className="card" style={{ padding: 22, height: 'fit-content' }}>
              <div style={{ fontWeight: 600, fontSize: 14, marginBottom: 4 }}>Order summary</div>
              <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 14 }}>Review before confirming</div>
              <div style={{ paddingBottom: 12, borderBottom: '1px solid var(--border)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, padding: '6px 0' }}>
                  <span>FlowAI {plan?.name}</span>
                  <span className="mono">{price}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, padding: '4px 0', color: 'var(--muted)' }}>
                  <span>{plan?.seats} seats · {plan?.credits.toLocaleString()} credits</span><span></span>
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 16, fontWeight: 600, padding: '12px 0 0' }}>
                <span>Total due today</span>
                <span className="mono">{price}</span>
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 4 }}>Recurring monthly. Cancel anytime.</div>
              <div style={{ marginTop: 18, padding: 12, borderRadius: 8, background: 'var(--surface-2)', display: 'flex', gap: 10 }}>
                <Icon name="shield" size={14} style={{ color: 'var(--primary)', marginTop: 2 }} />
                <div style={{ fontSize: 11.5, color: 'var(--fg-2)', lineHeight: 1.5 }}>
                  Payments are processed on the provider&apos;s secure hosted page.
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
