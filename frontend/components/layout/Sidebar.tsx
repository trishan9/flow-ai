'use client'

import { useEffect, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { ChevronDown, PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import type { User } from '@/types/auth'
import { getSummary } from '@/lib/api/dashboard'
import { listNotifications } from '@/lib/api/notifications'
import { useWorkspace } from '@/contexts/workspace-context'
import { useSidebarLayout, type SidebarSectionKey } from '@/lib/sidebar-layout'
import { SECTION_NAV, NAV_KEY, orderItems, type NavItemDef } from '@/lib/sidebar-nav'
import { usePermissions } from '@/contexts/permissions'
import { useModal } from '@/components/layout/modal-context'
import { BrandMark } from '@/components/layout/BrandMark'
import { useI18n } from '@/lib/i18n'
import { WorkspaceSwitcherPanel } from '@/components/layout/WorkspaceSwitcherPanel'
import { WorkspaceAvatar } from '@/components/flowai/workspace-icon'
import { UserDropdown } from '@/components/layout/UserDropdown'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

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

// Nav definitions (SECTION_NAV, NAV_KEY) and the item-ordering helper live in
// `@/lib/sidebar-nav` so the Settings → Preferences editor can share them.

// ---------------------------------------------------------------------------
// SidebarItem
// ---------------------------------------------------------------------------

function SidebarItem({ item, active, collapsed = false }: { item: NavItemDef; active: boolean; collapsed?: boolean }) {
  const router = useRouter()
  const [hovered, setHovered] = useState(false)

  return (
    <button
      onClick={() => router.push(item.href)}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      title={collapsed ? item.label : undefined}
      aria-label={collapsed ? item.label : undefined}
      style={{
        position: 'relative',
        display: 'flex',
        alignItems: 'center',
        justifyContent: collapsed ? 'center' : 'flex-start',
        gap: collapsed ? 0 : 9,
        width: '100%',
        padding: collapsed ? '9px 0' : '7px 10px',
        borderRadius: 8,
        background: active ? 'var(--primary-soft)' : hovered ? 'var(--surface-2)' : 'transparent',
        border: 'none',
        cursor: 'pointer',
        textAlign: 'left',
        transition: 'background 150ms',
        color: active ? 'var(--primary)' : 'var(--fg-2)',
        fontWeight: active ? 600 : 400,
      }}
    >
      {/* Active indicator */}
      {active && (
        <div
          style={{
            position: 'absolute',
            left: 0,
            top: '50%',
            transform: 'translateY(-50%)',
            width: 3,
            height: 18,
            borderRadius: '0 3px 3px 0',
            background: 'var(--primary)',
            boxShadow: '0 0 6px rgba(21,128,61,0.5)',
          }}
        />
      )}

      {/* Icon */}
      <span style={{ color: active ? 'var(--primary)' : 'var(--muted)', flexShrink: 0 }}>
        {item.icon}
      </span>

      {/* Label */}
      {!collapsed && <span
        style={{
          flex: 1,
          fontSize: 13,
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
        }}
      >
        {item.label}
      </span>}

      {/* Count badge */}
      {!collapsed && item.count !== undefined && (
        <span
          style={{
            fontSize: 10.5,
            fontWeight: 600,
            padding: '1px 5px',
            borderRadius: 999,
            background: active ? 'var(--primary)' : 'var(--surface-3)',
            color: active ? '#fff' : 'var(--muted)',
          }}
        >
          {item.count}
        </span>
      )}
    </button>
  )
}

// ---------------------------------------------------------------------------
// Section label
// ---------------------------------------------------------------------------

function SectionLabel({ label }: { label: string }) {
  return (
    <div
      style={{
        fontSize: 10,
        fontWeight: 600,
        textTransform: 'uppercase',
        letterSpacing: '0.07em',
        color: 'var(--muted-2)',
        padding: '14px 10px 4px',
      }}
    >
      {label}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Sidebar
// ---------------------------------------------------------------------------

interface SidebarProps {
  user: User
  collapsed?: boolean
  onToggleCollapsed?: () => void
}

/** Section separator used in place of a text label on the collapsed rail. */
function RailDivider() {
  return <div style={{ height: 1, background: 'var(--surface-3)', margin: '8px 10px' }} />
}

export function Sidebar({ user, collapsed = false, onToggleCollapsed }: SidebarProps) {
  const { has: canView } = usePermissions()
  const { t } = useI18n()
  const { layout } = useSidebarLayout(user.id ?? '')
  const pathname = usePathname()
  const router = useRouter()
  const { activeWorkspace, activeProject } = useWorkspace()
  const wsId = activeWorkspace?.id
  const navHref = (href: string) => (wsId ? `/w/${wsId}${href}` : href)
  const [switcherOpen, setSwitcherOpen] = useState(false)
  const [userDropdownOpen, setUserDropdownOpen] = useState(false)

  // Live nav badges: open tasks, decisions, unread notifications. Re-fetched on
  // workspace switch and on route change (cheap summary endpoint).
  const [counts, setCounts] = useState<Record<string, number>>({})
  useEffect(() => {
    if (!wsId) return
    let alive = true
    Promise.allSettled([getSummary(wsId), listNotifications(wsId)]).then(([s, n]) => {
      if (!alive) return
      const next: Record<string, number> = {}
      if (s.status === 'fulfilled') {
        next['/tasks'] = s.value.tasks_total - s.value.tasks_completed
        next['/decisions'] = s.value.decisions_count
      }
      if (n.status === 'fulfilled') next['/inbox'] = n.value.filter(x => !x.is_read).length
      setCounts(next)
    })
    return () => { alive = false }
  }, [wsId, pathname])

  const displayName = user.name ?? user.email
  const initials = displayName
    .split(' ')
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('')
  const avatarBg = avColor(displayName)

  const planLabel = activeWorkspace?.plan ?? 'Free'
  const wsColor = activeWorkspace?.color ?? 'var(--primary)'

  return (
    <aside
      style={{
        width: collapsed ? 68 : 260,
        height: '100svh',
        background: 'var(--surface)',
        borderRight: '1px solid var(--border)',
        boxShadow: '1px 0 0 0 rgba(11,20,16,0.02)',
        display: 'flex',
        flexDirection: 'column',
        // Collapsed, the rail is only 68px - the workspace switcher and user
        // dropdown are wider than that, so they must be allowed to overflow it.
        overflow: collapsed ? 'visible' : 'hidden',
        flexShrink: 0,
        position: 'relative',
        zIndex: collapsed ? 30 : undefined,
      }}
    >
      {/* ── Brand section ─────────────────────────────────── */}
      <div
        style={{
          padding: collapsed ? '14px 0 10px' : '16px 12px 12px',
          display: 'flex',
          flexDirection: collapsed ? 'column' : 'row',
          alignItems: 'center',
          justifyContent: collapsed ? 'center' : 'flex-start',
          gap: 8,
          flexShrink: 0,
        }}
      >
        {/* Logo (+ wordmark when expanded) - always the brand, never a toggle. */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, flex: collapsed ? undefined : 1 }}>
          <BrandMark size={30} style={{ margin: 1 }} />
          {!collapsed && (
            <span
              style={{
                fontSize: 15,
                fontWeight: 700,
                letterSpacing: '-0.02em',
                color: 'var(--fg)',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              FlowAI
            </span>
          )}
        </div>

        {/* Dedicated collapse / expand toggle - always visible, no hover magic. */}
        {onToggleCollapsed && (
          <button
            onClick={onToggleCollapsed}
            title={`${collapsed ? t('sidebar.expand') : t('sidebar.collapse')}  (Ctrl+B)`}
            aria-label={collapsed ? t('sidebar.expand') : t('sidebar.collapse')}
            style={{
              width: collapsed ? 34 : 28,
              height: collapsed ? 34 : 28,
              borderRadius: 8,
              flexShrink: 0,
              cursor: 'pointer',
              border: '1px solid var(--border)',
              background: 'transparent',
              color: 'var(--muted)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              transition: 'background 140ms, border-color 140ms, color 140ms',
            }}
            onMouseEnter={(e) => {
              const b = e.currentTarget as HTMLButtonElement
              b.style.background = '#f3f6f4'; b.style.borderColor = 'var(--border-strong)'; b.style.color = 'var(--fg-2)'
            }}
            onMouseLeave={(e) => {
              const b = e.currentTarget as HTMLButtonElement
              b.style.background = 'transparent'; b.style.borderColor = 'var(--border)'; b.style.color = 'var(--muted)'
            }}
          >
            {collapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={16} />}
          </button>
        )}
      </div>

      {/* ── Workspace + Project Switcher ───────────────────── */}
      <div style={{ padding: '0 8px 8px', flexShrink: 0, position: 'relative' }}>
        <button
          onClick={() => setSwitcherOpen((o) => !o)}
          style={{
            width: '100%',
            border: '1px solid var(--border)',
            borderRadius: 10,
            background: 'var(--surface)',
            cursor: 'pointer',
            textAlign: 'left',
            padding: 0,
            overflow: 'hidden',
            transition: 'border-color 150ms, box-shadow 150ms',
          }}
          onMouseEnter={(e) => {
            const btn = e.currentTarget as HTMLButtonElement
            btn.style.borderColor = 'var(--border-strong)'
            btn.style.boxShadow = '0 1px 4px rgba(11,20,16,0.06)'
          }}
          onMouseLeave={(e) => {
            const btn = e.currentTarget as HTMLButtonElement
            btn.style.borderColor = 'var(--border)'
            btn.style.boxShadow = 'none'
          }}
        >
          {/* Workspace row */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: collapsed ? 0 : 8,
              justifyContent: collapsed ? 'center' : 'flex-start',
              padding: collapsed ? '8px 0 7px' : '8px 10px 7px',
            }}
          >
            {/* Workspace avatar */}
            {activeWorkspace
              ? <WorkspaceAvatar ws={{ ...activeWorkspace, color: wsColor }} size={20} radius={5} />
              : <div style={{ width: 20, height: 20, borderRadius: 5, background: wsColor, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: 10, fontWeight: 700, flexShrink: 0 }}>W</div>}

            {!collapsed && <span
              style={{
                flex: 1,
                fontSize: 12,
                fontWeight: 700,
                color: 'var(--fg)',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {activeWorkspace?.name ?? t('sidebar.noWorkspace')}
            </span>}

            {!collapsed && <ChevronDown
              size={13}
              strokeWidth={2}
              color="var(--muted-2)"
              style={{
                transition: 'transform 200ms',
                transform: switcherOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                flexShrink: 0,
              }}
            />}
          </div>

          {/* Project row - hidden on the collapsed rail (workspace avatar only). */}
          {!collapsed && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '6px 10px 8px',
                borderTop: '1px dashed var(--border)',
              }}
            >
              <div
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: '50%',
                  background: activeProject?.color ?? 'var(--primary)',
                  flexShrink: 0,
                }}
              />
              <span
                style={{
                  flex: 1,
                  fontSize: 11.5,
                  color: 'var(--fg-2)',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {activeProject?.name ?? t('sidebar.allProjects')}
              </span>
              <span
                style={{
                  fontSize: 10,
                  fontWeight: 600,
                  color: 'var(--primary)',
                  background: 'var(--primary-soft)',
                  padding: '1px 5px',
                  borderRadius: 4,
                }}
              >
                {planLabel}
              </span>
            </div>
          )}
        </button>

        {/* Switcher panel */}
        {switcherOpen && (
          <WorkspaceSwitcherPanel onClose={() => setSwitcherOpen(false)} />
        )}
      </div>

      {/* ── Navigation ────────────────────────────────────── */}
      <nav
        style={{
          flex: 1,
          overflowY: 'auto',
          overflowX: 'hidden',
          padding: '0 8px',
        }}
      >
        {/* Sections render in the user's chosen order, skipping any they've hidden
            (Settings → Preferences). Hidden sections stay reachable via ⌘K and the
            profile menu, so nothing becomes unreachable. */}
        {layout.order
          .filter((key: SidebarSectionKey) => !layout.hidden.includes(key))
          .map((key: SidebarSectionKey) => {
            const { items, labelKey } = SECTION_NAV[key]
            // Apply the user's per-item order, then drop items they've hidden or
            // that their role can't view.
            const visible = orderItems(items, layout.itemOrder[key])
              .filter((item: NavItemDef) => !layout.itemHidden.includes(item.href))
              .filter((item: NavItemDef) => !item.perm || canView(item.perm))
            if (visible.length === 0) return null
            return (
              <div key={key}>
                {collapsed ? <RailDivider /> : <SectionLabel label={t(labelKey)} />}
                {visible.map((item) => {
                  const href = navHref(item.href)
                  const count = counts[item.href]
                  return <SidebarItem key={item.href} item={{ ...item, href, label: t(NAV_KEY[item.href] ?? '', item.label), count: count || undefined }} active={pathname === href} collapsed={collapsed} />
                })}
              </div>
            )
          })}
      </nav>

      {/* ── User footer ────────────────────────────────────── */}
      <div style={{ position: 'relative', flexShrink: 0 }}>
        {/* User dropdown */}
        {userDropdownOpen && (
          <UserDropdown user={user} onClose={() => setUserDropdownOpen(false)} />
        )}

        <button
          onClick={() => setUserDropdownOpen((o) => !o)}
          title={collapsed ? displayName : undefined}
          style={{
            width: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: collapsed ? 'center' : 'flex-start',
            gap: collapsed ? 0 : 9,
            padding: collapsed ? '12px 0' : 12,
            background: userDropdownOpen ? 'var(--surface-2)' : 'transparent',
            border: 'none',
            borderTop: '1px solid var(--border)',
            cursor: 'pointer',
            textAlign: 'left',
            transition: 'background 150ms',
          } as React.CSSProperties}
          onMouseEnter={(e) => {
            if (!userDropdownOpen) (e.currentTarget as HTMLButtonElement).style.background = 'var(--surface-2)'
          }}
          onMouseLeave={(e) => {
            if (!userDropdownOpen) (e.currentTarget as HTMLButtonElement).style.background = 'transparent'
          }}
        >
          {/* Avatar */}
          <div style={{ position: 'relative', flexShrink: 0 }}>
            {user.avatar_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={user.avatar_url}
                alt={displayName}
                style={{ width: 32, height: 32, borderRadius: '50%', objectFit: 'cover' }}
              />
            ) : (
              <div
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: '50%',
                  background: avatarBg,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#fff',
                  fontSize: 12,
                  fontWeight: 700,
                }}
              >
                {initials}
              </div>
            )}
            {/* Status dot */}
            <div
              style={{
                position: 'absolute',
                bottom: 1,
                right: 1,
                width: 8,
                height: 8,
                borderRadius: '50%',
                background: '#22c55e',
                border: '1.5px solid #fff',
              }}
            />
          </div>

          {/* Name + email - hidden on the collapsed rail (avatar only). */}
          {!collapsed && (
            <div style={{ flex: 1, minWidth: 0 }}>
              <div
                style={{
                  fontSize: 13.5,
                  fontWeight: 600,
                  color: 'var(--fg)',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                  lineHeight: 1.3,
                }}
              >
                {user.name ?? user.email}
              </div>
              {user.name && (
                <div
                  style={{
                    fontSize: 12,
                    color: 'var(--muted-2)',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {user.email}
                </div>
              )}
            </div>
          )}
        </button>
      </div>
    </aside>
  )
}
