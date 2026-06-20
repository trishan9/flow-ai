'use client'

// Ported from FlowAI/src/app/components/automation.tsx - n8n-style node canvas
// with pan/zoom, node inspector, palette, and a test-run animation. Brand logos
// are rendered as simple colored initial marks.

import React from 'react'
import { Icon, Badge } from '@/components/flowai/primitives'
import { FlowCanvas, type RunStatus } from '@/components/flowai/automation/FlowCanvas'
import { useToast, useModal } from '@/components/flowai/overlays'
import { Select } from '@/components/ui/Select'
import { ConnectIntegrationModal } from '@/components/flowai/IntegrationPanels'
import { listIntegrations, type Provider } from '@/lib/api/integrations'
import { githubConnectUrl, githubStatus } from '@/lib/api/github'
import { listVoices, type Voice } from '@/lib/api/voice'
import { useWorkspace } from '@/contexts/workspace-context'
import { createAutomation, listAutomations, listAutomationTemplates, listRuns, runAutomation, updateAutomation, listProviderModels, encryptCredential, type AutomationRun, type WorkflowTemplate } from '@/lib/api/automations'

const BRAND_MARK: Record<string, { bg: string; label: string }> = {
  webhook: { bg: '#0ea5e9', label: 'WH' },
  forms: { bg: '#7248B9', label: 'GF' },
  stripe: { bg: '#635bff', label: 'S' },
  esewa: { bg: '#60bb46', label: 'eS' },
  openai: { bg: '#0D0D0D', label: 'AI' },
  anthropic: { bg: '#D97757', label: 'A' },
  gemini: { bg: '#1a73e8', label: 'G' },
  slack: { bg: '#E01E5A', label: 'Sl' },
  discord: { bg: '#5865F2', label: 'Dc' },
  drive: { bg: '#3777E3', label: 'GD' },
  notion: { bg: '#111', label: 'N' },
  linear: { bg: '#5E6AD2', label: 'L' },
  figma: { bg: '#F24E1E', label: 'Fi' },
  zapier: { bg: '#FF4A00', label: 'Z' },
  github: { bg: '#0D0D0D', label: 'GH' },
  http: { bg: '#71717a', label: 'H' },
}

const Brand = ({ name, size = 18 }: { name: string; size?: number }) => {
  const b = BRAND_MARK[name] ?? { bg: 'var(--surface-3)', label: name.slice(0, 2) }
  return (
    <span style={{ width: size, height: size, borderRadius: size * 0.25, background: b.bg, color: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: size * 0.46, fontWeight: 700, fontFamily: 'var(--font-mono)', flexShrink: 0 }}>
      {b.label}
    </span>
  )
}

interface NodeTypeDef { label: string; brand?: string; ico: string; color: string }
interface FlowNode { id: string; type: string; x: number; y: number; sub: string; status: 'ok' | 'err'; data?: Record<string, string> }
interface Edge { from: string; to: string }
interface PanState { x: number; y: number }
interface DragRef { x: number; y: number; px: number; py: number }
interface NodeDragRef { id: string; x: number; y: number; nx: number; ny: number }
interface PaletteItem { kind: 'trigger' | 'action'; label: string; hint: string; type: string; brand?: string }

const NODE_TYPES: Record<string, NodeTypeDef> = {
  webhook:   { label: 'Webhook',         brand: 'webhook',   ico: 'globe',    color: '#0ea5e9' },
  form:      { label: 'Google Forms',    brand: 'forms',     ico: 'list',     color: '#7248B9' },
  schedule:  { label: 'Schedule',        ico: 'clock',       color: '#f59e0b' },
  stripe:    { label: 'Stripe',          brand: 'stripe',    ico: 'card',     color: '#635bff' },
  esewa:     { label: 'eSewa',           brand: 'esewa',     ico: 'card',     color: '#60bb46' },
  openai:    { label: 'OpenAI',          brand: 'openai',    ico: 'sparkles', color: '#0D0D0D' },
  claude:    { label: 'Claude',          brand: 'anthropic', ico: 'sparkles', color: '#D97757' },
  gemini:    { label: 'Gemini',          brand: 'gemini',    ico: 'sparkles', color: '#1a73e8' },
  slack:     { label: 'Slack',           brand: 'slack',     ico: 'msg',      color: '#E01E5A' },
  discord:   { label: 'Discord',         brand: 'discord',   ico: 'msg',      color: '#5865F2' },
  email:     { label: 'Email',           ico: 'inbox',       color: '#ef4444' },
  task:      { label: 'Create task',     ico: 'check',       color: '#16a34a' },
  doc:       { label: 'FlowAI Doc',      ico: 'doc',         color: '#0ea5e9' },
  file:      { label: 'FlowAI File',     ico: 'folder',      color: '#f59e0b' },
  chat:      { label: 'FlowAI Chat',     ico: 'msg',         color: 'var(--primary)' },
  voice:     { label: 'Voice agent',     ico: 'mic',         color: '#7c3aed' },
  sheets:    { label: 'Google Sheets',   brand: 'sheets',    ico: 'table',    color: '#0F9D58' },
  http:      { label: 'HTTP Request',    brand: 'http',      ico: 'globe',    color: '#71717a' },
  filter:    { label: 'Filter',          ico: 'filter',      color: '#0891b2' },
  github:    { label: 'GitHub',          brand: 'github',    ico: 'github',   color: '#0D0D0D' },
  drive:     { label: 'Google Drive',    brand: 'drive',     ico: 'doc',      color: '#3777E3' },
  notion:    { label: 'Notion',          brand: 'notion',    ico: 'doc',      color: '#000000' },
  linear:    { label: 'Linear',          brand: 'linear',    ico: 'check',    color: '#5E6AD2' },
  figma:     { label: 'Figma',           brand: 'figma',     ico: 'design',   color: '#F24E1E' },
  zapier:    { label: 'Zapier',          brand: 'zapier',    ico: 'flow',     color: '#FF4A00' },
}

// Starter template for a fresh workspace - every node type here executes for
// real on the backend (AI triage → filter → task + notification).
const INITIAL_NODES: FlowNode[] = [
  { id: 'n1', type: 'webhook', x: 80,  y: 220, sub: 'Incoming bug report',   status: 'ok', data: {} },
  { id: 'n2', type: 'claude',  x: 360, y: 220, sub: 'AI · Triage severity',  status: 'ok', data: { userPrompt: 'Classify this bug report. Reply with just one word - high, medium or low: {{trigger.body}}' } },
  { id: 'n3', type: 'filter',  x: 620, y: 220, sub: 'If severity is high',   status: 'ok', data: { field: 'priority', op: 'equals', value: 'high', noMatch: 'stop' } },
  { id: 'n4', type: 'task',    x: 880, y: 140, sub: 'Auto-create in FlowAI', status: 'ok', data: { name: 'Triage: {{trigger.title}}', description: '{{ai.output}}' } },
  { id: 'n5', type: 'email',   x: 880, y: 300, sub: 'Notify the owner',      status: 'ok', data: { subject: 'High-severity report: {{trigger.title}}' } },
]

const INITIAL_EDGES: Edge[] = [
  { from: 'n1', to: 'n2' },
  { from: 'n2', to: 'n3' },
  { from: 'n3', to: 'n4' },
  { from: 'n3', to: 'n5' },
]

// Model choices per AI provider node. The backend calls the matching SDK, so these
// must stay provider-specific (picking Claude must not silently run Gemini).
const AI_MODELS: Record<string, { value: string; label: string }[]> = {
  gemini: [
    { value: 'gemini-2.5-flash', label: 'gemini-2.5-flash' },
    { value: 'gemini-2.5-flash-lite', label: 'gemini-2.5-flash-lite' },
  ],
  openai: [
    { value: 'gpt-4o-mini', label: 'gpt-4o-mini · fast & cheap' },
    { value: 'gpt-4.1', label: 'gpt-4.1 · highest quality' },
    { value: 'gpt-4o', label: 'gpt-4o' },
  ],
  claude: [
    { value: 'claude-sonnet-5', label: 'claude-sonnet-5' },
    { value: 'claude-opus-4-8', label: 'claude-opus-4-8' },
    { value: 'claude-haiku-4-5-20251001', label: 'claude-haiku-4.5 · fastest' },
  ],
}

/** Encrypted credential input. The plaintext is sealed by the backend and never
 *  read back - once saved we only ever show the masked form. */
function SecretField({ label, provider, value, masked, placeholder, help, multiline, onSealed }: {
  label: string; provider: string; value: string; masked: string
  placeholder?: string; help?: string; multiline?: boolean
  onSealed: (sealed: string, masked: string) => void
}) {
  const { push } = useToast()
  const [draft, setDraft] = React.useState('')
  const [saving, setSaving] = React.useState(false)

  const save = async () => {
    const v = draft.trim()
    if (!v || saving) return
    setSaving(true)
    try {
      const r = await encryptCredential(provider as 'openai', v)
      onSealed(r.api_key, r.masked)
      setDraft('')
      push({ kind: 'success', title: `${label} saved`, msg: 'Stored encrypted.' })
    } catch (e) {
      push({ kind: 'danger', title: 'Could not save', msg: e instanceof Error ? e.message : undefined })
    } finally { setSaving(false) }
  }

  return (
    <>
      <Field label={label}>
        {value ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 7, padding: '7px 10px', borderRadius: 8, background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
              <Icon name="lock" size={11} style={{ color: 'var(--primary)' }} />
              <span className="mono" style={{ fontSize: 12 }}>{masked || 'saved'}</span>
            </div>
            <button className="btn btn-ghost btn-sm" onClick={() => onSealed('', '')}>Replace</button>
          </div>
        ) : (
          <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
            {multiline ? (
              <textarea className="input" rows={3} value={draft} onChange={e => setDraft(e.target.value)} placeholder={placeholder}
                style={{ flex: 1, resize: 'vertical', padding: 10, fontSize: 12, fontFamily: 'var(--font-mono)' }} />
            ) : (
              <div className="input" style={{ flex: 1 }}>
                <input type="password" value={draft} onChange={e => setDraft(e.target.value)} placeholder={placeholder}
                  onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); save() } }} />
              </div>
            )}
            <button className="btn btn-primary btn-sm" onClick={save} disabled={!draft.trim() || saving}>
              {saving ? <span className="spinner" style={{ borderTopColor: 'white' }} /> : 'Save'}
            </button>
          </div>
        )}
      </Field>
      {!value && help && <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: -6, lineHeight: 1.5 }}>{help}</div>}
    </>
  )
}

const PROVIDER_LABEL: Record<string, { name: string; hint: string; where: string }> = {
  openai: { name: 'OpenAI', hint: 'sk-…', where: 'platform.openai.com/api-keys' },
  claude: { name: 'Anthropic', hint: 'sk-ant-…', where: 'console.anthropic.com' },
  gemini: { name: 'Google AI', hint: 'AIza…', where: 'aistudio.google.com/apikey' },
}

/** BYOK credential + live model list for an AI node. The key is encrypted by the
 *  backend before it is stored, and models are fetched from the real provider. */
function AiCredentialFields({ provider, apiKey, masked, model, onKeySealed, onModel }: {
  provider: 'openai' | 'claude' | 'gemini'
  apiKey: string; masked: string; model: string
  onKeySealed: (sealed: string, masked: string) => void
  onModel: (v: string) => void
}) {
  const { push } = useToast()
  const [draft, setDraft] = React.useState('')
  const [models, setModels] = React.useState<string[]>([])
  const [loading, setLoading] = React.useState(false)
  const [saving, setSaving] = React.useState(false)
  const meta = PROVIDER_LABEL[provider]

  const loadModels = React.useCallback(async (key: string) => {
    setLoading(true)
    try {
      const r = await listProviderModels(provider, key)
      setModels(r.models)
      if (r.models.length && !r.models.includes(model)) onModel(r.models[0])
    } catch (e) {
      setModels([])
      push({ kind: 'warning', title: 'Could not load models', msg: e instanceof Error ? e.message : undefined })
    } finally { setLoading(false) }
  }, [provider]) // eslint-disable-line react-hooks/exhaustive-deps

  // Load models for an already-saved key when the node opens.
  React.useEffect(() => {
    if (apiKey) loadModels(apiKey)
    else setModels([])
  }, [apiKey, loadModels])

  const saveKey = async () => {
    const k = draft.trim()
    if (!k || saving) return
    setSaving(true)
    try {
      const r = await encryptCredential(provider, k)
      onKeySealed(r.api_key, r.masked)
      setDraft('')
      push({ kind: 'success', title: `${meta.name} key saved`, msg: 'Stored encrypted - loading models…' })
      await loadModels(r.api_key)
    } catch (e) {
      push({ kind: 'danger', title: 'Could not save key', msg: e instanceof Error ? e.message : undefined })
    } finally { setSaving(false) }
  }

  return (
    <>
      <Field label={`${meta.name} API key`}>
        {apiKey ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 7, padding: '7px 10px', borderRadius: 8, background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
              <Icon name="lock" size={11} style={{ color: 'var(--primary)' }} />
              <span className="mono" style={{ fontSize: 12 }}>{masked || 'key saved'}</span>
            </div>
            <button className="btn btn-ghost btn-sm" onClick={() => { onKeySealed('', ''); setModels([]) }}>Replace</button>
          </div>
        ) : (
          <div style={{ display: 'flex', gap: 8 }}>
            <div className="input" style={{ flex: 1 }}>
              <input type="password" value={draft} onChange={e => setDraft(e.target.value)} placeholder={meta.hint}
                onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); saveKey() } }} />
            </div>
            <button className="btn btn-primary btn-sm" onClick={saveKey} disabled={!draft.trim() || saving}>
              {saving ? <span className="spinner" style={{ borderTopColor: 'white' }} /> : 'Save'}
            </button>
          </div>
        )}
      </Field>
      {!apiKey && (
        <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: -6, lineHeight: 1.5 }}>
          Get one at <span className="mono">{meta.where}</span>. Stored encrypted; never shown again after saving.
        </div>
      )}

      <Field label="Model">
        {models.length > 0 ? (
          <Select value={model || models[0]} onChange={onModel} ariaLabel="Model" searchable
            options={models.map(m => ({ value: m, label: m }))} />
        ) : (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'var(--muted)', padding: '8px 10px', borderRadius: 8, background: 'var(--surface-2)', border: '1px dashed var(--border)' }}>
            {loading ? <><span className="spinner" style={{ width: 12, height: 12 }} /> Loading models from {meta.name}…</>
              : <>Add a key to load this provider&apos;s live model list.</>}
          </div>
        )}
      </Field>
    </>
  )
}

// Payload used by "Test run" - it plays the role of an incoming webhook call.
const SAMPLE_PAYLOAD = {
  title: 'Checkout button unresponsive on mobile',
  body: 'Multiple users report the checkout button does nothing on iOS Safari. Revenue impact suspected.',
  priority: 'high',
}

// Picker for the platform's template catalogue (admin-curated, fetched live).
function TemplatePickerModal({ wsId, onPick }: { wsId: string; onPick: (t: WorkflowTemplate) => void }) {
  const { close } = useModal()
  const [templates, setTemplates] = React.useState<WorkflowTemplate[] | null>(null)
  const [error, setError] = React.useState(false)

  React.useEffect(() => {
    listAutomationTemplates(wsId).then(setTemplates).catch(() => setError(true))
  }, [wsId])

  return (
    <div className="modal" style={{ width: 520, maxWidth: '92vw' }}>
      <div className="modal-header">
        <div style={{ width: 36, height: 36, borderRadius: 999, background: 'var(--violet-soft)', color: '#7C3AED', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          <Icon name="flow" size={16} />
        </div>
        <div>
          <h3 className="modal-title">Start from a template</h3>
          <div className="modal-sub">Loads the workflow onto the canvas - save it to create the automation.</div>
        </div>
      </div>
      <div style={{ padding: '4px 12px 12px', maxHeight: '55vh', overflowY: 'auto' }}>
        {!templates && !error && [0, 1, 2].map(i => (
          <div key={i} className="skeleton" style={{ height: 56, borderRadius: 10, margin: '6px 8px' }} />
        ))}
        {error && <div style={{ padding: 16, fontSize: 13, color: 'var(--danger)' }}>Could not load templates.</div>}
        {templates?.map(t => (
          <button
            key={t.id}
            onClick={() => { onPick(t); close() }}
            style={{ display: 'flex', alignItems: 'center', gap: 12, width: '100%', textAlign: 'left', padding: '10px 12px', borderRadius: 10, border: '1px solid transparent', background: 'transparent', cursor: 'pointer' }}
            onMouseEnter={e => { e.currentTarget.style.background = 'var(--surface-2)' }}
            onMouseLeave={e => { e.currentTarget.style.background = 'transparent' }}
          >
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 13, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 8 }}>
                {t.name} <Badge kind="soft">{t.category}</Badge>
              </div>
              <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>{t.description}</div>
            </div>
            <span style={{ fontSize: 11.5, color: 'var(--muted)', flexShrink: 0 }}>{t.nodes.length} steps</span>
            <Icon name="chevron_r" size={12} style={{ color: 'var(--muted)', flexShrink: 0 }} />
          </button>
        ))}
        {templates && templates.length === 0 && (
          <div style={{ padding: 16, fontSize: 13, color: 'var(--muted)' }}>No templates published yet.</div>
        )}
      </div>
    </div>
  )
}

const Field = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div>
    <div style={{ fontSize: 12, fontWeight: 500, marginBottom: 6, color: 'var(--fg-2)' }}>{label}</div>
    {children}
  </div>
)

const Node = ({ n, selected, onMouseDown }: { n: FlowNode; selected: boolean; onMouseDown: (e: React.MouseEvent<HTMLDivElement>) => void }) => {
  const t = NODE_TYPES[n.type]
  return (
    <div onMouseDown={onMouseDown}
      style={{ position: 'absolute', left: n.x, top: n.y, width: 180, background: 'var(--surface)', border: `2px solid ${selected ? t.color : 'var(--border)'}`, borderRadius: 10, boxShadow: selected ? `0 0 0 4px color-mix(in oklch, ${t.color} 14%, transparent), var(--shadow-md)` : 'var(--shadow)', userSelect: 'none' }}>
      <div style={{ padding: '10px 12px', display: 'flex', alignItems: 'center', gap: 10, position: 'relative' }}>
        <div style={{ width: 32, height: 32, borderRadius: 7, background: 'var(--surface)', border: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          {t.brand ? <Brand name={t.brand} size={18} /> : <Icon name={t.ico} size={14} style={{ color: t.color }} />}
        </div>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ fontSize: 12.5, fontWeight: 600, lineHeight: 1.2 }}>{t.label}</div>
          <div style={{ fontSize: 10.5, color: 'var(--muted)', marginTop: 2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{n.sub}</div>
        </div>
        <span style={{ position: 'absolute', right: -6, bottom: -6, width: 18, height: 18, borderRadius: 999, background: n.status === 'err' ? 'var(--danger)' : 'var(--success)', border: '2px solid white', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white' }}>
          <Icon name={n.status === 'err' ? 'x' : 'check'} size={10} stroke={3} />
        </span>
      </div>
      <span style={{ position: 'absolute', left: -5, top: 26, width: 10, height: 10, borderRadius: 999, background: 'var(--surface)', border: '2px solid var(--border-strong)' }} />
      <span style={{ position: 'absolute', right: -5, top: 26, width: 10, height: 10, borderRadius: 999, background: 'var(--surface)', border: '2px solid var(--border-strong)' }} />
    </div>
  )
}

const CRON_PRESETS = [
  { value: '*/15 * * * *', label: 'Every 15 minutes' },
  { value: '0 * * * *', label: 'Every hour' },
  { value: '0 9 * * *', label: 'Daily at 9:00' },
  { value: '0 9 * * 1', label: 'Mondays at 9:00' },
  { value: '0 18 * * 5', label: 'Fridays at 18:00' },
]

type ConnMap = Record<string, { connected: boolean; label: string | null }>

/** Live connection status for nodes that need a third-party account, with a
 * one-click Connect that opens the right flow without leaving the canvas. */
const ConnStatus = ({ provider, connections, onConnect }: {
  provider: string; connections: ConnMap; onConnect: (provider: string) => void
}) => {
  const s = connections[provider]
  if (!s) return null
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px', borderRadius: 8, background: s.connected ? 'var(--success-soft)' : 'var(--warning-soft)', border: `1px solid ${s.connected ? 'color-mix(in oklch, var(--success) 35%, transparent)' : 'color-mix(in oklch, var(--warning) 42%, transparent)'}`, marginBottom: 4 }}>
    <span style={{ width: 7, height: 7, borderRadius: 999, background: s.connected ? 'var(--success)' : 'var(--warning)', flexShrink: 0 }} />
      <span style={{ fontSize: 12, color: s.connected ? 'var(--primary)' : 'var(--warning)', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        {s.connected ? `Connected${s.label ? ` · ${s.label}` : ''}` : 'Not connected yet'}
      </span>
      {!s.connected && (
        <button className="btn btn-sm" style={{ height: 24, fontSize: 11.5, flexShrink: 0 }} onClick={() => onConnect(provider)}>
          Connect
        </button>
      )}
    </div>
  )
}

/** Live ElevenLabs voice list for the Voice agent node. */
function VoicePicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [voices, setVoices] = React.useState<Voice[]>([])
  const [state, setState] = React.useState<'loading' | 'ready' | 'off'>('loading')

  React.useEffect(() => {
    listVoices()
      .then(r => { setVoices(r.voices); setState(r.enabled ? 'ready' : 'off') })
      .catch(() => setState('off'))
  }, [])

  const label = (v: Voice) => {
    const l = v.labels || {}
    const bits = [l.gender, l.accent].filter(Boolean).join(' · ')
    return bits ? `${v.name} - ${bits}` : v.name
  }

  return (
    <Field label="Voice">
      {state === 'ready' && voices.length > 0 ? (
        <Select value={value || voices[0].voice_id} onChange={onChange} ariaLabel="Voice" searchable
          options={voices.map(v => ({ value: v.voice_id, label: label(v) }))} />
      ) : (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'var(--muted)', padding: '8px 10px', borderRadius: 8, background: 'var(--surface-2)', border: '1px dashed var(--border)' }}>
          {state === 'loading'
            ? <><span className="spinner" style={{ width: 12, height: 12 }} /> Loading voices…</>
            : <>Voice generation isn&apos;t configured - set <span className="mono">ELEVENLABS_API_KEY</span>.</>}
        </div>
      )}
    </Field>
  )
}

/** Consistent "how to set this up" callout shown under every node's config. */
function SetupHint({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', gap: 9, alignItems: 'flex-start', padding: '10px 12px', borderRadius: 9, background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
      <Icon name="info" size={13} style={{ color: 'var(--primary)', marginTop: 1, flexShrink: 0 }} />
      <div style={{ fontSize: 11.5, color: 'var(--muted)', lineHeight: 1.55 }}>{children}</div>
    </div>
  )
}

// Matches what automation_runner.add() writes: detail (not message) + ms + data.
interface RunStep { node?: string; type?: string; status?: string; detail?: string; message?: string; ms?: number; data?: unknown }

const STEP_TONE: Record<string, { color: string; ico: string }> = {
  ok: { color: '#16a34a', ico: 'check' },
  error: { color: '#ef4444', ico: 'x' },
  skipped: { color: '#a1a1aa', ico: 'minus' },
}

/** Readable execution timeline - replaces the raw JSON dump. Each step shows its
 *  status, message and timing, with the raw payload one click away. */
function RunTimeline({ steps }: { steps: RunStep[] }) {
  const [open, setOpen] = React.useState<number | null>(null)
  if (!steps.length) return <div style={{ fontSize: 12.5, color: 'var(--muted)' }}>This run recorded no steps.</div>
  return (
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      {steps.map((s, i) => {
        const tone = STEP_TONE[String(s.status ?? 'ok')] ?? STEP_TONE.ok
        const isOpen = open === i
        const hasData = s.data != null
        return (
          <div key={i} style={{ display: 'flex', gap: 10 }}>
            {/* rail */}
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', flexShrink: 0 }}>
              <span style={{ width: 18, height: 18, borderRadius: 999, background: tone.color, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', marginTop: 2 }}>
                <Icon name={tone.ico} size={10} stroke={3} />
              </span>
              {i < steps.length - 1 && <span style={{ width: 2, flex: 1, background: 'var(--border)', minHeight: 12 }} />}
            </div>
            <div style={{ flex: 1, minWidth: 0, paddingBottom: 12 }}>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                <span style={{ fontSize: 12.5, fontWeight: 600 }}>{NODE_TYPES[s.type ?? '']?.label ?? s.type ?? 'Step'}</span>
                {s.ms != null && <span className="mono" style={{ fontSize: 10.5, color: 'var(--muted-2)' }}>{s.ms}ms</span>}
                {hasData && (
                  <button onClick={() => setOpen(isOpen ? null : i)} style={{ marginLeft: 'auto', fontSize: 11, color: 'var(--primary)', background: 'transparent', border: 0, cursor: 'pointer', padding: 0 }}>
                    {isOpen ? 'Hide data' : 'View data'}
                  </button>
                )}
              </div>
              {(s.detail || s.message) && <div style={{ fontSize: 12, color: String(s.status) === 'error' ? 'var(--danger)' : 'var(--muted)', marginTop: 2, lineHeight: 1.5 }}>{s.detail ?? s.message}</div>}
              {isOpen && hasData && (
                <pre style={{ marginTop: 8, fontFamily: 'var(--font-mono)', fontSize: 11, background: '#0d1117', color: '#c9d1d9', padding: 10, borderRadius: 7, lineHeight: 1.6, overflow: 'auto', maxHeight: 220 }}>
                  {JSON.stringify(s.data, null, 2)}
                </pre>
              )}
            </div>
          </div>
        )
      })}
    </div>
  )
}

const NodeInspector = ({ node, automationId, webhookKey, lastRun, connections, onConnect, onChange, onRemove }: {
  node: FlowNode
  automationId: string | null
  webhookKey: string | null
  lastRun: AutomationRun | null
  connections: ConnMap
  onConnect: (provider: string) => void
  onChange: (patch: Partial<FlowNode>) => void
  onRemove: () => void
}) => {
  const t = NODE_TYPES[node.type]
  const [tab, setTab] = React.useState<'config' | 'logs'>('config')
  const [copied, setCopied] = React.useState(false)
  const data = node.data ?? {}
  const setData = (key: string, value: string) => onChange({ data: { ...data, [key]: value } })

  // Public trigger URL - no login required, the secret key is the credential.
  // Point Stripe / Google Forms (Apps Script) / GitHub webhooks here.
  const webhookUrl = automationId && webhookKey
    ? `${typeof window !== 'undefined' ? window.location.origin : ''}/api/v1/automations/hooks/${automationId}/${webhookKey}`
    : ''

  const UrlField = ({ hint }: { hint: string }) => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <Field label="Public trigger URL (POST JSON - runs this workflow)">
        <div style={{ display: 'flex', gap: 6 }}>
          <div className="input" style={{ flex: 1 }}><input className="mono" style={{ fontSize: 11.5 }} value={webhookUrl || 'Save the workflow to get a URL'} readOnly /></div>
          <button className="btn btn-sm" disabled={!webhookUrl} onClick={() => { navigator.clipboard?.writeText(webhookUrl); setCopied(true); setTimeout(() => setCopied(false), 1400) }}>
            <Icon name={copied ? 'check' : 'copy'} size={11} />
          </button>
        </div>
      </Field>
      <div style={{ fontSize: 12, color: 'var(--muted)', lineHeight: 1.55, padding: '10px 12px', background: 'var(--surface-2)', borderRadius: 8, border: '1px solid var(--border)' }}>{hint}</div>
    </div>
  )

  const nodeSteps = lastRun?.log.filter(s => (s.node ?? s.type) === node.id || s.type === node.type) ?? []

  return (
    <div style={{ borderLeft: '1px solid var(--border)', display: 'flex', flexDirection: 'column', minHeight: 0, background: 'var(--surface)' }}>
      <div style={{ padding: 16, borderBottom: '1px solid var(--border)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ width: 36, height: 36, borderRadius: 8, background: 'var(--surface)', border: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            {t.brand ? <Brand name={t.brand} size={20} /> : <Icon name={t.ico} size={16} style={{ color: t.color }} />}
          </div>
          <div style={{ flex: 1 }}>
            <div style={{ fontWeight: 600, fontSize: 14 }}>{t.label}</div>
            <input value={node.sub} onChange={e => onChange({ sub: e.target.value })} placeholder="Step label…"
              style={{ fontSize: 11.5, color: 'var(--muted)', border: 'none', outline: 'none', background: 'transparent', width: '100%', padding: 0 }} />
          </div>
          <button className="btn btn-ghost btn-icon btn-sm" title="Remove node" style={{ color: 'var(--danger)' }} onClick={onRemove}><Icon name="trash" size={13} /></button>
        </div>
      </div>

      <div className="tabs" style={{ padding: '0 16px', flexShrink: 0 }}>
        <button className={`tab ${tab === 'config' ? 'active' : ''}`} onClick={() => setTab('config')}>Configuration</button>
        <button className={`tab ${tab === 'logs' ? 'active' : ''}`} onClick={() => setTab('logs')}>Logs</button>
      </div>

      {tab === 'logs' ? (
        <div style={{ flex: 1, overflow: 'auto', padding: 16 }}>
          {lastRun ? (
            <>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                <Badge kind={lastRun.status === 'success' ? 'success' : 'danger'}>{lastRun.status}</Badge>
                <span className="mono" style={{ fontSize: 11, color: 'var(--muted)' }}>{new Date(lastRun.created_at).toLocaleString()}</span>
              </div>
              <RunTimeline steps={(nodeSteps.length ? nodeSteps : lastRun.log) as RunStep[]} />
            </>
          ) : (
            <div style={{ fontSize: 12.5, color: 'var(--muted)' }}>No runs yet - hit “Test run” in the toolbar to execute this workflow.</div>
          )}
        </div>
      ) : (
      <div style={{ flex: 1, overflow: 'auto', padding: 16 }}>
        {node.type === 'filter' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <Field label="Condition">
              <div style={{ display: 'flex', gap: 6 }}>
                <div className="input" style={{ flex: 1, width: 'auto', height: 28 }}><input value={data.field ?? 'priority'} onChange={e => setData('field', e.target.value)} placeholder="field" /></div>
                <div style={{ width: 118 }}>
                  <Select value={data.op ?? 'equals'} onChange={v => setData('op', v)} ariaLabel="Operator"
                    options={[{ value: 'equals', label: 'equals' }, { value: 'not_equals', label: 'not equals' }, { value: 'contains', label: 'contains' }]} />
                </div>
                <div className="input" style={{ flex: 1, width: 'auto', height: 28 }}><input value={data.value ?? 'high'} onChange={e => setData('value', e.target.value)} placeholder="value" /></div>
              </div>
            </Field>
            <Field label="Match mode">
              <div className="segment">
                <button className={(data.match ?? 'all') === 'all' ? 'active' : ''} onClick={() => setData('match', 'all')}>All</button>
                <button className={data.match === 'any' ? 'active' : ''} onClick={() => setData('match', 'any')}>Any</button>
              </div>
            </Field>
            <Field label="On no match">
              <Select value={data.noMatch ?? 'continue'} onChange={v => setData('noMatch', v)} ariaLabel="On no match"
                options={[{ value: 'continue', label: 'Continue to next node' }, { value: 'stop', label: 'Stop workflow' }]} />
            </Field>
          </div>
        ) : node.type === 'claude' || node.type === 'openai' || node.type === 'gemini' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <AiCredentialFields
              provider={node.type as 'openai' | 'claude' | 'gemini'}
              apiKey={data.apiKey ?? ''}
              masked={data.apiKeyMasked ?? ''}
              model={data.model ?? ''}
              onKeySealed={(sealed, masked) => { setData('apiKey', sealed); setData('apiKeyMasked', masked) }}
              onModel={v => setData('model', v)}
            />
            <Field label="System prompt">
              <textarea className="input" rows={4} value={data.systemPrompt ?? 'You are a triage assistant. Read the bug report and return JSON with { severity, category, summary }.'} onChange={e => setData('systemPrompt', e.target.value)} style={{ resize: 'vertical', padding: 10, fontSize: 12.5 }} />
            </Field>
            <Field label="User prompt">
              <textarea className="input" rows={3} value={data.userPrompt ?? '{{ trigger.body }}'} onChange={e => setData('userPrompt', e.target.value)} style={{ resize: 'vertical', padding: 10, fontSize: 12.5, fontFamily: 'var(--font-mono)' }} />
            </Field>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <Field label="Temperature">
                <div className="input"><input value={data.temperature ?? '0.2'} onChange={e => setData('temperature', e.target.value)} className="mono" /></div>
              </Field>
              <Field label="Max tokens">
                <div className="input"><input value={data.maxTokens ?? '1024'} onChange={e => setData('maxTokens', e.target.value)} className="mono" /></div>
              </Field>
            </div>
          </div>
        ) : node.type === 'webhook' ? (
          <UrlField hint="Any service can POST JSON here to run this workflow - the body becomes {{trigger.*}} in later steps. No login needed; the long key in the URL is the secret." />
        ) : node.type === 'stripe' ? (
          <UrlField hint="In Stripe: Developers → Webhooks → Add endpoint, paste this URL and pick events (e.g. charge.succeeded). The event JSON becomes {{trigger.*}}." />
        ) : node.type === 'form' ? (
          <UrlField hint="In Google Forms: Extensions → Apps Script → add an onFormSubmit trigger that POSTs the responses to this URL with UrlFetchApp.fetch(url, {method:'post', contentType:'application/json', payload: JSON.stringify(e.namedValues)})." />
        ) : node.type === 'esewa' ? (
          <UrlField hint="Point your eSewa payment-notification callback at this URL - the transaction JSON becomes {{trigger.*}}." />
        ) : node.type === 'schedule' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <Field label="Runs on a schedule">
              <Select value={CRON_PRESETS.some(p => p.value === (data.cron ?? '')) ? data.cron! : 'custom'}
                onChange={v => { if (v !== 'custom') setData('cron', v) }} ariaLabel="Schedule preset"
                options={[...CRON_PRESETS, { value: 'custom', label: 'Custom cron…' }]} />
            </Field>
            <Field label="Cron expression (5 fields: min hour day month weekday)">
              <div className="input"><input className="mono" value={data.cron ?? ''} onChange={e => setData('cron', e.target.value)} placeholder="*/15 * * * *" /></div>
            </Field>
            <div style={{ fontSize: 12, color: 'var(--muted)', lineHeight: 1.55, padding: '10px 12px', background: 'var(--surface-2)', borderRadius: 8, border: '1px solid var(--border)' }}>
              The server runs this workflow automatically on the schedule while the automation is <b>Active</b>. Save after changing the cron.
            </div>
          </div>
        ) : node.type === 'slack' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <ConnStatus provider="slack" connections={connections} onConnect={onConnect} />
            <Field label="Channel (bot connections only, e.g. #general)">
              <div className="input"><input value={data.channel ?? ''} onChange={e => setData('channel', e.target.value)} placeholder="#general - not needed for webhook connections" /></div>
            </Field>
            <Field label="Message">
              <textarea className="input" rows={3} value={data.message ?? ''} onChange={e => setData('message', e.target.value)} placeholder="🚨 {{trigger.title}} - triaged as {{ai.output}}" style={{ resize: 'vertical', padding: 10, fontSize: 12.5 }} />
            </Field>
            <div style={{ fontSize: 12, color: 'var(--muted)' }}>Uses the workspace's Slack connection (Integrations page). Templates: {'{{trigger.*}}'}, {'{{ai.output}}'}.</div>
          </div>
        ) : node.type === 'discord' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <ConnStatus provider="discord" connections={connections} onConnect={onConnect} />
            <Field label="Message">
              <textarea className="input" rows={3} value={data.message ?? ''} onChange={e => setData('message', e.target.value)} placeholder="🚨 {{trigger.title}} - triaged as {{ai.output}}" style={{ resize: 'vertical', padding: 10, fontSize: 12.5 }} />
            </Field>
            <Field label="Webhook URL override (optional)">
              <div className="input"><input className="mono" style={{ fontSize: 11.5 }} value={data.webhookUrl ?? ''} onChange={e => setData('webhookUrl', e.target.value)} placeholder="Uses the workspace Discord connection by default" /></div>
            </Field>
          </div>
        ) : node.type === 'zapier' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <Field label="Zapier catch-hook URL">
              <div className="input"><input className="mono" style={{ fontSize: 11.5 }} value={data.url ?? ''} onChange={e => setData('url', e.target.value)} placeholder="https://hooks.zapier.com/hooks/catch/…" /></div>
            </Field>
            <div style={{ fontSize: 12, color: 'var(--muted)' }}>Create a Zap with a “Webhooks by Zapier → Catch Hook” trigger and paste its URL. FlowAI sends the trigger payload + AI output.</div>
          </div>
        ) : node.type === 'github' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <ConnStatus provider="github" connections={connections} onConnect={onConnect} />
            <Field label="Repository (owner/name)">
              <div className="input"><input className="mono" value={data.repo ?? ''} onChange={e => setData('repo', e.target.value)} placeholder="acme/webapp" /></div>
            </Field>
            <Field label="Issue title">
              <div className="input"><input value={data.title ?? ''} onChange={e => setData('title', e.target.value)} placeholder="Bug: {{trigger.title}}" /></div>
            </Field>
            <Field label="Issue body">
              <textarea className="input" rows={3} value={data.body ?? ''} onChange={e => setData('body', e.target.value)} placeholder="{{ai.output}}" style={{ resize: 'vertical', padding: 10, fontSize: 12.5 }} />
            </Field>
            <div style={{ fontSize: 12, color: 'var(--muted)' }}>Creates a real GitHub issue using the owner's GitHub connection. As a trigger (no incoming arrows) it instead receives GitHub webhooks - see the URL on the webhook node.</div>
          </div>
        ) : node.type === 'linear' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <ConnStatus provider="linear" connections={connections} onConnect={onConnect} />
            <Field label="Issue title">
              <div className="input"><input value={data.title ?? ''} onChange={e => setData('title', e.target.value)} placeholder="Triage: {{trigger.title}}" /></div>
            </Field>
            <Field label="Description">
              <textarea className="input" rows={3} value={data.description ?? ''} onChange={e => setData('description', e.target.value)} placeholder="{{ai.output}}" style={{ resize: 'vertical', padding: 10, fontSize: 12.5 }} />
            </Field>
            <div style={{ fontSize: 12, color: 'var(--muted)' }}>Creates a real Linear issue via the workspace connection (Integrations page).</div>
          </div>
        ) : node.type === 'email' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <Field label="To">
              <div className="input"><input value={data.to ?? ''} onChange={e => setData('to', e.target.value)} placeholder="alex@acme.com, {{trigger.email}} - blank = automation owner" /></div>
            </Field>
            <Field label="Subject">
              <div className="input"><input value={data.subject ?? ''} onChange={e => setData('subject', e.target.value)} placeholder="High-severity report: {{trigger.title}}" /></div>
            </Field>
            <Field label="Body">
              <textarea className="input" rows={3} value={data.body ?? ''} onChange={e => setData('body', e.target.value)} placeholder="{{ai.output}}" style={{ resize: 'vertical', padding: 10, fontSize: 12.5 }} />
            </Field>
            <div style={{ fontSize: 12, color: 'var(--muted)', lineHeight: 1.5 }}>
              Sends a real email via Resend (comma-separate for several recipients) and also records an in-app notification. Supports <span className="mono">{'{{trigger.*}}'}</span> and <span className="mono">{'{{ai.output}}'}</span>.
            </div>
          </div>
        ) : node.type === 'task' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <Field label="Task name">
              <div className="input"><input value={data.name ?? ''} onChange={e => setData('name', e.target.value)} placeholder="Triage: {{trigger.title}}" /></div>
            </Field>
            <Field label="Description">
              <textarea className="input" rows={3} value={data.description ?? ''} onChange={e => setData('description', e.target.value)} placeholder="{{ai.output}}" style={{ resize: 'vertical', padding: 10, fontSize: 12.5 }} />
            </Field>
            <Field label="Priority">
              <Select value={data.priority ?? 'Medium'} onChange={v => setData('priority', v)} ariaLabel="Priority"
                options={['Low', 'Medium', 'High'].map(p => ({ value: p, label: p }))} />
            </Field>
          </div>
        ) : node.type === 'http' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <Field label="URL">
              <div className="input"><input className="mono" style={{ fontSize: 11.5 }} value={data.url ?? ''} onChange={e => setData('url', e.target.value)} placeholder="https://api.example.com/notify" /></div>
            </Field>
            <Field label="Method">
              <Select value={data.method ?? 'POST'} onChange={v => setData('method', v)} ariaLabel="Method"
                options={['POST', 'GET', 'PUT', 'PATCH'].map(m => ({ value: m, label: m }))} />
            </Field>
            <div style={{ fontSize: 12, color: 'var(--muted)' }}>POST/PUT/PATCH send the trigger payload as JSON. Public hosts only.</div>
          </div>
        ) : node.type === 'voice' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <VoicePicker value={data.voiceId ?? ''} onChange={v => setData('voiceId', v)} />
            <Field label="Script">
              <textarea className="input" rows={4} value={data.script ?? ''} onChange={e => setData('script', e.target.value)} placeholder="{{ai.output}}" style={{ resize: 'vertical', padding: 10, fontSize: 12.5 }} />
            </Field>
            <Field label="File name">
              <div className="input"><input value={data.filename ?? ''} onChange={e => setData('filename', e.target.value)} placeholder="weekly-briefing" /></div>
            </Field>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
              <Field label="Stability"><div className="input"><input value={data.stability ?? '0.5'} onChange={e => setData('stability', e.target.value)} className="mono" /></div></Field>
              <Field label="Similarity"><div className="input"><input value={data.similarity ?? '0.75'} onChange={e => setData('similarity', e.target.value)} className="mono" /></div></Field>
              <Field label="Speed"><div className="input"><input value={data.speed ?? '1.0'} onChange={e => setData('speed', e.target.value)} className="mono" /></div></Field>
            </div>
            <SetupHint>
              Speaks the script with <b>ElevenLabs</b> and saves the MP3 into <b>Files</b> - already configured, nothing to connect. Chain an AI step before it and leave the script as <span className="mono">{'{{ai.output}}'}</span>. The audio URL lands in <span className="mono">{'{{voice.url}}'}</span>, so a following Email or Chat step can share it. Max 5,000 characters per run.
            </SetupHint>
          </div>
        ) : node.type === 'doc' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <Field label="Document">
              <div className="input"><input value={data.docId ?? ''} onChange={e => setData('docId', e.target.value)} placeholder="Blank = create a new doc each run" className="mono" /></div>
            </Field>
            <Field label="Title (new docs)">
              <div className="input"><input value={data.title ?? ''} onChange={e => setData('title', e.target.value)} placeholder="Weekly digest - {{trigger.date}}" /></div>
            </Field>
            <Field label="Content">
              <textarea className="input" rows={4} value={data.body ?? ''} onChange={e => setData('body', e.target.value)} placeholder="{{ai.output}}" style={{ resize: 'vertical', padding: 10, fontSize: 12.5 }} />
            </Field>
            <SetupHint>
              Writes into <b>FlowAI Docs</b> - no setup needed. Paste a document ID to append to that page, or leave it blank to create a fresh doc every run. Each line becomes a paragraph block.
            </SetupHint>
          </div>
        ) : node.type === 'file' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <Field label="Format">
              <Select value={data.format ?? 'md'} onChange={v => setData('format', v)} ariaLabel="File format"
                options={[{ value: 'md', label: 'Markdown (.md)' }, { value: 'pdf', label: 'PDF (.pdf)' }]} />
            </Field>
            <Field label="File name">
              <div className="input"><input value={data.filename ?? ''} onChange={e => setData('filename', e.target.value)} placeholder="weekly-report" /></div>
            </Field>
            <Field label="Content">
              <textarea className="input" rows={4} value={data.body ?? ''} onChange={e => setData('body', e.target.value)} placeholder="{{ai.output}}" style={{ resize: 'vertical', padding: 10, fontSize: 12.5 }} />
            </Field>
            <SetupHint>
              Saves into the <b>Files</b> space - no setup needed. Everyone in the workspace can open or download it; the URL lands in <span className="mono">{'{{file.url}}'}</span>.
            </SetupHint>
          </div>
        ) : node.type === 'chat' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <Field label="Channel">
              <div className="input"><input value={data.channel ?? ''} onChange={e => setData('channel', e.target.value)} placeholder="general - blank picks the first channel" /></div>
            </Field>
            <Field label="Message">
              <textarea className="input" rows={4} value={data.message ?? ''} onChange={e => setData('message', e.target.value)} placeholder="{{ai.output}}" style={{ resize: 'vertical', padding: 10, fontSize: 12.5 }} />
            </Field>
            <SetupHint>
              Posts into your <b>FlowAI Chat</b> - no setup needed. Type a channel name without the <span className="mono">#</span>; the message is marked as sent by automation.
            </SetupHint>
          </div>
        ) : node.type === 'notion' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <SecretField label="Notion integration token" provider="notion" value={data.apiKey ?? ''} masked={data.apiKeyMasked ?? ''}
              placeholder="ntn_… / secret_…" help="Create an internal integration at notion.so/my-integrations, then share your database with it."
              onSealed={(s, m) => { setData('apiKey', s); setData('apiKeyMasked', m) }} />
            <Field label="Add to">
              <Select value={data.mode ?? 'database'} onChange={v => setData('mode', v)} ariaLabel="Notion target type"
                options={[{ value: 'database', label: 'Database (create a page)' }, { value: 'page', label: 'Page (append a block)' }]} />
            </Field>
            <Field label={data.mode === 'page' ? 'Page ID' : 'Database ID'}>
              <div className="input"><input value={data.target ?? ''} onChange={e => setData('target', e.target.value)} placeholder="1f2a3b4c5d6e…" className="mono" /></div>
            </Field>
            <Field label="Title">
              <div className="input"><input value={data.title ?? ''} onChange={e => setData('title', e.target.value)} placeholder="{{trigger.title}}" /></div>
            </Field>
            <Field label="Body">
              <textarea className="input" rows={3} value={data.body ?? ''} onChange={e => setData('body', e.target.value)} placeholder="{{ai.output}}" style={{ resize: 'vertical', padding: 10, fontSize: 12.5 }} />
            </Field>
          </div>
        ) : node.type === 'sheets' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <SecretField label="Service-account JSON" provider="sheets" value={data.serviceAccount ?? ''} masked={data.serviceAccountMasked ?? ''}
              placeholder='{"type":"service_account", …}' multiline
              help="Google Cloud → Service accounts → JSON key. Then share the sheet with that account's client_email as an Editor."
              onSealed={(s, m) => { setData('serviceAccount', s); setData('serviceAccountMasked', m) }} />
            <Field label="Spreadsheet ID or URL">
              <div className="input"><input value={data.sheetId ?? ''} onChange={e => setData('sheetId', e.target.value)} placeholder="1AbC… or the full /d/… URL" className="mono" /></div>
            </Field>
            <Field label="Tab name">
              <div className="input"><input value={data.tab ?? ''} onChange={e => setData('tab', e.target.value)} placeholder="Blank = first sheet" /></div>
            </Field>
            <Field label="Row values">
              <div className="input"><input value={data.row ?? ''} onChange={e => setData('row', e.target.value)} placeholder="{{trigger.name}}, {{trigger.email}}, {{ai.output}}" /></div>
            </Field>
            <div style={{ fontSize: 12, color: 'var(--muted)' }}>Comma-separated - each value becomes a column. Blank appends the AI output.</div>
          </div>
        ) : node.type === 'figma' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <SecretField label="Figma personal access token" provider="figma" value={data.apiKey ?? ''} masked={data.apiKeyMasked ?? ''}
              placeholder="figd_…" help="Figma → Settings → Security → Personal access tokens."
              onSealed={(s, m) => { setData('apiKey', s); setData('apiKeyMasked', m) }} />
            <Field label="Action">
              <Select value={data.action ?? 'get_file'} onChange={v => setData('action', v)} ariaLabel="Figma action"
                options={[{ value: 'get_file', label: 'Read file info' }, { value: 'comment', label: 'Post a comment' }]} />
            </Field>
            <Field label="File key or URL">
              <div className="input"><input value={data.fileKey ?? ''} onChange={e => setData('fileKey', e.target.value)} placeholder="figma.com/design/<key>/…" className="mono" /></div>
            </Field>
            {data.action === 'comment' && (
              <Field label="Comment">
                <textarea className="input" rows={3} value={data.message ?? ''} onChange={e => setData('message', e.target.value)} placeholder="{{ai.output}}" style={{ resize: 'vertical', padding: 10, fontSize: 12.5 }} />
              </Field>
            )}
          </div>
        ) : node.type === 'drive' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <Field label="Search query">
              <div className="input"><input value={data.query ?? ''} onChange={e => setData('query', e.target.value)} placeholder="name contains 'report'" className="mono" /></div>
            </Field>
            <div style={{ fontSize: 12, color: 'var(--muted)', lineHeight: 1.5 }}>
              Uses this workspace&apos;s Google Drive connection (Integrations page). That connection is <b>read-only</b>, so this step lists/searches files - results land in <span className="mono">{'{{drive.files}}'}</span>.
            </div>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <Field label="Notes">
              <textarea className="input" rows={3} value={data.notes ?? ''} onChange={e => setData('notes', e.target.value)} placeholder={`Describe what this ${t.label} step should do…`} style={{ resize: 'vertical', padding: 10, fontSize: 12.5 }} />
            </Field>
            <div style={{ fontSize: 12, color: 'var(--muted)' }}>This step type isn&apos;t executable yet - runs log it as skipped, never as fake success.</div>
          </div>
        )}
        <div style={{ marginTop: 16, fontSize: 11.5, color: 'var(--muted)' }}>
          Changes are saved with the workflow - hit <b>Save</b> in the toolbar.
        </div>
      </div>
      )}
    </div>
  )
}

const NodePalette = ({ onClose, onAdd }: { onClose: () => void; onAdd: (type: string, label: string) => void }) => {
  const items: PaletteItem[] = [
    { kind: 'trigger', label: 'On webhook',         hint: 'Runs on incoming HTTP request',      type: 'webhook',  brand: 'webhook'   },
    { kind: 'trigger', label: 'Google Forms',       hint: 'Runs when a form is submitted',      type: 'form',     brand: 'forms'     },
    { kind: 'trigger', label: 'Stripe event',       hint: 'Runs on Stripe charge / refund',     type: 'stripe',   brand: 'stripe'    },
    { kind: 'trigger', label: 'eSewa transaction',  hint: 'Runs on eSewa payment event',        type: 'esewa',    brand: 'esewa'     },
    { kind: 'trigger', label: 'Schedule (cron)',    hint: 'Runs on a cron schedule',            type: 'schedule'                     },
    { kind: 'trigger', label: 'GitHub event',       hint: 'Runs on PR / push / issue',          type: 'github',   brand: 'github'    },
    { kind: 'action',  label: 'HTTP request',       hint: 'Generic outgoing HTTP',              type: 'http'                         },
    { kind: 'action',  label: 'Gemini',             hint: 'Generate with the workspace model',  type: 'gemini',   brand: 'gemini'    },
    { kind: 'action',  label: 'Anthropic Claude',   hint: 'AI step (runs on workspace Gemini)', type: 'claude',   brand: 'anthropic' },
    { kind: 'action',  label: 'OpenAI',             hint: 'GPT when OPENAI_API_KEY is set',     type: 'openai',   brand: 'openai'    },
    { kind: 'action',  label: 'Slack message',      hint: 'Send to a Slack channel or DM',      type: 'slack',    brand: 'slack'     },
    { kind: 'action',  label: 'Discord message',    hint: 'Post to Discord channel',            type: 'discord',  brand: 'discord'   },
    { kind: 'action',  label: 'Send email',         hint: 'Send transactional email',           type: 'email'                        },
    { kind: 'action',  label: 'Google Drive',       hint: 'Search / list files',                type: 'drive',    brand: 'drive'     },
    { kind: 'action',  label: 'Google Sheets',      hint: 'Append a row',                       type: 'sheets',   brand: 'sheets'    },
    { kind: 'action',  label: 'FlowAI Doc',         hint: 'Create or append to a doc',          type: 'doc'                          },
    { kind: 'action',  label: 'FlowAI File',        hint: 'Save output as .md or PDF',          type: 'file'                         },
    { kind: 'action',  label: 'FlowAI Chat',        hint: 'Post into a workspace channel',      type: 'chat'                         },
    { kind: 'action',  label: 'Voice agent',        hint: 'Text → MP3, saved to Files',         type: 'voice'                        },
    { kind: 'action',  label: 'Figma sync',         hint: 'Pull frames or push comments',       type: 'figma',    brand: 'figma'     },
    { kind: 'action',  label: 'Notion page',        hint: 'Create or update page',              type: 'notion',   brand: 'notion'    },
    { kind: 'action',  label: 'Linear issue',       hint: 'Create or update Linear issue',      type: 'linear',   brand: 'linear'    },
    { kind: 'action',  label: 'Create FlowAI task', hint: 'Tracked alongside chat & docs',      type: 'task'                        },
    { kind: 'action',  label: 'Zapier passthrough', hint: 'Run an existing Zap',                type: 'zapier',   brand: 'zapier'    },
  ]

  const [q, setQ] = React.useState('')
  const [kindFilter, setKindFilter] = React.useState<'all' | 'trigger' | 'action'>('all')

  const filtered = items.filter(i =>
    (!q || i.label.toLowerCase().includes(q.toLowerCase()) || i.hint.toLowerCase().includes(q.toLowerCase()))
    && (kindFilter === 'all' || i.kind === kindFilter)
  )

  return (
    <div style={{ borderLeft: '1px solid var(--border)', display: 'flex', flexDirection: 'column', minHeight: 0, background: 'var(--surface)' }}>
      <div style={{ padding: 14, borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: 10 }}>
        <div style={{ flex: 1 }}>
          <div style={{ fontWeight: 600, fontSize: 14 }}>Add a step</div>
          <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 2 }}>Pick a trigger, action, or AI model</div>
        </div>
        <button className="btn btn-ghost btn-icon btn-sm" onClick={onClose}><Icon name="x" size={13} /></button>
      </div>
      <div style={{ padding: '10px 14px' }}>
        <div className="input" style={{ marginBottom: 8 }}>
          <Icon name="search" size={13} style={{ color: 'var(--muted)', marginRight: 6 }} />
          <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search 28 integrations…" />
        </div>
        <div className="segment" style={{ width: '100%' }}>
          <button style={{ flex: 1 }} className={kindFilter === 'all' ? 'active' : ''} onClick={() => setKindFilter('all')}>All</button>
          <button style={{ flex: 1 }} className={kindFilter === 'trigger' ? 'active' : ''} onClick={() => setKindFilter('trigger')}>Triggers</button>
          <button style={{ flex: 1 }} className={kindFilter === 'action' ? 'active' : ''} onClick={() => setKindFilter('action')}>Actions</button>
        </div>
      </div>
      <div style={{ overflow: 'auto', flex: 1, padding: '0 8px 12px' }}>
        {(['trigger', 'action'] as const).filter(k => kindFilter === 'all' || kindFilter === k).map(kind => {
          const list = filtered.filter(i => i.kind === kind)
          if (list.length === 0) return null
          return (
            <div key={kind}>
              <div style={{ padding: '10px 8px 4px', fontSize: 10.5, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                {kind === 'trigger' ? 'Triggers' : 'Actions'}
              </div>
              {list.map(it => {
                const t = NODE_TYPES[it.type]
                return (
                  <button key={it.label} style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', padding: '8px 8px', borderRadius: 8, textAlign: 'left' }}
                    onClick={() => onAdd(it.type, it.hint)}
                    onMouseEnter={e => (e.currentTarget.style.background = 'var(--surface-2)')}
                    onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}>
                    <div style={{ width: 32, height: 32, borderRadius: 7, background: it.brand ? 'white' : (t?.color || 'var(--surface-2)'), border: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white', flexShrink: 0 }}>
                      {it.brand ? <Brand name={it.brand} size={18} /> : <Icon name={t?.ico || 'flow'} size={14} />}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 500 }}>{it.label}</div>
                      <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>{it.hint}</div>
                    </div>
                    <Icon name="plus" size={13} style={{ color: 'var(--muted)' }} />
                  </button>
                )
              })}
            </div>
          )
        })}
      </div>
    </div>
  )
}

export function AutomationScreen() {
  const { push } = useToast()
  const { open } = useModal()
  const { activeWorkspace } = useWorkspace()
  const wsId = activeWorkspace?.id
  const [nodes, setNodes] = React.useState<FlowNode[]>(INITIAL_NODES)
  const [edges, setEdges] = React.useState<Edge[]>(INITIAL_EDGES)
  const [selected, setSelected] = React.useState<string | null>('n3')
  const [showPalette, setShowPalette] = React.useState(false)
  const [running, setRunning] = React.useState(false)
  const [saving, setSaving] = React.useState(false)
  const [automationId, setAutomationId] = React.useState<string | null>(null)
  const [webhookKey, setWebhookKey] = React.useState<string | null>(null)
  const [connections, setConnections] = React.useState<ConnMap>({})

  // Live connection statuses so integration nodes show "Connected · …" or an
  // inline Connect button - no trip to the Integrations page needed.
  const loadConnections = React.useCallback(() => {
    if (!wsId) return
    listIntegrations(wsId).then(list => {
      setConnections(prev => ({
        ...prev,
        ...Object.fromEntries(list.map(s => [s.provider, { connected: s.connected, label: s.account_label }])),
      }))
    }).catch(() => { /* statuses are a nicety - nodes still error honestly at run time */ })
    githubStatus().then(s => {
      setConnections(prev => ({ ...prev, github: { connected: !!s.connected, label: s.account_label ?? null } }))
    }).catch(() => { /* same */ })
  }, [wsId])
  React.useEffect(() => { loadConnections() }, [loadConnections])

  const requestConnect = (provider: string) => {
    if (provider === 'github') {
      window.location.href = githubConnectUrl(wsId ? `/w/${wsId}/automation` : '/')
      return
    }
    open(<ConnectIntegrationModal provider={provider as Provider} onDone={loadConnections} />)
  }
  const [automationName, setAutomationName] = React.useState('incident-triage')
  const [isActive, setIsActive] = React.useState(true)
  const [lastRun, setLastRun] = React.useState<AutomationRun | null>(null)

  // Per-node execution status shown on the canvas. While a run is in flight every
  // node reads "running"; afterwards each node reflects its own log entry.
  const runStatus = React.useMemo(() => {
    const out: Record<string, { status: RunStatus; ms?: number }> = {}
    if (running) {
      for (const n of nodes) out[n.id] = { status: 'running' }
      return out
    }
    for (const step of lastRun?.log ?? []) {
      const id = (step as { node?: string }).node
      if (!id) continue
      const s = String((step as { status?: string }).status ?? 'ok')
      out[id] = {
        status: s === 'error' ? 'error' : s === 'skipped' ? 'skipped' : 'ok',
        ms: (step as { ms?: number }).ms,
      }
    }
    return out
  }, [running, lastRun, nodes])
  const [runs, setRuns] = React.useState<AutomationRun[]>([])
  const [showRuns, setShowRuns] = React.useState(false)

  React.useEffect(() => {
    if (!wsId) return
    listAutomations(wsId).then(list => {
      const a = list[0]
      if (a) {
        setAutomationId(a.id)
        setWebhookKey(a.webhook_key)
        setAutomationName(a.name)
        setIsActive(a.is_active)
        if (Array.isArray(a.nodes) && a.nodes.length) setNodes(a.nodes as FlowNode[])
        if (Array.isArray(a.edges) && a.edges.length) setEdges(a.edges as Edge[])
        listRuns(a.id).then(setRuns).catch(() => setRuns([]))
      }
    }).catch(() => { /* keep demo */ })
  }, [wsId])

  const save = async () => {
    if (!wsId || saving) return
    setSaving(true)
    try {
      if (automationId) {
        await updateAutomation(automationId, { name: automationName, nodes, edges })
      } else {
        const created = await createAutomation(wsId, { name: automationName, nodes, edges })
        setAutomationId(created.id)
        setWebhookKey(created.webhook_key)
      }
      push({ kind: 'success', title: 'Automation saved' })
    } catch {
      push({ kind: 'danger', title: 'Could not save automation' })
    } finally {
      setSaving(false)
    }
  }

  const toggleActive = async () => {
    const next = !isActive
    setIsActive(next)
    if (automationId) {
      try { await updateAutomation(automationId, { is_active: next }) }
      catch { setIsActive(!next); push({ kind: 'danger', title: 'Could not update status' }) }
    }
  }

  // Add a node from the palette: place it right of the selected (or last) node
  // and connect it automatically.
  const addNode = (type: string, label: string) => {
    const anchor = nodes.find(n => n.id === selected) ?? nodes[nodes.length - 1]
    const id = 'n' + Math.random().toString(36).slice(2, 8)
    const nn: FlowNode = {
      id, type,
      x: anchor ? anchor.x + 280 : 120,
      y: anchor ? anchor.y : 220,
      sub: label, status: 'ok', data: {},
    }
    setNodes(prev => [...prev, nn])
    if (anchor) setEdges(prev => [...prev, { from: anchor.id, to: id }])
    setSelected(id)
    setShowPalette(false)
  }

  const removeNode = (id: string) => {
    setNodes(prev => prev.filter(n => n.id !== id))
    setEdges(prev => prev.filter(e => e.from !== id && e.to !== id))
    setSelected(null)
  }

  // Pan/zoom/drag are handled by React Flow now (see FlowCanvas).

  // Load a platform template onto the canvas as a fresh, unsaved automation.
  const applyTemplate = (t: WorkflowTemplate) => {
    setNodes(t.nodes as FlowNode[])
    setEdges(t.edges as Edge[])
    setAutomationName(t.name.toLowerCase().replaceAll(' ', '-'))
    setAutomationId(null)
    setWebhookKey(null)
    setSelected(null)
    setLastRun(null)
    setRuns([])
    push({ kind: 'success', title: `Template “${t.name}” loaded`, msg: 'Press Save to create the automation.' })
  }

  const runFlow = async () => {
    if (running) return
    setRunning(true)
    try {
      let id = automationId
      if (!id && wsId) {
        const created = await createAutomation(wsId, { name: automationName, nodes, edges })
        id = created.id
        setAutomationId(id)
        setWebhookKey(created.webhook_key)
      } else if (id) {
        // Run what's on the canvas, not a stale saved copy.
        await updateAutomation(id, { name: automationName, nodes, edges })
      }
      if (!id) { push({ kind: 'danger', title: 'No workspace selected' }); return }
      const run = await runAutomation(id, SAMPLE_PAYLOAD)
      setLastRun(run)
      setRuns(prev => [run, ...prev])
      const errs = run.log.filter(s => s.status === 'error').length
      push({
        kind: run.status === 'success' ? 'success' : 'warning',
        title: run.status === 'success' ? 'Workflow ran' : 'Workflow ran with errors',
        msg: `${run.log.length} steps · ${errs ? `${errs} failed` : 'all ok'}`,
      })
    } catch {
      push({ kind: 'danger', title: 'Run failed' })
    } finally {
      setRunning(false)
    }
  }

  const sel = nodes.find(n => n.id === selected) ?? null

  return (
    <div className="content" style={{ padding: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden', background: 'var(--surface)' }}>
      <div style={{ height: 48, padding: '0 16px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
        <Icon name="flow" size={14} style={{ color: 'var(--muted)' }} />
        <span style={{ fontSize: 13, color: 'var(--muted)' }}>Workflows /</span>
        <input value={automationName} onChange={e => setAutomationName(e.target.value)}
          style={{ fontSize: 13, fontWeight: 500, border: 'none', outline: 'none', background: 'transparent', width: Math.max(80, automationName.length * 7.5) }} />
        <button onClick={toggleActive} title={isActive ? 'Click to pause' : 'Click to activate'} style={{ display: 'inline-flex' }}>
          <Badge kind={isActive ? 'success' : 'soft'}>{isActive ? 'Active' : 'Paused'}</Badge>
        </button>
        <span style={{ fontSize: 11.5, color: 'var(--muted)' }}>
          {runs.length > 0 ? `· last run ${new Date(runs[0].created_at).toLocaleString()} · ${runs.length} run${runs.length === 1 ? '' : 's'}` : '· no runs yet'}
        </span>
        <span className="spacer" />
        <button className="btn btn-sm" disabled={!wsId}
          onClick={() => wsId && open(<TemplatePickerModal wsId={wsId} onPick={applyTemplate} />)}>
          <Icon name="copy" size={12} /> Templates
        </button>
        <button className="btn btn-sm" onClick={() => setShowRuns(s => !s)} disabled={runs.length === 0}><Icon name="history" size={12} /> Executions {runs.length > 0 && <span className="count">{runs.length}</span>}</button>
        <button className="btn btn-sm" onClick={runFlow} disabled={running}>
          {running ? <><Icon name="loader" size={12} className="spin" /> Running</> : <><Icon name="play" size={12} /> Test run</>}
        </button>
        <button className="btn btn-primary btn-sm" onClick={save} disabled={saving || !wsId}><Icon name="check" size={12} /> {saving ? 'Saving…' : 'Save'}</button>
      </div>

      <div style={{ flex: 1, display: 'grid', gridTemplateColumns: showPalette ? '1fr 320px' : (selected ? '1fr 320px' : '1fr'), minHeight: 0 }}>
        <div style={{ position: 'relative', overflow: 'hidden' }}>
          <FlowCanvas
            nodes={nodes}
            edges={edges}
            meta={NODE_TYPES}
            selected={selected}
            running={running}
            runStatus={runStatus}
            onSelect={(id) => { setSelected(id); if (!id) setShowPalette(false) }}
            onNodesPersist={(next) => setNodes(ns => ns.map(n => {
              const moved = next.find(m => m.id === n.id)
              return moved ? { ...n, x: moved.x, y: moved.y } : n
            }))}
            onEdgesPersist={(next) => setEdges(next)}
            onDeleteNodes={(ids) => ids.forEach(removeNode)}
          />

          <button onClick={() => setShowPalette(true)} aria-label="Add step" title="Add step"
            style={{ position: 'absolute', right: 20, top: 20, height: 36, padding: '0 14px', borderRadius: 8, background: 'var(--surface)', border: '1px solid var(--border)', boxShadow: 'var(--shadow)', display: 'flex', alignItems: 'center', gap: 7, cursor: 'pointer', fontSize: 12.5, fontWeight: 600 }}>
            <Icon name="plus" size={14} /> Add step
          </button>

          {showRuns && (
            <div style={{ position: 'absolute', right: 20, top: 68, width: 320, maxWidth: 'calc(100% - 32px)', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, boxShadow: 'var(--shadow-md)', overflow: 'hidden', zIndex: 5 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12px', borderBottom: '1px solid var(--border)', background: 'var(--surface-2)' }}>
                <Icon name="history" size={12} style={{ color: 'var(--muted)' }} />
                <span style={{ fontSize: 12, fontWeight: 600 }}>Executions</span>
                <span className="spacer" />
                <button className="btn btn-ghost btn-icon btn-sm" onClick={() => setShowRuns(false)}><Icon name="x" size={12} /></button>
              </div>
              <div style={{ maxHeight: 220, overflow: 'auto' }}>
                {runs.map(r => (
                  <button key={r.id} onClick={() => { setLastRun(r); setShowRuns(false) }}
                    style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%', padding: '8px 12px', fontSize: 12, textAlign: 'left', borderTop: '1px solid var(--border)', background: 'var(--surface)', cursor: 'pointer' }}>
                    <Badge kind={r.status === 'success' ? 'success' : 'danger'}>{r.status}</Badge>
                    <span style={{ flex: 1, color: 'var(--fg-2)' }} className="mono">{new Date(r.created_at).toLocaleString()}</span>
                    <span style={{ color: 'var(--muted)' }}>{r.log.length} steps</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {lastRun && (
            <div style={{ position: 'absolute', left: '50%', top: 16, transform: 'translateX(-50%)', width: 420, maxWidth: 'calc(100% - 32px)', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, boxShadow: 'var(--shadow-md)', overflow: 'hidden' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12px', borderBottom: '1px solid var(--border)', background: 'var(--surface-2)' }}>
                <Icon name="terminal" size={12} style={{ color: 'var(--muted)' }} />
                <span style={{ fontSize: 12, fontWeight: 600 }}>Execution log</span>
                <Badge kind={lastRun.status === 'success' ? 'success' : 'danger'}>{lastRun.status}</Badge>
                <span className="spacer" />
                <button className="btn btn-ghost btn-icon btn-sm" onClick={() => setLastRun(null)}><Icon name="x" size={12} /></button>
              </div>
              <div style={{ maxHeight: 220, overflow: 'auto', padding: 8 }}>
                {lastRun.log.length === 0 && <div style={{ fontSize: 12, color: 'var(--muted)', padding: 8 }}>No steps - add nodes to the canvas.</div>}
                {lastRun.log.map((step, i) => {
                  const err = step.status === 'error'
                  const skip = step.status === 'skipped'
                  return (
                    <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: 8, padding: '6px 8px', fontSize: 12 }}>
                      <span style={{ width: 16, height: 16, borderRadius: 999, marginTop: 1, background: err ? 'var(--danger-soft)' : skip ? 'var(--surface-2)' : 'var(--success-soft)', color: err ? 'var(--danger)' : skip ? 'var(--muted)' : 'var(--success)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                        <Icon name={err ? 'x' : skip ? 'more' : 'check'} size={9} stroke={3} />
                      </span>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <span className="mono" style={{ color: 'var(--fg-2)', fontWeight: 600 }}>{step.type ?? step.node}</span>
                        {step.detail && <div style={{ color: err ? 'var(--danger)' : 'var(--muted)', marginTop: 1, lineHeight: 1.4 }}>{step.detail}</div>}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {/* Zoom controls + minimap come from React Flow (see FlowCanvas). */}
        </div>

        {showPalette ? (
          <NodePalette onClose={() => setShowPalette(false)} onAdd={addNode} />
        ) : sel ? (
          <NodeInspector
            node={sel}
            automationId={automationId}
            webhookKey={webhookKey}
            lastRun={lastRun}
            connections={connections}
            onConnect={requestConnect}
            onChange={(patch) => setNodes(prev => prev.map(n => n.id === sel.id ? { ...n, ...patch } : n))}
            onRemove={() => removeNode(sel.id)}
          />
        ) : null}
      </div>
    </div>
  )
}
