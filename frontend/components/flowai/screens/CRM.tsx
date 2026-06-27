'use client'

// CRM - a real pipeline board. Deals drag between stages using the same HTML5
// drag model as the Tasks kanban (no library), and every move persists via
// /crm/deals/{id}/move which re-indexes the target column server-side.

import React from 'react'
import { Icon, Avatar, Badge } from '@/components/flowai/primitives'
import { useToast, useModal, Dropdown, MenuItem } from '@/components/flowai/overlays'
import { ConfirmDialog } from '@/components/flowai/modals'
import { Select } from '@/components/ui/Select'
import { BarList } from '@/components/flowai/charts'
import { useWorkspace } from '@/contexts/workspace-context'
import { listMembers, memberLabel, type Member } from '@/lib/api/members'
import {
  STAGES, STAGE_LABEL, money,
  listContacts, createContact, updateContact, deleteContact,
  listDeals, createDeal, updateDeal, moveDeal, deleteDeal,
  listDealActivities, addDealActivity, getPipelineStats,
  type Contact, type Deal, type DealActivity, type PipelineStats,
} from '@/lib/api/crm'

const OPEN_STAGES = ['lead', 'qualified', 'proposal', 'negotiation']
const fmtDate = (iso: string | null) => {
  if (!iso) return null
  const d = new Date(iso)
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' })
}

export function CRMScreen() {
  const { push } = useToast()
  const { open } = useModal()
  const { activeWorkspace } = useWorkspace()
  const wsId = activeWorkspace?.id

  const [tab, setTab] = React.useState<'pipeline' | 'contacts'>('pipeline')
  const [deals, setDeals] = React.useState<Deal[]>([])
  const [contacts, setContacts] = React.useState<Contact[]>([])
  const [members, setMembers] = React.useState<Member[]>([])
  const [stats, setStats] = React.useState<PipelineStats | null>(null)
  const [loading, setLoading] = React.useState(true)
  const [search, setSearch] = React.useState('')
  const [dragId, setDragId] = React.useState<string | null>(null)
  const [hoverStage, setHoverStage] = React.useState<string | null>(null)
  const [openDeal, setOpenDeal] = React.useState<Deal | null>(null)

  const load = React.useCallback(() => {
    if (!wsId) return
    Promise.all([listDeals(wsId), listContacts(wsId), listMembers(wsId)])
      .then(([d, c, m]) => { setDeals(d); setContacts(c); setMembers(m) })
      .catch(() => {})
      .finally(() => setLoading(false))
    getPipelineStats(wsId).then(setStats).catch(() => {})
  }, [wsId])
  React.useEffect(() => { load() }, [load])

  const memberMap = React.useMemo(() => Object.fromEntries(members.map(m => [m.user_id, m])), [members])
  const visible = deals.filter(d => !search ||
    `${d.title} ${d.contact_name ?? ''} ${d.contact_company ?? ''}`.toLowerCase().includes(search.toLowerCase()))

  // ── drag & drop ──
  const onDrop = async (stage: string) => {
    const id = dragId
    setDragId(null); setHoverStage(null)
    if (!id || !wsId) return
    const deal = deals.find(d => d.id === id)
    if (!deal || deal.stage === stage) return

    // Optimistic: move the card, then persist the new column order.
    const prev = deals
    const moved = { ...deal, stage }
    const next = deals.map(d => d.id === id ? moved : d)
    setDeals(next)
    const orderedIds = next.filter(d => d.stage === stage).sort((a, b) => a.position - b.position).map(d => d.id)
    try {
      await moveDeal(wsId, id, stage, orderedIds)
      getPipelineStats(wsId).then(setStats).catch(() => {})
      if (stage === 'won') push({ kind: 'success', title: `Won - ${money(deal.value, deal.currency)}`, msg: deal.title })
    } catch (e) {
      setDeals(prev)
      push({ kind: 'danger', title: 'Could not move deal', msg: e instanceof Error ? e.message : undefined })
    }
  }

  const addDeal = (stage: string) => {
    if (!wsId) return
    open(<DealFormModal contacts={contacts} members={members} stage={stage} onSave={async (data) => {
      try {
        const d = await createDeal(wsId, data as never)
        setDeals(ds => [...ds, d])
        getPipelineStats(wsId).then(setStats).catch(() => {})
        push({ kind: 'success', title: 'Deal created' })
      } catch (e) { push({ kind: 'danger', title: 'Could not create deal', msg: e instanceof Error ? e.message : undefined }) }
    }} />)
  }

  const removeDeal = (d: Deal) => {
    if (!wsId) return
    open(<ConfirmDialog title="Delete deal" message={`Delete "${d.title}"? This can't be undone.`} confirmText="Delete" danger icon="trash"
      onConfirm={async () => {
        try { await deleteDeal(wsId, d.id); setDeals(ds => ds.filter(x => x.id !== d.id)); setOpenDeal(null); getPipelineStats(wsId).then(setStats).catch(() => {}); push({ kind: 'success', title: 'Deal deleted' }) }
        catch (e) { push({ kind: 'danger', title: 'Could not delete', msg: e instanceof Error ? e.message : undefined }) }
      }} />)
  }

  const patchDeal = async (id: string, data: Partial<Deal>) => {
    if (!wsId) return
    const prev = deals
    setDeals(ds => ds.map(d => d.id === id ? { ...d, ...data } : d))
    try {
      const saved = await updateDeal(wsId, id, data)
      setDeals(ds => ds.map(d => d.id === id ? saved : d))
      setOpenDeal(o => o && o.id === id ? saved : o)
      getPipelineStats(wsId).then(setStats).catch(() => {})
    } catch (e) {
      setDeals(prev)
      push({ kind: 'danger', title: 'Could not save', msg: e instanceof Error ? e.message : undefined })
    }
  }

  const weighted = visible.filter(d => OPEN_STAGES.includes(d.stage))
    .reduce((sum, d) => sum + (d.value * (d.probability || 0)) / 100, 0)

  return (
    <div className="content" style={{ overflow: 'auto', padding: 0 }}>
      {/* Header */}
      <div style={{ padding: '16px 32px', background: 'var(--surface)', borderBottom: '1px solid var(--border)' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 14, gap: 12, flexWrap: 'wrap' }}>
          <div>
            <h1 style={{ fontSize: 22, fontWeight: 600, margin: 0, letterSpacing: '-0.015em' }}>CRM</h1>
            <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 2 }}>
              {stats ? `${stats.open_count} open · ${money(stats.total_open_value)} pipeline · ${stats.win_rate}% win rate` : 'Pipeline & contacts'}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <div className="input" style={{ height: 32, width: 220 }}>
              <Icon name="search" size={13} style={{ color: 'var(--muted)', marginRight: 6 }} />
              <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search deals…" style={{ fontSize: 12.5 }} />
            </div>
            <button className="btn btn-primary btn-sm" onClick={() => addDeal('lead')}><Icon name="plus" size={12} /> New deal</button>
          </div>
        </div>
        <div className="tabs">
          <button className={`tab ${tab === 'pipeline' ? 'active' : ''}`} onClick={() => setTab('pipeline')}>Pipeline <span className="count">{deals.length}</span></button>
          <button className={`tab ${tab === 'contacts' ? 'active' : ''}`} onClick={() => setTab('contacts')}>Contacts <span className="count">{contacts.length}</span></button>
        </div>
      </div>

      <div style={{ padding: '20px 32px 40px' }}>
        {/* Stat tiles */}
        {stats && tab === 'pipeline' && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 14, marginBottom: 18 }}>
            {[
              { label: 'Open pipeline', value: money(stats.total_open_value), sub: `${stats.open_count} deals` },
              { label: 'Weighted forecast', value: money(Math.round(weighted)), sub: 'by probability' },
              { label: 'Won', value: money(stats.won_value), sub: `${stats.won_count} deals` },
              { label: 'Win rate', value: `${stats.win_rate}%`, sub: `${stats.lost_count} lost` },
            ].map(s => (
              <div key={s.label} className="card" style={{ padding: 16 }}>
                <div style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 500 }}>{s.label}</div>
                <div className="mono" style={{ fontSize: 22, fontWeight: 600, letterSpacing: '-0.02em', marginTop: 4 }}>{s.value}</div>
                <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>{s.sub}</div>
              </div>
            ))}
          </div>
        )}

        {loading ? (
          <div style={{ display: 'grid', gridTemplateColumns: `repeat(${STAGES.length},1fr)`, gap: 12 }}>
            {STAGES.map(s => <div key={s.id} className="skeleton" style={{ height: 320, borderRadius: 12 }} />)}
          </div>
        ) : tab === 'pipeline' ? (
          <div style={{ display: 'grid', gridTemplateColumns: `repeat(${STAGES.length},minmax(210px,1fr))`, gap: 12, minHeight: 460, overflowX: 'auto' }}>
            {STAGES.map(col => {
              const cards = visible.filter(d => d.stage === col.id).sort((a, b) => a.position - b.position)
              const colValue = cards.reduce((s, d) => s + d.value, 0)
              return (
                <div key={col.id}
                  onDragOver={e => { e.preventDefault(); setHoverStage(col.id) }}
                  onDragLeave={() => setHoverStage(h => h === col.id ? null : h)}
                  onDrop={e => { e.preventDefault(); onDrop(col.id) }}
                  style={{
                    background: hoverStage === col.id ? `color-mix(in oklch,${col.color} 8%,var(--surface))` : 'var(--surface)',
                    border: hoverStage === col.id ? `1px dashed ${col.color}` : '1px solid var(--border)',
                    borderRadius: 12, padding: 10, display: 'flex', flexDirection: 'column', gap: 8,
                    transition: 'background 120ms, border-color 120ms',
                  }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '4px 6px' }}>
                    <span style={{ width: 9, height: 9, borderRadius: 999, background: col.color, flexShrink: 0 }} />
                    <span style={{ fontWeight: 600, fontSize: 13 }}>{col.label}</span>
                    <span style={{ fontSize: 12, color: 'var(--muted)' }}>{cards.length}</span>
                    <span style={{ flex: 1 }} />
                    <button className="btn btn-ghost btn-icon btn-sm" onClick={() => addDeal(col.id)} title={`Add to ${col.label}`}><Icon name="plus" size={13} /></button>
                  </div>
                  <div className="mono" style={{ fontSize: 11.5, color: 'var(--muted)', padding: '0 6px 4px' }}>{money(colValue)}</div>

                  {cards.length === 0 && (
                    <div style={{ padding: '18px 8px', textAlign: 'center', color: 'var(--muted-2)', fontSize: 12 }}>Drag a deal here</div>
                  )}
                  {cards.map(d => {
                    const owner = d.owner_id ? memberMap[d.owner_id] : undefined
                    return (
                      <div key={d.id} draggable
                        onDragStart={() => setDragId(d.id)}
                        onDragEnd={() => { setDragId(null); setHoverStage(null) }}
                        onClick={() => setOpenDeal(d)}
                        style={{
                          background: 'var(--surface)', border: '1px solid var(--border)', borderLeft: `3px solid ${col.color}`,
                          borderRadius: 10, padding: 12, cursor: 'grab', opacity: dragId === d.id ? 0.4 : 1,
                          boxShadow: 'var(--shadow-sm)', transition: 'box-shadow 120ms',
                        }}
                        onMouseEnter={e => { (e.currentTarget as HTMLDivElement).style.boxShadow = 'var(--shadow-md)' }}
                        onMouseLeave={e => { (e.currentTarget as HTMLDivElement).style.boxShadow = 'var(--shadow-sm)' }}>
                        <div style={{ fontSize: 13, fontWeight: 500, lineHeight: 1.35 }}>{d.title}</div>
                        {(d.contact_name || d.contact_company) && (
                          <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 3, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {[d.contact_name, d.contact_company].filter(Boolean).join(' · ')}
                          </div>
                        )}
                        <div className="mono" style={{ fontSize: 14, fontWeight: 600, marginTop: 8 }}>{money(d.value, d.currency)}</div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginTop: 8 }}>
                          {owner && <Avatar name={memberLabel(owner)} url={owner?.avatar_url} size="sm" style={{ width: 18, height: 18, fontSize: 9 }} />}
                          {d.expected_close && <span className="mono" style={{ fontSize: 11, color: 'var(--muted)' }}>{fmtDate(d.expected_close)}</span>}
                          <span style={{ flex: 1 }} />
                          {d.probability > 0 && <Badge kind="soft">{d.probability}%</Badge>}
                        </div>
                      </div>
                    )
                  })}
                </div>
              )
            })}
          </div>
        ) : (
          <ContactsTable
            contacts={contacts} deals={deals}
            onCreate={() => open(<ContactFormModal onSave={async (data) => {
              if (!wsId) return
              try { const c = await createContact(wsId, data as never); setContacts(cs => [c, ...cs]); push({ kind: 'success', title: 'Contact added' }) }
              catch (e) { push({ kind: 'danger', title: 'Could not add contact', msg: e instanceof Error ? e.message : undefined }) }
            }} />)}
            onEdit={(c) => open(<ContactFormModal initial={c} onSave={async (data) => {
              if (!wsId) return
              try { const saved = await updateContact(wsId, c.id, data); setContacts(cs => cs.map(x => x.id === c.id ? saved : x)); push({ kind: 'success', title: 'Contact updated' }) }
              catch (e) { push({ kind: 'danger', title: 'Could not update', msg: e instanceof Error ? e.message : undefined }) }
            }} />)}
            onDelete={(c) => open(<ConfirmDialog title="Delete contact" message={`Delete ${c.name}? Linked deals stay but lose the contact.`} confirmText="Delete" danger icon="trash"
              onConfirm={async () => {
                if (!wsId) return
                try { await deleteContact(wsId, c.id); setContacts(cs => cs.filter(x => x.id !== c.id)); push({ kind: 'success', title: 'Contact deleted' }) }
                catch (e) { push({ kind: 'danger', title: 'Could not delete', msg: e instanceof Error ? e.message : undefined }) }
              }} />)}
          />
        )}

        {/* Stage breakdown */}
        {stats && tab === 'pipeline' && (
          <div className="card" style={{ marginTop: 18 }}>
            <div className="card-header">
              <div><div className="card-title">Value by stage</div><div className="card-sub">Where the pipeline is concentrated</div></div>
            </div>
            <div style={{ padding: 20 }}>
              <BarList
                rows={stats.by_stage.filter(s => s.value > 0).map(s => ({
                  id: s.stage,
                  label: STAGE_LABEL[s.stage] ?? s.stage,
                  sub: `${s.count} deal${s.count === 1 ? '' : 's'}`,
                  value: Math.round(s.value),
                  color: STAGES.find(x => x.id === s.stage)?.color,
                }))}
                unit=""
                emptyText="No deals yet - create one to see the breakdown."
              />
            </div>
          </div>
        )}
      </div>

      {openDeal && (
        <DealDrawer
          deal={openDeal} contacts={contacts} members={members}
          onClose={() => setOpenDeal(null)}
          onPatch={patchDeal}
          onDelete={() => removeDeal(openDeal)}
        />
      )}
    </div>
  )
}

// ── Contacts table ──────────────────────────────────────────────────────────

function ContactsTable({ contacts, deals, onCreate, onEdit, onDelete }: {
  contacts: Contact[]; deals: Deal[]
  onCreate: () => void; onEdit: (c: Contact) => void; onDelete: (c: Contact) => void
}) {
  const valueFor = (id: string) => deals.filter(d => d.contact_id === id).reduce((s, d) => s + d.value, 0)
  return (
    <div className="card tbl-card">
      <div className="card-header">
        <div><div className="card-title">Contacts</div><div className="card-sub">{contacts.length} in this workspace</div></div>
        <button className="btn btn-primary btn-sm" onClick={onCreate}><Icon name="plus" size={11} /> Add contact</button>
      </div>
      {contacts.length === 0 && (
        <div style={{ padding: '40px 20px', textAlign: 'center', color: 'var(--muted)', fontSize: 13 }}>
          No contacts yet. Add one to link deals to a person or company.
        </div>
      )}
      {contacts.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: '1.6fr 1.4fr 1fr 90px 90px 44px', padding: '10px 20px', fontSize: 11, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.04em', background: 'var(--surface-2)', borderBottom: '1px solid var(--border)' }}>
          <span>Name</span><span>Email</span><span>Company</span><span>Deals</span><span style={{ textAlign: 'right' }}>Value</span><span />
        </div>
      )}
      {contacts.map((c, i) => (
        <div key={c.id} style={{ display: 'grid', gridTemplateColumns: '1.6fr 1.4fr 1fr 90px 90px 44px', alignItems: 'center', padding: '12px 20px', borderBottom: i < contacts.length - 1 ? '1px solid var(--border)' : 0, fontSize: 13, gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
            <Avatar name={c.name} size="sm" />
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.name}</div>
              {c.title && <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>{c.title}</div>}
            </div>
          </div>
          <span style={{ color: 'var(--fg-2)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.email ?? '-'}</span>
          <span style={{ color: 'var(--muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.company ?? '-'}</span>
          <span className="mono">{c.deal_count}</span>
          <span className="mono" style={{ textAlign: 'right', fontWeight: 500 }}>{money(valueFor(c.id))}</span>
          <Dropdown trigger={({ toggle }: { toggle: () => void }) => (
            <button className="btn btn-ghost btn-icon btn-sm" onClick={toggle} style={{ justifySelf: 'end' }}><Icon name="more_v" size={13} /></button>
          )}>
            <MenuItem icon="pencil" label="Edit contact" onClick={() => onEdit(c)} />
            {c.email && <MenuItem icon="mail" label="Send email" onClick={() => window.open(`mailto:${c.email}`, '_blank')} />}
            <MenuItem icon="trash" label="Delete" danger onClick={() => onDelete(c)} />
          </Dropdown>
        </div>
      ))}
    </div>
  )
}

// ── Deal drawer ─────────────────────────────────────────────────────────────

function DealDrawer({ deal, contacts, members, onClose, onPatch, onDelete }: {
  deal: Deal; contacts: Contact[]; members: Member[]
  onClose: () => void; onPatch: (id: string, data: Partial<Deal>) => void; onDelete: () => void
}) {
  const { activeWorkspace } = useWorkspace()
  const wsId = activeWorkspace?.id
  const { push } = useToast()
  const [activities, setActivities] = React.useState<DealActivity[]>([])
  const [note, setNote] = React.useState('')
  const [kind, setKind] = React.useState('note')
  const [busy, setBusy] = React.useState(false)

  React.useEffect(() => {
    if (!wsId) return
    listDealActivities(wsId, deal.id).then(setActivities).catch(() => setActivities([]))
  }, [wsId, deal.id])

  const addNote = async () => {
    if (!wsId || !note.trim() || busy) return
    setBusy(true)
    try {
      const a = await addDealActivity(wsId, deal.id, kind, note.trim())
      setActivities(as => [a, ...as]); setNote('')
    } catch (e) { push({ kind: 'danger', title: 'Could not add', msg: e instanceof Error ? e.message : undefined }) }
    finally { setBusy(false) }
  }

  const KIND_ICON: Record<string, string> = { note: 'doc', call: 'phone', email: 'mail', meeting: 'video', stage: 'arrow_r' }

  return (
    <>
      <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(11,20,16,0.35)', zIndex: 120 }} />
      <aside style={{ position: 'fixed', top: 0, right: 0, bottom: 0, width: 460, maxWidth: '100vw', background: 'var(--surface)', borderLeft: '1px solid var(--border)', zIndex: 121, display: 'flex', flexDirection: 'column', boxShadow: '-8px 0 32px rgba(11,20,16,0.12)' }}>
        <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'flex-start', gap: 10 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <input defaultValue={deal.title} onBlur={e => { const v = e.target.value.trim(); if (v && v !== deal.title) onPatch(deal.id, { title: v }) }}
              className="input" style={{ fontWeight: 600, fontSize: 15 }} />
            <div className="mono" style={{ fontSize: 20, fontWeight: 600, marginTop: 8 }}>{money(deal.value, deal.currency)}</div>
          </div>
          <button className="btn btn-ghost btn-icon btn-sm" onClick={onClose}><Icon name="x" size={15} /></button>
        </div>

        <div style={{ flex: 1, overflowY: 'auto', padding: 20, display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <Field label="Stage">
              <Select value={deal.stage} onChange={v => onPatch(deal.id, { stage: v })} ariaLabel="Stage"
                options={STAGES.map(s => ({ value: s.id, label: s.label }))} />
            </Field>
            <Field label="Value">
              <div className="input"><input type="number" defaultValue={deal.value} className="mono"
                onBlur={e => { const v = Number(e.target.value); if (!Number.isNaN(v) && v !== deal.value) onPatch(deal.id, { value: v }) }} /></div>
            </Field>
            <Field label="Probability">
              <div className="input"><input type="number" min={0} max={100} defaultValue={deal.probability} className="mono"
                onBlur={e => { const v = Math.max(0, Math.min(100, Number(e.target.value) || 0)); if (v !== deal.probability) onPatch(deal.id, { probability: v }) }} /></div>
            </Field>
            <Field label="Expected close">
              <div className="input"><input type="date" defaultValue={deal.expected_close ?? ''}
                onBlur={e => onPatch(deal.id, { expected_close: e.target.value || null })} /></div>
            </Field>
            <Field label="Contact">
              <Select value={deal.contact_id ?? ''} onChange={v => onPatch(deal.id, { contact_id: v || null })} searchable ariaLabel="Contact"
                options={[{ value: '', label: 'No contact' }, ...contacts.map(c => ({ value: c.id, label: c.company ? `${c.name} · ${c.company}` : c.name }))]} />
            </Field>
            <Field label="Owner">
              <Select value={deal.owner_id ?? ''} onChange={v => onPatch(deal.id, { owner_id: v || null })} searchable ariaLabel="Owner"
                options={[{ value: '', label: 'Unassigned' }, ...members.map(m => ({ value: m.user_id, label: memberLabel(m) }))]} />
            </Field>
          </div>

          <Field label="Notes">
            <textarea className="input" rows={3} defaultValue={deal.notes ?? ''} placeholder="Context, next steps…"
              onBlur={e => { if (e.target.value !== (deal.notes ?? '')) onPatch(deal.id, { notes: e.target.value }) }} />
          </Field>

          {/* Timeline */}
          <div>
            <div style={{ fontSize: 12.5, fontWeight: 600, marginBottom: 8 }}>Activity</div>
            <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
              <div style={{ width: 110 }}>
                <Select value={kind} onChange={setKind} ariaLabel="Activity type"
                  options={[{ value: 'note', label: 'Note' }, { value: 'call', label: 'Call' }, { value: 'email', label: 'Email' }, { value: 'meeting', label: 'Meeting' }]} />
              </div>
              <div className="input" style={{ flex: 1 }}>
                <input value={note} onChange={e => setNote(e.target.value)} placeholder="Log an interaction…"
                  onKeyDown={e => { if (e.key === 'Enter') addNote() }} style={{ fontSize: 13 }} />
              </div>
              <button className="btn btn-primary btn-sm" onClick={addNote} disabled={!note.trim() || busy}>Add</button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 12 }}>
              {activities.length === 0 && <div style={{ fontSize: 12.5, color: 'var(--muted)' }}>No activity logged yet.</div>}
              {activities.map(a => (
                <div key={a.id} style={{ display: 'flex', gap: 10 }}>
                  <div style={{ width: 26, height: 26, borderRadius: 7, background: 'var(--surface-2)', color: 'var(--muted)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <Icon name={KIND_ICON[a.kind] ?? 'doc'} size={12} />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 12.5, lineHeight: 1.45 }}>{a.body}</div>
                    <div style={{ fontSize: 11, color: 'var(--muted)' }}>{new Date(a.created_at).toLocaleString()}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div style={{ padding: 16, borderTop: '1px solid var(--border)', display: 'flex', gap: 8 }}>
          <button className="btn btn-ghost btn-sm" style={{ color: 'var(--danger)' }} onClick={onDelete}><Icon name="trash" size={12} /> Delete deal</button>
          <span style={{ flex: 1 }} />
          <button className="btn btn-sm" onClick={onClose}>Close</button>
        </div>
      </aside>
    </>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--fg-2)', marginBottom: 5 }}>{label}</div>
      {children}
    </div>
  )
}

// ── Modals ──────────────────────────────────────────────────────────────────

function DealFormModal({ contacts, members, stage, onSave }: {
  contacts: Contact[]; members: Member[]; stage: string
  onSave: (data: Record<string, unknown>) => Promise<void>
}) {
  const { close } = useModal()
  const [title, setTitle] = React.useState('')
  const [value, setValue] = React.useState('')
  const [contactId, setContactId] = React.useState('')
  const [ownerId, setOwnerId] = React.useState('')
  const [prob, setProb] = React.useState('')
  const [busy, setBusy] = React.useState(false)

  const submit = async () => {
    if (!title.trim() || busy) return
    setBusy(true)
    await onSave({
      title: title.trim(), value: Number(value) || 0, stage,
      contact_id: contactId || null, owner_id: ownerId || null,
      probability: Math.max(0, Math.min(100, Number(prob) || 0)),
    })
    setBusy(false); close()
  }

  return (
    <div className="modal" style={{ width: 460 }}>
      <div className="modal-header">
        <div>
          <h3 className="modal-title">New deal</h3>
          <div className="modal-sub">Adding to {STAGE_LABEL[stage] ?? stage}</div>
        </div>
      </div>
      <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <Field label="Deal title">
          <div className="input"><input value={title} onChange={e => setTitle(e.target.value)} placeholder="Enterprise license - Acme" autoFocus /></div>
        </Field>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <Field label="Value">
            <div className="input"><input type="number" value={value} onChange={e => setValue(e.target.value)} placeholder="0" className="mono" /></div>
          </Field>
          <Field label="Probability %">
            <div className="input"><input type="number" min={0} max={100} value={prob} onChange={e => setProb(e.target.value)} placeholder="0" className="mono" /></div>
          </Field>
        </div>
        <Field label="Contact">
          <Select value={contactId} onChange={setContactId} searchable ariaLabel="Contact"
            options={[{ value: '', label: 'No contact' }, ...contacts.map(c => ({ value: c.id, label: c.company ? `${c.name} · ${c.company}` : c.name }))]} />
        </Field>
        <Field label="Owner">
          <Select value={ownerId} onChange={setOwnerId} searchable ariaLabel="Owner"
            options={[{ value: '', label: 'Unassigned' }, ...members.map(m => ({ value: m.user_id, label: memberLabel(m) }))]} />
        </Field>
      </div>
      <div className="modal-footer">
        <button className="btn btn-sm" onClick={close} disabled={busy}>Cancel</button>
        <button className="btn btn-primary btn-sm" onClick={submit} disabled={!title.trim() || busy}>
          {busy && <span className="spinner" style={{ borderTopColor: 'white' }} />} Create deal
        </button>
      </div>
    </div>
  )
}

function ContactFormModal({ initial, onSave }: {
  initial?: Contact
  onSave: (data: Record<string, unknown>) => Promise<void>
}) {
  const { close } = useModal()
  const [f, setF] = React.useState({
    name: initial?.name ?? '', email: initial?.email ?? '', phone: initial?.phone ?? '',
    company: initial?.company ?? '', title: initial?.title ?? '', website: initial?.website ?? '',
  })
  const [busy, setBusy] = React.useState(false)
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value })

  const submit = async () => {
    if (!f.name.trim() || busy) return
    setBusy(true)
    await onSave({ ...f, name: f.name.trim() })
    setBusy(false); close()
  }

  return (
    <div className="modal" style={{ width: 460 }}>
      <div className="modal-header">
        <div><h3 className="modal-title">{initial ? 'Edit contact' : 'Add contact'}</h3></div>
      </div>
      <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <Field label="Name"><div className="input"><input value={f.name} onChange={set('name')} placeholder="Jane Cooper" autoFocus /></div></Field>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <Field label="Email"><div className="input"><input value={f.email} onChange={set('email')} placeholder="jane@acme.com" /></div></Field>
          <Field label="Phone"><div className="input"><input value={f.phone} onChange={set('phone')} placeholder="+1 555 0100" /></div></Field>
          <Field label="Company"><div className="input"><input value={f.company} onChange={set('company')} placeholder="Acme Inc" /></div></Field>
          <Field label="Job title"><div className="input"><input value={f.title} onChange={set('title')} placeholder="Head of Ops" /></div></Field>
        </div>
        <Field label="Website"><div className="input"><input value={f.website} onChange={set('website')} placeholder="acme.com" /></div></Field>
      </div>
      <div className="modal-footer">
        <button className="btn btn-sm" onClick={close} disabled={busy}>Cancel</button>
        <button className="btn btn-primary btn-sm" onClick={submit} disabled={!f.name.trim() || busy}>
          {busy && <span className="spinner" style={{ borderTopColor: 'white' }} />} {initial ? 'Save' : 'Add contact'}
        </button>
      </div>
    </div>
  )
}
