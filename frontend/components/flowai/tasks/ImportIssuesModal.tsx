'use client'

// Import issues from a connected Jira or Linear workspace as real FlowAI tasks.
// Uses the existing /integrations/{provider}/items + /import-task endpoints, so
// what you see listed is live data from the provider.

import React from 'react'
import { Icon } from '@/components/flowai/primitives'
import { Brand } from '@/components/flowai/brand-logos'
import { useModal, useToast } from '@/components/flowai/overlays'
import { useWorkspace } from '@/contexts/workspace-context'
import { importIssueAsTask, integrationItems, listIntegrations, type IntegrationItem, type IntegrationStatus } from '@/lib/api/integrations'

type Provider = 'jira' | 'linear'
const PROVIDERS: { id: Provider; label: string }[] = [
  { id: 'jira', label: 'Jira' },
  { id: 'linear', label: 'Linear' },
]

export function ImportIssuesModal({ onImported }: { onImported: () => void }) {
  const { close } = useModal()
  const { push } = useToast()
  const { activeWorkspace } = useWorkspace()
  const wsId = activeWorkspace?.id

  const [conns, setConns] = React.useState<IntegrationStatus[] | null>(null)
  const [provider, setProvider] = React.useState<Provider | null>(null)
  const [items, setItems] = React.useState<IntegrationItem[] | null>(null)
  const [picked, setPicked] = React.useState<Set<string>>(new Set())
  const [busy, setBusy] = React.useState(false)
  const [q, setQ] = React.useState('')

  React.useEffect(() => {
    if (!wsId) return
    listIntegrations(wsId).then(list => {
      setConns(list)
      const first = PROVIDERS.find(p => list.some(c => c.provider === p.id && c.connected))
      setProvider(first?.id ?? null)
    }).catch(() => setConns([]))
  }, [wsId])

  React.useEffect(() => {
    if (!wsId || !provider) return
    setItems(null); setPicked(new Set())
    integrationItems(wsId, provider).then(setItems).catch(() => setItems([]))
  }, [wsId, provider])

  const connected = (p: Provider) => (conns ?? []).some(c => c.provider === p && c.connected)
  const title = (it: IntegrationItem) => it.raw_title || it.title || it.id

  const toggle = (id: string) => setPicked(prev => {
    const next = new Set(prev)
    next.has(id) ? next.delete(id) : next.add(id)
    return next
  })

  const run = async () => {
    if (!wsId || !provider || picked.size === 0) return
    setBusy(true)
    let ok = 0
    try {
      for (const it of (items ?? []).filter(i => picked.has(i.id))) {
        try {
          await importIssueAsTask(wsId, provider, it)
          ok++
        } catch { /* keep importing the rest */ }
      }
      if (ok > 0) {
        push({ kind: 'success', title: `Imported ${ok} issue${ok === 1 ? '' : 's'}`, msg: `From ${provider === 'jira' ? 'Jira' : 'Linear'}.` })
        onImported(); close()
      } else {
        push({ kind: 'danger', title: 'Nothing imported' })
      }
    } finally { setBusy(false) }
  }

  const filtered = (items ?? []).filter(i => !q.trim() || title(i).toLowerCase().includes(q.toLowerCase()) || i.id.toLowerCase().includes(q.toLowerCase()))
  const anyConnected = PROVIDERS.some(p => connected(p.id))

  return (
    <div className="modal" style={{ width: 620 }}>
      <div className="modal-header">
        <div style={{ width: 36, height: 36, borderRadius: 999, background: 'var(--surface-2)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="download" size={16} /></div>
        <div>
          <h3 className="modal-title">Import issues</h3>
          <div className="modal-sub">Pull work in from Jira or Linear as real tasks.</div>
        </div>
      </div>

      <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12, minHeight: 260 }}>
        {conns === null && <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>{[0, 1, 2].map(i => <div key={i} className="skeleton" style={{ height: 34, borderRadius: 8 }} />)}</div>}

        {conns !== null && !anyConnected && (
          <div style={{ textAlign: 'center', padding: '32px 16px' }}>
            <Icon name="link" size={26} style={{ color: 'var(--muted-2)', marginBottom: 10 }} />
            <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 6 }}>No issue tracker connected</div>
            <div style={{ fontSize: 13, color: 'var(--muted)' }}>Connect Jira or Linear on the Integrations page, then come back here.</div>
          </div>
        )}

        {conns !== null && anyConnected && (
          <>
            <div style={{ display: 'flex', gap: 8 }}>
              {PROVIDERS.filter(p => connected(p.id)).map(p => {
                const on = provider === p.id
                return (
                  <button key={p.id} onClick={() => setProvider(p.id)} aria-pressed={on}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 7, height: 34, padding: '0 12px', borderRadius: 9, cursor: 'pointer', fontSize: 13, fontWeight: on ? 600 : 500, border: `1px solid ${on ? 'var(--primary)' : 'var(--border)'}`, background: on ? 'var(--primary-soft)' : 'var(--surface)', color: on ? 'var(--primary)' : 'var(--fg-2)' }}>
                    <Brand name={p.id} size={15} /> {p.label}
                  </button>
                )
              })}
              <div className="input" style={{ flex: 1, height: 34, padding: '0 10px' }}>
                <Icon name="search" size={13} style={{ color: 'var(--muted-2)', marginRight: 7 }} />
                <input value={q} onChange={e => setQ(e.target.value)} placeholder="Filter issues…" style={{ fontSize: 13 }} />
              </div>
            </div>

            <div style={{ border: '1px solid var(--border)', borderRadius: 10, maxHeight: 300, overflowY: 'auto' }}>
              {items === null && <div style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>{[0, 1, 2].map(i => <div key={i} className="skeleton" style={{ height: 30, borderRadius: 8 }} />)}</div>}
              {items?.length === 0 && <div style={{ padding: '28px 16px', textAlign: 'center', color: 'var(--muted)', fontSize: 13 }}>No issues returned by {provider}.</div>}
              {filtered.map((it, i) => {
                const on = picked.has(it.id)
                return (
                  <button key={it.id} onClick={() => toggle(it.id)}
                    style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', textAlign: 'left', padding: '10px 12px', background: on ? 'var(--primary-soft)' : 'transparent', border: 0, borderTop: i ? '1px solid var(--border)' : undefined, cursor: 'pointer' }}>
                    <span style={{ width: 17, height: 17, borderRadius: 5, border: `1.5px solid ${on ? 'var(--primary)' : 'var(--border-strong)'}`, background: on ? 'var(--primary)' : 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                      {on && <Icon name="check" size={10} style={{ color: 'white' }} stroke={3} />}
                    </span>
                    <span className="mono" style={{ fontSize: 11.5, color: 'var(--muted-2)', flexShrink: 0 }}>{it.id}</span>
                    <span style={{ flex: 1, minWidth: 0, fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{title(it)}</span>
                  </button>
                )
              })}
            </div>
          </>
        )}
      </div>

      <div className="modal-footer">
        <button className="btn btn-sm" onClick={close} disabled={busy}>Cancel</button>
        <button className="btn btn-primary btn-sm" onClick={run} disabled={busy || picked.size === 0}>
          {busy && <span className="spinner" style={{ borderTopColor: 'white' }} />}
          {busy ? 'Importing…' : `Import ${picked.size || ''}`.trim()}
        </button>
      </div>
    </div>
  )
}
