'use client'

// Invoicing - create, template, preview, export and email client invoices.
// The on-screen preview and the PDF are driven by the SAME template spec
// (lib/invoice-templates.ts), so what you pick is what the client receives.

import React from 'react'
import { Icon, Badge, Avatar } from '@/components/flowai/primitives'
import { useToast, useModal, Dropdown, MenuItem } from '@/components/flowai/overlays'
import { ConfirmDialog } from '@/components/flowai/modals'
import { Select } from '@/components/ui/Select'
import { useWorkspace } from '@/contexts/workspace-context'
import { INVOICE_TEMPLATES, getTemplate } from '@/lib/invoice-templates'
import { exportTemplatedInvoicePdf } from '@/lib/invoice-pdf'
import { listContacts, type Contact } from '@/lib/api/crm'
import {
  listInvoices, createInvoice, updateInvoice, deleteInvoice, duplicateInvoice,
  sendInvoice, getInvoiceStats, computeTotals, money, STATUS_KIND,
  type Invoice, type InvoiceItem, type InvoiceStats,
} from '@/lib/api/invoices'

const today = () => new Date().toISOString().slice(0, 10)
const plusDays = (n: number) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10)
const fmtDate = (d: string | null) => d ? new Date(d).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' }) : '-'

export function InvoicingScreen() {
  const { push } = useToast()
  const { open } = useModal()
  const { activeWorkspace } = useWorkspace()
  const wsId = activeWorkspace?.id

  const [invoices, setInvoices] = React.useState<Invoice[]>([])
  const [contacts, setContacts] = React.useState<Contact[]>([])
  const [stats, setStats] = React.useState<InvoiceStats | null>(null)
  const [loading, setLoading] = React.useState(true)
  const [editing, setEditing] = React.useState<Invoice | null>(null)
  const [filter, setFilter] = React.useState('all')
  const [search, setSearch] = React.useState('')

  const load = React.useCallback(() => {
    if (!wsId) return
    Promise.all([listInvoices(wsId), listContacts(wsId).catch(() => [])])
      .then(([inv, cs]) => { setInvoices(inv); setContacts(cs) })
      .catch(() => {})
      .finally(() => setLoading(false))
    getInvoiceStats(wsId).then(setStats).catch(() => {})
  }, [wsId])
  React.useEffect(() => { load() }, [load])

  const newInvoice = async () => {
    if (!wsId) return
    try {
      const inv = await createInvoice(wsId, {
        client_name: '', currency: 'USD', template: 'modern', accent: 'var(--primary)',
        issue_date: today(), due_date: plusDays(14), tax_rate: 0, discount: 0,
        from_details: { name: activeWorkspace?.name ?? 'FlowAI' },
        items: [{ description: '', quantity: 1, unit_price: 0 }],
      })
      setInvoices(v => [inv, ...v]); setEditing(inv)
    } catch (e) { push({ kind: 'danger', title: 'Could not create invoice', msg: e instanceof Error ? e.message : undefined }) }
  }

  const remove = (inv: Invoice) => {
    if (!wsId) return
    open(<ConfirmDialog title="Delete invoice" message={`Delete ${inv.number}? This can't be undone.`} confirmText="Delete" danger icon="trash"
      onConfirm={async () => {
        try { await deleteInvoice(wsId, inv.id); setInvoices(v => v.filter(x => x.id !== inv.id)); setEditing(null); getInvoiceStats(wsId).then(setStats).catch(() => {}); push({ kind: 'success', title: 'Invoice deleted' }) }
        catch (e) { push({ kind: 'danger', title: 'Could not delete', msg: e instanceof Error ? e.message : undefined }) }
      }} />)
  }

  const duplicate = async (inv: Invoice) => {
    if (!wsId) return
    try { const c = await duplicateInvoice(wsId, inv.id); setInvoices(v => [c, ...v]); setEditing(c); push({ kind: 'success', title: `Duplicated as ${c.number}` }) }
    catch (e) { push({ kind: 'danger', title: 'Could not duplicate', msg: e instanceof Error ? e.message : undefined }) }
  }

  const setStatus = async (inv: Invoice, status: string) => {
    if (!wsId) return
    try {
      const saved = await updateInvoice(wsId, inv.id, { status })
      setInvoices(v => v.map(x => x.id === inv.id ? saved : x))
      setEditing(e => e && e.id === inv.id ? saved : e)
      getInvoiceStats(wsId).then(setStats).catch(() => {})
    } catch (e) { push({ kind: 'danger', title: 'Could not update', msg: e instanceof Error ? e.message : undefined }) }
  }

  const download = (inv: Invoice) => {
    const t = getTemplate(inv.template)
    exportTemplatedInvoicePdf({
      templateKey: inv.template, accent: inv.accent || t.accent,
      invoiceNumber: inv.number, status: inv.status, currency: inv.currency,
      issueDate: inv.issue_date, dueDate: inv.due_date,
      billedTo: { name: inv.client_name || 'Client', lines: [inv.client_email ?? '', inv.client_address ?? ''].filter(Boolean) },
      from: { name: inv.from_details?.name || activeWorkspace?.name || 'FlowAI', lines: [inv.from_details?.email ?? '', inv.from_details?.address ?? ''].filter(Boolean) },
      lines: inv.items.map(i => ({
        description: i.description, quantity: Number(i.quantity) || 0,
        unitPrice: Number(i.unit_price) || 0,
        amount: Number(i.amount ?? (Number(i.quantity) || 0) * (Number(i.unit_price) || 0)),
      })),
      taxRate: inv.tax_rate, discount: inv.discount, notes: inv.notes, terms: inv.terms,
      fileName: inv.number,
    })
  }

  const send = (inv: Invoice) => {
    if (!wsId) return
    open(<SendModal invoice={inv} onSend={async (to, message) => {
      try {
        const saved = await sendInvoice(wsId, inv.id, { to, message })
        setInvoices(v => v.map(x => x.id === inv.id ? saved : x))
        setEditing(e => e && e.id === inv.id ? saved : e)
        getInvoiceStats(wsId).then(setStats).catch(() => {})
        push({ kind: 'success', title: `Invoice sent to ${to}` })
      } catch (e) { push({ kind: 'danger', title: 'Could not send', msg: e instanceof Error ? e.message : undefined }) }
    }} />)
  }

  if (editing) {
    return (
      <InvoiceEditor
        invoice={editing} contacts={contacts}
        onBack={() => { setEditing(null); load() }}
        onSaved={(saved) => { setInvoices(v => v.map(x => x.id === saved.id ? saved : x)); setEditing(saved) }}
        onDownload={() => download(editing)}
        onSend={() => send(editing)}
      />
    )
  }

  const shown = invoices.filter(i =>
    (filter === 'all' || i.status === filter) &&
    (!search || `${i.number} ${i.client_name}`.toLowerCase().includes(search.toLowerCase())))

  return (
    <div className="content" style={{ overflow: 'auto', padding: 0 }}>
      <div style={{ padding: '16px 32px', background: 'var(--surface)', borderBottom: '1px solid var(--border)' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
          <div>
            <h1 style={{ fontSize: 22, fontWeight: 600, margin: 0, letterSpacing: '-0.015em' }}>Invoicing</h1>
            <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 2 }}>
              {stats ? `${money(stats.outstanding)} outstanding · ${money(stats.paid_total)} paid` : 'Create and send client invoices'}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <div className="input" style={{ height: 32, width: 200 }}>
              <Icon name="search" size={13} style={{ color: 'var(--muted)', marginRight: 6 }} />
              <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search invoices…" style={{ fontSize: 12.5 }} />
            </div>
            <button className="btn btn-primary btn-sm" onClick={newInvoice}><Icon name="plus" size={12} /> New invoice</button>
          </div>
        </div>
      </div>

      <div style={{ padding: '20px 32px 40px' }}>
        {stats && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 14, marginBottom: 18 }}>
            {[
              { label: 'Outstanding', value: money(stats.outstanding), sub: `${stats.sent_count + stats.overdue_count} unpaid` },
              { label: 'Paid', value: money(stats.paid_total), sub: `${stats.paid_count} invoices` },
              { label: 'Drafts', value: money(stats.draft_total), sub: `${stats.draft_count} not sent` },
              { label: 'Overdue', value: String(stats.overdue_count), sub: 'need chasing' },
            ].map(s => (
              <div key={s.label} className="card" style={{ padding: 16 }}>
                <div style={{ fontSize: 12, color: 'var(--muted)', fontWeight: 500 }}>{s.label}</div>
                <div className="mono" style={{ fontSize: 22, fontWeight: 600, letterSpacing: '-0.02em', marginTop: 4 }}>{s.value}</div>
                <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>{s.sub}</div>
              </div>
            ))}
          </div>
        )}

        <div style={{ display: 'flex', gap: 6, marginBottom: 14, flexWrap: 'wrap' }}>
          {['all', 'draft', 'sent', 'paid', 'overdue'].map(f => (
            <button key={f} onClick={() => setFilter(f)}
              style={{ padding: '5px 12px', borderRadius: 999, fontSize: 12, fontWeight: 500, textTransform: 'capitalize', cursor: 'pointer',
                border: `1px solid ${filter === f ? 'var(--primary)' : 'var(--border)'}`,
                background: filter === f ? 'var(--primary-soft)' : 'var(--surface)',
                color: filter === f ? 'var(--primary)' : 'var(--fg-2)' }}>
              {f}
            </button>
          ))}
        </div>

        <div className="card tbl-card">
          {loading && <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 8 }}>{Array.from({ length: 5 }).map((_, i) => <div key={i} className="skeleton" style={{ height: 44, borderRadius: 8 }} />)}</div>}
          {!loading && shown.length === 0 && (
            <div style={{ padding: '48px 20px', textAlign: 'center' }}>
              <div style={{ width: 52, height: 52, borderRadius: 14, background: 'var(--surface-2)', color: 'var(--muted)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', marginBottom: 12 }}>
                <Icon name="card" size={24} />
              </div>
              <div style={{ fontSize: 15, fontWeight: 600 }}>No invoices yet</div>
              <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 4 }}>Create one, pick a template, and send it to your client.</div>
              <button className="btn btn-primary btn-sm" style={{ marginTop: 14 }} onClick={newInvoice}><Icon name="plus" size={12} /> New invoice</button>
            </div>
          )}
          {!loading && shown.length > 0 && (
            <div style={{ display: 'grid', gridTemplateColumns: '110px 1.5fr 1fr 110px 120px 44px', padding: '10px 20px', fontSize: 11, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.04em', background: 'var(--surface-2)', borderBottom: '1px solid var(--border)' }}>
              <span>Number</span><span>Client</span><span>Due</span><span>Status</span><span style={{ textAlign: 'right' }}>Total</span><span />
            </div>
          )}
          {!loading && shown.map((inv, i) => (
            <div key={inv.id} onClick={() => setEditing(inv)}
              style={{ display: 'grid', gridTemplateColumns: '110px 1.5fr 1fr 110px 120px 44px', alignItems: 'center', padding: '12px 20px', borderBottom: i < shown.length - 1 ? '1px solid var(--border)' : 0, fontSize: 13, gap: 10, cursor: 'pointer' }}>
              <span className="mono" style={{ fontWeight: 600 }}>{inv.number}</span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
                <Avatar name={inv.client_name || '?'} size="sm" />
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{inv.client_name || 'Untitled client'}</div>
                  <div style={{ fontSize: 11.5, color: 'var(--muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{inv.client_email ?? getTemplate(inv.template).name}</div>
                </div>
              </div>
              <span className="mono" style={{ fontSize: 12, color: 'var(--muted)' }}>{fmtDate(inv.due_date)}</span>
              <Badge kind={STATUS_KIND[inv.status] ?? 'soft'}>{inv.status}</Badge>
              <span className="mono" style={{ textAlign: 'right', fontWeight: 600 }}>{money(inv.total, inv.currency)}</span>
              <div onClick={e => e.stopPropagation()} style={{ justifySelf: 'end' }}>
                <Dropdown trigger={({ toggle }: { toggle: () => void }) => (
                  <button className="btn btn-ghost btn-icon btn-sm" onClick={toggle}><Icon name="more_v" size={13} /></button>
                )}>
                  <MenuItem icon="pencil" label="Edit" onClick={() => setEditing(inv)} />
                  <MenuItem icon="download" label="Download PDF" onClick={() => download(inv)} />
                  <MenuItem icon="send" label="Send to client" onClick={() => send(inv)} />
                  <MenuItem icon="copy" label="Duplicate" onClick={() => duplicate(inv)} />
                  {inv.status !== 'paid' && <MenuItem icon="check" label="Mark as paid" onClick={() => setStatus(inv, 'paid')} />}
                  {inv.status === 'paid' && <MenuItem icon="refresh" label="Mark as sent" onClick={() => setStatus(inv, 'sent')} />}
                  <MenuItem icon="trash" label="Delete" danger onClick={() => remove(inv)} />
                </Dropdown>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

// ── Editor ──────────────────────────────────────────────────────────────────

function InvoiceEditor({ invoice, contacts, onBack, onSaved, onDownload, onSend }: {
  invoice: Invoice; contacts: Contact[]
  onBack: () => void; onSaved: (i: Invoice) => void; onDownload: () => void; onSend: () => void
}) {
  const { push } = useToast()
  const { activeWorkspace } = useWorkspace()
  const wsId = activeWorkspace?.id
  const [inv, setInv] = React.useState<Invoice>(invoice)
  const [items, setItems] = React.useState<InvoiceItem[]>(
    invoice.items.length ? invoice.items : [{ description: '', quantity: 1, unit_price: 0 }],
  )
  const [saving, setSaving] = React.useState(false)
  const [dirty, setDirty] = React.useState(false)

  const set = (patch: Partial<Invoice>) => { setInv(v => ({ ...v, ...patch })); setDirty(true) }
  const setItem = (idx: number, patch: Partial<InvoiceItem>) => {
    setItems(list => list.map((it, i) => i === idx ? { ...it, ...patch } : it)); setDirty(true)
  }
  const addItem = () => { setItems(l => [...l, { description: '', quantity: 1, unit_price: 0 }]); setDirty(true) }
  const removeItem = (idx: number) => { setItems(l => l.filter((_, i) => i !== idx)); setDirty(true) }

  const totals = computeTotals(items, inv.tax_rate, inv.discount)

  const save = async () => {
    if (!wsId || saving) return
    setSaving(true)
    try {
      const saved = await updateInvoice(wsId, inv.id, {
        ...inv,
        items: items.map(i => ({ description: i.description, quantity: Number(i.quantity) || 0, unit_price: Number(i.unit_price) || 0 })),
      })
      setInv(saved); setItems(saved.items.length ? saved.items : items); setDirty(false)
      onSaved(saved)
      push({ kind: 'success', title: 'Invoice saved' })
    } catch (e) { push({ kind: 'danger', title: 'Could not save', msg: e instanceof Error ? e.message : undefined }) }
    finally { setSaving(false) }
  }

  const pickContact = (id: string) => {
    const c = contacts.find(x => x.id === id)
    set({
      contact_id: id || null,
      client_name: c?.name ?? inv.client_name,
      client_email: c?.email ?? inv.client_email,
      client_address: c?.company ?? inv.client_address,
    })
  }

  const tpl = getTemplate(inv.template)

  return (
    <div className="content" style={{ overflow: 'auto', padding: 0 }}>
      <div style={{ padding: '12px 24px', background: 'var(--surface)', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: 12, position: 'sticky', top: 0, zIndex: 5 }}>
        <button className="btn btn-ghost btn-icon btn-sm" onClick={onBack}><Icon name="chevron_l" size={15} /></button>
        <div>
          <div style={{ fontSize: 15, fontWeight: 600 }}>{inv.number}</div>
          <div style={{ fontSize: 12, color: 'var(--muted)' }}>{tpl.name} template</div>
        </div>
        <Badge kind={STATUS_KIND[inv.status] ?? 'soft'}>{inv.status}</Badge>
        <span className="spacer" />
        <button className="btn btn-sm" onClick={onDownload}><Icon name="download" size={12} /> PDF</button>
        <button className="btn btn-sm" onClick={onSend}><Icon name="send" size={12} /> Send</button>
        <button className="btn btn-primary btn-sm" onClick={save} disabled={saving || !dirty}>
          {saving ? <span className="spinner" style={{ borderTopColor: 'white' }} /> : <Icon name="check" size={12} />}
          {dirty ? 'Save' : 'Saved'}
        </button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 400px', gap: 20, padding: '20px 24px 48px', alignItems: 'start' }}>
        {/* Form */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="card" style={{ padding: 18 }}>
            <SectionTitle>Client</SectionTitle>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <Field label="From contacts">
                <Select value={inv.contact_id ?? ''} onChange={pickContact} searchable ariaLabel="Contact"
                  options={[{ value: '', label: 'Manual entry' }, ...contacts.map(c => ({ value: c.id, label: c.company ? `${c.name} · ${c.company}` : c.name }))]} />
              </Field>
              <Field label="Client name">
                <div className="input"><input value={inv.client_name} onChange={e => set({ client_name: e.target.value })} placeholder="Acme Inc" /></div>
              </Field>
              <Field label="Client email">
                <div className="input"><input value={inv.client_email ?? ''} onChange={e => set({ client_email: e.target.value })} placeholder="ap@acme.com" /></div>
              </Field>
              <Field label="Billing address">
                <div className="input"><input value={inv.client_address ?? ''} onChange={e => set({ client_address: e.target.value })} placeholder="123 Main St" /></div>
              </Field>
            </div>
          </div>

          <div className="card" style={{ padding: 18 }}>
            <SectionTitle>Details</SectionTitle>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12 }}>
              <Field label="Issue date">
                <div className="input"><input type="date" value={inv.issue_date ?? ''} onChange={e => set({ issue_date: e.target.value || null })} /></div>
              </Field>
              <Field label="Due date">
                <div className="input"><input type="date" value={inv.due_date ?? ''} onChange={e => set({ due_date: e.target.value || null })} /></div>
              </Field>
              <Field label="Currency">
                <Select value={inv.currency} onChange={v => set({ currency: v })} ariaLabel="Currency"
                  options={[{ value: 'USD', label: 'USD $' }, { value: 'NPR', label: 'NPR Rs.' }]} />
              </Field>
              <Field label="Status">
                <Select value={inv.status} onChange={v => set({ status: v })} ariaLabel="Status"
                  options={['draft', 'sent', 'paid', 'overdue', 'void'].map(s => ({ value: s, label: s[0].toUpperCase() + s.slice(1) }))} />
              </Field>
            </div>
          </div>

          {/* Line items */}
          <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
            <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center' }}>
              <span style={{ fontSize: 14, fontWeight: 600 }}>Line items</span>
              <span className="spacer" />
              <button className="btn btn-sm" onClick={addItem}><Icon name="plus" size={11} /> Add item</button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 80px 110px 110px 36px', gap: 8, padding: '8px 18px', fontSize: 11, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.04em', background: 'var(--surface-2)' }}>
              <span>Description</span><span>Qty</span><span>Unit price</span><span style={{ textAlign: 'right' }}>Amount</span><span />
            </div>
            {items.map((it, idx) => {
              const amount = (Number(it.quantity) || 0) * (Number(it.unit_price) || 0)
              return (
                <div key={idx} style={{ display: 'grid', gridTemplateColumns: '1fr 80px 110px 110px 36px', gap: 8, padding: '8px 18px', alignItems: 'center', borderTop: '1px solid var(--border)' }}>
                  <div className="input"><input value={it.description} onChange={e => setItem(idx, { description: e.target.value })} placeholder="Design retainer" style={{ fontSize: 13 }} /></div>
                  <div className="input"><input type="number" value={it.quantity} onChange={e => setItem(idx, { quantity: Number(e.target.value) })} className="mono" style={{ fontSize: 13 }} /></div>
                  <div className="input"><input type="number" value={it.unit_price} onChange={e => setItem(idx, { unit_price: Number(e.target.value) })} className="mono" style={{ fontSize: 13 }} /></div>
                  <span className="mono" style={{ textAlign: 'right', fontWeight: 600, fontSize: 13 }}>{money(amount, inv.currency)}</span>
                  <button className="btn btn-ghost btn-icon btn-sm" onClick={() => removeItem(idx)} disabled={items.length === 1} title="Remove"><Icon name="x" size={12} /></button>
                </div>
              )
            })}
            <div style={{ padding: 18, borderTop: '1px solid var(--border)', display: 'grid', gridTemplateColumns: '1fr 260px', gap: 18 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, alignSelf: 'start' }}>
                <Field label="Tax rate %">
                  <div className="input"><input type="number" value={inv.tax_rate} onChange={e => set({ tax_rate: Number(e.target.value) })} className="mono" /></div>
                </Field>
                <Field label="Discount">
                  <div className="input"><input type="number" value={inv.discount} onChange={e => set({ discount: Number(e.target.value) })} className="mono" /></div>
                </Field>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <TotalRow label="Subtotal" value={money(totals.subtotal, inv.currency)} />
                {inv.discount > 0 && <TotalRow label="Discount" value={`- ${money(inv.discount, inv.currency)}`} />}
                {inv.tax_rate > 0 && <TotalRow label={`Tax (${inv.tax_rate}%)`} value={money(totals.taxAmount, inv.currency)} />}
                <div style={{ height: 1, background: 'var(--border)', margin: '4px 0' }} />
                <TotalRow label="Total" value={money(totals.total, inv.currency)} bold />
              </div>
            </div>
          </div>

          <div className="card" style={{ padding: 18 }}>
            <SectionTitle>Notes & terms</SectionTitle>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <Field label="Notes to client">
                <textarea className="input" rows={3} value={inv.notes ?? ''} onChange={e => set({ notes: e.target.value })} placeholder="Thanks for your business!" />
              </Field>
              <Field label="Payment terms">
                <textarea className="input" rows={3} value={inv.terms ?? ''} onChange={e => set({ terms: e.target.value })} placeholder="Net 14. Bank transfer to…" />
              </Field>
            </div>
          </div>
        </div>

        {/* Template picker + live preview */}
        <div style={{ position: 'sticky', top: 76, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="card" style={{ padding: 16 }}>
            <SectionTitle>Template</SectionTitle>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              {INVOICE_TEMPLATES.map(t => {
                const active = inv.template === t.key
                return (
                  <button key={t.key} onClick={() => set({ template: t.key, accent: t.accent })} title={t.description}
                    style={{ textAlign: 'left', padding: 10, borderRadius: 9, cursor: 'pointer',
                      border: `1.5px solid ${active ? t.accent : 'var(--border)'}`,
                      background: active ? `color-mix(in oklch, ${t.accent} 8%, var(--surface))` : 'var(--surface)' }}>
                    <TemplateThumb t={t} />
                    <div style={{ fontSize: 12, fontWeight: 600, marginTop: 7 }}>{t.name}</div>
                  </button>
                )
              })}
            </div>
            <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 10, lineHeight: 1.5 }}>{tpl.description}</div>
          </div>

          <div className="card" style={{ padding: 16 }}>
            <SectionTitle>Preview</SectionTitle>
            <InvoicePreview inv={{ ...inv, items }} totals={totals} />
            <button className="btn btn-sm" style={{ width: '100%', justifyContent: 'center', marginTop: 10 }} onClick={onDownload}>
              <Icon name="download" size={12} /> Download PDF
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

// ── Preview + thumbs ────────────────────────────────────────────────────────

function TemplateThumb({ t }: { t: (typeof INVOICE_TEMPLATES)[number] }) {
  const a = t.accent
  const bar = (w: string, c = 'var(--border)') => <div style={{ height: 3, width: w, borderRadius: 2, background: c }} />
  return (
    <div style={{ height: 54, borderRadius: 5, border: '1px solid var(--border)', background: 'var(--surface)', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
      {t.layout === 'banner' && <div style={{ height: 14, background: a }} />}
      {t.layout === 'dark' && <div style={{ height: 16, background: '#0f172a', borderBottom: `2px solid ${a}` }} />}
      {t.layout === 'split' && <div style={{ height: 14, display: 'flex' }}><div style={{ flex: 1, background: a }} /><div style={{ flex: 1, background: '#f1f5f9' }} /></div>}
      <div style={{ flex: 1, display: 'flex' }}>
        {t.layout === 'sidebar' && <div style={{ width: 5, background: a }} />}
        <div style={{ flex: 1, padding: 5, display: 'flex', flexDirection: 'column', gap: 3, alignItems: t.layout === 'centered' ? 'center' : 'flex-start' }}>
          {t.layout === 'ribbon' && bar('16px', a)}
          {t.layout === 'stamp' && <div style={{ alignSelf: 'flex-end', width: 20, height: 9, border: `1.5px solid ${a}`, borderRadius: 2 }} />}
          {bar('60%', t.layout === 'minimal' ? 'var(--border-strong)' : a)}
          {bar('40%')}
          {t.layout === 'grid' ? (
            <div style={{ width: '100%', marginTop: 2, display: 'grid', gridTemplateRows: 'repeat(3, 1fr)', gap: 1.5 }}>
              {[0, 1, 2].map(i => <div key={i} style={{ height: 3, background: 'var(--border)' }} />)}
            </div>
          ) : (
            <>{bar('85%')}{bar(t.layout === 'compact' ? '92%' : '70%')}</>
          )}
        </div>
      </div>
    </div>
  )
}

function InvoicePreview({ inv, totals }: { inv: Invoice & { items: InvoiceItem[] }; totals: { subtotal: number; taxAmount: number; total: number } }) {
  const t = getTemplate(inv.template)
  const a = inv.accent || t.accent
  const serif = t.font === 'times' ? 'Georgia, serif' : t.font === 'courier' ? 'var(--font-mono, monospace)' : 'inherit'
  const lbl = (s: string) => t.uppercaseLabels ? s.toUpperCase() : s

  return (
    <div style={{ border: '1px solid var(--border)', borderRadius: 8, overflow: 'hidden', background: 'var(--surface)', fontFamily: serif, fontSize: 8 }}>
      {/* header per layout */}
      {t.layout === 'banner' && (
        <div style={{ background: a, color: 'white', padding: '10px 12px' }}>
          <div style={{ fontSize: 13, fontWeight: 700, letterSpacing: '0.04em' }}>INVOICE</div>
          <div style={{ fontSize: 8, opacity: 0.9 }}>{inv.number}</div>
        </div>
      )}
      {t.layout === 'dark' && (
        <div style={{ background: '#0f172a', color: 'white', padding: '10px 12px', borderBottom: `3px solid ${a}` }}>
          <div style={{ fontSize: 12, fontWeight: 700 }}>INVOICE</div>
          <div style={{ fontSize: 8, opacity: 0.75 }}>{inv.number}</div>
        </div>
      )}
      {t.layout === 'split' && (
        <div style={{ display: 'flex' }}>
          <div style={{ flex: 1, background: a, color: 'white', padding: '10px 12px', fontSize: 12, fontWeight: 700 }}>INVOICE</div>
          <div style={{ flex: 1, background: '#f1f5f9', padding: '10px 12px', textAlign: 'right' }}>
            <div style={{ fontSize: 9, fontWeight: 700 }}>{inv.from_details?.name ?? 'FlowAI'}</div>
            <div style={{ fontSize: 7.5, color: 'var(--muted)' }}>{inv.number}</div>
          </div>
        </div>
      )}
      <div style={{ display: 'flex' }}>
        {t.layout === 'sidebar' && <div style={{ width: 8, background: a, alignSelf: 'stretch' }} />}
        <div style={{ flex: 1, padding: 12 }}>
          {['minimal', 'compact', 'sidebar', 'ribbon', 'centered', 'stamp', 'grid'].includes(t.layout) && (
            <div style={{ textAlign: t.layout === 'centered' ? 'center' : 'left', marginBottom: 8 }}>
              {t.layout === 'ribbon' && <div style={{ width: 26, height: 3, background: a, marginBottom: 5 }} />}
              {t.layout === 'stamp' && (
                <div style={{ float: 'right', border: `1.5px solid ${a}`, color: a, borderRadius: 3, padding: '3px 6px', fontSize: 8, fontWeight: 700 }}>INVOICE</div>
              )}
              {t.layout === 'grid' ? (
                <div style={{ border: `1.5px solid ${a}`, padding: '5px 7px', fontSize: 10, fontWeight: 700, letterSpacing: '0.06em' }}>INVOICE</div>
              ) : (
                <div style={{ fontSize: 13, fontWeight: 700, color: t.layout === 'centered' ? 'var(--fg)' : undefined }}>
                  {t.layout === 'centered' ? (inv.from_details?.name ?? 'FlowAI') : 'Invoice'}
                </div>
              )}
              {t.layout === 'centered' && <div style={{ width: 34, height: 2, background: a, margin: '4px auto' }} />}
              <div style={{ fontSize: 7.5, color: 'var(--muted)' }}>{inv.number}</div>
            </div>
          )}

          {/* parties */}
          <div style={{ display: 'flex', gap: 12, marginBottom: 8 }}>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 6.5, color: 'var(--muted-2)', fontWeight: 700, letterSpacing: '0.06em' }}>{lbl('Billed to')}</div>
              <div style={{ fontWeight: 700, fontSize: 8.5 }}>{inv.client_name || '-'}</div>
              <div style={{ color: 'var(--muted)' }}>{inv.client_email}</div>
            </div>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 6.5, color: 'var(--muted-2)', fontWeight: 700, letterSpacing: '0.06em' }}>{lbl('From')}</div>
              <div style={{ fontWeight: 700, fontSize: 8.5 }}>{inv.from_details?.name ?? 'FlowAI'}</div>
            </div>
          </div>

          {/* items */}
          <div style={{ background: ['banner', 'dark', 'split'].includes(t.layout) ? a : '#f4f7f5', color: ['banner', 'dark', 'split'].includes(t.layout) ? 'white' : 'var(--muted)', display: 'grid', gridTemplateColumns: '1fr 24px 44px', gap: 4, padding: '3px 6px', fontSize: 6.5, fontWeight: 700, letterSpacing: '0.05em' }}>
            <span>{lbl('Description')}</span><span style={{ textAlign: 'right' }}>{lbl('Qty')}</span><span style={{ textAlign: 'right' }}>{lbl('Amount')}</span>
          </div>
          {inv.items.slice(0, 4).map((it, i) => (
            <div key={i} style={{ display: 'grid', gridTemplateColumns: '1fr 24px 44px', gap: 4, padding: '3px 6px', borderBottom: t.zebra ? 'none' : '1px solid var(--surface-3)', background: t.zebra && i % 2 ? '#f9fafb' : 'transparent' }}>
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{it.description || '-'}</span>
              <span style={{ textAlign: 'right' }}>{it.quantity}</span>
              <span style={{ textAlign: 'right', fontWeight: 600 }}>{money((Number(it.quantity) || 0) * (Number(it.unit_price) || 0), inv.currency)}</span>
            </div>
          ))}
          {inv.items.length > 4 && <div style={{ padding: '3px 6px', color: 'var(--muted-2)' }}>+{inv.items.length - 4} more…</div>}

          {/* total */}
          <div style={{ marginTop: 8, display: 'flex', justifyContent: 'flex-end' }}>
            {['banner', 'dark', 'split', 'sidebar'].includes(t.layout) ? (
              <div style={{ background: a, color: 'white', borderRadius: 4, padding: '5px 8px', display: 'flex', gap: 12, alignItems: 'center' }}>
                <span style={{ fontSize: 7.5, fontWeight: 600 }}>{inv.status === 'paid' ? 'Total paid' : 'Total due'}</span>
                <span style={{ fontSize: 10, fontWeight: 700 }}>{money(totals.total, inv.currency)}</span>
              </div>
            ) : (
              <div style={{ borderTop: `2px solid ${a}`, paddingTop: 4, display: 'flex', gap: 12 }}>
                <span style={{ fontSize: 8, fontWeight: 600 }}>{inv.status === 'paid' ? 'Total paid' : 'Total due'}</span>
                <span style={{ fontSize: 10, fontWeight: 700 }}>{money(totals.total, inv.currency)}</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

// ── Send modal ──────────────────────────────────────────────────────────────

function SendModal({ invoice, onSend }: { invoice: Invoice; onSend: (to: string, message: string) => Promise<void> }) {
  const { close } = useModal()
  const [to, setTo] = React.useState(invoice.client_email ?? '')
  const [message, setMessage] = React.useState('')
  const [busy, setBusy] = React.useState(false)

  const submit = async () => {
    if (!to.trim() || busy) return
    setBusy(true)
    await onSend(to.trim(), message.trim())
    setBusy(false); close()
  }

  return (
    <div className="modal" style={{ width: 460 }}>
      <div className="modal-header">
        <div>
          <h3 className="modal-title">Send {invoice.number}</h3>
          <div className="modal-sub">{money(invoice.total, invoice.currency)} to {invoice.client_name || 'your client'}</div>
        </div>
      </div>
      <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <Field label="To">
          <div className="input"><input value={to} onChange={e => setTo(e.target.value)} placeholder="ap@acme.com" autoFocus /></div>
        </Field>
        <Field label="Message (optional)">
          <textarea className="input" rows={3} value={message} onChange={e => setMessage(e.target.value)} placeholder="Hi - invoice for last month's work attached. Thanks!" />
        </Field>
        <div style={{ fontSize: 11.5, color: 'var(--muted)', lineHeight: 1.5 }}>
          The client gets a branded email with the amount and due date, and the invoice is marked <b>sent</b>.
        </div>
      </div>
      <div className="modal-footer">
        <button className="btn btn-sm" onClick={close} disabled={busy}>Cancel</button>
        <button className="btn btn-primary btn-sm" onClick={submit} disabled={!to.trim() || busy}>
          {busy ? <span className="spinner" style={{ borderTopColor: 'white' }} /> : <Icon name="send" size={12} />} Send invoice
        </button>
      </div>
    </div>
  )
}

// ── bits ────────────────────────────────────────────────────────────────────

function SectionTitle({ children }: { children: React.ReactNode }) {
  return <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 12 }}>{children}</div>
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--fg-2)', marginBottom: 5 }}>{label}</div>
      {children}
    </div>
  )
}

function TotalRow({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: bold ? 15 : 13, fontWeight: bold ? 700 : 400, color: bold ? 'var(--fg)' : 'var(--fg-2)' }}>
      <span>{label}</span><span className="mono">{value}</span>
    </div>
  )
}
