'use client'

// Admin → AI. The live AI provider configuration (env-driven) plus 30-day
// usage per feature and the credit allowance of each plan.

import React from 'react'
import { Badge, Icon } from '@/components/flowai/primitives'
import { getAdminAIConfig, type AdminAIConfig } from '@/lib/api/admin'
import {
  EmptyState, PageHeader, TableError, TableHead, TableSkeleton, fmtNum,
} from '@/components/admin/ui'

const TEMPLATE = 'minmax(160px,1.4fr) 110px 110px 130px'

const FEATURE_LABELS: Record<string, string> = {
  ai_code: 'AI Code', ai_content: 'AI Content', ai_docs: 'AI Docs', ai_design: 'AI Design',
  meeting_summary: 'Meeting summaries', briefing: 'Daily briefing', ai_chat: 'AI Chat',
}

export function AdminAIScreen() {
  const [config, setConfig] = React.useState<AdminAIConfig | null>(null)
  const [error, setError] = React.useState<string | null>(null)

  const load = React.useCallback(async () => {
    setError(null)
    try { setConfig(await getAdminAIConfig()) }
    catch (e) { setError(e instanceof Error ? e.message : 'Failed to load AI configuration') }
  }, [])

  React.useEffect(() => { load() }, [load])

  const loading = !config && !error
  const totals = config?.usage_30d.reduce(
    (acc, f) => ({ credits: acc.credits + f.credits, requests: acc.requests + f.requests }),
    { credits: 0, requests: 0 },
  )

  return (
    <div className="content content-pad">
      <PageHeader
        title="AI configuration"
        sub="Provider setup is environment-driven; per-workspace model choice lives in each workspace's Settings → AI."
      />

      {error && <div className="card"><TableError message={error} onRetry={load} /></div>}

      {!error && (
        <>
          {/* Provider card */}
          <div className="card" style={{ padding: 16, marginBottom: 20 }}>
            {loading && <div className="skeleton" style={{ height: 60 }} />}
            {config && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 24, alignItems: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div style={{ width: 36, height: 36, borderRadius: 9, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--violet-soft)', color: '#7C3AED' }}>
                    <Icon name="sparkles" size={16} />
                  </div>
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 8 }}>
                      Serving model
                      {config.enabled ? <Badge kind="success">Online</Badge> : <Badge kind="danger">Disabled</Badge>}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>
                      {config.enabled
                        ? <>Provider <b style={{ textTransform: 'capitalize' }}>{config.provider}</b> · model <b>{config.model}</b></>
                        : 'No AI provider key configured (set GEMINI_API_KEY or OPENAI_API_KEY).'}
                    </div>
                  </div>
                </div>
                <div style={{ flex: 1 }} />
                <div>
                  <div style={{ fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--muted)', marginBottom: 4 }}>
                    Workspace-selectable models
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {config.selectable_models.map(m => <Badge key={m} kind="soft">{m}</Badge>)}
                  </div>
                </div>
              </div>
            )}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 12 }}>
            {/* 30-day usage per feature */}
            <div className="card tbl-card">
              <div style={{ padding: '12px 20px', borderBottom: '1px solid var(--border)', fontSize: 13, fontWeight: 600, display: 'flex', justifyContent: 'space-between' }}>
                <span>Usage by feature · last 30 days</span>
                {totals && (
                  <span style={{ color: 'var(--muted)', fontWeight: 400, fontSize: 12 }}>
                    {fmtNum(totals.credits)} credits · {fmtNum(totals.requests)} requests
                  </span>
                )}
              </div>
              <TableHead template={TEMPLATE} columns={['Feature', 'Credits', 'Requests', 'Tokens']} />
              {loading && <TableSkeleton template={TEMPLATE} />}
              {config?.usage_30d.map((f, i) => (
                <div key={f.feature} style={{ display: 'grid', gridTemplateColumns: TEMPLATE, gap: 8, alignItems: 'center', padding: '11px 20px', borderTop: i ? '1px solid var(--border)' : 0, fontSize: 13 }}>
                  <span style={{ fontWeight: 500 }}>{FEATURE_LABELS[f.feature] ?? f.feature}</span>
                  <span style={{ fontFamily: 'var(--font-mono)' }}>{fmtNum(f.credits)}</span>
                  <span style={{ color: 'var(--muted)' }}>{fmtNum(f.requests)}</span>
                  <span style={{ color: 'var(--muted)' }}>{fmtNum(f.tokens)}</span>
                </div>
              ))}
              {config && config.usage_30d.length === 0 && (
                <EmptyState icon="sparkles" message="No AI usage in the last 30 days" />
              )}
            </div>

            {/* Plan allowances */}
            <div className="card tbl-card" style={{ alignSelf: 'start' }}>
              <div style={{ padding: '12px 20px', borderBottom: '1px solid var(--border)', fontSize: 13, fontWeight: 600 }}>
                Monthly credit allowance by plan
              </div>
              {loading && <TableSkeleton template="1fr 1fr" rows={3} />}
              {config && Object.entries(config.plan_credits).map(([plan, credits], i) => (
                <div key={plan} style={{ display: 'flex', justifyContent: 'space-between', padding: '11px 20px', borderTop: i ? '1px solid var(--border)' : 0, fontSize: 13 }}>
                  <span style={{ textTransform: 'capitalize', fontWeight: 500 }}>{plan}</span>
                  <span style={{ fontFamily: 'var(--font-mono)' }}>{fmtNum(credits)} credits / mo</span>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  )
}
