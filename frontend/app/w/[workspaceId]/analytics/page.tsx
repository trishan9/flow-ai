'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Sparkles, Zap, Hash, Users, TrendingUp, Loader2, Cpu } from 'lucide-react'
import { Topbar } from '@/components/layout/Topbar'
import { RequirePermission } from '@/components/flowai/RequirePermission'
import { useWorkspace } from '@/contexts/workspace-context'
import { getAnalytics, FEATURE_LABELS, type Analytics } from '@/lib/api/analytics'

const T = {
  border: 'var(--border)', fg: 'var(--fg)', muted: 'var(--muted)', muted2: 'var(--muted-2)',
  surface2: 'var(--surface-2)', primary: 'var(--primary)',
}
const FEATURE_COLOR: Record<string, string> = {
  ai_code: 'var(--primary)', ai_content: '#f59e0b', ai_docs: '#0ea5e9',
  ai_design: '#8b5cf6', meeting_summary: '#a855f7', briefing: '#14b8a6',
}
const colorFor = (f: string) => FEATURE_COLOR[f] ?? '#94a3b8'
const AV = ['#6366f1', '#0ea5e9', '#10b981', '#f59e0b', '#ef4444', '#ec4899', '#8b5cf6', '#14b8a6']
function avColor(s: string) { let h = 0; for (let i = 0; i < s.length; i++) h = s.charCodeAt(i) + ((h << 5) - h); return AV[Math.abs(h) % AV.length] }
const fmt = (n: number) => n.toLocaleString()

function Card({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) {
  return <div style={{ background: 'var(--surface)', border: `1px solid ${T.border}`, borderRadius: 14, padding: 20, ...style }}>{children}</div>
}

function KpiTile({ icon, bg, label, value, sub }: { icon: React.ReactNode; bg: string; label: string; value: string; sub?: string }) {
  return (
    <Card>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <div style={{ width: 30, height: 30, borderRadius: 8, background: bg, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', flexShrink: 0 }}>{icon}</div>
        <div style={{ fontSize: 12, color: T.muted, fontWeight: 500 }}>{label}</div>
      </div>
      <div style={{ fontSize: 28, fontWeight: 700, letterSpacing: '-0.02em', marginTop: 12, fontFamily: 'var(--font-mono)', color: T.fg }}>{value}</div>
      {sub && <div style={{ fontSize: 12, color: T.muted, marginTop: 4 }}>{sub}</div>}
    </Card>
  )
}

const METRICS = [
  { key: 'credits', label: 'Credits', color: 'var(--primary)' },
  { key: 'requests', label: 'Requests', color: '#0ea5e9' },
  { key: 'tokens', label: 'Tokens', color: '#8b5cf6' },
] as const
type MetricKey = typeof METRICS[number]['key']

/* Usage-over-time area chart, switchable between credits / requests / tokens
   and interactive: hover any day for a tooltip with all three metrics. */
function UsageChart({ daily, metric }: { daily: Analytics['daily']; metric: MetricKey }) {
  const [hover, setHover] = useState<number | null>(null)
  const W = 640, H = 200, P = 28
  if (daily.length === 0) {
    return <div style={{ height: H, display: 'flex', alignItems: 'center', justifyContent: 'center', color: T.muted2, fontSize: 13 }}>No AI usage in this period yet.</div>
  }
  const meta = METRICS.find(m => m.key === metric)!
  const vals = daily.map(d => d[metric])
  const max = Math.max(...vals, 5)
  const xs = (i: number) => P + (i * (W - P * 2)) / Math.max(daily.length - 1, 1)
  const ys = (v: number) => H - P - (v / max) * (H - P * 2)
  const line = vals.map((v, i) => `${i ? 'L' : 'M'}${xs(i)},${ys(v)}`).join(' ')
  const area = `${line} L${xs(daily.length - 1)},${ys(0)} L${xs(0)},${ys(0)} Z`
  const bandW = (W - P * 2) / Math.max(daily.length - 1, 1)
  return (
    <div style={{ position: 'relative' }}>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: H, display: 'block' }} onMouseLeave={() => setHover(null)}>
        <defs><linearGradient id="ua" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={meta.color} stopOpacity="0.18" /><stop offset="1" stopColor={meta.color} stopOpacity="0" /></linearGradient></defs>
        {[0, Math.round(max / 2), max].map(g => <line key={g} x1={P} x2={W - P} y1={ys(g)} y2={ys(g)} stroke="var(--surface-3)" />)}
        {[0, Math.round(max / 2), max].map(g => <text key={g} x={4} y={ys(g) + 3} fontSize={9} fill={T.muted2}>{fmt(g)}</text>)}
        <path d={area} fill="url(#ua)" />
        <path d={line} stroke={meta.color} strokeWidth={2} fill="none" />
        {hover !== null && <line x1={xs(hover)} x2={xs(hover)} y1={P - 8} y2={H - P} stroke="var(--border-strong)" strokeWidth={1} strokeDasharray="2 3" />}
        {vals.map((v, i) => <circle key={i} cx={xs(i)} cy={ys(v)} r={hover === i ? 5 : 2.5} fill={meta.color} style={{ transition: 'r 100ms' }} />)}
        {daily.filter((_, i) => i % Math.ceil(daily.length / 7) === 0).map((d) => {
          const idx = daily.indexOf(d)
          return <text key={d.date} x={xs(idx)} y={H - 8} textAnchor="middle" fontSize={9} fill={T.muted}>{d.date.slice(5)}</text>
        })}
        {daily.map((_, i) => <rect key={'h' + i} x={xs(i) - bandW / 2} y={0} width={bandW} height={H} fill="transparent" onMouseEnter={() => setHover(i)} style={{ cursor: 'crosshair' }} />)}
      </svg>
      {hover !== null && (
        <div style={{ position: 'absolute', left: `${(xs(hover) / W) * 100}%`, top: Math.max(2, ys(vals[hover]) - 78), transform: 'translateX(-50%)', pointerEvents: 'none', background: T.fg, color: '#fff', borderRadius: 8, padding: '7px 10px', fontSize: 11, lineHeight: 1.6, whiteSpace: 'nowrap', boxShadow: 'var(--shadow-md)', zIndex: 2 }}>
          <div style={{ fontWeight: 600, marginBottom: 2 }}>{daily[hover].date}</div>
          <div>Credits <b>{fmt(daily[hover].credits)}</b></div>
          <div>Requests <b>{fmt(daily[hover].requests)}</b></div>
          <div>Tokens <b>{fmt(daily[hover].tokens)}</b></div>
        </div>
      )}
    </div>
  )
}

/* Credit share by feature - interactive donut. */
function FeatureDonut({ features }: { features: Analytics['by_feature'] }) {
  const [hover, setHover] = useState<number | null>(null)
  const rows = features.filter(f => f.credits > 0)
  const total = rows.reduce((s, f) => s + f.credits, 0) || 1
  const R = 52, C = 2 * Math.PI * R
  let acc = 0
  const segs = rows.map(f => { const frac = f.credits / total; const seg = { f, color: colorFor(f.feature), dash: frac * C, offset: acc * C, pct: Math.round(frac * 100) }; acc += frac; return seg })
  const active = hover !== null ? segs[hover] : null
  if (rows.length === 0) return <div style={{ color: T.muted2, fontSize: 13, padding: 20 }}>No feature usage yet.</div>
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
      <svg width={132} height={132} viewBox="0 0 132 132" style={{ flexShrink: 0 }} onMouseLeave={() => setHover(null)}>
        <circle cx={66} cy={66} r={R} fill="none" stroke="var(--surface-3)" strokeWidth={13} />
        {segs.map((s, i) => (
          <circle key={i} cx={66} cy={66} r={R} fill="none" stroke={s.color} strokeWidth={hover === i ? 17 : 13}
            strokeDasharray={`${s.dash} ${C - s.dash}`} strokeDashoffset={`${-s.offset}`} transform="rotate(-90 66 66)"
            opacity={hover !== null && hover !== i ? 0.4 : 1}
            onMouseEnter={() => setHover(i)} style={{ cursor: 'pointer', transition: 'stroke-width 120ms, opacity 120ms' }} />
        ))}
        <text x={66} y={active ? 62 : 63} textAnchor="middle" fontSize={22} fontWeight={700} fill={active ? active.color : T.fg} fontFamily="var(--font-mono)">{active ? `${active.pct}%` : fmt(total)}</text>
        <text x={66} y={active ? 78 : 79} textAnchor="middle" fontSize={9.5} fill={T.muted}>{active ? (FEATURE_LABELS[active.f.feature] ?? active.f.feature) : 'credits'}</text>
      </svg>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 2 }}>
        {segs.map((s, i) => (
          <div key={s.f.feature} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}
            style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 6px', margin: '0 -6px', borderRadius: 7, background: hover === i ? T.surface2 : 'transparent', transition: 'background 120ms' }}>
            <span style={{ width: 9, height: 9, borderRadius: 3, background: s.color, flexShrink: 0 }} />
            <span style={{ flex: 1, fontSize: 12.5, color: T.fg }}>{FEATURE_LABELS[s.f.feature] ?? s.f.feature}</span>
            <span style={{ fontSize: 12, fontFamily: 'var(--font-mono)', color: T.muted }}>{s.pct}%</span>
          </div>
        ))}
      </div>
    </div>
  )
}

/* Top users by credits - interactive horizontal bars. */
function TopUsersBar({ users }: { users: Analytics['by_user'] }) {
  const [hover, setHover] = useState<number | null>(null)
  const top = users.slice(0, 6)
  const max = Math.max(1, ...top.map(u => u.credits))
  if (top.length === 0) return <div style={{ color: T.muted2, fontSize: 13 }}>No usage recorded yet.</div>
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {top.map((u, i) => {
        const name = u.name || u.email?.split('@')[0] || 'Unknown'
        const on = hover === i
        return (
          <div key={u.user_id ?? i} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} style={{ cursor: 'default' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4, fontSize: 12.5 }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
                <span style={{ width: 20, height: 20, borderRadius: '50%', background: avColor(name), color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 9, fontWeight: 700, flexShrink: 0 }}>{name.slice(0, 2).toUpperCase()}</span>
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: on ? 600 : 400 }}>{name}</span>
              </span>
              <span style={{ fontFamily: 'var(--font-mono)', color: on ? T.fg : T.muted, fontSize: 11.5 }}>{on ? `${fmt(u.credits)} cr · ${fmt(u.requests)} req` : `${fmt(u.credits)} cr`}</span>
            </div>
            <div style={{ height: 8, borderRadius: 999, background: T.surface2, overflow: 'hidden' }}>
              <div style={{ height: '100%', width: `${(u.credits / max) * 100}%`, background: avColor(name), borderRadius: 999, opacity: on ? 1 : 0.85, transition: 'opacity 120ms' }} />
            </div>
          </div>
        )
      })}
    </div>
  )
}

export default function AnalyticsPage() {
  const { activeWorkspace } = useWorkspace()
  const wsId = activeWorkspace?.id
  const [days, setDays] = useState(30)
  const [data, setData] = useState<Analytics | null>(null)
  const [loading, setLoading] = useState(true)

  const load = useCallback(() => {
    if (!wsId) return
    setLoading(true)
    getAnalytics(wsId, days).then(setData).catch(() => setData(null)).finally(() => setLoading(false))
  }, [wsId, days])
  useEffect(() => { load() }, [load])

  const maxFeatCredits = useMemo(() => Math.max(1, ...(data?.by_feature.map(f => f.credits) ?? [])), [data])
  const creditsPct = data && data.credits_limit ? Math.round((data.credits_used / data.credits_limit) * 100) : 0
  const [metric, setMetric] = useState<MetricKey>('credits')

  return (
    <RequirePermission permission="view_analytics" label="Analytics">
      <Topbar title="Analytics" />
      <div style={{ flex: 1, overflowY: 'auto', background: 'var(--surface)', padding: '24px 32px' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 18 }}>
          <div>
            <h1 style={{ fontSize: 22, fontWeight: 700, margin: 0, letterSpacing: '-0.02em', color: T.fg }}>Analytics &amp; insights</h1>
            <div style={{ fontSize: 13, color: T.muted, marginTop: 3 }}>AI usage across {activeWorkspace?.name ?? 'your workspace'}{data ? ` · since ${data.period_start}` : ''}</div>
          </div>
          <div style={{ display: 'flex', gap: 6, background: 'var(--surface)', border: `1px solid ${T.border}`, borderRadius: 9, padding: 3 }}>
            {[7, 30, 90].map(d => (
              <button key={d} onClick={() => setDays(d)} style={{ padding: '5px 12px', borderRadius: 6, fontSize: 12.5, fontWeight: 500, border: 'none', cursor: 'pointer', background: days === d ? 'var(--primary-soft)' : 'transparent', color: days === d ? T.primary : T.muted }}>{d}d</button>
            ))}
          </div>
        </div>

        {loading && !data ? (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 80, color: T.muted }}><Loader2 size={22} className="animate-spin" /></div>
        ) : !data ? (
          <Card><div style={{ color: T.muted, fontSize: 13 }}>Could not load analytics. <button onClick={load} style={{ color: T.primary, background: 'none', border: 'none', cursor: 'pointer', textDecoration: 'underline' }}>Retry</button></div></Card>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            {/* KPI row */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 14 }}>
              <KpiTile icon={<Sparkles size={14} />} bg="linear-gradient(135deg,#16a34a,#14b8a6,#0ea5e9)" label="AI credits used" value={fmt(data.credits_used)} sub={`${creditsPct}% of ${fmt(data.credits_limit)} this month`} />
              <KpiTile icon={<Hash size={14} />} bg="#0ea5e9" label="AI requests" value={fmt(data.requests)} sub={`over ${data.days} days`} />
              <KpiTile icon={<Cpu size={14} />} bg="#8b5cf6" label="Tokens processed" value={fmt(data.tokens_used)} sub="Prompt + completion tokens" />
              <KpiTile icon={<Users size={14} />} bg="#f59e0b" label="Active AI users" value={fmt(data.active_users)} sub="distinct members" />
            </div>

            {/* Usage over time (metric-switchable) + credit-share donut */}
            <div style={{ display: 'grid', gridTemplateColumns: '1.5fr 1fr', gap: 18 }}>
              <Card>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 6 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <TrendingUp size={15} color={T.primary} />
                    <div style={{ fontSize: 14, fontWeight: 600 }}>Usage over time</div>
                  </div>
                  {/* Metric toggle - switch the series between credits / requests / tokens */}
                  <div style={{ display: 'flex', gap: 3, background: T.surface2, borderRadius: 8, padding: 3 }}>
                    {METRICS.map(m => (
                      <button key={m.key} onClick={() => setMetric(m.key)}
                        style={{ padding: '4px 10px', borderRadius: 5, fontSize: 11.5, fontWeight: 600, border: 'none', cursor: 'pointer', background: metric === m.key ? '#fff' : 'transparent', color: metric === m.key ? T.fg : T.muted, boxShadow: metric === m.key ? 'var(--shadow-sm)' : 'none' }}>{m.label}</button>
                    ))}
                  </div>
                </div>
                <div style={{ fontSize: 12.5, color: T.muted, marginBottom: 10 }}>Daily {METRICS.find(m => m.key === metric)!.label.toLowerCase()} - hover any day for details</div>
                <UsageChart daily={data.daily} metric={metric} />
              </Card>
              <Card>
                <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 4 }}>Credit share by feature</div>
                <div style={{ fontSize: 12.5, color: T.muted, marginBottom: 14 }}>Share of AI credits consumed</div>
                <FeatureDonut features={data.by_feature} />
              </Card>
            </div>

            {/* Feature detail bars + top-users bar chart */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 18 }}>
              <Card>
                <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 4 }}>Credits by feature</div>
                <div style={{ fontSize: 12.5, color: T.muted, marginBottom: 14 }}>Credit consumption per AI feature</div>
                {data.by_feature.length === 0 && <div style={{ color: T.muted2, fontSize: 13 }}>No feature usage yet.</div>}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  {data.by_feature.map(f => (
                    <div key={f.feature}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 5, fontSize: 12.5 }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                          <span style={{ width: 8, height: 8, borderRadius: 2, background: colorFor(f.feature) }} />
                          {FEATURE_LABELS[f.feature] ?? f.feature}
                        </span>
                        <span style={{ color: T.muted, fontFamily: 'var(--font-mono)', fontSize: 11.5 }}>{fmt(f.credits)} cr · {fmt(f.requests)} req</span>
                      </div>
                      <div style={{ height: 6, borderRadius: 999, background: T.surface2, overflow: 'hidden' }}>
                        <div style={{ height: '100%', width: `${(f.credits / maxFeatCredits) * 100}%`, background: colorFor(f.feature), borderRadius: 999 }} />
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
              <Card>
                <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 4 }}>Top users by credits</div>
                <div style={{ fontSize: 12.5, color: T.muted, marginBottom: 14 }}>Highest AI consumers - hover for requests</div>
                <TopUsersBar users={data.by_user} />
              </Card>
            </div>

            {/* Per-user leaderboard + feature adoption table */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 18 }}>
              <Card style={{ padding: 0, overflow: 'hidden' }}>
                <div style={{ padding: '16px 20px 10px' }}>
                  <div style={{ fontSize: 14, fontWeight: 600 }}>Top users</div>
                  <div style={{ fontSize: 12.5, color: T.muted, marginTop: 2 }}>AI consumption by member</div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 90px 70px 90px', padding: '8px 20px', background: T.surface2, borderTop: `1px solid ${T.border}`, borderBottom: `1px solid ${T.border}`, fontSize: 11, fontWeight: 600, color: T.muted, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  <span>Member</span><span style={{ textAlign: 'right' }}>Credits</span><span style={{ textAlign: 'right' }}>Reqs</span><span style={{ textAlign: 'right' }}>Tokens</span>
                </div>
                {data.by_user.length === 0 && <div style={{ padding: 20, color: T.muted2, fontSize: 13 }}>No usage recorded yet.</div>}
                {data.by_user.map((u, i) => {
                  const name = u.name || u.email?.split('@')[0] || 'Unknown'
                  return (
                    <div key={u.user_id ?? i} style={{ display: 'grid', gridTemplateColumns: '1fr 90px 70px 90px', alignItems: 'center', padding: '11px 20px', borderTop: i ? `1px solid ${T.border}` : 'none', fontSize: 13 }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
                        <span style={{ width: 26, height: 26, borderRadius: '50%', background: avColor(name), color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 700, flexShrink: 0 }}>{name.slice(0, 2).toUpperCase()}</span>
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</span>
                      </span>
                      <span style={{ textAlign: 'right', fontFamily: 'var(--font-mono)', fontWeight: 600 }}>{fmt(u.credits)}</span>
                      <span style={{ textAlign: 'right', fontFamily: 'var(--font-mono)', color: T.muted }}>{fmt(u.requests)}</span>
                      <span style={{ textAlign: 'right', fontFamily: 'var(--font-mono)', color: T.muted }}>{fmt(u.tokens)}</span>
                    </div>
                  )
                })}
              </Card>

              <Card style={{ padding: 0, overflow: 'hidden' }}>
                <div style={{ padding: '16px 20px 10px' }}>
                  <div style={{ fontSize: 14, fontWeight: 600 }}>Feature adoption</div>
                  <div style={{ fontSize: 12.5, color: T.muted, marginTop: 2 }}>Requests &amp; tokens per feature</div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 80px 70px 90px', padding: '8px 20px', background: T.surface2, borderTop: `1px solid ${T.border}`, borderBottom: `1px solid ${T.border}`, fontSize: 11, fontWeight: 600, color: T.muted, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  <span>Feature</span><span style={{ textAlign: 'right' }}>Reqs</span><span style={{ textAlign: 'right' }}>Cr</span><span style={{ textAlign: 'right' }}>Tokens</span>
                </div>
                {data.by_feature.length === 0 && <div style={{ padding: 20, color: T.muted2, fontSize: 13 }}>No features used yet.</div>}
                {data.by_feature.map((f, i) => (
                  <div key={f.feature} style={{ display: 'grid', gridTemplateColumns: '1fr 80px 70px 90px', alignItems: 'center', padding: '11px 20px', borderTop: i ? `1px solid ${T.border}` : 'none', fontSize: 13 }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}><span style={{ width: 8, height: 8, borderRadius: 2, background: colorFor(f.feature) }} />{FEATURE_LABELS[f.feature] ?? f.feature}</span>
                    <span style={{ textAlign: 'right', fontFamily: 'var(--font-mono)', fontWeight: 600 }}>{fmt(f.requests)}</span>
                    <span style={{ textAlign: 'right', fontFamily: 'var(--font-mono)', color: T.muted }}>{fmt(f.credits)}</span>
                    <span style={{ textAlign: 'right', fontFamily: 'var(--font-mono)', color: T.muted }}>{fmt(f.tokens)}</span>
                  </div>
                ))}
              </Card>
            </div>
          </div>
        )}
      </div>
    </RequirePermission>
  )
}
