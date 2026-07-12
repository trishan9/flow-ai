'use client'

// Admin → Overview. Whole-platform counters, 30-day signup and AI-usage
// series, plan distribution, and revenue - all live from /admin/stats.

import React from 'react'
import { getAdminStats, type AdminStats } from '@/lib/api/admin'
import {
  MiniBars, PageHeader, StatTile, TableError, fillDays, fmtBytes, fmtNum,
} from '@/components/admin/ui'

const PLAN_COLORS: Record<string, string> = { free: 'var(--muted)', pro: '#00B864', business: '#7C3AED' }

export function AdminOverviewScreen() {
  const [stats, setStats] = React.useState<AdminStats | null>(null)
  const [error, setError] = React.useState<string | null>(null)

  const load = React.useCallback(async () => {
    setError(null)
    try { setStats(await getAdminStats()) }
    catch (e) { setError(e instanceof Error ? e.message : 'Failed to load platform stats') }
  }, [])

  React.useEffect(() => { load() }, [load])

  const loading = !stats && !error
  const v = (get: (s: AdminStats) => React.ReactNode) => (stats ? get(stats) : '-')

  const signups = stats
    ? fillDays(stats.signups_daily, 30, date => ({ date, count: 0 }))
    : []
  const aiDaily = stats
    ? fillDays(stats.ai_daily, 30, date => ({ date, credits: 0, requests: 0 }))
    : []
  const planTotal = stats ? Math.max(1, stats.workspaces_total) : 1

  return (
    <div className="content content-pad">
      <PageHeader
        title="Platform overview"
        sub={stats ? `${fmtNum(stats.users_total)} users · ${fmtNum(stats.workspaces_total)} workspaces` : 'Live platform metrics'}
        actions={<button className="btn btn-sm" onClick={load}>Refresh</button>}
      />

      {error && <div className="card"><TableError message={error} onRetry={load} /></div>}

      {!error && (
        <>
          {/* People */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12, marginBottom: 12 }}>
            <StatTile icon="users" color="#00B864" label="Total users"
              value={v(s => fmtNum(s.users_total))}
              sub={v(s => `+${s.users_new_7d} in the last 7 days`)} />
            <StatTile icon="check" color="#2563EB" label="Verified"
              value={v(s => fmtNum(s.users_verified))}
              sub={v(s => `${s.users_active} active accounts`)} />
            <StatTile icon="clock" color="#D97706" label="Active sessions"
              value={v(s => fmtNum(s.sessions_active_24h))} sub="seen in the last 24 h" />
            <StatTile icon="layers" color="#7C3AED" label="Workspaces"
              value={v(s => fmtNum(s.workspaces_total))}
              sub={v(s => `${fmtNum(s.projects_total)} projects`)} />
          </div>

          {/* Content volume */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12, marginBottom: 20 }}>
            <StatTile icon="checks" color="#00B864" label="Tasks" value={v(s => fmtNum(s.tasks_total))} />
            <StatTile icon="doc" color="#2563EB" label="Docs" value={v(s => fmtNum(s.docs_total))}
              sub={v(s => `${fmtNum(s.decisions_total)} decisions`)} />
            <StatTile icon="msg" color="#D97706" label="Messages" value={v(s => fmtNum(s.messages_total))} />
            <StatTile icon="video" color="#DB2777" label="Meetings" value={v(s => fmtNum(s.meetings_total))} />
            <StatTile icon="folder" color="#0EA5E9" label="Files" value={v(s => fmtNum(s.files_total))}
              sub={v(s => fmtBytes(s.files_bytes))} />
            <StatTile icon="zap" color="#7C3AED" label="Automations"
              value={v(s => fmtNum(s.automations_total))}
              sub={v(s => `${s.automations_active} active`)} />
          </div>

          {/* Time series */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 12, marginBottom: 20 }}>
            <div className="card" style={{ padding: 16 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 12 }}>
                <span style={{ fontSize: 13, fontWeight: 600 }}>Signups · last 30 days</span>
                <span style={{ fontSize: 12, color: 'var(--muted)' }}>{v(s => `+${fmtNum(s.users_new_7d)} this week`)}</span>
              </div>
              {loading
                ? <div className="skeleton" style={{ height: 64 }} />
                : <MiniBars title="Daily signups" color="#00B864" data={signups.map(d => ({ label: d.date, value: d.count }))} />}
            </div>
            <div className="card" style={{ padding: 16 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 12 }}>
                <span style={{ fontSize: 13, fontWeight: 600 }}>AI credits · last 30 days</span>
                <span style={{ fontSize: 12, color: 'var(--muted)' }}>
                  {v(s => `${fmtNum(s.ai_credits_30d)} credits · ${fmtNum(s.ai_requests_30d)} requests`)}
                </span>
              </div>
              {loading
                ? <div className="skeleton" style={{ height: 64 }} />
                : <MiniBars title="Daily AI credits" color="#7C3AED" data={aiDaily.map(d => ({ label: d.date, value: d.credits }))} />}
            </div>
          </div>

          {/* Plans + revenue */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 12 }}>
            <div className="card" style={{ padding: 16 }}>
              <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 12 }}>Plan distribution</div>
              {loading && <div className="skeleton" style={{ height: 72 }} />}
              {stats && ['free', 'pro', 'business'].map(plan => {
                const n = stats.plan_distribution[plan] ?? 0
                return (
                  <div key={plan} style={{ marginBottom: 10 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, marginBottom: 4 }}>
                      <span style={{ textTransform: 'capitalize' }}>{plan}</span>
                      <span style={{ color: 'var(--muted)' }}>{fmtNum(n)} workspace{n === 1 ? '' : 's'}</span>
                    </div>
                    <div style={{ height: 6, borderRadius: 999, background: 'var(--surface-2)', overflow: 'hidden' }}>
                      <div style={{ height: '100%', width: `${(n / planTotal) * 100}%`, borderRadius: 999, background: PLAN_COLORS[plan], transition: 'width 500ms ease' }} />
                    </div>
                  </div>
                )
              })}
            </div>
            <div className="card" style={{ padding: 16 }}>
              <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 12 }}>Revenue</div>
              {loading && <div className="skeleton" style={{ height: 72 }} />}
              {stats && (
                <>
                  {Object.keys(stats.revenue).length === 0 && (
                    <div style={{ fontSize: 13, color: 'var(--muted)' }}>No paid invoices yet.</div>
                  )}
                  {Object.entries(stats.revenue).map(([currency, total]) => (
                    <div key={currency} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', padding: '6px 0', borderBottom: '1px solid var(--border)' }}>
                      <span style={{ fontSize: 12.5, color: 'var(--muted)' }}>{currency}</span>
                      <span style={{ fontFamily: 'var(--font-mono)', fontSize: 18, fontWeight: 600 }}>
                        {currency === 'NPR' ? 'रु ' : '$'}{fmtNum(Math.round(total))}
                      </span>
                    </div>
                  ))}
                  <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 8 }}>
                    {fmtNum(stats.payments_paid)} paid invoice{stats.payments_paid === 1 ? '' : 's'} all-time
                  </div>
                </>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  )
}
