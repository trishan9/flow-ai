'use client'

// Admin → Billing. Plan catalogue with live subscriber counts and collected
// revenue, plus the full cross-platform payment ledger.

import React from 'react'
import { Badge, Icon } from '@/components/flowai/primitives'
import { getAdminBilling, type AdminBilling } from '@/lib/api/admin'
import {
  EmptyState, PageHeader, Pager, TableError, TableHead, TableSkeleton, fmtDateTime, fmtNum,
} from '@/components/admin/ui'

const TEMPLATE = 'minmax(150px,1.2fr) minmax(160px,1.2fr) 100px 90px 110px 130px'
const PER_PAGE = 25
const PAY_BADGE: Record<string, string> = { paid: 'success', pending: 'warning', failed: 'danger', canceled: 'soft' }
const PLAN_COLORS: Record<string, string> = { free: 'var(--muted)', pro: '#00B864', business: '#7C3AED' }

const money = (currency: string, n: number) => `${currency === 'NPR' ? 'रु ' : '$'}${fmtNum(n)}`

export function AdminBillingScreen() {
  const [data, setData] = React.useState<AdminBilling | null>(null)
  const [page, setPage] = React.useState(1)
  const [error, setError] = React.useState<string | null>(null)

  const load = React.useCallback(async (p: number) => {
    setError(null)
    try { setData(await getAdminBilling({ page: p, per_page: PER_PAGE })) }
    catch (e) { setError(e instanceof Error ? e.message : 'Failed to load billing data') }
  }, [])

  React.useEffect(() => { load(page) }, [load, page])

  const loading = !data && !error

  return (
    <div className="content content-pad">
      <PageHeader
        title="Billing"
        sub={data ? `${fmtNum(data.payments_total)} payment${data.payments_total === 1 ? '' : 's'} recorded` : 'Plans & payments'}
      />

      {/* Plan catalogue */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12, marginBottom: 20 }}>
        {loading && [0, 1, 2].map(i => <div key={i} className="skeleton" style={{ height: 190, borderRadius: 12 }} />)}
        {data?.plans.map(plan => (
          <div key={plan.id} className="card" style={{ padding: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
              <span style={{ fontSize: 14, fontWeight: 600, color: PLAN_COLORS[plan.id] }}>{plan.name}</span>
              <Badge kind="soft">{fmtNum(plan.workspace_count)} workspace{plan.workspace_count === 1 ? '' : 's'}</Badge>
            </div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 24, fontWeight: 600, letterSpacing: '-0.02em' }}>
              ${plan.usd}<span style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 400 }}> / mo · रु {fmtNum(plan.npr)}</span>
            </div>
            <div style={{ fontSize: 11.5, color: 'var(--muted)', margin: '4px 0 10px' }}>
              {plan.seats} seats · {plan.projects} projects · {fmtNum(plan.credits)} AI credits / mo
            </div>
            <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'grid', gap: 4 }}>
              {plan.features.map(f => (
                <li key={f} style={{ fontSize: 12, color: 'var(--muted)', display: 'flex', gap: 6, alignItems: 'center' }}>
                  <Icon name="check" size={11} style={{ color: PLAN_COLORS[plan.id] }} /> {f}
                </li>
              ))}
            </ul>
            {Object.keys(plan.revenue).length > 0 && (
              <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--border)', fontSize: 12 }}>
                Collected: {Object.entries(plan.revenue).map(([cur, total]) => money(cur, Math.round(total))).join(' · ')}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Payment ledger */}
      <div className="card tbl-card">
        <TableHead template={TEMPLATE} columns={['Workspace', 'Payer', 'Provider', 'Plan', 'Amount', 'Date / status']} />
        {loading && <TableSkeleton template={TEMPLATE} />}
        {error && <TableError message={error} onRetry={() => load(page)} />}
        {data?.payments.map((p, i) => (
          <div key={p.id} style={{ display: 'grid', gridTemplateColumns: TEMPLATE, gap: 8, alignItems: 'center', padding: '12px 20px', borderTop: i ? '1px solid var(--border)' : 0, fontSize: 13 }}>
            <span style={{ fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.workspace_name ?? '-'}</span>
            <span style={{ color: 'var(--muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.user_email ?? '-'}</span>
            <span style={{ textTransform: 'capitalize', color: 'var(--muted)' }}>{p.provider}</span>
            <span style={{ textTransform: 'capitalize' }}>{p.plan}</span>
            <span style={{ fontFamily: 'var(--font-mono)' }}>{money(p.currency, p.amount)}</span>
            <span style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--muted)', fontSize: 12 }}>
              <Badge kind={PAY_BADGE[p.status] ?? 'soft'}>{p.status}</Badge> {fmtDateTime(p.created_at)}
            </span>
          </div>
        ))}
        {data && data.payments.length === 0 && (
          <EmptyState icon="card" message="No payments recorded yet" />
        )}
      </div>

      {data && <Pager page={page} perPage={PER_PAGE} total={data.payments_total} onPage={setPage} />}
    </div>
  )
}
