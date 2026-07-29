'use client'

import { useEffect, useRef, useState, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import {
  Bell, Search, HelpCircle, Plus, ArrowRight, BookOpen, MessageSquare,
  Keyboard, Sparkles, X, LifeBuoy,
} from 'lucide-react'
import { useWorkspace } from '@/contexts/workspace-context'
import { useModal } from '@/components/layout/modal-context'
import { CommandPalette } from '@/components/layout/CommandPalette'
import { NewTaskModal } from '@/components/layout/NewTaskModal'
import { useCurrentUser } from '@/contexts/current-user'
import { useI18n } from '@/lib/i18n'
import { listNotifications, markAllRead, type Notification } from '@/lib/api/notifications'
import { shortcutGroups, isTypingTarget } from '@/lib/shortcuts'

function useClickOutside(onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const onDoc = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) onClose() }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [onClose])
  return ref
}

/* ── Greeting + live clock (home only) ── */
function Greeting({ name, tz }: { name: string; tz: string }) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => { const id = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(id) }, [])
  let date = '', clock = '', hour = now.getHours()
  try {
    date = new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'long', month: 'long', day: 'numeric' }).format(now)
    clock = new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', minute: '2-digit', hour12: true }).format(now)
    hour = Number(new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', hour12: false }).format(now))
  } catch { date = now.toDateString(); clock = now.toLocaleTimeString() }
  const { t } = useI18n()
  const greeting = hour < 12 ? t('greeting.morning') : hour < 18 ? t('greeting.afternoon') : t('greeting.evening')
  return (
    <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, minWidth: 0 }}>
      {/* Time-derived text differs between SSR and hydration (server vs client
          clock/hour); suppress the mismatch so React silently keeps the client
          value instead of logging a hydration error. */}
      <span suppressHydrationWarning style={{ fontSize: 15, fontWeight: 600, letterSpacing: '-0.015em', color: 'var(--fg)', whiteSpace: 'nowrap' }}>
        {greeting}{name ? `, ${name.split(' ')[0]}` : ''}
      </span>
      <span suppressHydrationWarning className="tb-greeting-meta" style={{ fontSize: 12, color: 'var(--muted)', whiteSpace: 'nowrap' }}>{date} · {clock}</span>
    </div>
  )
}

/* ── Notifications bell + dropdown (real) ── */
function NotificationsBell() {
  const router = useRouter()
  const { activeWorkspace } = useWorkspace()
  const wsId = activeWorkspace?.id
  const [open, setOpen] = useState(false)
  const [items, setItems] = useState<Notification[]>([])
  const ref = useClickOutside(useCallback(() => setOpen(false), []))

  const load = useCallback(() => {
    if (!wsId) return
    listNotifications(wsId).then(setItems).catch(() => setItems([]))
  }, [wsId])
  useEffect(() => { load() }, [load])
  // Light polling so the badge stays fresh.
  useEffect(() => { const id = setInterval(load, 30000); return () => clearInterval(id) }, [load])

  const unread = items.filter(n => !n.is_read).length
  const rel = (iso: string) => {
    const m = Math.floor((Date.now() - new Date(iso).getTime()) / 60000)
    if (m < 1) return 'just now'; if (m < 60) return `${m}m ago`
    const h = Math.floor(m / 60); if (h < 24) return `${h}h ago`
    const d = Math.floor(h / 24); return d === 1 ? 'Yesterday' : `${d}d ago`
  }
  const onMarkAll = async () => { if (!wsId) return; await markAllRead(wsId); load() }

  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button onClick={() => setOpen(o => !o)} title="Notifications"
        aria-label={unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'}
        aria-haspopup="menu" aria-expanded={open} style={topBtn}>
        <div style={{ position: 'relative', display: 'flex' }}>
          <Bell size={16} strokeWidth={1.8} color="var(--muted)" />
          {unread > 0 && (
            <span style={{ position: 'absolute', top: -6, right: -7, minWidth: 16, height: 16, borderRadius: 999,
              background: '#ef4444', border: '2px solid #fff', display: 'flex', alignItems: 'center', justifyContent: 'center',
              color: '#fff', fontSize: 9, fontWeight: 700, padding: '0 3px' }}>{unread > 9 ? '9+' : unread}</span>
          )}
        </div>
      </button>
      {open && (
        <div style={{ ...popStyle, width: 360 }}>
          <div style={{ padding: '10px 12px 8px', display: 'flex', alignItems: 'center', gap: 8, borderBottom: '1px solid var(--border)' }}>
            <span style={{ fontSize: 13, fontWeight: 600 }}>Notifications</span>
            {unread > 0 && <span style={{ fontSize: 10.5, fontWeight: 600, padding: '1px 6px', borderRadius: 999, background: 'var(--danger-soft)', color: '#ef4444', border: '1px solid color-mix(in oklch, var(--danger) 38%, transparent)' }}>{unread} new</span>}
            <span style={{ flex: 1 }} />
            {unread > 0 && <button onClick={onMarkAll} style={{ fontSize: 11.5, color: 'var(--primary)', fontWeight: 500, cursor: 'pointer', background: 'none', border: 'none' }}>Mark all read</button>}
          </div>
          <div style={{ maxHeight: 360, overflowY: 'auto' }}>
            {items.length === 0 && <div style={{ padding: '28px 12px', textAlign: 'center', fontSize: 12.5, color: 'var(--muted-2)' }}>You&apos;re all caught up.</div>}
            {items.slice(0, 8).map((n, i) => (
              <div key={n.id} style={{ display: 'flex', alignItems: 'flex-start', gap: 10, padding: '10px 12px',
                background: n.is_read ? 'transparent' : '#f3faf5', borderBottom: i < Math.min(items.length, 8) - 1 ? '1px solid var(--surface-3)' : 'none' }}>
                <div style={{ width: 30, height: 30, borderRadius: 8, flexShrink: 0, background: 'var(--primary-soft)', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Sparkles size={13} />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 12.5, lineHeight: 1.35, color: 'var(--fg)', fontWeight: 500 }}>{n.title}</div>
                  {n.body && <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 1 }}>{n.body}</div>}
                  <div style={{ fontSize: 11, color: 'var(--muted-2)', marginTop: 3 }}>{rel(n.created_at)}</div>
                </div>
                {!n.is_read && <span style={{ width: 7, height: 7, borderRadius: 999, background: 'var(--primary)', marginTop: 6, flexShrink: 0 }} />}
              </div>
            ))}
          </div>
          <div style={{ padding: '8px 12px', borderTop: '1px solid var(--border)' }}>
            <button onClick={() => { setOpen(false); router.push(wsId ? `/w/${wsId}/inbox` : '/inbox') }}
              style={{ width: '100%', fontSize: 12.5, color: 'var(--primary)', fontWeight: 500, textAlign: 'center', cursor: 'pointer', background: 'none', border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}>
              Open full inbox <ArrowRight size={12} strokeWidth={2.5} />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

/** One <kbd> chip per key, so combos render as e.g. [Ctrl]+[K] with no glyph tofu. */
function KbdKeys({ keys }: { keys: string[] }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
      {keys.map((k, i) => (
        <span key={i} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
          {i > 0 && <span style={{ fontSize: 11, color: 'var(--muted-2)' }}>+</span>}
          <kbd style={{ fontSize: 11.5, fontWeight: 600, minWidth: 22, textAlign: 'center', padding: '2px 7px', borderRadius: 6, border: '1px solid var(--border)', borderBottomWidth: 2, background: 'var(--surface-2)', color: 'var(--fg)', fontFamily: 'var(--font-mono)', lineHeight: 1.5 }}>{k}</kbd>
        </span>
      ))}
    </span>
  )
}

function ShortcutsModal() {
  const { close } = useModal()
  const groups = shortcutGroups()
  return (
    <div style={{ width: 460, maxWidth: '92vw', background: 'var(--surface)', borderRadius: 12, overflow: 'hidden' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '16px 20px 8px' }}>
        <Keyboard size={16} color="var(--primary)" />
        <span style={{ fontSize: 15, fontWeight: 700, color: 'var(--fg)', flex: 1 }}>Keyboard shortcuts</span>
        <button onClick={close} aria-label="Close" style={{ ...topBtn, width: 28, height: 28 }}><X size={14} color="var(--muted-2)" /></button>
      </div>
      <div style={{ padding: '0 20px 18px', maxHeight: '70vh', overflowY: 'auto' }}>
        {groups.map(g => (
          <div key={g.title} style={{ marginTop: 14 }}>
            <div style={{ fontSize: 10.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--muted)', marginBottom: 2 }}>{g.title}</div>
            {g.items.map(s => (
              <div key={s.label} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '9px 0', borderTop: '1px solid var(--surface-3)', fontSize: 13, color: 'var(--fg-2)' }}>
                <span style={{ flex: 1 }}>{s.label}</span>
                <KbdKeys keys={s.keys} />
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}

/* ── Help dropdown ── */
function HelpMenu() {
  const router = useRouter()
  const { open: openModal } = useModal()
  const { activeWorkspace } = useWorkspace()
  const wsId = activeWorkspace?.id
  const [open, setOpen] = useState(false)
  const ref = useClickOutside(useCallback(() => setOpen(false), []))
  const item = (icon: React.ReactNode, label: string, onClick: () => void, kbd?: string) => (
    <button onClick={() => { setOpen(false); onClick() }} style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', padding: '8px 12px', border: 'none', background: 'transparent', cursor: 'pointer', textAlign: 'left', fontSize: 13, color: 'var(--fg-2)' }}
      onMouseEnter={e => (e.currentTarget as HTMLElement).style.background = 'var(--surface-2)'}
      onMouseLeave={e => (e.currentTarget as HTMLElement).style.background = 'transparent'}>
      <span style={{ color: 'var(--muted)', display: 'flex' }}>{icon}</span>
      <span style={{ flex: 1 }}>{label}</span>
      {kbd && <span style={{ fontSize: 10, padding: '1px 5px', borderRadius: 4, border: '1px solid var(--border)', color: 'var(--muted-2)', fontFamily: 'var(--font-mono)' }}>{kbd}</span>}
    </button>
  )
  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button onClick={() => setOpen(o => !o)} title="Help" aria-label="Help and resources" aria-haspopup="menu" aria-expanded={open} style={topBtn}><HelpCircle size={16} strokeWidth={1.8} color="var(--muted)" /></button>
      {open && (
        <div style={{ ...popStyle, width: 230, padding: 4 }}>
          {item(<LifeBuoy size={14} />, 'Help center', () => router.push(wsId ? `/w/${wsId}/help` : '/'))}
          {item(<BookOpen size={14} />, 'Workspace docs', () => router.push(wsId ? `/w/${wsId}/docs` : '/'))}
          {item(<MessageSquare size={14} />, 'Contact support', () => window.open('mailto:support@flowai.dev', '_blank'))}
          <div style={{ height: 1, background: 'var(--border)', margin: '4px 0' }} />
          {item(<Keyboard size={14} />, 'Keyboard shortcuts', () => openModal(<ShortcutsModal />), '?')}
        </div>
      )}
    </div>
  )
}

interface TopbarProps { title?: string }

export function Topbar({ title = 'Dashboard' }: TopbarProps) {
  const { open } = useModal()
  const { t } = useI18n()
  // The signed-in user is already in context (seeded server-side), so the greeting
  // renders instantly instead of paying another ~550ms round-trip to /auth/me.
  const { user } = useCurrentUser()
  const isHome = title === 'Home'
  const name = user.name ?? ''
  const tz = user.preferences?.timezone || 'Asia/Kathmandu'

  // Per-page browser-tab titles are handled by Next's metadata API (each route's
  // page.tsx / layout.tsx exports `metadata.title`, composed with the "%s · FlowAI"
  // template in the root layout) - server-rendered, so no flash and no override war
  // with the framework.

  // Global keyboard shortcuts: ⌘/Ctrl-K opens the command palette; "?" opens the
  // keyboard-shortcuts help (ignored while typing in a field/editor).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); open(<CommandPalette />); return }
      if (e.key === '?' && !e.metaKey && !e.ctrlKey && !e.altKey && !isTypingTarget(e.target)) {
        e.preventDefault(); open(<ShortcutsModal />)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  return (
    <header style={{ height: 56, background: 'var(--surface)', borderBottom: '1px solid var(--border)', padding: '0 24px', display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        {isHome ? <Greeting name={name} tz={tz} /> : <span style={{ fontSize: 15, fontWeight: 600, letterSpacing: '-0.015em', color: 'var(--fg)' }}>{title}</span>}
      </div>

      {/* Search / Ask AI - collapses to an icon button on narrow screens */}
      <button className="tb-search" onClick={() => open(<CommandPalette />)} title="Search or ask AI" aria-label="Search or ask AI - open command palette" aria-keyshortcuts="Meta+K Control+K" style={{
        display: 'flex', alignItems: 'center', gap: 8, height: 32, padding: '0 10px 0 12px', borderRadius: 8,
        border: '1px solid var(--border)', background: 'var(--surface-2)', color: 'var(--muted)', fontSize: 12.5, cursor: 'pointer', width: 240,
      }}>
        <Search size={13} strokeWidth={2} color="var(--muted-2)" />
        <span className="tb-search-label" style={{ flex: 1, textAlign: 'left' }}>{t('topbar.searchAsk')}</span>
        <span className="tb-search-kbd" style={{ fontSize: 10, padding: '1px 5px', borderRadius: 4, border: '1px solid var(--border)', color: 'var(--muted-2)', fontFamily: 'var(--font-mono)', background: 'var(--surface)' }}>⌘K</span>
      </button>

      <NotificationsBell />
      <HelpMenu />

      <div style={{ width: 1, height: 20, background: 'var(--border)', margin: '0 2px' }} />

      <button className="tb-newtask" onClick={() => open(<NewTaskModal />)} title="New task" aria-label="Create new task" style={{
        display: 'flex', alignItems: 'center', gap: 6, height: 32, padding: '0 12px', borderRadius: 8,
        background: 'var(--primary)', color: '#fff', fontSize: 12.5, fontWeight: 600, border: 'none', cursor: 'pointer',
        boxShadow: '0 1px 3px rgba(21,128,61,0.3)', flexShrink: 0,
      }}>
        <Plus size={13} strokeWidth={2.5} /> <span className="tb-newtask-label">{t('topbar.newTask')}</span>
      </button>
    </header>
  )
}

const topBtn: React.CSSProperties = {
  width: 32, height: 32, borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center',
  background: 'transparent', border: '1px solid transparent', cursor: 'pointer',
}
const popStyle: React.CSSProperties = {
  position: 'absolute', top: 'calc(100% + 8px)', right: 0, zIndex: 100, background: 'var(--surface)',
  border: '1px solid var(--border)', borderRadius: 12, boxShadow: '0 12px 32px rgba(11,20,16,0.14)', overflow: 'hidden',
}
