'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { AlertCircle, Link2, Loader2 } from 'lucide-react'
import { useModal } from '@/components/layout/modal-context'
import { useWorkspace } from '@/contexts/workspace-context'
import { joinByCode } from '@/lib/api/workspaces'

// Accepts either a raw invite code or a full /join/<code> link and returns the code.
function extractCode(input: string): string {
  const trimmed = input.trim()
  const match = trimmed.match(/join\/([A-Za-z0-9]+)/)
  return (match ? match[1] : trimmed).toUpperCase()
}

export function JoinWorkspaceModal() {
  const { close } = useModal()
  const { refreshWorkspaces, setActiveWorkspace } = useWorkspace()
  const [link, setLink]       = useState('')
  const [loading, setLoading] = useState(false)

  const code = extractCode(link)
  const isValid = code.length >= 6

  const handleJoin = async () => {
    if (!isValid) return
    setLoading(true)
    try {
      const ws = await joinByCode(code)
      await refreshWorkspaces()
      toast.success(`Welcome to ${ws.name}!`, { description: 'You are now a member of this workspace.' })
      close()
      setActiveWorkspace(ws)
    } catch (e) {
      toast.error('Could not join', { description: e instanceof Error ? e.message : 'Check the code and try again.' })
      setLoading(false)
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', width: 460 }}>
      {/* ── Header ─────────────────────────────────────────── */}
      <div style={{ padding: '20px 22px 16px', borderBottom: '1px solid var(--border)' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
          <div style={{
            width: 38, height: 38, borderRadius: 10,
            background: 'var(--primary-soft)', border: '1px solid #d8f5e1',
            display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
          }}>
            <Link2 size={18} color="var(--primary)" strokeWidth={1.8} />
          </div>
          <div>
            <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--fg)', letterSpacing: '-0.02em' }}>
              Join with invite code
            </div>
            <div style={{ fontSize: 12.5, color: 'var(--muted)', marginTop: 3, lineHeight: 1.5 }}>
              Paste an invite code or link from your team - we&apos;ll add you instantly.
            </div>
          </div>
        </div>
      </div>

      {/* ── Body ───────────────────────────────────────────── */}
      <div style={{ padding: '20px 22px', display: 'grid', gap: 14 }}>
        <div>
          <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: 'var(--fg-2)', marginBottom: 7 }}>
            Invite link or code
          </label>
          <input
            autoFocus
            type="text"
            value={link}
            onChange={(e) => setLink(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') handleJoin() }}
            placeholder="ABCD1234  or  flowai.app/join/ABCD1234"
            style={{
              width: '100%', padding: '9px 12px', borderRadius: 8,
              border: '1px solid var(--border)', fontSize: 13.5, color: 'var(--fg)',
              outline: 'none', background: 'var(--surface)', boxSizing: 'border-box',
              transition: 'border-color 150ms', fontFamily: 'var(--font-mono)',
            }}
            onFocus={(e) => { e.target.style.borderColor = 'var(--primary)' }}
            onBlur={(e)  => { e.target.style.borderColor = 'var(--border)' }}
          />
          <p style={{ fontSize: 11.5, color: 'var(--muted-2)', marginTop: 5 }}>
            Codes are 8 characters, e.g. <span style={{ fontFamily: 'var(--font-mono)' }}>ABCD1234</span>
          </p>
        </div>

        {/* Info banner */}
        <div style={{
          display: 'flex', alignItems: 'flex-start', gap: 10,
          padding: '10px 12px', borderRadius: 8,
          background: 'var(--surface-2)', border: '1px solid var(--border)',
        }}>
          <AlertCircle size={14} color="var(--muted-2)" strokeWidth={1.8} style={{ marginTop: 1, flexShrink: 0 }} />
          <span style={{ fontSize: 12, color: 'var(--muted)', lineHeight: 1.5 }}>
            You can only join workspaces where you&apos;ve been invited. Links expire after 7 days.
          </span>
        </div>
      </div>

      {/* ── Footer ─────────────────────────────────────────── */}
      <div style={{
        display: 'flex', justifyContent: 'flex-end', gap: 8,
        padding: '14px 22px', borderTop: '1px solid var(--border)', background: 'var(--surface)',
      }}>
        <button
          onClick={close}
          style={{
            padding: '8px 16px', borderRadius: 8, border: '1px solid var(--border)',
            background: 'var(--surface)', fontSize: 13.5, fontWeight: 500, color: 'var(--muted)', cursor: 'pointer',
            transition: 'background 150ms, color 150ms',
          }}
          onMouseEnter={(e) => {
            const b = e.currentTarget as HTMLButtonElement
            b.style.background = 'var(--surface-2)'; b.style.color = 'var(--fg)'
          }}
          onMouseLeave={(e) => {
            const b = e.currentTarget as HTMLButtonElement
            b.style.background = '#fff'; b.style.color = 'var(--muted)'
          }}
        >
          Cancel
        </button>

        <button
          onClick={handleJoin}
          disabled={!isValid || loading}
          style={{
            display: 'flex', alignItems: 'center', gap: 7, padding: '8px 20px',
            borderRadius: 8, border: 'none', fontSize: 13.5, fontWeight: 600,
            background: isValid && !loading ? 'var(--primary)' : 'var(--surface-3)',
            color: isValid && !loading ? '#fff' : 'var(--muted-2)',
            cursor: isValid && !loading ? 'pointer' : 'not-allowed',
            transition: 'background 150ms',
          }}
          onMouseEnter={(e) => {
            if (isValid && !loading) (e.currentTarget as HTMLButtonElement).style.background = '#126e34'
          }}
          onMouseLeave={(e) => {
            if (isValid && !loading) (e.currentTarget as HTMLButtonElement).style.background = 'var(--primary)'
          }}
        >
          {loading && <Loader2 size={14} className="animate-spin" />}
          {loading ? 'Joining…' : 'Join workspace'}
        </button>
      </div>
    </div>
  )
}
