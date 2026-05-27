'use client'

// Connect + manage UI for the token-authenticated integrations (Linear, Jira,
// Figma, Slack). Tokens are validated live against the platform on connect.

import React from 'react'
import { Icon } from '@/components/flowai/primitives'
import { useModal, useToast } from '@/components/flowai/overlays'
import { ConfirmDialog } from '@/components/flowai/modals'
import { Select } from '@/components/ui/Select'
import { useWorkspace } from '@/contexts/workspace-context'
import {
  connectIntegration, createLinearIssue, disconnectIntegration, figmaAddFile,
  importIssueAsTask, integrationItems, slackSend,
  type IntegrationItem, type Provider,
} from '@/lib/api/integrations'

interface HelpDef {
  title: string
  steps: string[]
  tokenLabel: string
  needsJira?: boolean
  /** Direct links that open the exact page where the token/webhook is created. */
  links: { label: string; url: string }[]
  /** What connecting unlocks - shown on the success screen. */
  unlocks: string
}

const HELP: Record<Provider, HelpDef> = {
  notion: {
    title: 'Connect Notion',
    steps: [
      'Open notion.so/my-integrations and create a new internal integration',
      'Copy its Internal Integration Secret and paste it here',
      'In Notion, open the database or page you want FlowAI to write to → ••• → Connections → add your integration',
    ],
    tokenLabel: 'Internal integration secret (ntn_… / secret_…)',
    links: [{ label: 'Open Notion integrations', url: 'https://www.notion.so/my-integrations' }],
    unlocks: 'Browse databases and pages, and use the Notion automation node to create pages or append blocks.',
  },
  linear: {
    title: 'Connect Linear',
    steps: ['Open your API settings (button below)', 'Create a personal API key and paste it here'],
    tokenLabel: 'Personal API key (lin_api_…)',
    links: [{ label: 'Open Linear API settings', url: 'https://linear.app/settings/account/security' }],
    unlocks: 'Browse & import issues as tasks, create issues from decisions, and use the Linear automation node.',
  },
  jira: {
    title: 'Connect Jira',
    steps: ['Create an API token (button below)', 'Enter your site, account email, and the token'],
    tokenLabel: 'API token (ATATT…)',
    needsJira: true,
    links: [{ label: 'Create Atlassian API token', url: 'https://id.atlassian.com/manage-profile/security/api-tokens' }],
    unlocks: 'Browse your Jira issues and import them into the FlowAI task board.',
  },
  figma: {
    title: 'Connect Figma',
    steps: ['Open your Figma security settings (button below)', 'Generate a personal access token and paste it here'],
    tokenLabel: 'Personal access token (figd_…)',
    links: [{ label: 'Open Figma settings', url: 'https://www.figma.com/settings' }],
    unlocks: 'Register design files so the whole team can find them from FlowAI.',
  },
  slack: {
    title: 'Connect Slack',
    steps: [
      'Easiest: create an Incoming Webhook for a channel (button below) and paste its URL',
      'Or use a bot token: create an app → OAuth & Permissions → scopes chat:write + channels:read → Install → paste the xoxb- token',
    ],
    tokenLabel: 'Webhook URL or bot token (xoxb-…)',
    links: [
      { label: 'Create an Incoming Webhook', url: 'https://my.slack.com/services/new/incoming-webhook/' },
      { label: 'Or create a Slack app', url: 'https://api.slack.com/apps' },
    ],
    unlocks: 'Post summaries & alerts to your channels, and use the Slack automation node.',
  },
  discord: {
    title: 'Connect Discord',
    steps: [
      'In Discord: Server Settings → Integrations → Webhooks',
      'Create a webhook for the channel FlowAI should post to, copy its URL and paste it here',
    ],
    tokenLabel: 'Webhook URL (https://discord.com/api/webhooks/…)',
    links: [{ label: 'How to create a Discord webhook', url: 'https://support.discord.com/hc/en-us/articles/228383668' }],
    unlocks: 'Automation workflows post messages straight to your Discord channel.',
  },
}

/** Live hint about what the user pasted - catches mistakes before the network call. */
function pasteHint(provider: Provider, token: string): { ok: boolean; msg: string } | null {
  const t = token.trim()
  if (!t) return null
  switch (provider) {
    case 'slack':
      if (t.startsWith('https://hooks.slack.com/')) return { ok: true, msg: 'Incoming-webhook URL - a test message will confirm it works' }
      if (t.startsWith('xoxb-')) return { ok: true, msg: 'Bot token - verified via auth.test' }
      if (t.startsWith('xoxp-')) return { ok: true, msg: 'User token - works, but a bot token (xoxb-) is recommended' }
      return { ok: false, msg: 'Expected a hooks.slack.com URL or an xoxb- bot token' }
    case 'discord':
      if (t.startsWith('https://discord.com/api/webhooks/')) return { ok: true, msg: 'Discord webhook URL' }
      return { ok: false, msg: 'Expected a URL starting with https://discord.com/api/webhooks/' }
    case 'linear':
      if (t.startsWith('lin_api_')) return { ok: true, msg: 'Linear personal API key' }
      return { ok: false, msg: 'Linear keys start with lin_api_' }
    case 'figma':
      if (t.startsWith('figd_')) return { ok: true, msg: 'Figma personal access token' }
      return { ok: false, msg: 'Figma tokens start with figd_' }
    case 'jira':
      if (t.startsWith('ATATT')) return { ok: true, msg: 'Atlassian API token' }
      return null // older tokens have no prefix - don't warn
    case 'notion':
      if (t.startsWith('ntn_') || t.startsWith('secret_')) return { ok: true, msg: 'Notion internal integration secret' }
      return { ok: false, msg: 'Notion secrets start with ntn_ (or secret_ on older integrations)' }
    default:
      return null
  }
}

export const ConnectIntegrationModal = ({ provider, onDone }: { provider: Provider; onDone: (label: string | null) => void }) => {
  const { close, open } = useModal()
  const { push } = useToast()
  const { activeWorkspace } = useWorkspace()
  const wsId = activeWorkspace?.id
  const help = HELP[provider]
  const [token, setToken] = React.useState('')
  const [site, setSite] = React.useState('')
  const [email, setEmail] = React.useState('')
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [connectedAs, setConnectedAs] = React.useState<string | null>(null)

  const hint = pasteHint(provider, token)

  const connect = async () => {
    if (!wsId || !token.trim() || busy) return
    setBusy(true)
    setError(null)
    try {
      const extra = help.needsJira ? { site: site.trim(), email: email.trim() } : undefined
      const status = await connectIntegration(wsId, provider, token.trim(), extra)
      push({ kind: 'success', title: `${PROVIDER_LABEL[provider]} connected`, msg: status.account_label ?? undefined })
      onDone(status.account_label)
      setConnectedAs(status.account_label ?? PROVIDER_LABEL[provider])
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Connection failed')
    } finally {
      setBusy(false)
    }
  }

  // ── Success screen: confirm + point at what just got unlocked ──
  if (connectedAs) {
    return (
      <div className="modal" style={{ width: 440 }}>
        <div className="modal-body" style={{ textAlign: 'center', padding: '32px 28px 24px' }}>
          <div style={{ width: 52, height: 52, borderRadius: 999, background: 'var(--success-soft)', color: 'var(--success)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', marginBottom: 14 }}>
            <Icon name="check" size={24} stroke={2.5} />
          </div>
          <h3 style={{ margin: 0, fontSize: 17, fontWeight: 600 }}>{PROVIDER_LABEL[provider]} connected</h3>
          <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 4 }}>{connectedAs}</div>
          <div style={{ fontSize: 12.5, color: 'var(--fg-2)', lineHeight: 1.6, marginTop: 14, padding: '12px 14px', background: 'var(--surface-2)', borderRadius: 10, border: '1px solid var(--border)', textAlign: 'left' }}>
            {help.unlocks}
          </div>
        </div>
        <div className="modal-footer" style={{ justifyContent: 'center', gap: 8 }}>
          {(provider === 'linear' || provider === 'jira' || provider === 'slack' || provider === 'figma') && (
            <button className="btn btn-primary btn-sm" onClick={() => { close(); setTimeout(() => open(<IntegrationPanel provider={provider} accountLabel={connectedAs} onDisconnected={() => onDone(null)} />), 0) }}>
              Open {PROVIDER_LABEL[provider]} panel
            </button>
          )}
          <button className="btn btn-sm" onClick={close}>Done</button>
        </div>
      </div>
    )
  }

  return (
    <div className="modal" style={{ width: 480 }}>
      <div className="modal-header">
        <div>
          <h3 className="modal-title">{help.title}</h3>
          <div className="modal-sub">Verified live against {provider === 'jira' ? 'your Jira site' : `the ${PROVIDER_LABEL[provider]} API`} before it's saved.</div>
        </div>
        <span className="spacer" />
        <button className="btn btn-ghost btn-icon btn-sm" onClick={close}><Icon name="x" size={14} /></button>
      </div>
      <div className="modal-body">
        <ol style={{ margin: '0 0 10px', paddingLeft: 18, fontSize: 12.5, color: 'var(--fg-2)', lineHeight: 1.7 }}>
          {help.steps.map(s => <li key={s}>{s}</li>)}
        </ol>
        {/* One-click deep links to where the token is created */}
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 14 }}>
          {help.links.map(l => (
            <a key={l.url} className="btn btn-sm" href={l.url} target="_blank" rel="noopener noreferrer" style={{ gap: 5, textDecoration: 'none' }}>
              <Icon name="external" size={11} /> {l.label}
            </a>
          ))}
        </div>
        {help.needsJira && (
          <>
            <div className="field"><label className="field-label">Site URL</label>
              <div className="input"><input value={site} onChange={e => setSite(e.target.value)} placeholder="https://yourteam.atlassian.net" /></div></div>
            <div className="field" style={{ marginTop: 10 }}><label className="field-label">Account email</label>
              <div className="input"><input value={email} onChange={e => setEmail(e.target.value)} placeholder="you@company.com" /></div></div>
          </>
        )}
        <div className="field" style={{ marginTop: help.needsJira ? 10 : 0 }}>
          <label className="field-label">{help.tokenLabel}</label>
          <div className="input"><input type="password" value={token} onChange={e => setToken(e.target.value)} placeholder="Paste it here…" className="mono" /></div>
        </div>
        {/* Live paste detection - catches the wrong kind of token before the network call */}
        {hint && (
          <div style={{ marginTop: 8, display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: hint.ok ? 'var(--success)' : 'var(--warning)' }}>
            <Icon name={hint.ok ? 'check' : 'alert'} size={12} /> {hint.msg}
          </div>
        )}
        {error && <div style={{ marginTop: 10, fontSize: 12.5, color: 'var(--danger)' }}>{error}</div>}
        <div className="field-hint" style={{ marginTop: 10 }}>Stored server-side for this workspace only - never sent back to the browser.</div>
      </div>
      <div className="modal-footer">
        <button className="btn btn-sm" onClick={close} disabled={busy}>Cancel</button>
        <button className="btn btn-primary btn-sm" onClick={connect}
          disabled={busy || !token.trim() || (help.needsJira && (!site.trim() || !email.trim()))}>
          {busy && <span className="spinner" style={{ borderTopColor: 'white' }} />}
          {busy ? 'Verifying…' : 'Verify & connect'}
        </button>
      </div>
    </div>
  )
}

const PROVIDER_LABEL: Record<Provider, string> = { linear: 'Linear', jira: 'Jira', figma: 'Figma', slack: 'Slack', discord: 'Discord', notion: 'Notion' }

export const IntegrationPanel = ({ provider, accountLabel, onDisconnected }: {
  provider: Provider; accountLabel: string | null; onDisconnected: () => void
}) => {
  const { close, open } = useModal()
  const { push } = useToast()
  const { activeWorkspace } = useWorkspace()
  const wsId = activeWorkspace?.id

  const [items, setItems] = React.useState<IntegrationItem[]>([])
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)
  const [busyId, setBusyId] = React.useState<string | null>(null)
  const [figmaUrl, setFigmaUrl] = React.useState('')
  const [slackChannel, setSlackChannel] = React.useState('')
  const [slackText, setSlackText] = React.useState('')
  const [newIssue, setNewIssue] = React.useState('')

  const load = React.useCallback(() => {
    if (!wsId) return
    setLoading(true)
    setError(null)
    integrationItems(wsId, provider)
      .then(setItems)
      .catch(e => setError(e instanceof Error ? e.message : 'Could not load'))
      .finally(() => setLoading(false))
  }, [wsId, provider])
  React.useEffect(() => { load() }, [load])

  const importTask = async (item: IntegrationItem) => {
    if (!wsId || (provider !== 'linear' && provider !== 'jira')) return
    setBusyId(item.id)
    try {
      const r = await importIssueAsTask(wsId, provider, item)
      push({ kind: 'success', title: 'Imported as task', msg: r.name })
    } catch (e) {
      push({ kind: 'danger', title: 'Import failed', msg: e instanceof Error ? e.message : undefined })
    } finally { setBusyId(null) }
  }

  const addFigma = async () => {
    if (!wsId || !figmaUrl.trim()) return
    setBusyId('figma-add')
    try {
      const meta = await figmaAddFile(wsId, figmaUrl.trim())
      setItems(xs => xs.some(x => x.id === meta.id) ? xs : [meta, ...xs])
      setFigmaUrl('')
      push({ kind: 'success', title: 'Design registered', msg: meta.title })
    } catch (e) {
      push({ kind: 'danger', title: 'Could not add file', msg: e instanceof Error ? e.message : undefined })
    } finally { setBusyId(null) }
  }

  const sendSlack = async () => {
    if (!wsId || !slackChannel || !slackText.trim()) return
    setBusyId('slack-send')
    try {
      await slackSend(wsId, slackChannel, slackText.trim())
      setSlackText('')
      push({ kind: 'success', title: 'Sent to Slack' })
    } catch (e) {
      push({ kind: 'danger', title: 'Send failed', msg: e instanceof Error ? e.message : undefined })
    } finally { setBusyId(null) }
  }

  const createIssue = async () => {
    if (!wsId || !newIssue.trim()) return
    setBusyId('linear-create')
    try {
      const r = await createLinearIssue(wsId, newIssue.trim())
      setNewIssue('')
      push({ kind: 'success', title: `Created ${r.id} in Linear` })
      load()
    } catch (e) {
      push({ kind: 'danger', title: 'Create failed', msg: e instanceof Error ? e.message : undefined })
    } finally { setBusyId(null) }
  }

  const disconnect = () => {
    if (!wsId) return
    open(
      <ConfirmDialog
        title={`Disconnect ${PROVIDER_LABEL[provider]}`}
        message={`The stored token is deleted immediately and ${PROVIDER_LABEL[provider]} features stop working until someone reconnects.`}
        confirmText="Disconnect" danger icon="x"
        onConfirm={async () => {
          try {
            await disconnectIntegration(wsId, provider)
            push({ kind: 'success', title: `${PROVIDER_LABEL[provider]} disconnected` })
            onDisconnected()
          } catch (e) {
            push({ kind: 'danger', title: 'Could not disconnect', msg: e instanceof Error ? e.message : undefined })
          }
        }}
      />
    )
  }

  return (
    <div className="modal" style={{ width: 640, maxWidth: 'calc(100vw - 40px)' }}>
      <div className="modal-header">
        <div>
          <h3 className="modal-title">{PROVIDER_LABEL[provider]}</h3>
          <div className="modal-sub">{accountLabel ? `Connected as ${accountLabel}` : 'Connected'}</div>
        </div>
        <span className="spacer" />
        <button className="btn btn-ghost btn-sm" style={{ color: 'var(--danger)' }} onClick={disconnect}>Disconnect</button>
        <button className="btn btn-ghost btn-icon btn-sm" onClick={close}><Icon name="x" size={14} /></button>
      </div>
      <div className="modal-body" style={{ maxHeight: '58vh', overflowY: 'auto' }}>
        {provider === 'linear' && (
          <div style={{ display: 'flex', gap: 6, marginBottom: 12 }}>
            <div className="input" style={{ flex: 1 }}>
              <input value={newIssue} onChange={e => setNewIssue(e.target.value)} placeholder="New Linear issue title…"
                onKeyDown={e => { if (e.key === 'Enter') createIssue() }} />
            </div>
            <button className="btn btn-primary btn-sm" disabled={!newIssue.trim() || busyId === 'linear-create'} onClick={createIssue}>
              {busyId === 'linear-create' ? <span className="spinner" style={{ borderTopColor: 'white' }} /> : <Icon name="plus" size={11} />} Create issue
            </button>
          </div>
        )}
        {provider === 'figma' && (
          <div style={{ display: 'flex', gap: 6, marginBottom: 12 }}>
            <div className="input" style={{ flex: 1 }}>
              <input value={figmaUrl} onChange={e => setFigmaUrl(e.target.value)} placeholder="Paste a Figma file URL to register it for the team…"
                onKeyDown={e => { if (e.key === 'Enter') addFigma() }} />
            </div>
            <button className="btn btn-primary btn-sm" disabled={!figmaUrl.trim() || busyId === 'figma-add'} onClick={addFigma}>
              {busyId === 'figma-add' ? <span className="spinner" style={{ borderTopColor: 'white' }} /> : <Icon name="plus" size={11} />} Add
            </button>
          </div>
        )}
        {provider === 'slack' && (
          <div style={{ marginBottom: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', gap: 6 }}>
              <div style={{ minWidth: 190 }}>
                <Select value={slackChannel} onChange={setSlackChannel} ariaLabel="Slack channel" placeholder="Pick a channel…"
                  options={items.map(ch => ({ value: ch.id, label: ch.title }))} />
              </div>
              <div className="input" style={{ flex: 1 }}>
                <input value={slackText} onChange={e => setSlackText(e.target.value)} placeholder="Message to post…"
                  onKeyDown={e => { if (e.key === 'Enter') sendSlack() }} />
              </div>
              <button className="btn btn-primary btn-sm" disabled={!slackChannel || !slackText.trim() || busyId === 'slack-send'} onClick={sendSlack}>
                {busyId === 'slack-send' ? <span className="spinner" style={{ borderTopColor: 'white' }} /> : <Icon name="send" size={11} />} Send
              </button>
            </div>
            <div className="field-hint">FlowAI can post meeting summaries, decisions, and alerts to this channel.</div>
          </div>
        )}

        <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 6 }}>
          {provider === 'slack' ? 'Channels' : provider === 'figma' ? 'Registered designs' : 'Recent issues'}
        </div>
        <div style={{ border: '1px solid var(--border)', borderRadius: 10, maxHeight: 300, overflowY: 'auto' }}>
          {loading && <div style={{ padding: 14, fontSize: 12.5, color: 'var(--muted)' }}><span className="spinner" /> Loading…</div>}
          {!loading && error && (
            <div style={{ padding: 14, fontSize: 12.5, color: 'var(--danger)' }}>{error} <button className="btn btn-sm" style={{ marginLeft: 8 }} onClick={load}>Retry</button></div>
          )}
          {!loading && !error && items.length === 0 && (
            <div style={{ padding: 18, fontSize: 12.5, color: 'var(--muted)', textAlign: 'center' }}>Nothing here yet.</div>
          )}
          {!loading && !error && items.map((it, i) => (
            <div key={it.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '9px 12px', borderTop: i ? '1px solid var(--border)' : undefined, fontSize: 13 }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {it.thumbnail ? <img src={it.thumbnail} alt="" style={{ width: 34, height: 24, objectFit: 'cover', borderRadius: 4, flexShrink: 0 }} />
                : <Icon name={provider === 'slack' ? 'msg' : provider === 'figma' ? 'design' : 'check'} size={13} style={{ color: 'var(--muted)' }} />}
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: 500 }}>{it.title}</div>
                {it.subtitle && <div style={{ fontSize: 11, color: 'var(--muted)' }}>{it.subtitle}</div>}
              </div>
              {(provider === 'linear' || provider === 'jira') && (
                <button className="btn btn-sm" disabled={busyId === it.id} onClick={() => importTask(it)} title="Import as FlowAI task">
                  {busyId === it.id ? <span className="spinner" /> : <Icon name="download" size={11} />} Import
                </button>
              )}
              {it.url && (
                <a className="btn btn-ghost btn-sm" href={it.url} target="_blank" rel="noopener noreferrer" title="Open">
                  <Icon name="external" size={11} />
                </a>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
