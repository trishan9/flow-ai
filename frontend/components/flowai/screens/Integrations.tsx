'use client'

// Integrations - the dedicated home for everything the workspace connects to.
// Cards are rendered from the shared catalogue (lib/integrations-catalog) so this
// page and Settings → Integrations always agree on names, logos and use-cases.

import React from 'react'
import { useRouter } from 'next/navigation'
import { Icon, Badge } from '@/components/flowai/primitives'
import { Brand } from '@/components/flowai/brand-logos'
import { useModal, useToast } from '@/components/flowai/overlays'
import { useWorkspace } from '@/contexts/workspace-context'
import { ConnectIntegrationModal, IntegrationPanel } from '@/components/flowai/IntegrationPanels'
import { discordSend, listIntegrations, slackSend, type IntegrationStatus, type Provider } from '@/lib/api/integrations'
import { githubConnectUrl, githubStatus } from '@/lib/api/github'
import { gdriveConnectUrl, gdriveStatus } from '@/lib/api/gdrive'
import { DrivePanel } from '@/components/flowai/DrivePanel'
import { INTEGRATIONS, CATEGORY_ORDER, type Category, type IntegrationDef } from '@/lib/integrations-catalog'

const CardSkeleton = () => (
  <div className="card" style={{ padding: 18 }}>
    <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginBottom: 12 }}>
      <div className="skeleton" style={{ width: 42, height: 42, borderRadius: 11 }} />
      <div className="skeleton" style={{ width: 110, height: 15 }} />
    </div>
    <div className="skeleton" style={{ width: '95%', height: 11, marginBottom: 6 }} />
    <div className="skeleton" style={{ width: '70%', height: 11, marginBottom: 14 }} />
    <div className="skeleton" style={{ width: 96, height: 28, borderRadius: 6 }} />
  </div>
)

export function IntegrationsScreen() {
  const router = useRouter()
  const { open } = useModal()
  const { push } = useToast()
  const { activeWorkspace } = useWorkspace()
  const wsId = activeWorkspace?.id
  const [testing, setTesting] = React.useState<string | null>(null)
  const [query, setQuery] = React.useState('')
  const [cat, setCat] = React.useState<Category | 'All'>('All')

  const [tokenStatuses, setTokenStatuses] = React.useState<IntegrationStatus[] | null>(null)
  const [gh, setGh] = React.useState<{ connected: boolean; account_label?: string | null } | null>(null)
  const [gd, setGd] = React.useState<{ connected: boolean; account_label?: string | null } | null>(null)

  const load = React.useCallback(() => {
    if (!wsId) return
    listIntegrations(wsId).then(setTokenStatuses).catch(() => setTokenStatuses([]))
    githubStatus().then(setGh).catch(() => setGh({ connected: false }))
    gdriveStatus().then(setGd).catch(() => setGd({ connected: false }))
  }, [wsId])
  React.useEffect(() => { load() }, [load])

  const loading = tokenStatuses === null || gh === null || gd === null

  // Where each integration's own space lives.
  const SPACE_ROUTE: Partial<Record<string, string>> = {
    gmail: 'email', gcalendar: 'calendar', sheets: 'automation',
    discord: 'automation', elevenlabs: 'ai-content', resend: 'email',
  }

  const statusOf = (d: IntegrationDef): { connected: boolean; label: string | null } => {
    if (d.connect === 'billing') return { connected: true, label: 'Available at checkout' }
    if (d.connect === 'builtin') return { connected: true, label: 'Configured on the server' }
    if (d.id === 'github') return { connected: !!gh?.connected, label: gh?.account_label ?? null }
    if (d.id === 'gdrive') return { connected: !!gd?.connected, label: gd?.account_label ?? null }
    // Gmail / Calendar are separate Google OAuth providers managed on their own pages.
    if (d.id === 'gmail' || d.id === 'gcalendar' || d.id === 'sheets') return { connected: false, label: null }
    const s = tokenStatuses?.find(x => x.provider === d.id)
    return { connected: !!s?.connected, label: s?.account_label ?? null }
  }

  const openSpace = (d: IntegrationDef) => {
    if (!wsId) return
    if (d.connect === 'billing') { router.push(`/w/${wsId}/billing`); return }
    const route = SPACE_ROUTE[d.id]
    if (d.connect === 'builtin' && route) { router.push(`/w/${wsId}/${route}`); return }
    if (d.id === 'github') { router.push(`/w/${wsId}/github`); return }
    if (d.id === 'gdrive') { open(<DrivePanel onDisconnected={load} />); return }
    if (route) { router.push(`/w/${wsId}/${route}`); return }
    open(<IntegrationPanel provider={d.id as Provider} accountLabel={statusOf(d).label} onDisconnected={load} />)
  }

  const connect = (d: IntegrationDef) => {
    if (!wsId) return
    const here = `/w/${wsId}/integrations`
    if (d.id === 'github') { window.location.href = githubConnectUrl(here); return }
    if (d.id === 'gdrive') { window.location.href = gdriveConnectUrl(here); return }
    // Gmail/Calendar consent lives on the page that uses them; Sheets is per-node.
    const route = SPACE_ROUTE[d.id]
    if (route) { router.push(`/w/${wsId}/${route}`); return }
    open(<ConnectIntegrationModal provider={d.id as Provider} onDone={load} />)
  }

  // Live "does it really work?" check - posts a visible message to the channel.
  const canTest = (d: IntegrationDef) =>
    d.id === 'discord' || (d.id === 'slack' && statusOf(d).label === 'Incoming webhook')
  const sendTest = async (d: IntegrationDef) => {
    if (!wsId) return
    setTesting(d.id)
    try {
      const text = 'Test from FlowAI - your integration works.'
      if (d.id === 'discord') await discordSend(wsId, text)
      else await slackSend(wsId, '', text)
      push({ kind: 'success', title: 'Test message sent', msg: `Check your ${d.name} channel.` })
    } catch (e) {
      push({ kind: 'danger', title: 'Test failed', msg: e instanceof Error ? e.message : undefined })
    } finally { setTesting(null) }
  }

  const q = query.trim().toLowerCase()
  // ONE uniform grid - grouping by category produced ragged half-empty rows
  // because categories hold 1-4 items. Category is a filter now, not a section.
  const filtered = INTEGRATIONS.filter(i => {
    if (cat !== 'All' && i.category !== cat) return false
    if (!q) return true
    return i.name.toLowerCase().includes(q) || i.purpose.toLowerCase().includes(q) ||
      i.category.toLowerCase().includes(q) || i.uses.some(u => u.toLowerCase().includes(q))
  })
  const connectable = INTEGRATIONS.filter(i => i.connect !== 'billing' && i.connect !== 'builtin')
  const connectedCount = connectable.filter(i => statusOf(i).connected).length
  const countIn = (c: Category | 'All') => c === 'All' ? INTEGRATIONS.length : INTEGRATIONS.filter(i => i.category === c).length
  // 300px min → 3 even columns at desktop width; every row is full.
  const GRID = 'repeat(auto-fill, minmax(300px, 1fr))'

  return (
    <div className="content content-pad" style={{ overflow: 'auto' }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 14, marginBottom: 20, flexWrap: 'wrap' }}>
        <div style={{ flex: 1, minWidth: 240 }}>
          <h1 style={{ fontSize: 22, fontWeight: 600, letterSpacing: '-0.015em', margin: 0 }}>Integrations</h1>
          <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 3 }}>
            {loading ? 'Checking connections…' : `${connectedCount} of ${connectable.length} connected · every one has a real job inside FlowAI`}
          </div>
        </div>
        <div className="input" style={{ height: 36, width: 260 }}>
          <Icon name="search" size={13} style={{ color: 'var(--muted)', marginRight: 6 }} />
          <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search integrations…" style={{ fontSize: 13 }} />
        </div>
      </div>

      {loading && (
        <div style={{ display: 'grid', gridTemplateColumns: GRID, gap: 14 }}>
          {INTEGRATIONS.slice(0, 6).map(c => <CardSkeleton key={c.id} />)}
        </div>
      )}

      {/* Category filters - keeps the grid uniform instead of ragged sections. */}
      {!loading && (
        <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap', marginBottom: 16 }}>
          {(['All', ...CATEGORY_ORDER] as const).map(c => {
            const on = cat === c
            return (
              <button key={c} onClick={() => setCat(c as Category | 'All')}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 12px', borderRadius: 999, fontSize: 12.5, cursor: 'pointer', fontWeight: on ? 600 : 500, border: '1px solid ' + (on ? 'var(--primary)' : 'var(--border)'), background: on ? 'var(--primary-soft)' : 'var(--surface)', color: on ? 'var(--primary)' : 'var(--fg-2)' }}>
                {c}
                <span style={{ fontSize: 10.5, opacity: 0.7 }}>{countIn(c as Category | 'All')}</span>
              </button>
            )
          })}
        </div>
      )}

      {!loading && (
        <div style={{ display: 'grid', gridTemplateColumns: GRID, gap: 14, alignItems: 'stretch' }}>
          {filtered.map(d => {
            const s = statusOf(d)
            const noConnectNeeded = d.connect === 'billing' || d.connect === 'builtin'
            return (
              <div key={d.id} className="card hover-ring" style={{ padding: 18, display: 'flex', flexDirection: 'column', height: '100%' }}>
                {/* Header - fixed height so every card's logo row lines up */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
                  <div style={{ width: 42, height: 42, borderRadius: 11, background: 'var(--surface)', border: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <Brand name={d.brand} size={22} />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 14.5, fontWeight: 600, lineHeight: 1.25 }}>{d.name}</div>
                    <div style={{ fontSize: 11, color: 'var(--muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {s.connected && s.label ? s.label : d.category}
                    </div>
                  </div>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, fontWeight: 600, padding: '3px 9px', borderRadius: 999, flexShrink: 0, background: s.connected ? 'color-mix(in oklch, #16a34a 12%, transparent)' : 'var(--surface-2)', color: s.connected ? '#16a34a' : 'var(--muted)' }}>
                    <span style={{ width: 6, height: 6, borderRadius: 999, background: s.connected ? '#16a34a' : 'var(--muted-2)' }} />
                    {noConnectNeeded ? 'Built in' : s.connected ? 'Connected' : 'Off'}
                  </span>
                </div>

                {/* Purpose - clamped to 2 lines so every card body is the same height */}
                <div style={{ fontSize: 12.5, color: 'var(--muted)', lineHeight: 1.55, marginBottom: 12, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', minHeight: 39 }}>
                  {d.purpose}
                </div>

                {/* Exactly two use-cases, one line each - keeps rows even */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 14 }}>
                  {d.uses.slice(0, 2).map(u => (
                    <div key={u} style={{ display: 'flex', gap: 7, fontSize: 11.5, color: 'var(--fg-2)', lineHeight: 1.4 }}>
                      <Icon name="check" size={11} style={{ color: 'var(--primary)', marginTop: 2, flexShrink: 0 }} />
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{u}</span>
                    </div>
                  ))}
                  {d.uses.length > 2 && (
                    <div style={{ fontSize: 11, color: 'var(--muted-2)', paddingLeft: 18 }}>+{d.uses.length - 2} more</div>
                  )}
                </div>

                {/* Footer pinned to the bottom of every card */}
                <div style={{ display: 'flex', gap: 8, marginTop: 'auto', paddingTop: 4 }}>
                  {s.connected ? (
                    <>
                      <button className="btn btn-primary btn-sm" style={{ gap: 5 }} onClick={() => openSpace(d)}>
                        <Icon name="external" size={11} /> Open
                      </button>
                      {canTest(d) && (
                        <button className="btn btn-sm" style={{ gap: 5 }} disabled={testing === d.id} onClick={() => sendTest(d)}>
                          {testing === d.id ? <span className="spinner" /> : <Icon name="send" size={11} />} Test
                        </button>
                      )}
                    </>
                  ) : (
                    <button className="btn btn-sm" style={{ gap: 5 }} onClick={() => connect(d)} title={d.requires ? `You'll need: ${d.requires}` : undefined}>
                      <Icon name="plus" size={11} /> Connect
                    </button>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {!loading && filtered.length === 0 && (
        <div className="card" style={{ padding: 40, textAlign: 'center', color: 'var(--muted)', fontSize: 13 }}>
          No integrations match {query ? `“${query}”` : 'that filter'}.
        </div>
      )}

      <div style={{ marginTop: 6, padding: '14px 16px', borderRadius: 12, background: 'var(--surface-2)', border: '1px solid var(--border)', fontSize: 12.5, color: 'var(--muted)', display: 'flex', gap: 9, alignItems: 'center' }}>
        <Icon name="flow" size={14} style={{ flexShrink: 0, color: 'var(--primary)' }} />
        <span>Every connection above is also available as an <b>Automation</b> node - workflows can post to Slack/Discord, file Linear issues, write Notion pages, read Drive and Figma, and react to Stripe/eSewa events.</span>
      </div>
    </div>
  )
}
