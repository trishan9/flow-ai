'use client'

import { useCallback, useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import { Menu, X } from 'lucide-react'
import { Sidebar } from '@/components/layout/Sidebar'
import { BrandMark } from '@/components/layout/BrandMark'
import { useCurrentUser } from '@/contexts/current-user'
import { useI18n } from '@/lib/i18n'

const MOBILE_BREAKPOINT = 900
const COLLAPSE_KEY = 'flowai:sidebar-collapsed'

/**
 * Workspace application shell: the persistent, collapsible sidebar rail alongside
 * a scrollable content column. Each page supplies its own <Topbar/> + screen, so
 * the shell only owns the rail and the column it lives in.
 *
 * Below 900px the rail becomes an off-canvas drawer opened from a slim mobile bar
 * - the same drawer behaviour as the admin AdminShell.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  const { user } = useCurrentUser()
  const { setLang } = useI18n()
  const pathname = usePathname()

  // Seed the UI language from the user's saved locale the first time they land
  // here (a device with no local choice yet); their explicit switch always wins.
  useEffect(() => {
    try {
      if (!localStorage.getItem('flowai:lang') && user.preferences?.locale) {
        setLang(user.preferences.locale)
      }
    } catch { /* ignore */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const [isMobile, setIsMobile] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)

  // Track the mobile breakpoint.
  useEffect(() => {
    const mq = window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT - 1}px)`)
    const apply = () => setIsMobile(mq.matches)
    apply()
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [])

  // Restore the collapsed preference client-side to avoid a hydration mismatch.
  useEffect(() => {
    setCollapsed(localStorage.getItem(COLLAPSE_KEY) === '1')
  }, [])

  const toggleCollapsed = useCallback(() => {
    setCollapsed((c) => {
      const next = !c
      try { localStorage.setItem(COLLAPSE_KEY, next ? '1' : '0') } catch { /* ignore */ }
      return next
    })
  }, [])

  // Ctrl/Cmd+B toggles the rail (matches the sidebar collapse-toggle tooltip).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault()
        toggleCollapsed()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [toggleCollapsed])

  // Close the mobile drawer whenever the route changes.
  useEffect(() => { setDrawerOpen(false) }, [pathname])

  // Semantic <main> landmark + skip-link target. tabIndex=-1 lets the skip link
  // move focus here so keyboard/AT users jump past the nav straight to content.
  const content = (
    <main id="main-content" tabIndex={-1} style={{ display: 'flex', flexDirection: 'column', minWidth: 0, minHeight: 0, flex: 1, overflow: 'hidden', outline: 'none' }}>
      {children}
    </main>
  )

  // WCAG 2.4.1 Bypass Blocks - first focusable element on the page.
  const skipLink = <a href="#main-content" className="skip-link">Skip to main content</a>

  if (!isMobile) {
    return (
      // `.flowai-scope` makes the FlowAI design tokens (var(--muted) = gray text,
      // etc.) resolve for the whole shell - the sidebar, top bar and dashboard live
      // outside FlowAIScreen, so without this they'd fall back to shadcn's :root
      // tokens where --muted is a near-white background (invisible text).
      <div className="flowai-scope" style={{ display: 'flex', height: '100svh', background: 'var(--surface)', overflow: 'hidden' }}>
        {skipLink}
        <Sidebar user={user} collapsed={collapsed} onToggleCollapsed={toggleCollapsed} />
        {content}
      </div>
    )
  }

  return (
    <div className="flowai-scope" style={{ height: '100svh', background: 'var(--surface)', overflow: 'hidden', position: 'relative', display: 'flex', flexDirection: 'column' }}>
      {skipLink}
      <div style={{ height: 48, flexShrink: 0, background: 'var(--surface)', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: 10, padding: '0 12px' }}>
        <button
          onClick={() => setDrawerOpen(true)}
          aria-label="Open menu"
          style={{ width: 36, height: 36, borderRadius: 9, background: 'transparent', border: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
        >
          <Menu size={18} color="var(--fg)" />
        </button>
        <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
          <BrandMark size={22} />
          <span style={{ fontSize: 15, fontWeight: 700, color: 'var(--fg)' }}>FlowAI</span>
        </div>
      </div>

      {content}

      {drawerOpen && (
        <div onClick={() => setDrawerOpen(false)} style={{ position: 'fixed', inset: 0, zIndex: 70, background: 'rgba(11,20,16,0.4)', backdropFilter: 'blur(1px)' }} />
      )}
      <div style={{ position: 'fixed', top: 0, left: 0, zIndex: 80, height: '100svh', transform: drawerOpen ? 'translateX(0)' : 'translateX(-100%)', transition: 'transform 220ms cubic-bezier(0.4,0,0.2,1)', boxShadow: drawerOpen ? '4px 0 24px rgba(11,20,16,0.18)' : 'none' }}>
        {drawerOpen && (
          <button
            onClick={() => setDrawerOpen(false)}
            aria-label="Close menu"
            style={{ position: 'absolute', top: 14, right: -46, width: 38, height: 38, borderRadius: 10, background: 'var(--surface)', border: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
          >
            <X size={17} color="var(--fg)" />
          </button>
        )}
        <Sidebar user={user} />
      </div>
    </div>
  )
}
