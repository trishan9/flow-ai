'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { LogOut, Loader2 } from 'lucide-react'
import { useModal } from '@/components/layout/modal-context'
import { logoutAction } from '@/lib/api/auth'

export function SignOutModal() {
  const { close } = useModal()
  const router = useRouter()
  const [loading, setLoading] = useState(false)

  const doSignOut = async () => {
    setLoading(true)
    try {
      await logoutAction()
      close()
      router.push('/login')
    } catch {
      router.push('/login')
    }
  }

  return (
    <div style={{ width: 380 }}>
      {/* Header */}
      <div style={{ padding: '28px 28px 20px', textAlign: 'center' }}>
        <div style={{
          width: 52, height: 52, borderRadius: 14,
          background: 'var(--danger-soft)', border: '1px solid color-mix(in oklch, var(--danger) 38%, transparent)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          margin: '0 auto 16px',
        }}>
          <LogOut size={22} color="#ef4444" strokeWidth={1.8} />
        </div>
        <h2 style={{ fontSize: 17, fontWeight: 700, color: 'var(--fg)', margin: '0 0 8px', letterSpacing: '-0.02em' }}>
          Sign out of FlowAI?
        </h2>
        <p style={{ fontSize: 13.5, color: 'var(--muted)', margin: 0, lineHeight: 1.5 }}>
          You&apos;ll be returned to the login page. Any unsaved work will be lost.
        </p>
      </div>

      {/* Footer */}
      <div style={{
        padding: '16px 28px 24px',
        display: 'flex',
        gap: 10,
        justifyContent: 'center',
      }}>
        <button
          onClick={close}
          style={{
            flex: 1,
            height: 40,
            borderRadius: 10,
            border: '1px solid var(--border)',
            background: 'var(--surface)',
            fontSize: 14,
            fontWeight: 500,
            color: 'var(--fg-2)',
            cursor: 'pointer',
            transition: 'background 150ms, border-color 150ms',
          }}
          onMouseEnter={(e) => {
            const b = e.currentTarget as HTMLButtonElement
            b.style.background = 'var(--surface-2)'
            b.style.borderColor = 'var(--border-strong)'
          }}
          onMouseLeave={(e) => {
            const b = e.currentTarget as HTMLButtonElement
            b.style.background = '#fff'
            b.style.borderColor = 'var(--border)'
          }}
        >
          Stay
        </button>
        <button
          onClick={doSignOut}
          disabled={loading}
          style={{
            flex: 1,
            height: 40,
            borderRadius: 10,
            border: 'none',
            background: loading ? '#fca5a5' : '#ef4444',
            fontSize: 14,
            fontWeight: 600,
            color: '#fff',
            cursor: loading ? 'not-allowed' : 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
            transition: 'background 150ms',
          }}
          onMouseEnter={(e) => {
            if (!loading) (e.currentTarget as HTMLButtonElement).style.background = '#dc2626'
          }}
          onMouseLeave={(e) => {
            if (!loading) (e.currentTarget as HTMLButtonElement).style.background = '#ef4444'
          }}
        >
          {loading ? <Loader2 size={16} className="animate-spin" /> : <LogOut size={15} strokeWidth={2} />}
          Sign out
        </button>
      </div>
    </div>
  )
}
