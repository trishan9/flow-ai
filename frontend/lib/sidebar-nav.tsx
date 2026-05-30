'use client'

// Shared sidebar nav definitions - the single source of truth for which items
// live in which section. Used by the Sidebar (to render) and by Settings →
// Preferences (to let each user reorder/hide items). Items are identified by
// their `href`, which is unique across the whole nav.

import {
  Bot, CreditCard, FileText, GitBranch, Home, Inbox, MessageSquare, Settings, Users, Video,
  Wand2, Zap, CheckSquare, Scale, Palette, BarChart3, FolderOpen, Plug, Briefcase, Receipt,
  Clock, Mail, CalendarDays,
} from 'lucide-react'
import type { SidebarSectionKey } from '@/lib/sidebar-layout'

export interface NavItemDef {
  perm?: string
  icon: React.ReactNode
  label: string
  href: string
  count?: number
}

const ICON = 15
const WORKSPACE_NAV: NavItemDef[] = [
  { icon: <Home size={ICON} strokeWidth={1.8} />, label: 'Home', href: '/dashboard', perm: 'view_dashboard' },
  { icon: <MessageSquare size={ICON} strokeWidth={1.8} />, label: 'Chat', href: '/chat', perm: 'view_chat' },
  { icon: <Inbox size={ICON} strokeWidth={1.8} />, label: 'Inbox', href: '/inbox' },
  { icon: <Video size={ICON} strokeWidth={1.8} />, label: 'Meetings', href: '/meetings', perm: 'view_meetings' },
  { icon: <CalendarDays size={ICON} strokeWidth={1.8} />, label: 'Calendar', href: '/calendar', perm: 'view_calendar' },
  { icon: <CheckSquare size={ICON} strokeWidth={1.8} />, label: 'Tasks', href: '/tasks', perm: 'view_tasks' },
  { icon: <Scale size={ICON} strokeWidth={1.8} />, label: 'Decisions', href: '/decisions', perm: 'view_decisions' },
  { icon: <FolderOpen size={ICON} strokeWidth={1.8} />, label: 'Files', href: '/files', perm: 'view_files' },
  { icon: <Users size={ICON} strokeWidth={1.8} />, label: 'Members', href: '/members' },
  { icon: <Briefcase size={ICON} strokeWidth={1.8} />, label: 'CRM', href: '/crm', perm: 'view_crm' },
  { icon: <Receipt size={ICON} strokeWidth={1.8} />, label: 'Invoicing', href: '/invoicing', perm: 'view_invoicing' },
  { icon: <Clock size={ICON} strokeWidth={1.8} />, label: 'Timesheet', href: '/timesheet', perm: 'view_timesheet' },
  { icon: <Mail size={ICON} strokeWidth={1.8} />, label: 'Email', href: '/email', perm: 'view_email' },
]

const AITOOLS_NAV: NavItemDef[] = [
  { icon: <FileText size={ICON} strokeWidth={1.8} />, label: 'Docs', href: '/docs', perm: 'view_docs' },
  { icon: <Bot size={ICON} strokeWidth={1.8} />, label: 'AI Code', href: '/ai-code', perm: 'view_ai_code' },
  { icon: <Zap size={ICON} strokeWidth={1.8} />, label: 'Automation', href: '/automation', perm: 'view_automation' },
  { icon: <Wand2 size={ICON} strokeWidth={1.8} />, label: 'AI Content', href: '/ai-content', perm: 'view_ai_content' },
  { icon: <Palette size={ICON} strokeWidth={1.8} />, label: 'AI Design', href: '/ai-design', perm: 'view_ai_design' },
  { icon: <GitBranch size={ICON} strokeWidth={1.8} />, label: 'GitHub', href: '/github', perm: 'view_github' },
  { icon: <Plug size={ICON} strokeWidth={1.8} />, label: 'Integrations', href: '/integrations', perm: 'view_integrations' },
]

const SETTINGS_NAV: NavItemDef[] = [
  { icon: <BarChart3 size={ICON} strokeWidth={1.8} />, label: 'Analytics', href: '/analytics', perm: 'view_analytics' },
  { icon: <CreditCard size={ICON} strokeWidth={1.8} />, label: 'Billing', href: '/billing' },
  { icon: <Settings size={ICON} strokeWidth={1.8} />, label: 'Settings', href: '/settings' },
]

export const SECTION_NAV: Record<SidebarSectionKey, { items: NavItemDef[]; labelKey: string }> = {
  workspace: { items: WORKSPACE_NAV, labelKey: 'section.workspace' },
  aiTools: { items: AITOOLS_NAV, labelKey: 'section.aiTools' },
  settings: { items: SETTINGS_NAV, labelKey: 'section.settings' },
}

// Base-href → i18n key, so nav labels translate without touching the defs above.
export const NAV_KEY: Record<string, string> = {
  '/dashboard': 'nav.home', '/chat': 'nav.chat', '/inbox': 'nav.inbox', '/meetings': 'nav.meetings',
  '/calendar': 'nav.calendar', '/tasks': 'nav.tasks', '/decisions': 'nav.decisions', '/files': 'nav.files',
  '/members': 'nav.members', '/crm': 'nav.crm', '/invoicing': 'nav.invoicing', '/timesheet': 'nav.timesheet',
  '/email': 'nav.email', '/docs': 'nav.docs', '/ai-code': 'nav.aiCode', '/automation': 'nav.automation',
  '/ai-content': 'nav.aiContent', '/ai-design': 'nav.aiDesign', '/github': 'nav.github',
  '/integrations': 'nav.integrations', '/analytics': 'nav.analytics', '/billing': 'nav.billing', '/settings': 'nav.settings',
}

/** Return a section's items in the user's saved order (unknown/new items keep
 *  their default position). Does NOT drop hidden items - callers filter those, so
 *  the Preferences editor can still list a hidden item with its toggle. */
export function orderItems(items: NavItemDef[], order: string[] | undefined): NavItemDef[] {
  const byHref = new Map(items.map((it) => [it.href, it]))
  const seen = new Set<string>()
  const out: NavItemDef[] = []
  for (const href of order ?? []) {
    const it = byHref.get(href)
    if (it) { out.push(it); seen.add(href) }
  }
  for (const it of items) if (!seen.has(it.href)) out.push(it)  // append any not in the saved order
  return out
}
