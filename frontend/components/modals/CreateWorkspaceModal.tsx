'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { Check, Loader2, Sparkles, Users, User, FolderOpen, X } from 'lucide-react'
import { useModal } from '@/components/layout/modal-context'
import { useWorkspace } from '@/contexts/workspace-context'
import { createWorkspace, createInvites } from '@/lib/api/workspaces'
import { WorkspaceIconPicker } from '@/components/flowai/workspace-icon'
import type { WorkspaceIcon } from '@/types/workspace'

/* ── Constants ─────────────────────────────────────────────── */

const COLOR_OPTIONS = ['var(--primary)', '#0ea5e9', '#a855f7', '#f59e0b', '#ef4444', 'var(--fg)']

const STEPS = ['Details', 'Team', 'Plan']

const PURPOSES = [
  { id: 'team',   label: 'Team',        icon: <Users size={16} strokeWidth={1.8} /> },
  { id: 'solo',   label: 'Just me',     icon: <User size={16} strokeWidth={1.8} /> },
  { id: 'client', label: 'Client work', icon: <FolderOpen size={16} strokeWidth={1.8} /> },
]

const PLANS = [
  {
    id: 'free',
    name: 'Free',
    price: 'Rs. 0',
    tag: 'Forever',
    perks: ['3 projects', '5 members', 'AI Mini'],
  },
  {
    id: 'pro',
    name: 'Pro',
    price: 'Rs. 2,800/mo',
    tag: '14-day trial',
    perks: ['Unlimited projects', '10 members', 'Claude Sonnet 4.5'],
  },
  {
    id: 'biz',
    name: 'Business',
    price: 'Rs. 9,800/mo',
    tag: 'Most teams',
    perks: ['SSO + audit logs', 'Unlimited members', 'Priority support'],
  },
]

/* ── Progress bar ──────────────────────────────────────────── */

function ProgressBar({ step }: { step: number }) {
  return (
    <div style={{ display: 'flex', gap: 5, marginTop: 14 }}>
      {STEPS.map((_, i) => (
        <div
          key={i}
          style={{
            flex: 1, height: 4, borderRadius: 999,
            background: i <= step ? 'var(--primary)' : 'var(--surface-3)',
            transition: 'background 250ms',
          }}
        />
      ))}
    </div>
  )
}

/* ── Field label ───────────────────────────────────────────── */

function FieldLabel({ children }: { children: React.ReactNode }) {
  return (
    <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: 'var(--fg-2)', marginBottom: 7 }}>
      {children}
    </label>
  )
}

/* ── Text input ─────────────────────────────────────────────── */

function TextInput({ value, onChange, placeholder, autoFocus = false, style = {} }: {
  value: string; onChange: (v: string) => void; placeholder?: string; autoFocus?: boolean; style?: React.CSSProperties
}) {
  return (
    <input
      autoFocus={autoFocus}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      style={{
        width: '100%', padding: '9px 12px', borderRadius: 8,
        border: '1px solid var(--border)', fontSize: 13.5, color: 'var(--fg)',
        outline: 'none', background: 'var(--surface)', boxSizing: 'border-box',
        transition: 'border-color 150ms', ...style,
      }}
      onFocus={(e) => { e.target.style.borderColor = 'var(--primary)' }}
      onBlur={(e)  => { e.target.style.borderColor = 'var(--border)' }}
    />
  )
}

/* ── Main component ────────────────────────────────────────── */

export function CreateWorkspaceModal() {
  const { close } = useModal()
  const { refreshWorkspaces, setActiveWorkspace } = useWorkspace()

  const [step, setStep]       = useState(0)
  const [loading, setLoading] = useState(false)

  // Step 0 - Details
  const [name, setName]           = useState('')
  const [slug, setSlug]           = useState('')
  const [color, setColor]         = useState(COLOR_OPTIONS[0])
  const [slugManual, setSlugManual] = useState(false)
  const [icon, setIcon]           = useState<WorkspaceIcon>({ icon_kind: 'letter' })

  // Step 1 - Team
  const [purpose, setPurpose]     = useState('team')
  const [invites, setInvites]     = useState('')

  // Step 2 - Plan
  const [plan, setPlan]           = useState('free')

  const handleNameChange = (val: string) => {
    setName(val)
    if (!slugManual) {
      setSlug(val.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, ''))
    }
  }

  const canNext = step === 0 ? name.trim().length > 0 : true

  const handleNext = async () => {
    if (step < STEPS.length - 1) { setStep((s) => s + 1); return }

    setLoading(true)
    try {
      const ws = await createWorkspace({ name: name.trim(), color, ...icon })
      // Send any teammate invites entered in step 1 (best-effort).
      const emailList = invites.split(/[\s,]+/).map((s) => s.trim()).filter(Boolean)
      if (emailList.length > 0) {
        try {
          const res = await createInvites(ws.id, emailList, 'member')
          if (res.invited > 0) {
            toast.success(`Invited ${res.invited} teammate${res.invited > 1 ? 's' : ''}`, {
              description: res.created_accounts > 0
                ? `${res.created_accounts} new account${res.created_accounts > 1 ? 's' : ''} created and emailed credentials.`
                : 'Invitation emails are on their way.',
            })
          }
        } catch { /* don't block creation on invite failure */ }
      }
      await refreshWorkspaces()
      setActiveWorkspace(ws)
      toast.success(`"${ws.name}" is ready!`, { description: 'Your new workspace has been created.' })
      close()
    } catch (err) {
      toast.error('Failed to create workspace', {
        description: err instanceof Error ? err.message : 'Please try again.',
      })
    } finally {
      setLoading(false)
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', width: 560, maxHeight: 'calc(100vh - 80px)' }}>

      {/* ── Header ──────────────────────────────────────────── */}
      <div style={{ padding: '18px 22px 12px', flexShrink: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {/* AI gradient icon */}
          <div style={{
            width: 30, height: 30, borderRadius: 7,
            background: 'linear-gradient(135deg, #16a34a 0%, #14b8a6 55%, #0ea5e9 100%)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
          }}>
            <Sparkles size={14} color="#fff" strokeWidth={2.5} />
          </div>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--fg)', letterSpacing: '-0.02em' }}>
              Create a new workspace
            </div>
            <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 1 }}>
              Step {step + 1} of {STEPS.length} - {STEPS[step]}
            </div>
          </div>
          <button
            onClick={close}
            style={{
              width: 28, height: 28, borderRadius: 6, border: 'none', background: 'transparent',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              cursor: 'pointer', color: 'var(--muted-2)', transition: 'background 120ms',
            }}
            onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.background = 'var(--surface-2)' }}
            onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.background = 'transparent' }}
          >
            <X size={14} strokeWidth={2} />
          </button>
        </div>
        <ProgressBar step={step} />
      </div>

      {/* ── Body ─────────────────────────────────────────────── */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '16px 22px', minHeight: 240 }}>

        {/* Step 0 - Details */}
        {step === 0 && (
          <div style={{ display: 'grid', gap: 16 }}>
            <div>
              <FieldLabel>Workspace name</FieldLabel>
              <TextInput
                autoFocus
                value={name}
                onChange={handleNameChange}
                placeholder="Acme Inc., your team name…"
              />
            </div>

            <div>
              <FieldLabel>URL</FieldLabel>
              <div style={{ display: 'flex', alignItems: 'center' }}>
                <div style={{
                  padding: '9px 10px', borderRadius: '8px 0 0 8px',
                  border: '1px solid var(--border)', borderRight: 'none',
                  fontSize: 13, color: 'var(--muted-2)', background: 'var(--surface-2)',
                  whiteSpace: 'nowrap', fontFamily: 'var(--font-mono)',
                }}>
                  flowai.app/
                </div>
                <input
                  value={slug}
                  onChange={(e) => { setSlugManual(true); setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '')) }}
                  placeholder="acme"
                  style={{
                    flex: 1, padding: '9px 12px', borderRadius: '0 8px 8px 0',
                    border: '1px solid var(--border)', fontSize: 13.5, color: 'var(--fg)',
                    outline: 'none', background: 'var(--surface)', transition: 'border-color 150ms',
                    fontFamily: 'var(--font-mono)',
                  }}
                  onFocus={(e) => { e.target.style.borderColor = 'var(--primary)' }}
                  onBlur={(e)  => { e.target.style.borderColor = 'var(--border)' }}
                />
              </div>
              <p style={{ fontSize: 11.5, color: 'var(--muted-2)', marginTop: 5 }}>
                Letters, numbers, hyphens - used in URLs.
              </p>
            </div>

            <div>
              <FieldLabel>Brand color</FieldLabel>
              <div style={{ display: 'flex', gap: 8 }}>
                {COLOR_OPTIONS.map((c) => (
                  <button
                    key={c}
                    onClick={() => setColor(c)}
                    style={{
                      width: 28, height: 28, borderRadius: 7, background: c, cursor: 'pointer',
                      border: color === c ? '2.5px solid var(--fg)' : '2.5px solid transparent',
                      outline: color === c ? '2px solid #fff' : 'none',
                      outlineOffset: -4, display: 'flex', alignItems: 'center', justifyContent: 'center',
                      transition: 'transform 150ms',
                    }}
                    onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.transform = 'scale(1.12)' }}
                    onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.transform = 'scale(1)' }}
                  >
                    {color === c && <Check size={13} color="#fff" strokeWidth={2.5} />}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <FieldLabel>Workspace icon</FieldLabel>
              <WorkspaceIconPicker name={name || 'Workspace'} color={color} value={icon} onChange={setIcon} />
            </div>
          </div>
        )}

        {/* Step 1 - Team */}
        {step === 1 && (
          <div style={{ display: 'grid', gap: 16 }}>
            <div>
              <FieldLabel>Who&apos;s this for?</FieldLabel>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
                {PURPOSES.map((p) => {
                  const active = purpose === p.id
                  return (
                    <button
                      key={p.id}
                      onClick={() => setPurpose(p.id)}
                      style={{
                        padding: '12px 10px', borderRadius: 8, textAlign: 'left', cursor: 'pointer',
                        border: `2px solid ${active ? 'var(--primary)' : 'var(--border)'}`,
                        background: active ? 'var(--primary-soft)' : 'var(--surface)',
                        transition: 'all 150ms',
                      }}
                    >
                      <span style={{ color: active ? 'var(--primary)' : 'var(--muted)' }}>{p.icon}</span>
                      <div style={{ fontSize: 13, fontWeight: 500, color: active ? 'var(--primary)' : 'var(--fg)', marginTop: 6 }}>
                        {p.label}
                      </div>
                    </button>
                  )
                })}
              </div>
            </div>

            <div>
              <FieldLabel>Invite teammates (optional)</FieldLabel>
              <textarea
                value={invites}
                onChange={(e) => setInvites(e.target.value)}
                placeholder="biplov@team.dev, dikshanta@team.dev…"
                rows={3}
                style={{
                  width: '100%', padding: '9px 12px', borderRadius: 8,
                  border: '1px solid var(--border)', fontSize: 13.5, color: 'var(--fg)',
                  outline: 'none', background: 'var(--surface)', resize: 'vertical',
                  fontFamily: 'inherit', boxSizing: 'border-box', transition: 'border-color 150ms',
                }}
                onFocus={(e) => { e.target.style.borderColor = 'var(--primary)' }}
                onBlur={(e)  => { e.target.style.borderColor = 'var(--border)' }}
              />
              <p style={{ fontSize: 11.5, color: 'var(--muted-2)', marginTop: 5 }}>
                Separate emails with commas - we&apos;ll send invites instantly.
              </p>
            </div>
          </div>
        )}

        {/* Step 2 - Plan */}
        {step === 2 && (
          <div style={{ display: 'grid', gap: 10 }}>
            {PLANS.map((p) => {
              const active = plan === p.id
              return (
                <button
                  key={p.id}
                  onClick={() => setPlan(p.id)}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 14, padding: 14,
                    borderRadius: 10, textAlign: 'left', cursor: 'pointer',
                    border: `2px solid ${active ? 'var(--primary)' : 'var(--border)'}`,
                    background: active ? 'var(--primary-soft)' : 'var(--surface)',
                    transition: 'all 150ms',
                  }}
                >
                  {/* Radio circle */}
                  <div style={{
                    width: 18, height: 18, borderRadius: 999, flexShrink: 0,
                    border: `2px solid ${active ? 'var(--primary)' : 'var(--border-strong)'}`,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                  }}>
                    {active && <span style={{ width: 8, height: 8, borderRadius: 999, background: 'var(--primary)' }} />}
                  </div>

                  {/* Info */}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 3 }}>
                      <span style={{ fontWeight: 700, fontSize: 14, color: active ? 'var(--primary)' : 'var(--fg)' }}>
                        {p.name}
                      </span>
                      <span style={{
                        fontSize: 10.5, fontWeight: 600, padding: '1px 6px', borderRadius: 4,
                        background: active ? '#d8f5e1' : 'var(--surface-3)',
                        color: active ? 'var(--primary)' : 'var(--muted)',
                      }}>
                        {p.tag}
                      </span>
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>{p.perks.join(' · ')}</div>
                  </div>

                  {/* Price */}
                  <span style={{
                    fontSize: 13, fontWeight: 600, color: active ? 'var(--primary)' : 'var(--fg-2)',
                    fontFamily: 'var(--font-mono)', whiteSpace: 'nowrap',
                  }}>
                    {p.price}
                  </span>
                </button>
              )
            })}
          </div>
        )}
      </div>

      {/* ── Footer ───────────────────────────────────────────── */}
      <div style={{
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        padding: '14px 22px', borderTop: '1px solid var(--border)', background: 'var(--surface)', flexShrink: 0,
      }}>
        <button
          onClick={() => step === 0 ? close() : setStep((s) => s - 1)}
          style={{
            fontSize: 13.5, fontWeight: 500, color: 'var(--muted)',
            background: 'transparent', border: 'none', cursor: 'pointer',
            padding: '8px 12px', borderRadius: 8, transition: 'background 150ms, color 150ms',
          }}
          onMouseEnter={(e) => {
            const b = e.currentTarget as HTMLButtonElement
            b.style.background = 'var(--surface-2)'; b.style.color = 'var(--fg)'
          }}
          onMouseLeave={(e) => {
            const b = e.currentTarget as HTMLButtonElement
            b.style.background = 'transparent'; b.style.color = 'var(--muted)'
          }}
        >
          {step === 0 ? 'Cancel' : 'Back'}
        </button>

        <button
          onClick={handleNext}
          disabled={!canNext || loading}
          style={{
            display: 'flex', alignItems: 'center', gap: 7, padding: '9px 22px',
            borderRadius: 8, border: 'none', fontSize: 13.5, fontWeight: 600,
            background: canNext && !loading ? 'var(--primary)' : 'var(--surface-3)',
            color: canNext && !loading ? '#fff' : 'var(--muted-2)',
            cursor: canNext && !loading ? 'pointer' : 'not-allowed',
            transition: 'background 150ms',
          }}
          onMouseEnter={(e) => {
            if (canNext && !loading) (e.currentTarget as HTMLButtonElement).style.background = '#126e34'
          }}
          onMouseLeave={(e) => {
            if (canNext && !loading) (e.currentTarget as HTMLButtonElement).style.background = 'var(--primary)'
          }}
        >
          {loading && <Loader2 size={14} className="animate-spin" />}
          {loading ? 'Creating…' : step === STEPS.length - 1 ? 'Create workspace' : 'Continue'}
        </button>
      </div>
    </div>
  )
}
