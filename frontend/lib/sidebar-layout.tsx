'use client'

// Per-user sidebar layout preference: which nav sections show, and in what order.
// Stored in localStorage keyed by user id (a personal UI preference, so it stays
// local and applies instantly with no round-trip). Changes broadcast a custom
// event so the Sidebar and the Settings → Preferences editor stay in sync live.

import { useCallback, useEffect, useState } from 'react'

export type SidebarSectionKey = 'workspace' | 'aiTools' | 'settings'

// The canonical sections, in default order. `preview` is a short, illustrative
// hint shown in the Preferences editor (the section title itself is translated
// via `labelKey`).
export const SIDEBAR_SECTION_DEFS: { key: SidebarSectionKey; labelKey: string; preview: string }[] = [
  { key: 'workspace', labelKey: 'section.workspace', preview: 'Home, Chat, Tasks, Meetings, Decisions…' },
  { key: 'aiTools', labelKey: 'section.aiTools', preview: 'Docs, AI Code, Automation, Integrations…' },
  { key: 'settings', labelKey: 'section.settings', preview: 'Analytics, Billing, Settings' },
]

const DEFAULT_ORDER: SidebarSectionKey[] = ['workspace', 'aiTools', 'settings']
const ALL = new Set<SidebarSectionKey>(DEFAULT_ORDER)

export type SidebarLayout = {
  order: SidebarSectionKey[]
  hidden: SidebarSectionKey[]
  // Per-section item order (arrays of item hrefs) and a flat set of hidden item
  // hrefs (hrefs are unique across the whole nav).
  itemOrder: Partial<Record<SidebarSectionKey, string[]>>
  itemHidden: string[]
}
export const defaultLayout = (): SidebarLayout => ({ order: [...DEFAULT_ORDER], hidden: [], itemOrder: {}, itemHidden: [] })

const KEY = (uid: string) => `flowai:sidebar-layout:${uid || 'anon'}`
const EVENT = 'flowai:sidebar-layout-change'

/** Keep stored data valid even if it's stale or hand-edited: drop unknown keys,
 *  append any sections missing from `order` (so a newly-added section appears). */
function normalize(raw: Partial<SidebarLayout> | null): SidebarLayout {
  const order = (Array.isArray(raw?.order) ? raw!.order : []).filter((k): k is SidebarSectionKey => ALL.has(k as SidebarSectionKey))
  for (const k of DEFAULT_ORDER) if (!order.includes(k)) order.push(k)
  const hidden = (Array.isArray(raw?.hidden) ? raw!.hidden : []).filter((k): k is SidebarSectionKey => ALL.has(k as SidebarSectionKey))
  const itemOrder: Partial<Record<SidebarSectionKey, string[]>> = {}
  const rawIO = (raw?.itemOrder ?? {}) as Record<string, unknown>
  for (const k of DEFAULT_ORDER) {
    const v = rawIO[k]
    if (Array.isArray(v)) itemOrder[k] = v.filter((h): h is string => typeof h === 'string')
  }
  const itemHidden = (Array.isArray(raw?.itemHidden) ? raw!.itemHidden : []).filter((h): h is string => typeof h === 'string')
  return { order, hidden, itemOrder, itemHidden }
}

function read(uid: string): SidebarLayout {
  if (typeof window === 'undefined') return defaultLayout()
  try { return normalize(JSON.parse(localStorage.getItem(KEY(uid)) || 'null')) } catch { return defaultLayout() }
}

function write(uid: string, layout: SidebarLayout) {
  try { localStorage.setItem(KEY(uid), JSON.stringify(layout)) } catch { /* ignore */ }
  try { window.dispatchEvent(new CustomEvent(EVENT)) } catch { /* ignore */ }
}

/** Read + mutate the current user's sidebar layout, staying in sync across
 *  components (and browser tabs) via the change event + `storage` event. */
export function useSidebarLayout(uid: string) {
  // Start from the default (deterministic for SSR/hydration), then hydrate the
  // stored value on mount to avoid a hydration mismatch.
  const [layout, setLayout] = useState<SidebarLayout>(defaultLayout)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    setLayout(read(uid)); setReady(true)
    const on = () => setLayout(read(uid))
    window.addEventListener(EVENT, on)
    window.addEventListener('storage', on)
    return () => { window.removeEventListener(EVENT, on); window.removeEventListener('storage', on) }
  }, [uid])

  const apply = useCallback((next: SidebarLayout) => { setLayout(next); write(uid, next) }, [uid])

  const move = useCallback((key: SidebarSectionKey, dir: -1 | 1) => {
    setLayout((cur) => {
      const order = [...cur.order]
      const i = order.indexOf(key)
      const j = i + dir
      if (i < 0 || j < 0 || j >= order.length) return cur
      ;[order[i], order[j]] = [order[j], order[i]]
      const next = { ...cur, order }
      write(uid, next)
      return next
    })
  }, [uid])

  const toggleHidden = useCallback((key: SidebarSectionKey) => {
    setLayout((cur) => {
      const hidden = cur.hidden.includes(key) ? cur.hidden.filter((k) => k !== key) : [...cur.hidden, key]
      const next = { ...cur, hidden }
      write(uid, next)
      return next
    })
  }, [uid])

  // Reorder an item within its section. `orderedHrefs` is the section's items in
  // their current full order (the caller knows the item defs); we swap `href` by
  // `dir` and persist the whole array as this section's item order.
  const moveItem = useCallback((section: SidebarSectionKey, orderedHrefs: string[], href: string, dir: -1 | 1) => {
    setLayout((cur) => {
      const arr = [...orderedHrefs]
      const i = arr.indexOf(href)
      const j = i + dir
      if (i < 0 || j < 0 || j >= arr.length) return cur
      ;[arr[i], arr[j]] = [arr[j], arr[i]]
      const next = { ...cur, itemOrder: { ...cur.itemOrder, [section]: arr } }
      write(uid, next)
      return next
    })
  }, [uid])

  const toggleItemHidden = useCallback((href: string) => {
    setLayout((cur) => {
      const itemHidden = cur.itemHidden.includes(href) ? cur.itemHidden.filter((h) => h !== href) : [...cur.itemHidden, href]
      const next = { ...cur, itemHidden }
      write(uid, next)
      return next
    })
  }, [uid])

  const reset = useCallback(() => apply(defaultLayout()), [apply])

  const isDefault =
    layout.hidden.length === 0 &&
    layout.itemHidden.length === 0 &&
    Object.keys(layout.itemOrder).length === 0 &&
    layout.order.every((k, i) => k === DEFAULT_ORDER[i])

  return { layout, ready, move, toggleHidden, moveItem, toggleItemHidden, reset, isDefault }
}
