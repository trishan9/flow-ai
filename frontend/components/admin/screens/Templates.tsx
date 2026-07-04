'use client'

// Admin → Templates. The platform's automation template catalogue: what every
// workspace sees in the builder's "Start from template" picker. Metadata is
// edited in a form; the node/edge graphs are edited as validated JSON.

import React from 'react'
import { Badge, Icon } from '@/components/flowai/primitives'
import { Dropdown, MenuItem, useModal, useToast } from '@/components/flowai/overlays'
import { ConfirmDialog } from '@/components/flowai/modals'
import {
  createAdminTemplate, deleteAdminTemplate, listAdminTemplates, updateAdminTemplate,
  type AutomationTemplate,
} from '@/lib/api/admin'
import {
  EmptyState, PageHeader, TableError, TableHead, TableSkeleton, fmtDate, fmtNum,
} from '@/components/admin/ui'

const TEMPLATE = 'minmax(220px,1.8fr) 110px 90px 90px 110px 44px'

function TemplateEditorModal({ template, onSaved }: {
  template: AutomationTemplate | null
  onSaved: () => void
}) {
  const { close } = useModal()
  const { push } = useToast()
  const [name, setName] = React.useState(template?.name ?? '')
  const [description, setDescription] = React.useState(template?.description ?? '')
  const [category, setCategory] = React.useState(template?.category ?? 'General')
  const [graph, setGraph] = React.useState(() => JSON.stringify(
    { nodes: template?.nodes ?? [], edges: template?.edges ?? [] }, null, 2,
  ))
  const [graphError, setGraphError] = React.useState<string | null>(null)
  const [busy, setBusy] = React.useState(false)

  const save = async () => {
    let parsed: { nodes: unknown[]; edges: unknown[] }
    try {
      parsed = JSON.parse(graph)
      if (!Array.isArray(parsed.nodes) || !Array.isArray(parsed.edges)) {
        throw new Error('JSON must be an object with "nodes" and "edges" arrays')
      }
    } catch (e) {
      setGraphError(e instanceof Error ? e.message : 'Invalid JSON')
      return
    }
    if (!name.trim()) { setGraphError('Name is required'); return }
    setBusy(true)
    try {
      const body = {
        name: name.trim(), description: description.trim() || null, category,
        nodes: parsed.nodes, edges: parsed.edges,
      }
      if (template) await updateAdminTemplate(template.id, body)
      else await createAdminTemplate({ ...body, is_active: true, position: 99 })
      push({ kind: 'success', title: template ? 'Template updated' : 'Template created' })
      close()
      onSaved()
    } catch (e) {
      push({ kind: 'danger', title: e instanceof Error ? e.message : 'Save failed' })
    } finally {
      setBusy(false)
    }
  }

  const field: React.CSSProperties = { width: '100%', border: '1px solid var(--border)', borderRadius: 8, padding: '8px 10px', fontSize: 12.5, outline: 'none', background: 'var(--surface)', font: 'inherit' }

  return (
    <div className="modal" style={{ width: 640, maxWidth: '92vw' }}>
      <div className="modal-header">
        <div style={{ width: 36, height: 36, borderRadius: 999, background: 'var(--violet-soft)', color: '#7C3AED', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          <Icon name="flow" size={16} />
        </div>
        <div>
          <h3 className="modal-title">{template ? 'Edit template' : 'New template'}</h3>
          <div className="modal-sub">Offered to every workspace in the Automation builder.</div>
        </div>
      </div>
      <div style={{ padding: '4px 20px 12px', display: 'grid', gap: 10, maxHeight: '60vh', overflowY: 'auto' }}>
        <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 10 }}>
          <div>
            <div style={{ fontSize: 12, fontWeight: 500, marginBottom: 5 }}>Name</div>
            <input style={field} value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Incident triage" />
          </div>
          <div>
            <div style={{ fontSize: 12, fontWeight: 500, marginBottom: 5 }}>Category</div>
            <input style={field} value={category} onChange={e => setCategory(e.target.value)} placeholder="e.g. Support" maxLength={40} />
          </div>
        </div>
        <div>
          <div style={{ fontSize: 12, fontWeight: 500, marginBottom: 5 }}>Description</div>
          <input style={field} value={description} onChange={e => setDescription(e.target.value)} placeholder="One sentence shown in the picker" maxLength={500} />
        </div>
        <div>
          <div style={{ fontSize: 12, fontWeight: 500, marginBottom: 5 }}>Workflow graph (JSON)</div>
          <textarea
            style={{ ...field, fontFamily: 'var(--font-mono)', fontSize: 11.5, minHeight: 200, resize: 'vertical', whiteSpace: 'pre' }}
            value={graph}
            onChange={e => { setGraph(e.target.value); setGraphError(null) }}
            spellCheck={false}
          />
          {graphError && <div style={{ color: 'var(--danger)', fontSize: 12, marginTop: 4 }}>{graphError}</div>}
          <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 4 }}>
            Tip: build the flow visually in any workspace's Automation builder, save it, and paste its nodes/edges here.
          </div>
        </div>
      </div>
      <div className="modal-footer">
        <button className="btn btn-sm" onClick={close} disabled={busy}>Cancel</button>
        <button className="btn btn-sm btn-primary" onClick={save} disabled={busy}>
          {busy ? 'Saving…' : template ? 'Save changes' : 'Create template'}
        </button>
      </div>
    </div>
  )
}

export function AdminTemplatesScreen() {
  const { push } = useToast()
  const { open } = useModal()

  const [items, setItems] = React.useState<AutomationTemplate[]>([])
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)

  const load = React.useCallback(async () => {
    setLoading(true); setError(null)
    try { setItems(await listAdminTemplates()) }
    catch (e) { setError(e instanceof Error ? e.message : 'Failed to load templates') }
    finally { setLoading(false) }
  }, [])

  React.useEffect(() => { load() }, [load])

  const toggle = async (t: AutomationTemplate) => {
    const next = !t.is_active
    const prev = items
    setItems(list => list.map(x => (x.id === t.id ? { ...x, is_active: next } : x)))
    try {
      await updateAdminTemplate(t.id, { is_active: next })
      push({ kind: next ? 'success' : 'warning', title: `“${t.name}” ${next ? 'published' : 'unpublished'}` })
    } catch (e) {
      setItems(prev)
      push({ kind: 'danger', title: e instanceof Error ? e.message : 'Update failed' })
    }
  }

  const confirmDelete = (t: AutomationTemplate) => {
    open(<ConfirmDialog
      title="Delete template"
      message={`Delete “${t.name}” from the catalogue? Workspaces that already used it keep their automations.`}
      confirmText="Delete template" danger icon="trash"
      onConfirm={async () => {
        try {
          await deleteAdminTemplate(t.id)
          push({ kind: 'danger', title: `“${t.name}” deleted` })
          load()
        } catch (e) {
          push({ kind: 'danger', title: e instanceof Error ? e.message : 'Delete failed' })
        }
      }}
    />)
  }

  const active = items.filter(t => t.is_active).length

  return (
    <div className="content content-pad">
      <PageHeader
        title="Automation templates"
        sub={loading ? 'Loading…' : `${fmtNum(items.length)} template${items.length === 1 ? '' : 's'} · ${active} published`}
        actions={
          <button className="btn btn-primary btn-sm" onClick={() => open(<TemplateEditorModal template={null} onSaved={load} />)}>
            <Icon name="plus" size={12} /> New template
          </button>
        }
      />

      <div className="card tbl-card">
        <TableHead template={TEMPLATE} columns={['Template', 'Category', 'Status', 'Nodes', 'Updated', '']} />
        {loading && <TableSkeleton template={TEMPLATE} />}
        {!loading && error && <TableError message={error} onRetry={load} />}
        {!loading && !error && items.map((t, i) => (
          <div key={t.id} style={{ display: 'grid', gridTemplateColumns: TEMPLATE, gap: 8, alignItems: 'center', padding: '12px 20px', borderTop: i ? '1px solid var(--border)' : 0, fontSize: 13 }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.name}</div>
              <div style={{ fontSize: 11.5, color: 'var(--muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.description ?? '-'}</div>
            </div>
            <span><Badge kind="soft">{t.category}</Badge></span>
            <span>{t.is_active ? <Badge kind="success">Published</Badge> : <Badge kind="soft">Hidden</Badge>}</span>
            <span style={{ color: 'var(--muted)' }}>{t.nodes.length}</span>
            <span style={{ color: 'var(--muted)' }}>{fmtDate(t.updated_at)}</span>
            <span>
              <Dropdown trigger={({ toggle: tg }) => (
                <button className="btn btn-ghost btn-icon btn-sm" aria-label={`Actions for ${t.name}`} onClick={tg}>
                  <Icon name="more_v" size={13} />
                </button>
              )}>
                <MenuItem icon="pencil" label="Edit template" onClick={() => open(<TemplateEditorModal template={t} onSaved={load} />)} />
                {t.is_active
                  ? <MenuItem icon="slash" label="Unpublish" onClick={() => toggle(t)} />
                  : <MenuItem icon="check" label="Publish" onClick={() => toggle(t)} />}
                <MenuItem icon="trash" label="Delete" danger onClick={() => confirmDelete(t)} />
              </Dropdown>
            </span>
          </div>
        ))}
        {!loading && !error && items.length === 0 && (
          <EmptyState icon="flow" message="No templates in the catalogue yet" />
        )}
      </div>
    </div>
  )
}
