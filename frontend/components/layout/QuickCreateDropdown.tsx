'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { CheckSquare, FileText, UserPlus, Video, Zap } from 'lucide-react'
import { useModal } from '@/components/layout/modal-context'
import { NewTaskModal } from '@/components/layout/NewTaskModal'
import { useWorkspace } from '@/contexts/workspace-context'

interface QuickCreateDropdownProps {
  /** Called when the dropdown requests it be closed */
  onClose: () => void
}

interface ItemDef {
  icon: React.ReactNode
  label: string
  shortcut?: string
  onClick: () => void
}

export function QuickCreateDropdown({ onClose }: QuickCreateDropdownProps) {
  const { open } = useModal()
  const router = useRouter()
  const { activeWorkspace } = useWorkspace()
  const wsId = activeWorkspace?.id
  const ref = useRef<HTMLDivElement>(null)

  // Close on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose()
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [onClose])

  // Close on Escape
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [onClose])

  // Screens that own their create-modal handle the ?new=1 deep link themselves.
  const go = (page: string, param?: string) => {
    if (wsId) router.push(`/w/${wsId}/${page}${param ? `?${param}` : ''}`)
    onClose()
  }

  const items: ItemDef[] = [
    {
      icon: <CheckSquare size={14} strokeWidth={1.8} />,
      label: 'New task',
      shortcut: 'T',
      onClick: () => { open(<NewTaskModal />); onClose() },
    },
    {
      icon: <FileText size={14} strokeWidth={1.8} />,
      label: 'New document',
      onClick: () => go('docs', 'new=1'),
    },
    {
      icon: <Video size={14} strokeWidth={1.8} />,
      label: 'New meeting',
      onClick: () => go('meetings', 'new=1'),
    },
    {
      icon: <Zap size={14} strokeWidth={1.8} />,
      label: 'New automation',
      onClick: () => go('automation'),
    },
  ]

  return (
    <div
      ref={ref}
      style={{
        position: 'absolute',
        top: 'calc(100% + 6px)',
        right: 0,
        width: 220,
        background: 'var(--surface)',
        border: '1px solid var(--border)',
        borderRadius: 12,
        boxShadow: '0 12px 40px rgba(11,20,16,0.12), 0 4px 12px rgba(11,20,16,0.06)',
        zIndex: 200,
        overflow: 'hidden',
        padding: '6px',
      }}
    >
      {/* Label */}
      <div style={{
        fontSize: 10,
        fontWeight: 600,
        textTransform: 'uppercase',
        letterSpacing: '0.07em',
        color: 'var(--muted-2)',
        padding: '4px 8px 6px',
      }}>
        Quick create
      </div>

      {/* Items */}
      {items.map((item) => (
        <DropdownItem key={item.label} item={item} />
      ))}

      {/* Divider */}
      <div style={{ height: 1, background: 'var(--border)', margin: '4px 0' }} />

      {/* Invite teammate */}
      <DropdownItem
        item={{
          icon: <UserPlus size={14} strokeWidth={1.8} />,
          label: 'Invite teammate',
          onClick: () => go('members', 'invite=1'),
        }}
      />
    </div>
  )
}

function DropdownItem({ item }: { item: ItemDef }) {
  const [hovered, setHovered] = useState(false)
  return (
    <button
      onClick={item.onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 9,
        width: '100%',
        padding: '7px 8px',
        borderRadius: 8,
        background: hovered ? 'var(--surface-2)' : 'transparent',
        border: 'none',
        cursor: 'pointer',
        textAlign: 'left',
        transition: 'background 120ms',
        fontSize: 13,
        color: 'var(--fg-2)',
      }}
    >
      <span style={{ color: 'var(--muted)', display: 'flex', flexShrink: 0 }}>{item.icon}</span>
      <span style={{ flex: 1 }}>{item.label}</span>
      {item.shortcut && (
        <span style={{
          fontSize: 10,
          fontWeight: 600,
          color: 'var(--muted-2)',
          background: 'var(--bg)',
          border: '1px solid var(--border)',
          borderRadius: 4,
          padding: '1px 4px',
          fontFamily: 'var(--font-mono)',
        }}>
          {item.shortcut}
        </span>
      )}
    </button>
  )
}
