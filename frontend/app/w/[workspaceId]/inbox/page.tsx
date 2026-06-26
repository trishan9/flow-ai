'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { MessageSquare, CheckSquare, Smile, Settings, Check, Bell, Send, ChevronRight } from 'lucide-react'
import { Topbar } from '@/components/layout/Topbar'
import { useWorkspace } from '@/contexts/workspace-context'
import { listNotifications, markAllRead, markRead, type Notification } from '@/lib/api/notifications'

type FilterId = 'all' | 'unread' | 'mention' | 'dm' | 'assignment' | 'reaction' | 'system'

const TYPE_META: Record<string, { icon: React.ReactNode; color: string }> = {
  mention:    { icon: <MessageSquare size={15} strokeWidth={1.8} />, color: '#0ea5e9' },
  dm:         { icon: <Send size={15} strokeWidth={1.8} />, color: '#0ea5e9' },
  assignment: { icon: <CheckSquare size={15} strokeWidth={1.8} />, color: 'var(--primary)' },
  reaction:   { icon: <Smile size={15} strokeWidth={1.8} />, color: '#f59e0b' },
  system:     { icon: <Bell size={15} strokeWidth={1.8} />, color: '#7c3aed' },
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
function relTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime()
  const m = Math.floor(diff / 60000)
  if (m < 1) return 'just now'
  if (m < 60) return `${m} min ago`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h} hr ago`
  const d = new Date(iso)
  return `${MONTHS[d.getMonth()]} ${d.getDate()}`
}

function FilterChip({ label, count, active, onClick }: { label: string; count: number; active: boolean; onClick: () => void }) {
  const [h, setH] = useState(false)
  return (
    <button onClick={onClick} onMouseEnter={() => setH(true)} onMouseLeave={() => setH(false)}
      style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '5px 12px', borderRadius: 999, fontSize: 12, fontWeight: 500, border: `1px solid ${active ? 'var(--primary)' : 'var(--border)'}`, background: active ? 'var(--primary-soft)' : h ? 'var(--surface-2)' : 'var(--surface)', color: active ? 'var(--primary)' : 'var(--fg-2)', cursor: 'pointer', transition: 'all 150ms' }}>
      {label}
      {count > 0 && <span style={{ fontSize: 10.5, color: active ? 'var(--primary)' : 'var(--muted-2)', fontFamily: 'var(--font-mono)' }}>{count}</span>}
    </button>
  )
}

function ActionBtn({ icon, label, onClick }: { icon: React.ReactNode; label: string; onClick: () => void }) {
  const [h, setH] = useState(false)
  return (
    <button onClick={onClick} onMouseEnter={() => setH(true)} onMouseLeave={() => setH(false)}
      style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '7px 12px', borderRadius: 8, border: `1px solid ${h ? 'var(--border-strong)' : 'var(--border)'}`, fontSize: 12.5, fontWeight: 500, background: h ? 'var(--surface-2)' : 'var(--surface)', color: 'var(--fg-2)', cursor: 'pointer', transition: 'all 150ms' }}>
      <span style={{ color: 'var(--muted)' }}>{icon}</span>{label}
    </button>
  )
}

export default function InboxPage() {
  const { activeWorkspace } = useWorkspace()
  const wsId = activeWorkspace?.id
  const router = useRouter()
  const [items, setItems] = useState<Notification[]>([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState<FilterId>('all')

  const load = useCallback(async () => {
    if (!wsId) return
    setLoading(true)
    try { setItems(await listNotifications(wsId)) }
    catch { /* ignore */ }
    finally { setLoading(false) }
  }, [wsId])

  useEffect(() => { load() }, [load])

  const unreadCount = items.filter(i => !i.is_read).length

  const onRead = async (n: Notification) => {
    if (n.is_read) return
    setItems(prev => prev.map(x => x.id === n.id ? { ...x, is_read: true } : x))
    try { await markRead(n.id) } catch { /* ignore */ }
  }

  // Where each notification type takes you when clicked. Marks read, then routes
  // to the relevant surface so the inbox is a jumping-off point, not a dead list.
  const TYPE_ROUTE: Record<string, string> = {
    mention: 'chat', dm: 'chat', reaction: 'chat',
    assignment: 'tasks', system: 'dashboard',
  }
  const onOpen = (n: Notification) => {
    onRead(n)
    if (!wsId) return
    const seg = TYPE_ROUTE[n.type]
    if (seg) router.push(`/w/${wsId}/${seg}`)
  }

  const onMarkAll = async () => {
    if (!wsId) return
    setItems(prev => prev.map(x => ({ ...x, is_read: true })))
    try { await markAllRead(wsId); toast.success('All notifications marked as read') } catch { /* ignore */ }
  }

  const filtered = items.filter(it => {
    if (filter === 'all') return true
    if (filter === 'unread') return !it.is_read
    return it.type === filter
  })

  // Group by Today / Yesterday / Earlier using local dates.
  const groupOf = (iso: string): 'today' | 'yesterday' | 'earlier' => {
    const d = new Date(iso); const now = new Date()
    const startOfDay = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
    const days = Math.round((startOfDay(now) - startOfDay(d)) / 86400000)
    return days <= 0 ? 'today' : days === 1 ? 'yesterday' : 'earlier'
  }
  const GROUPS: { id: 'today' | 'yesterday' | 'earlier'; label: string }[] = [
    { id: 'today', label: 'Today' }, { id: 'yesterday', label: 'Yesterday' }, { id: 'earlier', label: 'Earlier' },
  ]
  const grouped = GROUPS.map(g => ({ ...g, list: filtered.filter(it => groupOf(it.created_at) === g.id) })).filter(g => g.list.length > 0)

  const FILTERS: { id: FilterId; label: string; count: number }[] = [
    { id: 'all', label: 'All', count: items.length },
    { id: 'unread', label: 'Unread', count: unreadCount },
    { id: 'mention', label: 'Mentions', count: items.filter(i => i.type === 'mention').length },
    { id: 'assignment', label: 'Assignments', count: items.filter(i => i.type === 'assignment').length },
    { id: 'reaction', label: 'Reactions', count: items.filter(i => i.type === 'reaction').length },
    { id: 'system', label: 'System', count: items.filter(i => i.type === 'system').length },
  ]

  return (
    <>
      <Topbar title="Inbox" />
      <div style={{ flex: 1, overflowY: 'auto', background: 'var(--surface)', padding: '24px 32px' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 18 }}>
          <div>
            <h1 style={{ fontSize: 22, fontWeight: 700, margin: 0, letterSpacing: '-0.02em', color: 'var(--fg)' }}>Inbox</h1>
            <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 3 }}>{unreadCount} unread · {items.length} total</div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <ActionBtn icon={<Check size={12} strokeWidth={2.5} />} label="Mark all read" onClick={onMarkAll} />
            <ActionBtn icon={<Settings size={12} strokeWidth={1.8} />} label="Preferences" onClick={() => wsId && router.push(`/w/${wsId}/settings?section=notifications`)} />
          </div>
        </div>

        <div style={{ display: 'flex', gap: 6, marginBottom: 16, flexWrap: 'wrap' }}>
          {FILTERS.map(f => <FilterChip key={f.id} label={f.label} count={f.count} active={filter === f.id} onClick={() => setFilter(f.id)} />)}
        </div>

        {loading ? (
          <div style={{ background: 'var(--surface)', borderRadius: 12, border: '1px solid var(--border)', overflow: 'hidden' }}>
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '14px 20px', borderBottom: i === 5 ? 'none' : '1px solid var(--border)' }}>
                <span className="skeleton" style={{ width: 34, height: 34, borderRadius: 9, flexShrink: 0 }} />
                <div style={{ flex: 1 }}>
                  <span className="skeleton" style={{ display: 'block', width: '55%', height: 12, borderRadius: 6, marginBottom: 7 }} />
                  <span className="skeleton" style={{ display: 'block', width: '80%', height: 10, borderRadius: 6 }} />
                </div>
                <span className="skeleton" style={{ width: 44, height: 10, borderRadius: 6 }} />
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '60px 20px' }}>
            <div style={{ width: 52, height: 52, borderRadius: 14, background: 'var(--surface-3)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 12px' }}>
              <CheckSquare size={22} color="var(--muted-2)" strokeWidth={1.6} />
            </div>
            <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--fg-2)', marginBottom: 4 }}>All caught up</div>
            <div style={{ fontSize: 13, color: 'var(--muted-2)' }}>No notifications match this filter.</div>
          </div>
        ) : (
          grouped.map(group => (
            <div key={group.id} style={{ marginBottom: 16 }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 7, padding: '0 4px' }}>{group.label}</div>
              <div style={{ background: 'var(--surface)', borderRadius: 12, border: '1px solid var(--border)', boxShadow: '0 1px 3px rgba(11,20,16,0.04)', overflow: 'hidden' }}>
                {group.list.map((item, i) => {
                  const meta = TYPE_META[item.type] ?? TYPE_META.system
                  return (
                    <div key={item.id} onClick={() => onOpen(item)} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '14px 20px', borderBottom: i === group.list.length - 1 ? 'none' : '1px solid var(--border)', background: !item.is_read ? 'oklch(from var(--primary) l c h / 6%)' : 'var(--surface)', cursor: 'pointer' }}>
                      {!item.is_read ? <span style={{ width: 6, height: 6, borderRadius: 999, background: 'var(--primary)', flexShrink: 0 }} /> : <span style={{ width: 6, flexShrink: 0 }} />}
                      <div style={{ width: 34, height: 34, borderRadius: 9, flexShrink: 0, background: `color-mix(in oklch, ${meta.color} 14%, var(--surface-2))`, color: meta.color, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{meta.icon}</div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 13, color: 'var(--fg)', lineHeight: 1.4, fontWeight: 500 }}>{item.title}</div>
                        {item.body && <div style={{ fontSize: 13, color: 'var(--fg-2)', lineHeight: 1.45, marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.body}</div>}
                      </div>
                      <span style={{ fontSize: 11.5, color: 'var(--muted-2)', whiteSpace: 'nowrap', flexShrink: 0 }}>{relTime(item.created_at)}</span>
                      <ChevronRight size={15} color="var(--border-strong)" style={{ flexShrink: 0 }} />
                    </div>
                  )
                })}
              </div>
            </div>
          ))
        )}
      </div>
    </>
  )
}
