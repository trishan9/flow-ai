'use client'

// Email - pick a design, edit its fields, preview the real rendered email in an
// iframe, and send it to CRM contacts. The preview and the delivered HTML come
// from the same renderer (lib/email-templates.ts), so they can't drift.

import React from 'react'
import { Icon, Avatar, Badge } from '@/components/flowai/primitives'
import { useToast, useModal, Dropdown, MenuItem } from '@/components/flowai/overlays'
import { ConfirmDialog } from '@/components/flowai/modals'
import { Select } from '@/components/ui/Select'
import { useWorkspace } from '@/contexts/workspace-context'
import { listContacts, type Contact } from '@/lib/api/crm'
import {
  EMAIL_DESIGNS, getEmailDesign, renderEmailHtml, applyMergeTags,
} from '@/lib/email-templates'
import {
  listTemplates, createTemplate, updateTemplate, deleteTemplate,
  sendEmail, sendBulk, listMessages, getMessageHtml, getEmailStats,
  gmailStatus, gmailConnectUrl, gmailDisconnect, aiCompose,
  MSG_STATUS_KIND,
  type EmailTemplate, type EmailMessage, type EmailStats, type SendPayload, type GmailStatus,
} from '@/lib/api/email'

type Tab = 'compose' | 'templates' | 'sent'

export function EmailScreen() {
  const { push } = useToast()
  const { open } = useModal()
  const { activeWorkspace } = useWorkspace()
  const wsId = activeWorkspace?.id
  const wsName = activeWorkspace?.name ?? 'FlowAI'

  const [tab, setTab] = React.useState<Tab>('compose')
  const [contacts, setContacts] = React.useState<Contact[]>([])
  const [saved, setSaved] = React.useState<EmailTemplate[]>([])
  const [messages, setMessages] = React.useState<EmailMessage[]>([])
  const [stats, setStats] = React.useState<EmailStats | null>(null)

  // composer state
  const [designKey, setDesignKey] = React.useState('announcement')
  const design = getEmailDesign(designKey)
  const [accent, setAccent] = React.useState(design.accent)
  const [subject, setSubject] = React.useState(design.subject)
  const [values, setValues] = React.useState<Record<string, string>>({ ...design.defaults })
  const [recipients, setRecipients] = React.useState<Contact[]>([])
  const [manualEmail, setManualEmail] = React.useState('')
  const [sending, setSending] = React.useState(false)
  const [activeTemplateId, setActiveTemplateId] = React.useState<string | null>(null)
  const [gmail, setGmail] = React.useState<GmailStatus | null>(null)
  const [via, setVia] = React.useState<'resend' | 'gmail'>('resend')
  const [aiPrompt, setAiPrompt] = React.useState('')
  const [aiTone, setAiTone] = React.useState('friendly')
  const [drafting, setDrafting] = React.useState(false)

  const load = React.useCallback(() => {
    if (!wsId) return
    listContacts(wsId).then(setContacts).catch(() => setContacts([]))
    listTemplates(wsId).then(setSaved).catch(() => {})
    listMessages(wsId).then(setMessages).catch(() => {})
    getEmailStats(wsId).then(setStats).catch(() => {})
    gmailStatus().then(setGmail).catch(() => setGmail(null))
  }, [wsId])

  // Surface the ?gmail=connected|error redirect from the OAuth callback.
  React.useEffect(() => {
    const g = new URLSearchParams(window.location.search).get('gmail')
    if (!g) return
    if (g === 'connected') { push({ kind: 'success', title: 'Gmail connected' }); setVia('gmail') }
    if (g === 'error') push({ kind: 'danger', title: 'Could not connect Gmail' })
    window.history.replaceState({}, '', window.location.pathname)
    gmailStatus().then(setGmail).catch(() => {})
  }, [push])
  React.useEffect(() => { load() }, [load])

  // Switching design resets to its defaults unless a saved template is loaded.
  const pickDesign = (key: string) => {
    const d = getEmailDesign(key)
    setDesignKey(key); setAccent(d.accent); setSubject(d.subject)
    setValues({ ...d.defaults }); setActiveTemplateId(null)
  }

  const previewName = recipients[0]?.name ?? 'there'
  const previewHtml = React.useMemo(
    () => renderEmailHtml(designKey, values, accent, {
      workspaceName: wsName, recipientName: previewName, recipientEmail: recipients[0]?.email ?? '',
    }),
    [designKey, values, accent, wsName, previewName, recipients],
  )

  const setVal = (k: string, v: string) => setValues(s => ({ ...s, [k]: v }))

  const addRecipient = (id: string) => {
    const c = contacts.find(x => x.id === id)
    if (c && !recipients.some(r => r.id === c.id)) setRecipients(r => [...r, c])
  }
  const addManual = () => {
    const e = manualEmail.trim()
    if (!e || !e.includes('@')) return
    setRecipients(r => [...r, { id: `manual:${e}`, name: e.split('@')[0], email: e } as Contact])
    setManualEmail('')
  }

  const doSend = async () => {
    if (!wsId || recipients.length === 0 || sending) return
    setSending(true)
    try {
      // Render per-recipient so {{name}} resolves for each person.
      const payloads: SendPayload[] = recipients.map(c => ({
        to_email: c.email ?? '',
        to_name: c.name,
        subject: applyMergeTags(subject, { name: c.name, workspace: wsName, email: c.email ?? '' }),
        body_html: renderEmailHtml(designKey, values, accent, {
          workspaceName: wsName, recipientName: c.name, recipientEmail: c.email ?? '',
        }),
        design: designKey,
        via,
        template_id: activeTemplateId,
        contact_id: c.id.startsWith('manual:') ? null : c.id,
      })).filter(p => p.to_email)

      if (payloads.length === 0) {
        push({ kind: 'danger', title: 'No valid email addresses' })
        return
      }
      const sent = payloads.length === 1
        ? [await sendEmail(wsId, payloads[0])]
        : await sendBulk(wsId, payloads)

      const ok = sent.filter(m => m.status === 'sent').length
      const failed = sent.length - ok
      push({
        kind: failed ? 'warning' : 'success',
        title: `Sent to ${ok} recipient${ok === 1 ? '' : 's'}`,
        msg: failed ? `${failed} failed - check the Sent log.` : undefined,
      })
      setRecipients([]); load(); setTab('sent')
    } catch (e) {
      push({ kind: 'danger', title: 'Could not send', msg: e instanceof Error ? e.message : undefined })
    } finally { setSending(false) }
  }

  const draftWithAI = async () => {
    if (!aiPrompt.trim() || drafting) return
    setDrafting(true)
    try {
      const r = await aiCompose({
        prompt: aiPrompt.trim(), design: designKey, tone: aiTone,
        audience: recipients[0]?.company ?? undefined, workspace_id: wsId,
      })
      if (r.subject) setSubject(r.subject)
      // Only overwrite fields the model actually returned, so hand-edits survive.
      setValues(v => ({ ...v, ...Object.fromEntries(Object.entries(r.values).filter(([, val]) => val)) }))
      push({ kind: 'success', title: 'Draft ready', msg: 'Edit anything before sending.' })
    } catch (e) {
      push({ kind: 'danger', title: 'Could not draft', msg: e instanceof Error ? e.message : undefined })
    } finally { setDrafting(false) }
  }

  const disconnectGmail = async () => {
    try {
      await gmailDisconnect()
      setGmail(g => g ? { ...g, connected: false, address: null } : g)
      setVia('resend')
      push({ kind: 'success', title: 'Gmail disconnected' })
    } catch (e) {
      push({ kind: 'danger', title: 'Could not disconnect', msg: e instanceof Error ? e.message : undefined })
    }
  }

  const saveAsTemplate = () => {
    if (!wsId) return
    open(<SaveTemplateModal defaultName={design.name} onSave={async (name) => {
      try {
        const t = await createTemplate(wsId, { name, subject, design: designKey, accent, category: design.category, values })
        setSaved(s => [t, ...s]); setActiveTemplateId(t.id)
        push({ kind: 'success', title: 'Template saved' })
      } catch (e) { push({ kind: 'danger', title: 'Could not save', msg: e instanceof Error ? e.message : undefined }) }
    }} />)
  }

  const loadTemplate = (t: EmailTemplate) => {
    setDesignKey(t.design); setAccent(t.accent); setSubject(t.subject)
    setValues({ ...getEmailDesign(t.design).defaults, ...t.values })
    setActiveTemplateId(t.id); setTab('compose')
  }

  const saveEdits = async () => {
    if (!wsId || !activeTemplateId) return
    try {
      const t = await updateTemplate(wsId, activeTemplateId, { subject, design: designKey, accent, values })
      setSaved(s => s.map(x => x.id === t.id ? t : x))
      push({ kind: 'success', title: 'Template updated' })
    } catch (e) { push({ kind: 'danger', title: 'Could not update', msg: e instanceof Error ? e.message : undefined }) }
  }

  const removeTemplate = (t: EmailTemplate) => {
    if (!wsId) return
    open(<ConfirmDialog title="Delete template" message={`Delete "${t.name}"?`} confirmText="Delete" danger icon="trash"
      onConfirm={async () => {
        try { await deleteTemplate(wsId, t.id); setSaved(s => s.filter(x => x.id !== t.id)); push({ kind: 'success', title: 'Template deleted' }) }
        catch (e) { push({ kind: 'danger', title: 'Could not delete', msg: e instanceof Error ? e.message : undefined }) }
      }} />)
  }

  const viewSent = async (m: EmailMessage) => {
    if (!wsId) return
    try {
      const r = await getMessageHtml(wsId, m.id)
      open(<SentPreviewModal subject={r.subject} to={r.to_email} html={r.html} />)
    } catch (e) { push({ kind: 'danger', title: 'Could not load', msg: e instanceof Error ? e.message : undefined }) }
  }

  return (
    <div className="content" style={{ overflow: 'auto', padding: 0 }}>
      {/* Header */}
      <div style={{ padding: '16px 32px', background: 'var(--surface)', borderBottom: '1px solid var(--border)' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 14, gap: 12, flexWrap: 'wrap' }}>
          <div>
            <h1 style={{ fontSize: 22, fontWeight: 600, margin: 0, letterSpacing: '-0.015em' }}>Email</h1>
            <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 2 }}>
              {stats ? `${stats.sent_count} sent · ${stats.template_count} saved templates` : 'Templates and direct mailing'}
              {stats && !stats.configured && ' · dev mode (no RESEND_API_KEY - emails are logged, not delivered)'}
            </div>
          </div>
          {tab === 'compose' && (
            <div style={{ display: 'flex', gap: 8 }}>
              {activeTemplateId && <button className="btn btn-sm" onClick={saveEdits}><Icon name="check" size={12} /> Update template</button>}
              <button className="btn btn-sm" onClick={saveAsTemplate}><Icon name="bookmark" size={12} /> Save as template</button>
              <button className="btn btn-primary btn-sm" onClick={doSend} disabled={sending || recipients.length === 0}>
                {sending ? <span className="spinner" style={{ borderTopColor: 'white' }} /> : <Icon name="send" size={12} />}
                Send{recipients.length ? ` (${recipients.length})` : ''}
              </button>
            </div>
          )}
        </div>
        <div className="tabs">
          <button className={`tab ${tab === 'compose' ? 'active' : ''}`} onClick={() => setTab('compose')}>Compose</button>
          <button className={`tab ${tab === 'templates' ? 'active' : ''}`} onClick={() => setTab('templates')}>Saved <span className="count">{saved.length}</span></button>
          <button className={`tab ${tab === 'sent' ? 'active' : ''}`} onClick={() => setTab('sent')}>Sent <span className="count">{messages.length}</span></button>
        </div>
      </div>

      <div style={{ padding: '20px 32px 40px' }}>
        {tab === 'compose' && (
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) minmax(380px, 520px)', gap: 20, alignItems: 'start' }}>
            {/* Left: design + fields + recipients */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              {/* AI drafting */}
              <div className="ai-border">
                <div className="inner" style={{ padding: 16 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                    <div style={{ width: 22, height: 22, borderRadius: 6, background: 'var(--ai-grad)', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <Icon name="sparkles" size={11} />
                    </div>
                    <span style={{ fontSize: 14, fontWeight: 600 }}>Write with AI</span>
                    <Badge kind="ai">2 credits</Badge>
                  </div>
                  <textarea className="input" rows={2} value={aiPrompt} onChange={e => setAiPrompt(e.target.value)}
                    placeholder="Describe the email - who it's for and what it should say" />
                  <div style={{ display: 'flex', gap: 8, marginTop: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                    <div style={{ width: 150 }}>
                      <Select value={aiTone} onChange={setAiTone} ariaLabel="Tone"
                        options={['friendly', 'professional', 'concise', 'warm', 'persuasive'].map(t => ({ value: t, label: t[0].toUpperCase() + t.slice(1) }))} />
                    </div>
                    <span style={{ fontSize: 11.5, color: 'var(--muted)' }}>Fills the {design.name} fields below</span>
                    <span className="spacer" />
                    <button className="btn btn-ai btn-sm" onClick={draftWithAI} disabled={!aiPrompt.trim() || drafting}>
                      {drafting ? <span className="spinner" style={{ borderTopColor: 'white' }} /> : <Icon name="sparkles" size={12} />}
                      {drafting ? 'Drafting…' : 'Draft email'}
                    </button>
                  </div>
                </div>
              </div>

              {/* Sender */}
              <div className="card" style={{ padding: 16 }}>
                <SectionTitle>Send from</SectionTitle>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <button onClick={() => setVia('resend')}
                    style={{ display: 'flex', alignItems: 'center', gap: 11, padding: '11px 12px', borderRadius: 10, cursor: 'pointer', textAlign: 'left', width: '100%',
                      border: `1.5px solid ${via === 'resend' ? 'var(--primary)' : 'var(--border)'}`,
                      background: via === 'resend' ? 'var(--primary-soft)' : 'var(--surface)' }}>
                    <div style={{ width: 32, height: 32, borderRadius: 8, background: 'var(--surface-2)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                      <Icon name="send" size={14} style={{ color: 'var(--muted)' }} />
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 600 }}>FlowAI sender</div>
                      <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>
                        {stats?.configured ? 'Shared sending address' : 'Dev mode - logged, not delivered'}
                      </div>
                    </div>
                    {via === 'resend' && <Icon name="check" size={14} style={{ color: 'var(--primary)' }} stroke={3} />}
                  </button>

                  <div onClick={() => gmail?.connected && setVia('gmail')}
                    style={{ display: 'flex', alignItems: 'center', gap: 11, padding: '11px 12px', borderRadius: 10,
                      border: `1.5px solid ${via === 'gmail' ? 'var(--primary)' : 'var(--border)'}`,
                      background: via === 'gmail' ? 'var(--primary-soft)' : 'var(--surface)',
                      cursor: gmail?.connected ? 'pointer' : 'default' }}>
                    <div style={{ width: 32, height: 32, borderRadius: 8, background: 'var(--surface-2)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                      <GmailGlyph />
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 600 }}>Gmail</div>
                      <div style={{ fontSize: 11.5, color: gmail?.connected ? 'var(--primary)' : 'var(--muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {gmail?.connected
                          ? gmail.address
                          : gmail?.configured
                            ? 'Send from your own address - replies come to you'
                            : 'Google OAuth not configured'}
                      </div>
                    </div>
                    {gmail?.connected ? (
                      <>
                        {via === 'gmail' && <Icon name="check" size={14} style={{ color: 'var(--primary)' }} stroke={3} />}
                        <button className="btn btn-ghost btn-sm" onClick={e => { e.stopPropagation(); disconnectGmail() }}>Disconnect</button>
                      </>
                    ) : gmail?.configured ? (
                      <a className="btn btn-sm" style={{ textDecoration: 'none' }}
                        href={gmailConnectUrl(typeof window !== 'undefined' ? window.location.pathname : '/')}>
                        Connect
                      </a>
                    ) : null}
                  </div>
                </div>
              </div>

              <div className="card" style={{ padding: 16 }}>
                <SectionTitle>Design</SectionTitle>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 8 }}>
                  {EMAIL_DESIGNS.map(d => {
                    const active = designKey === d.key
                    return (
                      <button key={d.key} onClick={() => pickDesign(d.key)} title={d.description}
                        style={{ textAlign: 'left', padding: 8, borderRadius: 9, cursor: 'pointer',
                          border: `1.5px solid ${active ? d.accent : 'var(--border)'}`,
                          background: active ? `color-mix(in oklch, ${d.accent} 8%, var(--surface))` : 'var(--surface)' }}>
                        <DesignThumb d={d} />
                        <div style={{ fontSize: 11, fontWeight: 600, marginTop: 6, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{d.name}</div>
                      </button>
                    )
                  })}
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 10 }}>{design.description}</div>
                <div style={{ display: 'flex', gap: 7, marginTop: 12, alignItems: 'center' }}>
                  <span style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--fg-2)' }}>Accent</span>
                  {['var(--primary)', '#2563eb', '#7c3aed', '#db2777', 'var(--warning)', '#0891b2', '#dc2626', '#334155'].map(c => (
                    <button key={c} onClick={() => setAccent(c)} title={c}
                      style={{ width: 22, height: 22, borderRadius: 999, background: c, cursor: 'pointer',
                        border: accent === c ? '2px solid var(--fg)' : '2px solid transparent', boxShadow: '0 0 0 1px var(--border)' }} />
                  ))}
                </div>
              </div>

              <div className="card" style={{ padding: 16 }}>
                <SectionTitle>Content</SectionTitle>
                <Field label="Subject">
                  <div className="input"><input value={subject} onChange={e => setSubject(e.target.value)} placeholder="Subject line" /></div>
                </Field>
                {design.fields.map(f => (
                  <div key={f.key} style={{ marginTop: 12 }}>
                    <Field label={f.label}>
                      {f.type === 'textarea' || f.type === 'list' ? (
                        <textarea className="input" rows={f.type === 'list' ? 4 : 5}
                          value={values[f.key] ?? ''} onChange={e => setVal(f.key, e.target.value)}
                          placeholder={f.placeholder ?? (f.type === 'list' ? 'One per line - use "Title - detail"' : '')} />
                      ) : (
                        <div className="input"><input value={values[f.key] ?? ''} onChange={e => setVal(f.key, e.target.value)} placeholder={f.placeholder} /></div>
                      )}
                    </Field>
                  </div>
                ))}
                <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 12, lineHeight: 1.5 }}>
                  Merge tags: <code style={{ fontFamily: 'var(--font-mono)' }}>{'{{name}}'}</code>,{' '}
                  <code style={{ fontFamily: 'var(--font-mono)' }}>{'{{workspace}}'}</code>,{' '}
                  <code style={{ fontFamily: 'var(--font-mono)' }}>{'{{email}}'}</code> - resolved per recipient at send time.
                </div>
              </div>

              <div className="card" style={{ padding: 16 }}>
                <SectionTitle>Recipients</SectionTitle>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
                  <div style={{ width: 240 }}>
                    <Select value="" onChange={addRecipient} searchable ariaLabel="Add from CRM"
                      options={[{ value: '', label: 'Add from CRM…' },
                        ...contacts.filter(c => c.email && !recipients.some(r => r.id === c.id))
                          .map(c => ({ value: c.id, label: `${c.name} · ${c.email}` }))]} />
                  </div>
                  <div className="input" style={{ width: 240 }}>
                    <input value={manualEmail} onChange={e => setManualEmail(e.target.value)} placeholder="Or type an email…"
                      onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addManual() } }} style={{ fontSize: 12.5 }} />
                  </div>
                  <button className="btn btn-sm" onClick={addManual}><Icon name="plus" size={11} /> Add</button>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {recipients.map(r => (
                    <span key={r.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '4px 6px 4px 4px', borderRadius: 999, background: 'var(--surface-2)', border: '1px solid var(--border)', fontSize: 12 }}>
                      <Avatar name={r.name} size="sm" style={{ width: 18, height: 18, fontSize: 8 }} />
                      {r.name} <span style={{ color: 'var(--muted)' }}>{r.email}</span>
                      <button onClick={() => setRecipients(l => l.filter(x => x.id !== r.id))} style={{ display: 'flex', color: 'var(--muted)', cursor: 'pointer' }}><Icon name="x" size={11} /></button>
                    </span>
                  ))}
                  {recipients.length === 0 && <span style={{ fontSize: 12.5, color: 'var(--muted)' }}>No recipients yet - add from CRM or type an address.</span>}
                </div>
              </div>
            </div>

            {/* Right: live preview */}
            <div style={{ position: 'sticky', top: 16 }}>
              <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
                <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Icon name="mail" size={14} style={{ color: 'var(--muted)' }} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 12.5, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {applyMergeTags(subject, { name: previewName, workspace: wsName, email: '' }) || 'No subject'}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--muted)' }}>Preview{recipients[0] ? ` as ${recipients[0].name}` : ''}</div>
                  </div>
                  <Badge kind="soft">Live</Badge>
                </div>
                <iframe
                  title="Email preview"
                  srcDoc={previewHtml}
                  sandbox=""
                  style={{ width: '100%', height: 620, border: 0, display: 'block', background: 'var(--bg)' }}
                />
              </div>
            </div>
          </div>
        )}

        {tab === 'templates' && (
          <div className="card tbl-card">
            <div className="card-header">
              <div><div className="card-title">Saved templates</div><div className="card-sub">Reusable emails for this workspace</div></div>
              <button className="btn btn-sm" onClick={() => setTab('compose')}><Icon name="plus" size={11} /> New</button>
            </div>
            {saved.length === 0 && (
              <div style={{ padding: '40px 20px', textAlign: 'center', color: 'var(--muted)', fontSize: 13 }}>
                No saved templates yet. Compose one and hit “Save as template”.
              </div>
            )}
            {saved.map((t, i) => (
              <div key={t.id} style={{ display: 'grid', gridTemplateColumns: '1.4fr 1.6fr 130px 44px', alignItems: 'center', padding: '12px 20px', borderBottom: i < saved.length - 1 ? '1px solid var(--border)' : 0, fontSize: 13, gap: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
                  <span style={{ width: 10, height: 10, borderRadius: 3, background: t.accent, flexShrink: 0 }} />
                  <span style={{ fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.name}</span>
                </div>
                <span style={{ color: 'var(--muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.subject}</span>
                <Badge kind="soft">{getEmailDesign(t.design).name}</Badge>
                <Dropdown trigger={({ toggle }: { toggle: () => void }) => (
                  <button className="btn btn-ghost btn-icon btn-sm" onClick={toggle} style={{ justifySelf: 'end' }}><Icon name="more_v" size={13} /></button>
                )}>
                  <MenuItem icon="pencil" label="Open in composer" onClick={() => loadTemplate(t)} />
                  <MenuItem icon="trash" label="Delete" danger onClick={() => removeTemplate(t)} />
                </Dropdown>
              </div>
            ))}
          </div>
        )}

        {tab === 'sent' && (
          <div className="card tbl-card">
            <div className="card-header">
              <div><div className="card-title">Sent</div><div className="card-sub">{stats?.sent_count ?? 0} delivered · {stats?.failed_count ?? 0} failed</div></div>
            </div>
            {messages.length === 0 && (
              <div style={{ padding: '40px 20px', textAlign: 'center', color: 'var(--muted)', fontSize: 13 }}>Nothing sent yet.</div>
            )}
            {messages.map((m, i) => (
              <div key={m.id} onClick={() => viewSent(m)}
                style={{ display: 'grid', gridTemplateColumns: '1.3fr 1.7fr 110px 150px', alignItems: 'center', padding: '12px 20px', borderBottom: i < messages.length - 1 ? '1px solid var(--border)' : 0, fontSize: 13, gap: 10, cursor: 'pointer' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
                  <Avatar name={m.to_name || m.to_email} size="sm" />
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.to_name || m.to_email}</div>
                    <div style={{ fontSize: 11.5, color: 'var(--muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.to_email}</div>
                  </div>
                </div>
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.subject}</span>
                <Badge kind={MSG_STATUS_KIND[m.status] ?? 'soft'}>{m.status}</Badge>
                <span className="mono" style={{ fontSize: 11.5, color: 'var(--muted)' }}>
                  {new Date(m.sent_at ?? m.created_at).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

// ── bits ────────────────────────────────────────────────────────────────────

function DesignThumb({ d }: { d: (typeof EMAIL_DESIGNS)[number] }) {
  const a = d.accent
  const bar = (w: string, c = 'var(--border)') => <div style={{ height: 2.5, width: w, borderRadius: 2, background: c }} />
  const hero = ['hero', 'panel'].includes(d.layout)
  return (
    <div style={{ height: 46, borderRadius: 4, border: '1px solid var(--border)', background: 'var(--surface)', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
      <div style={{ height: 3, background: a }} />
      {hero && <div style={{ height: d.layout === 'panel' ? 16 : 12, background: a }} />}
      <div style={{ flex: 1, padding: 4, display: 'flex', flexDirection: 'column', gap: 2.5, alignItems: ['panel', 'single', 'thanks', 'event'].includes(d.layout) ? 'center' : 'flex-start' }}>
        {d.layout === 'thanks' && <div style={{ width: 9, height: 9, borderRadius: 999, background: a }} />}
        {d.layout === 'newsletter' && <div style={{ width: 14, height: 2.5, background: a, borderRadius: 2 }} />}
        {d.layout === 'amount' && <div style={{ width: '70%', height: 12, border: `1px solid var(--border)`, borderRadius: 3 }} />}
        {d.layout === 'event' && <div style={{ width: '64%', height: 13, border: `1.2px solid ${a}`, borderRadius: 3 }} />}
        {!['amount', 'event'].includes(d.layout) && bar('62%', hero ? 'var(--border)' : a)}
        {['features', 'newsletter', 'formal'].includes(d.layout) ? (
          <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 2 }}>
            {[0, 1, 2].map(i => (
              <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 2.5 }}>
                <span style={{ width: 3, height: 3, borderRadius: 999, background: a }} />
                <div style={{ flex: 1, height: 2.5, background: 'var(--border)', borderRadius: 2 }} />
              </div>
            ))}
          </div>
        ) : (<>{bar('84%')}{bar('70%')}</>)}
        {['hero', 'panel', 'single', 'features', 'newsletter', 'event', 'amount'].includes(d.layout) && (
          <div style={{ width: 26, height: 7, borderRadius: 2, background: a, marginTop: 1 }} />
        )}
      </div>
    </div>
  )
}

function GmailGlyph() {
  return (
    <svg width={16} height={16} viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#EA4335" d="M2 6.2c0-1.1 1.2-1.7 2.1-1.1L12 10.4v3.4L5.7 9.4v9.4H3.3c-.7 0-1.3-.6-1.3-1.3z" />
      <path fill="#34A853" d="M22 6.2v11.3c0 .7-.6 1.3-1.3 1.3h-2.4V9.4L12 13.8v-3.4l7.9-5.3c.9-.6 2.1 0 2.1 1.1z" />
      <path fill="#FBBC05" d="M5.7 18.8V9.4L12 13.8l6.3-4.4v9.4z" />
    </svg>
  )
}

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

function SaveTemplateModal({ defaultName, onSave }: { defaultName: string; onSave: (name: string) => Promise<void> }) {
  const { close } = useModal()
  const [name, setName] = React.useState(defaultName)
  const [busy, setBusy] = React.useState(false)
  const submit = async () => {
    if (!name.trim() || busy) return
    setBusy(true); await onSave(name.trim()); setBusy(false); close()
  }
  return (
    <div className="modal" style={{ width: 400 }}>
      <div className="modal-header"><div><h3 className="modal-title">Save as template</h3><div className="modal-sub">Reuse this email later</div></div></div>
      <div className="modal-body">
        <Field label="Template name">
          <div className="input"><input value={name} onChange={e => setName(e.target.value)} autoFocus onKeyDown={e => { if (e.key === 'Enter') submit() }} /></div>
        </Field>
      </div>
      <div className="modal-footer">
        <button className="btn btn-sm" onClick={close} disabled={busy}>Cancel</button>
        <button className="btn btn-primary btn-sm" onClick={submit} disabled={!name.trim() || busy}>Save</button>
      </div>
    </div>
  )
}

function SentPreviewModal({ subject, to, html }: { subject: string; to: string; html: string }) {
  const { close } = useModal()
  return (
    <div className="modal" style={{ width: 660, maxWidth: '94vw' }}>
      <div className="modal-header">
        <div style={{ minWidth: 0 }}>
          <h3 className="modal-title" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{subject}</h3>
          <div className="modal-sub">Delivered to {to}</div>
        </div>
        <span className="spacer" />
        <button className="btn btn-ghost btn-icon btn-sm" onClick={close}><Icon name="x" size={14} /></button>
      </div>
      <div style={{ padding: 0, maxHeight: '68vh', overflow: 'auto' }}>
        <iframe title="Sent email" srcDoc={html} sandbox="" style={{ width: '100%', height: 560, border: 0, display: 'block' }} />
      </div>
    </div>
  )
}
