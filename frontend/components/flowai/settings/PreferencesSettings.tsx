'use client'

// Settings → Preferences: personal, per-user settings (available to every role).
// Appearance, language, and a customizable sidebar - reorder / hide whole nav
// sections AND the individual items inside each section. Everything applies
// instantly and is remembered per user.

import React from 'react'
import { Sun, Moon, Eye, EyeOff, ChevronUp, ChevronDown, ChevronRight, RotateCcw, GripVertical } from 'lucide-react'
import { useTheme } from '@/lib/theme'
import { useI18n } from '@/lib/i18n'
import { useCurrentUser } from '@/contexts/current-user'
import { usePermissions } from '@/contexts/permissions'
import { useSidebarLayout, SIDEBAR_SECTION_DEFS, type SidebarSectionKey } from '@/lib/sidebar-layout'
import { SECTION_NAV, NAV_KEY, orderItems, type NavItemDef } from '@/lib/sidebar-nav'

function Segmented<T extends string>({ value, onChange, options }: {
  value: T; onChange: (v: T) => void; options: { key: T; icon?: React.ReactNode; label: string }[]
}) {
  return (
    <div style={{ display: 'inline-grid', gridTemplateColumns: `repeat(${options.length}, minmax(96px, 1fr))`, background: 'var(--surface-2)', border: '1px solid var(--border)', borderRadius: 9, padding: 3, gap: 3 }}>
      {options.map((o) => {
        const active = o.key === value
        return (
          <button key={o.key} type="button" onClick={() => onChange(o.key)} aria-pressed={active}
            style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, height: 32, borderRadius: 6, border: 'none', cursor: 'pointer', fontSize: 13, fontWeight: 600,
              background: active ? 'var(--surface)' : 'transparent', color: active ? 'var(--fg)' : 'var(--muted)', boxShadow: active ? 'var(--shadow-sm)' : 'none', transition: 'background 120ms, color 120ms' }}>
            {o.icon}{o.label}
          </button>
        )
      })}
    </div>
  )
}

/** Small vertical up/down reorder control. */
function Reorder({ onUp, onDown, upDisabled, downDisabled, size = 15 }: {
  onUp: () => void; onDown: () => void; upDisabled: boolean; downDisabled: boolean; size?: number
}) {
  const btn = (disabled: boolean): React.CSSProperties => ({ display: 'flex', color: disabled ? 'var(--muted-2)' : 'var(--muted)', cursor: disabled ? 'default' : 'pointer', padding: 0, opacity: disabled ? 0.4 : 1, background: 'none', border: 'none' })
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 1, flexShrink: 0 }}>
      <button aria-label="Move up" onClick={onUp} disabled={upDisabled} style={btn(upDisabled)}><ChevronUp size={size} /></button>
      <button aria-label="Move down" onClick={onDown} disabled={downDisabled} style={btn(downDisabled)}><ChevronDown size={size} /></button>
    </div>
  )
}

/** Shown / Hidden pill toggle. */
function VisToggle({ hidden, onClick, size = 'md' }: { hidden: boolean; onClick: () => void; size?: 'sm' | 'md' }) {
  const h = size === 'sm' ? 26 : 30
  return (
    <button onClick={onClick} title={hidden ? 'Show' : 'Hide'} aria-label={hidden ? 'Show' : 'Hide'}
      style={{ display: 'inline-flex', alignItems: 'center', gap: 6, height: h, padding: '0 10px', borderRadius: 8, flexShrink: 0,
        border: `1px solid ${hidden ? 'var(--border)' : 'var(--primary)'}`, background: hidden ? 'var(--surface)' : 'var(--primary-soft)',
        color: hidden ? 'var(--muted)' : 'var(--primary)', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>
      {hidden ? <><EyeOff size={12.5} /> Hidden</> : <><Eye size={12.5} /> Shown</>}
    </button>
  )
}

export const PreferencesSettings = () => {
  const { theme, setTheme } = useTheme()
  const { lang, setLang, t } = useI18n()
  const { user } = useCurrentUser()
  const { has: canView } = usePermissions()
  const { layout, move, toggleHidden, moveItem, toggleItemHidden, reset, isDefault } = useSidebarLayout(user.id ?? '')
  const [expanded, setExpanded] = React.useState<SidebarSectionKey | null>(null)

  const ordered = layout.order
    .map((key) => SIDEBAR_SECTION_DEFS.find((s) => s.key === key))
    .filter((s): s is (typeof SIDEBAR_SECTION_DEFS)[number] => !!s)

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20, maxWidth: 720 }}>
      <div>
        <div style={{ fontSize: 16, fontWeight: 600 }}>Preferences</div>
        <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 2 }}>Personal settings, just for you - they don&apos;t affect your teammates.</div>
      </div>

      <div className="card" style={{ padding: 20 }}>
        <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 3 }}>Appearance</div>
        <div style={{ fontSize: 12.5, color: 'var(--muted)', marginBottom: 12 }}>Choose a light or dark theme for the whole app.</div>
        <Segmented value={theme} onChange={(v) => setTheme(v as 'light' | 'dark')}
          options={[{ key: 'light', icon: <Sun size={14} />, label: 'Light' }, { key: 'dark', icon: <Moon size={14} />, label: 'Dark' }]} />
      </div>

      <div className="card" style={{ padding: 20 }}>
        <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 3 }}>Language</div>
        <div style={{ fontSize: 12.5, color: 'var(--muted)', marginBottom: 12 }}>The language used across the interface.</div>
        <Segmented value={lang} onChange={(v) => setLang(v as 'en' | 'ne')}
          options={[{ key: 'en', label: 'English' }, { key: 'ne', label: 'नेपाली' }]} />
      </div>

      {/* Sidebar layout */}
      <div className="card" style={{ padding: 20 }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, marginBottom: 14 }}>
          <div>
            <div style={{ fontSize: 14, fontWeight: 600 }}>Sidebar</div>
            <div style={{ fontSize: 12.5, color: 'var(--muted)', marginTop: 2 }}>Reorder or hide the sidebar sections - and expand a section to reorder or hide the items inside it. Hidden things stay reachable from search (⌘K) and your profile menu.</div>
          </div>
          <button className="btn btn-sm" onClick={reset} disabled={isDefault} style={{ flexShrink: 0 }}>
            <RotateCcw size={13} /> Reset
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {ordered.map((s, si) => {
            const key = s.key as SidebarSectionKey
            const sectionHidden = layout.hidden.includes(key)
            const isOpen = expanded === key
            // Full ordered item list for this section, limited to what the user's role can view.
            const items = orderItems(SECTION_NAV[key].items, layout.itemOrder[key]).filter((it: NavItemDef) => !it.perm || canView(it.perm))
            const hrefs = items.map((it) => it.href)

            return (
              <div key={key} style={{ borderRadius: 10, border: '1px solid var(--border)', background: sectionHidden ? 'var(--surface-2)' : 'var(--surface)', opacity: sectionHidden ? 0.75 : 1, overflow: 'hidden', transition: 'opacity 120ms' }}>
                {/* Section row */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '11px 12px' }}>
                  <Reorder onUp={() => move(key, -1)} onDown={() => move(key, 1)} upDisabled={si === 0} downDisabled={si === ordered.length - 1} />
                  <GripVertical size={15} style={{ color: 'var(--muted-2)', flexShrink: 0 }} />

                  {/* Expand toggle (only meaningful when the section is shown) */}
                  <button onClick={() => setExpanded(isOpen ? null : key)} disabled={sectionHidden}
                    aria-label={isOpen ? 'Collapse' : 'Expand'} aria-expanded={isOpen}
                    style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 22, height: 22, borderRadius: 6, flexShrink: 0,
                      color: sectionHidden ? 'var(--muted-2)' : 'var(--muted)', cursor: sectionHidden ? 'default' : 'pointer', background: 'none', border: 'none', opacity: sectionHidden ? 0.4 : 1 }}>
                    <ChevronRight size={16} style={{ transform: isOpen ? 'rotate(90deg)' : 'none', transition: 'transform 150ms' }} />
                  </button>

                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 13.5, fontWeight: 600, color: sectionHidden ? 'var(--muted)' : 'var(--fg)' }}>
                      {t(s.labelKey)}{sectionHidden && <span style={{ fontWeight: 500, color: 'var(--muted-2)' }}> · hidden</span>}
                      {!sectionHidden && <span style={{ fontWeight: 500, color: 'var(--muted-2)', fontSize: 12 }}> · {items.length} items</span>}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--muted-2)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.preview}</div>
                  </div>

                  <VisToggle hidden={sectionHidden} onClick={() => toggleHidden(key)} />
                </div>

                {/* Items */}
                {isOpen && !sectionHidden && (
                  <div style={{ borderTop: '1px solid var(--border)', background: 'var(--surface-2)', padding: '6px 12px 10px 44px', display: 'flex', flexDirection: 'column', gap: 4 }}>
                    {items.map((it, ii) => {
                      const itemHidden = layout.itemHidden.includes(it.href)
                      return (
                        <div key={it.href} style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '6px 8px', borderRadius: 8, background: 'var(--surface)', border: '1px solid var(--border)', opacity: itemHidden ? 0.7 : 1 }}>
                          <Reorder size={13} onUp={() => moveItem(key, hrefs, it.href, -1)} onDown={() => moveItem(key, hrefs, it.href, 1)} upDisabled={ii === 0} downDisabled={ii === items.length - 1} />
                          <span style={{ display: 'flex', color: itemHidden ? 'var(--muted-2)' : 'var(--muted)', flexShrink: 0 }}>{it.icon}</span>
                          <span style={{ flex: 1, minWidth: 0, fontSize: 13, fontWeight: 500, color: itemHidden ? 'var(--muted)' : 'var(--fg-2)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {t(NAV_KEY[it.href] ?? '', it.label)}{itemHidden && <span style={{ color: 'var(--muted-2)', fontWeight: 400 }}> · hidden</span>}
                          </span>
                          <VisToggle size="sm" hidden={itemHidden} onClick={() => toggleItemHidden(it.href)} />
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
