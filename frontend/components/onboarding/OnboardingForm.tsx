'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { Check, Loader2, Users, User, FolderOpen, ArrowRight, Link2 } from 'lucide-react'
import { BrandMark } from '@/components/layout/BrandMark'
import { createWorkspace, joinByCode } from '@/lib/api/workspaces'
import { WorkspaceIconPicker } from '@/components/flowai/workspace-icon'
import type { WorkspaceIcon } from '@/types/workspace'

function extractCode(input: string): string {
  const trimmed = input.trim()
  const match = trimmed.match(/join\/([A-Za-z0-9]+)/)
  return (match ? match[1] : trimmed).toUpperCase()
}

const COLOR_OPTIONS = ['var(--primary)', '#0ea5e9', '#a855f7', '#f59e0b', '#ef4444', 'var(--fg)']

const PURPOSES = [
  { id: 'team', label: 'Team', icon: <Users size={16} strokeWidth={1.8} /> },
  { id: 'solo', label: 'Just me', icon: <User size={16} strokeWidth={1.8} /> },
  { id: 'client', label: 'Client work', icon: <FolderOpen size={16} strokeWidth={1.8} /> },
]

export function OnboardingForm({ firstName }: { firstName?: string }) {
  const router = useRouter()

  const [name, setName] = useState('')
  const [slug, setSlug] = useState('')
  const [slugManual, setSlugManual] = useState(false)
  const [color, setColor] = useState(COLOR_OPTIONS[0])
  const [purpose, setPurpose] = useState('team')
  const [loading, setLoading] = useState(false)
  const [icon, setIcon] = useState<WorkspaceIcon>({ icon_kind: 'letter' })
  const [mode, setMode] = useState<'create' | 'join'>('create')
  const [code, setCode] = useState('')

  const joinCode = extractCode(code)
  const canJoin = joinCode.length >= 6 && !loading

  const handleJoin = async () => {
    if (!canJoin) return
    setLoading(true)
    try {
      const ws = await joinByCode(joinCode)
      toast.success(`Welcome to ${ws.name}!`)
      router.push(`/w/${ws.id}/dashboard`)
    } catch (err) {
      toast.error('Could not join', { description: err instanceof Error ? err.message : 'Check the code and try again.' })
      setLoading(false)
    }
  }

  const handleNameChange = (val: string) => {
    setName(val)
    if (!slugManual) {
      setSlug(val.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, ''))
    }
  }

  const canCreate = name.trim().length > 0 && !loading

  const handleCreate = async () => {
    if (!canCreate) return
    setLoading(true)
    try {
      const ws = await createWorkspace({ name: name.trim(), color, ...icon })
      toast.success(`"${ws.name}" is ready!`, { description: 'Your new workspace has been created.' })
      router.push(`/w/${ws.id}/dashboard`)
    } catch (err) {
      toast.error('Failed to create workspace', {
        description: err instanceof Error ? err.message : 'Please try again.',
      })
      setLoading(false)
    }
  }

  return (
    <div
      style={{
        minHeight: '100svh',
        background: 'var(--bg)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: 520,
          background: 'var(--surface)',
          borderRadius: 16,
          border: '1px solid var(--border)',
          boxShadow: '0 12px 40px -12px rgba(11,20,16,0.18)',
          overflow: 'hidden',
        }}
      >
        {/* Header */}
        <div style={{ padding: '28px 32px 0' }}>
          <BrandMark size={40} />
          <h1
            style={{
              fontSize: 22,
              fontWeight: 700,
              color: 'var(--fg)',
              letterSpacing: '-0.02em',
              margin: '18px 0 6px',
            }}
          >
            {firstName ? `Welcome, ${firstName}` : 'Welcome to FlowAI'}
          </h1>
          <p style={{ fontSize: 14, color: 'var(--muted)', margin: 0, lineHeight: 1.5 }}>
            {mode === 'create'
              ? 'Create your first workspace to get started. You can invite your team and add projects once you’re in.'
              : 'Have an invite code from your team? Enter it below to join their workspace.'}
          </p>

          {/* Create / Join toggle */}
          <div style={{ display: 'flex', gap: 6, marginTop: 18, background: '#f1f5f3', padding: 4, borderRadius: 10 }}>
            {([['create', 'Create workspace'], ['join', 'Join with code']] as const).map(([id, label]) => {
              const active = mode === id
              return (
                <button
                  key={id}
                  onClick={() => setMode(id)}
                  style={{
                    flex: 1, padding: '8px 12px', borderRadius: 7, border: 'none', cursor: 'pointer',
                    fontSize: 13, fontWeight: 600, transition: 'all 150ms',
                    background: active ? '#fff' : 'transparent', color: active ? 'var(--primary)' : 'var(--muted)',
                    boxShadow: active ? '0 1px 3px rgba(11,20,16,0.08)' : 'none',
                  }}
                >
                  {label}
                </button>
              )
            })}
          </div>
        </div>

        {/* Join mode */}
        {mode === 'join' && (
          <div style={{ padding: '24px 32px' }}>
            <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: 'var(--fg-2)', marginBottom: 7 }}>
              Invite code or link
            </label>
            <input
              autoFocus
              value={code}
              onChange={(e) => setCode(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') handleJoin() }}
              placeholder="ABCD1234  or  flowai.app/join/ABCD1234"
              style={{
                width: '100%', padding: '11px 13px', borderRadius: 9, border: '1px solid var(--border)',
                fontSize: 14, color: 'var(--fg)', outline: 'none', background: 'var(--surface)', boxSizing: 'border-box',
                fontFamily: 'var(--font-mono)',
              }}
              onFocus={(e) => { e.target.style.borderColor = 'var(--primary)' }}
              onBlur={(e) => { e.target.style.borderColor = 'var(--border)' }}
            />
            <button
              onClick={handleJoin}
              disabled={!canJoin}
              style={{
                marginTop: 18, width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                padding: '12px 22px', borderRadius: 10, border: 'none', fontSize: 14, fontWeight: 600,
                background: canJoin ? 'var(--primary)' : 'var(--surface-3)', color: canJoin ? '#fff' : 'var(--muted-2)',
                cursor: canJoin ? 'pointer' : 'not-allowed',
              }}
            >
              {loading ? <Loader2 size={15} className="animate-spin" /> : <Link2 size={15} />}
              {loading ? 'Joining…' : 'Join workspace'}
            </button>
          </div>
        )}

        {/* Body (create mode) */}
        {mode === 'create' && (
        <div style={{ padding: '24px 32px', display: 'grid', gap: 20 }}>
          {/* Name */}
          <div>
            <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: 'var(--fg-2)', marginBottom: 7 }}>
              Workspace name
            </label>
            <input
              autoFocus
              value={name}
              onChange={(e) => handleNameChange(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') handleCreate() }}
              placeholder="Acme Inc., your team name…"
              style={{
                width: '100%',
                padding: '10px 13px',
                borderRadius: 9,
                border: '1px solid var(--border)',
                fontSize: 14,
                color: 'var(--fg)',
                outline: 'none',
                background: 'var(--surface)',
                boxSizing: 'border-box',
                transition: 'border-color 150ms',
              }}
              onFocus={(e) => { e.target.style.borderColor = 'var(--primary)' }}
              onBlur={(e) => { e.target.style.borderColor = 'var(--border)' }}
            />
          </div>

          {/* URL */}
          <div>
            <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: 'var(--fg-2)', marginBottom: 7 }}>
              URL
            </label>
            <div style={{ display: 'flex', alignItems: 'center' }}>
              <div
                style={{
                  padding: '10px 11px',
                  borderRadius: '9px 0 0 9px',
                  border: '1px solid var(--border)',
                  borderRight: 'none',
                  fontSize: 13,
                  color: 'var(--muted-2)',
                  background: 'var(--surface-2)',
                  whiteSpace: 'nowrap',
                  fontFamily: 'var(--font-mono)',
                }}
              >
                flowai.app/
              </div>
              <input
                value={slug}
                onChange={(e) => { setSlugManual(true); setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '')) }}
                placeholder="acme"
                style={{
                  flex: 1,
                  padding: '10px 13px',
                  borderRadius: '0 9px 9px 0',
                  border: '1px solid var(--border)',
                  fontSize: 14,
                  color: 'var(--fg)',
                  outline: 'none',
                  background: 'var(--surface)',
                  transition: 'border-color 150ms',
                  fontFamily: 'var(--font-mono)',
                  minWidth: 0,
                }}
                onFocus={(e) => { e.target.style.borderColor = 'var(--primary)' }}
                onBlur={(e) => { e.target.style.borderColor = 'var(--border)' }}
              />
            </div>
          </div>

          {/* Purpose */}
          <div>
            <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: 'var(--fg-2)', marginBottom: 7 }}>
              Who&apos;s this for?
            </label>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
              {PURPOSES.map((p) => {
                const active = purpose === p.id
                return (
                  <button
                    key={p.id}
                    onClick={() => setPurpose(p.id)}
                    style={{
                      padding: '12px 10px',
                      borderRadius: 9,
                      textAlign: 'left',
                      cursor: 'pointer',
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

          {/* Color */}
          <div>
            <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: 'var(--fg-2)', marginBottom: 7 }}>
              Brand color
            </label>
            <div style={{ display: 'flex', gap: 8 }}>
              {COLOR_OPTIONS.map((c) => (
                <button
                  key={c}
                  onClick={() => setColor(c)}
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: 8,
                    background: c,
                    cursor: 'pointer',
                    border: color === c ? '2.5px solid var(--fg)' : '2.5px solid transparent',
                    outline: color === c ? '2px solid #fff' : 'none',
                    outlineOffset: -4,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    transition: 'transform 150ms',
                  }}
                  onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.transform = 'scale(1.12)' }}
                  onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.transform = 'scale(1)' }}
                >
                  {color === c && <Check size={14} color="#fff" strokeWidth={2.5} />}
                </button>
              ))}
            </div>
          </div>

          {/* Icon */}
          <div>
            <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: 'var(--fg-2)', marginBottom: 7 }}>
              Workspace icon
            </label>
            <WorkspaceIconPicker name={name || 'Workspace'} color={color} value={icon} onChange={setIcon} />
          </div>
        </div>
        )}

        {/* Footer (create mode) */}
        {mode === 'create' && (
        <div style={{ padding: '16px 32px 28px' }}>
          <button
            onClick={handleCreate}
            disabled={!canCreate}
            style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              padding: '12px 22px',
              borderRadius: 10,
              border: 'none',
              fontSize: 14,
              fontWeight: 600,
              background: canCreate ? 'var(--primary)' : 'var(--surface-3)',
              color: canCreate ? '#fff' : 'var(--muted-2)',
              cursor: canCreate ? 'pointer' : 'not-allowed',
              transition: 'background 150ms',
            }}
            onMouseEnter={(e) => { if (canCreate) (e.currentTarget as HTMLButtonElement).style.background = '#126e34' }}
            onMouseLeave={(e) => { if (canCreate) (e.currentTarget as HTMLButtonElement).style.background = 'var(--primary)' }}
          >
            {loading ? <Loader2 size={15} className="animate-spin" /> : <ArrowRight size={15} strokeWidth={2.2} />}
            {loading ? 'Creating…' : 'Create workspace'}
          </button>
        </div>
        )}
      </div>
    </div>
  )
}
