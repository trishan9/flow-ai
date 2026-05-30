'use client'

import { useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import {
  Bell,
  CreditCard,
  LogOut,
  Moon,
  Settings,
  ShieldCheck,
  Sun,
  User,
  UserPlus,
} from 'lucide-react'
import { useModal } from '@/components/layout/modal-context'
import { useWorkspace } from '@/contexts/workspace-context'
import { SignOutModal } from '@/components/modals/SignOutModal'
import { InviteModal } from '@/components/flowai/modals'
import { useTheme } from '@/lib/theme'
import { useI18n } from '@/lib/i18n'
import type { User as UserType } from '@/types/auth'

interface UserDropdownProps {
  user: UserType
  onClose: () => void
}

function avColor(name: string): string {
  const palette = [
    '#6366f1', '#0ea5e9', '#10b981', '#f59e0b',
    '#ef4444', '#ec4899', '#8b5cf6', '#14b8a6', '#f97316',
  ]
  let hash = 0
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash)
  }
  return palette[Math.abs(hash) % palette.length]
}

export function UserDropdown({ user, onClose }: UserDropdownProps) {
  const router = useRouter()
  const { open } = useModal()
  const { activeWorkspace } = useWorkspace()
  const wsId = activeWorkspace?.id
  const wsHref = (href: string) => (wsId ? `/w/${wsId}${href}` : href)
  const { theme, setTheme } = useTheme()
  const { lang, setLang } = useI18n()
  const dropdownRef = useRef<HTMLDivElement>(null)

  // A clear, full-width segmented control with icon + text labels. Reads far
  // better than the old cramped icon-only right-aligned toggles: each choice is
  // legible, obviously tappable, and the active state is unmistakable.
  const Segmented = ({ label, value, onChange, options }: {
    label: string
    value: string
    onChange: (key: string) => void
    options: { key: string; icon?: React.ReactNode; text: string }[]
  }) => (
    <div>
      <div style={{ fontSize: 10.5, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 6 }}>{label}</div>
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${options.length}, 1fr)`, background: 'var(--surface-2)', border: '1px solid var(--border)', borderRadius: 8, padding: 3, gap: 3 }}>
        {options.map(o => {
          const active = o.key === value
          return (
            <button key={o.key} type="button" onClick={() => onChange(o.key)} aria-pressed={active}
              style={{
                display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                height: 30, borderRadius: 6, border: 'none', cursor: 'pointer',
                fontSize: 12.5, fontWeight: 600,
                background: active ? 'var(--surface)' : 'transparent',
                color: active ? 'var(--fg)' : 'var(--muted)',
                boxShadow: active ? 'var(--shadow-sm)' : 'none',
                transition: 'background 120ms, color 120ms',
              }}>
              {o.icon}{o.text}
            </button>
          )
        })}
      </div>
    </div>
  )

  const displayName = user.name ?? user.email
  const initials = displayName
    .split(' ')
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('')

  const avatarBg = avColor(displayName)

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        onClose()
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [onClose])

  const handleSignOut = () => {
    onClose()
    open(<SignOutModal />)
  }

  const menuItem = (icon: React.ReactNode, label: string, onClick?: () => void) => (
    <button
      key={label}
      onClick={() => {
        onClose()
        onClick?.()
      }}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        width: '100%',
        padding: '7px 12px',
        background: 'transparent',
        border: 'none',
        cursor: 'pointer',
        fontSize: 13,
        color: 'var(--fg-2)',
        textAlign: 'left',
        transition: 'background 150ms',
        borderRadius: 0,
      }}
      onMouseEnter={(e) => {
        (e.currentTarget as HTMLButtonElement).style.background = 'var(--surface-2)'
      }}
      onMouseLeave={(e) => {
        (e.currentTarget as HTMLButtonElement).style.background = 'transparent'
      }}
    >
      {icon}
      {label}
    </button>
  )

  return (
    <div
      ref={dropdownRef}
      style={{
        position: 'absolute',
        bottom: '100%',
        left: 8,
        // Fixed width (its expanded width) so the panel stays usable when the
        // sidebar is collapsed to a 68px rail rather than squashing to ~52px.
        width: 244,
        marginBottom: 6,
        background: 'var(--surface)',
        border: '1px solid var(--border)',
        borderRadius: 12,
        boxShadow: '0 12px 40px rgba(11,20,16,0.12), 0 4px 12px rgba(11,20,16,0.06)',
        zIndex: 100,
        overflow: 'hidden',
      }}
    >
      {/* User info header */}
      <div
        style={{
          padding: '12px',
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          borderBottom: '1px solid var(--border)',
        }}
      >
        <div style={{ position: 'relative', flexShrink: 0 }}>
          {user.avatar_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={user.avatar_url}
              alt={displayName}
              style={{ width: 36, height: 36, borderRadius: '50%', objectFit: 'cover' }}
            />
          ) : (
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: '50%',
                background: avatarBg,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#fff',
                fontSize: 13,
                fontWeight: 700,
              }}
            >
              {initials}
            </div>
          )}
          <div
            style={{
              position: 'absolute',
              bottom: 1,
              right: 1,
              width: 9,
              height: 9,
              borderRadius: '50%',
              background: '#22c55e',
              border: '1.5px solid var(--surface)',
            }}
          />
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div
            style={{
              fontSize: 13,
              fontWeight: 600,
              color: 'var(--fg)',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {displayName}
          </div>
          <div
            style={{
              fontSize: 11.5,
              color: 'var(--muted-2)',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {user.email}
          </div>
        </div>
      </div>

      {/* Preferences: appearance + language */}
      <div style={{ padding: '10px 12px', borderBottom: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 10 }}>
        <Segmented
          label="Appearance"
          value={theme}
          onChange={(k) => setTheme(k as 'light' | 'dark')}
          options={[
            { key: 'light', icon: <Sun size={13} />, text: 'Light' },
            { key: 'dark', icon: <Moon size={13} />, text: 'Dark' },
          ]}
        />
        <Segmented
          label="Language"
          value={lang}
          onChange={(k) => setLang(k as 'en' | 'ne')}
          options={[
            { key: 'en', text: 'English' },
            { key: 'ne', text: 'नेपाली' },
          ]}
        />
      </div>

      {/* Menu items */}
      <div style={{ padding: '4px 0' }}>
        {menuItem(<User size={14} strokeWidth={1.8} color="var(--muted)" />, 'Profile', () => router.push(wsHref('/profile')))}
        {menuItem(<Bell size={14} strokeWidth={1.8} color="var(--muted)" />, 'Notifications', () => router.push(wsHref('/inbox')))}
        {menuItem(<Settings size={14} strokeWidth={1.8} color="var(--muted)" />, 'Settings', () => router.push(wsHref('/settings')))}
        {menuItem(<UserPlus size={14} strokeWidth={1.8} color="var(--muted)" />, 'Invite teammates', () => open(<InviteModal />))}
        {menuItem(<CreditCard size={14} strokeWidth={1.8} color="var(--muted)" />, 'Billing', () => router.push(wsHref('/billing')))}
        {user.is_superadmin &&
          menuItem(<ShieldCheck size={14} strokeWidth={1.8} color="#7C3AED" />, 'Admin panel', () => router.push('/admin'))}
      </div>

      {/* Sign out */}
      <div style={{ borderTop: '1px solid var(--border)', padding: '4px 0' }}>
        <button
          onClick={handleSignOut}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            width: '100%',
            padding: '7px 12px',
            background: 'transparent',
            border: 'none',
            cursor: 'pointer',
            fontSize: 13,
            color: '#ef4444',
            textAlign: 'left',
            transition: 'background 150ms',
          }}
          onMouseEnter={(e) => {
            (e.currentTarget as HTMLButtonElement).style.background = 'var(--danger-soft)'
          }}
          onMouseLeave={(e) => {
            (e.currentTarget as HTMLButtonElement).style.background = 'transparent'
          }}
        >
          <LogOut size={14} strokeWidth={1.8} />
          Sign out
        </button>
      </div>
    </div>
  )
}
