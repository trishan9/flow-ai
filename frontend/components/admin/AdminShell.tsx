'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import {
  ArrowLeft,
  BarChart3,
  Bot,
  CreditCard,
  FileDown,
  FileText,
  FolderOpen,
  Layers,
  Menu,
  Plug,
  ScrollText,
  Settings,
  Users,
  Workflow,
  X,
  Zap,
} from 'lucide-react'
import type { User } from '@/types/auth'
import { FlowAIScreen } from '@/components/flowai/Screen'
import { BrandMark } from '@/components/layout/BrandMark'

const MOBILE_BREAKPOINT = 900

interface NavItemDef {
  icon: React.ReactNode
  label: string
  href: string
}

const NAV_SECTIONS: { label: string; items: NavItemDef[] }[] = [
  {
    label: 'Platform',
    items: [
      { icon: <BarChart3 size={15} strokeWidth={1.8} />, label: 'Overview', href: '/admin' },
      { icon: <ScrollText size={15} strokeWidth={1.8} />, label: 'Audit log', href: '/admin/audit' },
      { icon: <FileDown size={15} strokeWidth={1.8} />, label: 'Reports', href: '/admin/reports' },
    ],
  },
  {
    label: 'Directory',
    items: [
      { icon: <Users size={15} strokeWidth={1.8} />, label: 'Users', href: '/admin/users' },
      { icon: <Layers size={15} strokeWidth={1.8} />, label: 'Workspaces', href: '/admin/workspaces' },
      { icon: <FolderOpen size={15} strokeWidth={1.8} />, label: 'Projects', href: '/admin/projects' },
      { icon: <FileText size={15} strokeWidth={1.8} />, label: 'Documents', href: '/admin/documents' },
    ],
  },
  {
    label: 'Operations',
    items: [
      { icon: <Zap size={15} strokeWidth={1.8} />, label: 'Automations', href: '/admin/automations' },
      { icon: <Workflow size={15} strokeWidth={1.8} />, label: 'Templates', href: '/admin/templates' },
      { icon: <Plug size={15} strokeWidth={1.8} />, label: 'Integrations', href: '/admin/integrations' },
      { icon: <CreditCard size={15} strokeWidth={1.8} />, label: 'Billing', href: '/admin/billing' },
    ],
  },
  {
    label: 'Configuration',
    items: [
      { icon: <Bot size={15} strokeWidth={1.8} />, label: 'AI', href: '/admin/ai' },
      { icon: <Settings size={15} strokeWidth={1.8} />, label: 'Settings', href: '/admin/settings' },
    ],
  },
]

function NavItem({ item, active }: { item: NavItemDef; active: boolean }) {
  const router = useRouter()
  const [hovered, setHovered] = useState(false)
  return (
    <button
      onClick={() => router.push(item.href)}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        position: 'relative', display: 'flex', alignItems: 'center', gap: 9, width: '100%',
        padding: '7px 10px', borderRadius: 8,
        background: active ? '#f3eefe' : hovered ? 'var(--surface-2)' : 'transparent',
        border: 'none', cursor: 'pointer', textAlign: 'left', transition: 'background 150ms',
        color: active ? '#7C3AED' : 'var(--fg-2)', fontWeight: active ? 600 : 400,
      }}
    >
      {active && (
        <div style={{ position: 'absolute', left: 0, top: '50%', transform: 'translateY(-50%)', width: 3, height: 18, borderRadius: '0 3px 3px 0', background: '#7C3AED', boxShadow: '0 0 6px rgba(124,58,237,0.5)' }} />
      )}
      <span style={{ color: active ? '#7C3AED' : 'var(--muted)', flexShrink: 0 }}>{item.icon}</span>
      <span style={{ flex: 1, fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.label}</span>
    </button>
  )
}

function AdminSidebar({ user }: { user: User }) {
  const pathname = usePathname()
  const displayName = user.name ?? user.email
  const initials = displayName.split(' ').slice(0, 2).map(p => p[0]?.toUpperCase()).join('')

  return (
    <aside style={{ width: 260, height: '100svh', background: 'var(--surface)', borderRight: '1px solid var(--border)', display: 'flex', flexDirection: 'column', overflow: 'hidden', flexShrink: 0 }}>
      {/* Brand */}
      <div style={{ padding: '16px 12px 12px', display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
        <BrandMark size={30} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 15, fontWeight: 700, letterSpacing: '-0.02em', color: 'var(--fg)', lineHeight: 1.2 }}>FlowAI</div>
          <div style={{ fontSize: 10, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.07em', color: '#7C3AED' }}>Admin panel</div>
        </div>
      </div>

      {/* Back to app */}
      <div style={{ padding: '0 8px 4px', flexShrink: 0 }}>
        <Link
          href="/"
          style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '7px 10px', borderRadius: 8, border: '1px solid var(--border)', fontSize: 12.5, color: 'var(--fg-2)', textDecoration: 'none', background: 'var(--surface)' }}
        >
          <ArrowLeft size={13} strokeWidth={2} color="var(--muted)" />
          Back to workspace
        </Link>
      </div>

      {/* Nav */}
      <nav style={{ flex: 1, overflowY: 'auto', overflowX: 'hidden', padding: '0 8px' }}>
        {NAV_SECTIONS.map(section => (
          <div key={section.label}>
            <div style={{ fontSize: 10, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.07em', color: 'var(--muted-2)', padding: '14px 10px 4px' }}>
              {section.label}
            </div>
            {section.items.map(item => (
              <NavItem key={item.href} item={item} active={pathname === item.href} />
            ))}
          </div>
        ))}
      </nav>

      {/* User footer */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 9, padding: 12, borderTop: '1px solid var(--border)', flexShrink: 0 }}>
        {user.avatar_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={user.avatar_url} alt={displayName} style={{ width: 32, height: 32, borderRadius: '50%', objectFit: 'cover' }} />
        ) : (
          <div style={{ width: 32, height: 32, borderRadius: '50%', background: '#7C3AED', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: 12, fontWeight: 700 }}>
            {initials}
          </div>
        )}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--fg)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{displayName}</div>
          <div style={{ fontSize: 11, color: 'var(--muted-2)' }}>Superadmin</div>
        </div>
      </div>
    </aside>
  )
}

/** Two-column admin shell: fixed sidebar + scrollable content, with the same
 * off-canvas drawer behaviour as the workspace AppShell below 900px. */
export function AdminShell({ user, children }: { user: User; children: React.ReactNode }) {
  const pathname = usePathname()
  const [isMobile, setIsMobile] = useState(false)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const mq = window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT - 1}px)`)
    const apply = () => setIsMobile(mq.matches)
    apply()
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [])

  useEffect(() => { setOpen(false) }, [pathname])

  const content = (
    <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0, minHeight: 0, flex: 1, overflow: 'hidden' }}>
      <FlowAIScreen>{children}</FlowAIScreen>
    </div>
  )

  if (!isMobile) {
    return (
      <div style={{ display: 'grid', gridTemplateColumns: '260px 1fr', height: '100svh', background: 'var(--surface)', overflow: 'hidden' }}>
        <AdminSidebar user={user} />
        {content}
      </div>
    )
  }

  return (
    <div style={{ height: '100svh', background: 'var(--surface)', overflow: 'hidden', position: 'relative', display: 'flex', flexDirection: 'column' }}>
      <div style={{ height: 48, flexShrink: 0, background: 'var(--surface)', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: 10, padding: '0 12px' }}>
        <button
          onClick={() => setOpen(true)}
          aria-label="Open menu"
          style={{ width: 36, height: 36, borderRadius: 9, background: 'transparent', border: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
        >
          <Menu size={18} color="var(--fg)" />
        </button>
        <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
          <BrandMark size={22} />
          <span style={{ fontSize: 15, fontWeight: 700, color: 'var(--fg)' }}>FlowAI Admin</span>
        </div>
      </div>

      {content}

      {open && (
        <div onClick={() => setOpen(false)} style={{ position: 'fixed', inset: 0, zIndex: 70, background: 'rgba(11,20,16,0.4)', backdropFilter: 'blur(1px)' }} />
      )}
      <div style={{ position: 'fixed', top: 0, left: 0, zIndex: 80, height: '100svh', transform: open ? 'translateX(0)' : 'translateX(-100%)', transition: 'transform 220ms cubic-bezier(0.4,0,0.2,1)', boxShadow: open ? '4px 0 24px rgba(11,20,16,0.18)' : 'none' }}>
        {open && (
          <button
            onClick={() => setOpen(false)}
            aria-label="Close menu"
            style={{ position: 'absolute', top: 14, right: -46, width: 38, height: 38, borderRadius: 10, background: 'var(--surface)', border: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
          >
            <X size={17} color="var(--fg)" />
          </button>
        )}
        <AdminSidebar user={user} />
      </div>
    </div>
  )
}
