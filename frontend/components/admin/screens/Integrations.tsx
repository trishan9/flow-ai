'use client'

// Admin → Integrations. Workspace-level connections to external platforms
// (Linear, Jira, Figma, Slack, …) with per-provider totals and force-disconnect.

import React from 'react'
import { Icon } from '@/components/flowai/primitives'
import { Dropdown, MenuItem, useModal, useToast } from '@/components/flowai/overlays'
import { ConfirmDialog } from '@/components/flowai/modals'
import {
  disconnectAdminIntegration, listAdminIntegrations, type AdminIntegrationsResponse,
} from '@/lib/api/admin'
import {
  EmptyState, PageHeader, TableError, TableHead, TableSkeleton, fmtDate, fmtNum,
} from '@/components/admin/ui'

const TEMPLATE = '130px minmax(160px,1.3fr) minmax(160px,1.2fr) minmax(150px,1.1fr) 110px 44px'

export function AdminIntegrationsScreen() {
  const { push } = useToast()
  const { open } = useModal()

  const [data, setData] = React.useState<AdminIntegrationsResponse | null>(null)
  const [error, setError] = React.useState<string | null>(null)

  const load = React.useCallback(async () => {
    setError(null)
    try { setData(await listAdminIntegrations()) }
    catch (e) { setError(e instanceof Error ? e.message : 'Failed to load integrations') }
  }, [])

  React.useEffect(() => { load() }, [load])

  const loading = !data && !error
  const items = data?.items ?? []

  const confirmDisconnect = (id: string, provider: string, workspace: string) => {
    open(<ConfirmDialog
      title="Disconnect integration"
      message={`Disconnect ${provider} from “${workspace}”? Their stored token is removed and any workflows using it will stop working.`}
      confirmText="Disconnect" danger icon="x"
      onConfirm={async () => {
        try {
          await disconnectAdminIntegration(id)
          push({ kind: 'danger', title: `${provider} disconnected` })
          load()
        } catch (e) {
          push({ kind: 'danger', title: e instanceof Error ? e.message : 'Disconnect failed' })
        }
      }}
    />)
  }

  return (
    <div className="content content-pad">
      <PageHeader
        title="Integrations"
        sub={loading ? 'Loading…' : `${fmtNum(items.length)} workspace connection${items.length === 1 ? '' : 's'}`}
      />

      {/* Per-provider totals */}
      {data && Object.keys(data.providers).length > 0 && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}>
          {Object.entries(data.providers).map(([provider, n]) => (
            <span key={provider} className="card" style={{ padding: '8px 14px', display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 12.5 }}>
              <span style={{ fontWeight: 600, textTransform: 'capitalize' }}>{provider}</span>
              <span style={{ color: 'var(--muted)' }}>{n} connection{n === 1 ? '' : 's'}</span>
            </span>
          ))}
        </div>
      )}

      <div className="card tbl-card">
        <TableHead template={TEMPLATE} columns={['Provider', 'Workspace', 'Account', 'Connected by', 'Since', '']} />
        {loading && <TableSkeleton template={TEMPLATE} />}
        {error && <TableError message={error} onRetry={load} />}
        {data && items.map((c, i) => (
          <div key={c.id} style={{ display: 'grid', gridTemplateColumns: TEMPLATE, gap: 8, alignItems: 'center', padding: '12px 20px', borderTop: i ? '1px solid var(--border)' : 0, fontSize: 13 }}>
            <span style={{ fontWeight: 600, textTransform: 'capitalize' }}>{c.provider}</span>
            <span style={{ color: 'var(--muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.workspace_name}</span>
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.account_label ?? '-'}</span>
            <span style={{ color: 'var(--muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.connected_by_email ?? '-'}</span>
            <span style={{ color: 'var(--muted)' }}>{fmtDate(c.created_at)}</span>
            <span>
              <Dropdown trigger={({ toggle }) => (
                <button className="btn btn-ghost btn-icon btn-sm" aria-label={`Actions for ${c.provider}`} onClick={toggle}>
                  <Icon name="more_v" size={13} />
                </button>
              )}>
                <MenuItem icon="x" label="Disconnect" danger onClick={() => confirmDisconnect(c.id, c.provider, c.workspace_name)} />
              </Dropdown>
            </span>
          </div>
        ))}
        {data && items.length === 0 && (
          <EmptyState icon="link" message="No workspace integrations connected yet" />
        )}
      </div>
    </div>
  )
}
