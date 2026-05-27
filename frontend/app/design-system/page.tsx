'use client'

/* ────────────────────────────────────────────────────────────────
   /design-system - the LIVING style guide for FlowAI.

   This page is intentionally NOT linked from any navigation. It renders
   the *real* design system: the same tokens (var(--surface), var(--primary),
   …) and component classes (.btn, .card, .badge, …) defined in
   app/flowai-scope.css that style the entire application. Nothing here is a
   bespoke mock - every swatch and control is the production primitive, so this
   doubles as a visual regression surface. Written companion: docs/DESIGN-SYSTEM.md.
   ──────────────────────────────────────────────────────────────── */

import { useState } from 'react'
import { Icon } from '@/components/flowai/primitives'
import { BrandMark } from '@/components/layout/BrandMark'
import { useTheme } from '@/lib/theme'

/* ── Layout helpers ─────────────────────────────────────────────── */
function Section({ id, title, sub, children }: { id: string; title: string; sub?: string; children: React.ReactNode }) {
  return (
    <section id={id} style={{ scrollMarginTop: 80, marginBottom: 56 }}>
      <div style={{ marginBottom: 18 }}>
        <h2 style={{ fontSize: 20, fontWeight: 600, letterSpacing: '-0.015em', margin: 0 }}>{title}</h2>
        {sub && <p style={{ fontSize: 13.5, color: 'var(--muted)', margin: '4px 0 0', maxWidth: 720 }}>{sub}</p>}
      </div>
      {children}
    </section>
  )
}

function Sub({ children }: { children: React.ReactNode }) {
  return <div className="section-label" style={{ padding: 0, margin: '22px 0 12px' }}>{children}</div>
}

function Spec({ children }: { children: React.ReactNode }) {
  return <code style={{ fontFamily: 'var(--font-mono)', fontSize: 11.5, color: 'var(--muted)' }}>{children}</code>
}

function Panel({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) {
  return (
    <div className="card card-pad" style={{ display: 'flex', flexWrap: 'wrap', gap: 14, alignItems: 'center', ...style }}>
      {children}
    </div>
  )
}

/* ── Color swatch ───────────────────────────────────────────────── */
function Swatch({ token, hex, dark }: { token: string; hex: string; dark?: boolean }) {
  return (
    <div style={{ width: 132 }}>
      <div style={{
        height: 56, borderRadius: 10, background: `var(${token})`,
        border: '1px solid var(--border)',
        boxShadow: 'inset 0 0 0 1px rgba(0,0,0,0.02)',
      }} />
      <div style={{ fontSize: 12, fontWeight: 600, marginTop: 7 }}>{token.replace('--', '')}</div>
      <div style={{ fontSize: 11, color: 'var(--muted)', fontFamily: 'var(--font-mono)' }}>{token}</div>
      {hex && <div style={{ fontSize: 10.5, color: 'var(--muted-2)', fontFamily: 'var(--font-mono)' }}>{hex}{dark ? ' · light' : ''}</div>}
    </div>
  )
}
function SwatchRow({ items }: { items: [string, string][] }) {
  return <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16 }}>{items.map(([t, h]) => <Swatch key={t} token={t} hex={h} dark />)}</div>
}

/* ════════════════════════════════════════════════════════════════ */
export default function DesignSystemPage() {
  const { theme, toggle } = useTheme()
  const [tab, setTab] = useState('overview')
  const [seg, setSeg] = useState('list')
  const [sw, setSw] = useState(true)

  const NAV = [
    ['foundations', 'Foundations'], ['color', 'Color'], ['type', 'Typography'],
    ['space', 'Spacing & Radii'], ['elevation', 'Elevation'], ['buttons', 'Buttons'],
    ['badges', 'Badges & Avatars'], ['forms', 'Forms'], ['cards', 'Cards'],
    ['navigation', 'Navigation'], ['overlays', 'Overlays'], ['feedback', 'Feedback'], ['ai', 'AI surfaces'],
  ]

  return (
    <div className="flowai-scope" style={{ minHeight: '100svh', background: 'var(--bg)', color: 'var(--fg)' }}>
      {/* Header */}
      <header style={{
        position: 'sticky', top: 0, zIndex: 20, background: 'color-mix(in oklch, var(--surface) 82%, transparent)',
        backdropFilter: 'blur(10px)', borderBottom: '1px solid var(--border)',
      }}>
        <div style={{ maxWidth: 1080, margin: '0 auto', padding: '14px 32px', display: 'flex', alignItems: 'center', gap: 12 }}>
          <BrandMark size={24} />
          <div style={{ fontSize: 15, fontWeight: 600 }}>Design System</div>
          <span className="badge badge-soft">Internal reference</span>
          <div style={{ flex: 1 }} />
          <button className="btn btn-sm" onClick={toggle} aria-label="Toggle theme">
            <Icon name={theme === 'dark' ? 'sparkles' : 'settings'} size={13} />
            {theme === 'dark' ? 'Dark' : 'Light'}
          </button>
        </div>
      </header>

      <div style={{ maxWidth: 1080, margin: '0 auto', padding: '32px', display: 'grid', gridTemplateColumns: '180px 1fr', gap: 40, alignItems: 'start' }}>
        {/* On-page nav */}
        <nav style={{ position: 'sticky', top: 84, display: 'flex', flexDirection: 'column', gap: 2 }}>
          {NAV.map(([id, label]) => (
            <a key={id} href={`#${id}`} className="row-clickable" style={{ fontSize: 13, color: 'var(--fg-2)', padding: '6px 10px' }}>{label}</a>
          ))}
        </nav>

        {/* Content */}
        <main style={{ minWidth: 0 }}>
          <div style={{ marginBottom: 44 }}>
            <h1 style={{ fontSize: 30, fontWeight: 700, letterSpacing: '-0.02em', margin: 0 }}>FlowAI Design System</h1>
            <p style={{ fontSize: 14, color: 'var(--muted)', margin: '8px 0 0', maxWidth: 720 }}>
              The single source of truth for the app&apos;s look and feel. Every token and component below is the real
              production primitive from <Spec>app/flowai-scope.css</Spec>, scoped under <Spec>.flowai-scope</Spec>. Toggle the theme
              (top right) - the whole system re-skins from one palette override.
            </p>
          </div>

          {/* FOUNDATIONS */}
          <Section id="foundations" title="Foundations" sub="Two typefaces, one green-forward palette, a fixed spacing rhythm and a layered elevation scale. Components never hardcode values - they read these tokens, which is what makes theming a one-file change.">
            <div className="grid grid-2" style={{ gap: 16 }}>
              <div className="card card-pad">
                <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 6 }}>Primary typeface</div>
                <div style={{ fontSize: 26, fontWeight: 600 }}>Inter</div>
                <div style={{ fontSize: 12.5, color: 'var(--muted)', marginTop: 4 }}><Spec>--font</Spec> · UI text, 300-700</div>
              </div>
              <div className="card card-pad">
                <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 6 }}>Monospace</div>
                <div style={{ fontSize: 26, fontWeight: 700, fontFamily: 'var(--font-mono)' }}>Space Mono</div>
                <div style={{ fontSize: 12.5, color: 'var(--muted)', marginTop: 4 }}><Spec>--font-mono</Spec> · numerics, code, keys</div>
              </div>
            </div>
          </Section>

          {/* COLOR */}
          <Section id="color" title="Color" sub="Semantic tokens - not raw hex. Swatches render live so they reflect the active theme; the code below each is the light-mode value. Green is the brand spine; every status has a solid + a soft fill.">
            <Sub>Surfaces</Sub>
            <SwatchRow items={[['--bg', '#f5f7f6'], ['--surface', '#ffffff'], ['--surface-2', '#f8faf9'], ['--surface-3', '#e8eeeb']]} />
            <Sub>Borders</Sub>
            <SwatchRow items={[['--border', '#e1e8e4'], ['--border-strong', '#c9d4ce']]} />
            <Sub>Text</Sub>
            <SwatchRow items={[['--fg', '#0b1410'], ['--fg-2', '#2f3a34'], ['--muted', '#6a7570'], ['--muted-2', '#99a39d']]} />
            <Sub>Brand (primary)</Sub>
            <SwatchRow items={[['--primary', '#15803d'], ['--primary-hover', '#126e34'], ['--primary-soft', '#ecfdf3'], ['--primary-soft-2', '#d8f5e1']]} />
            <Sub>Semantic</Sub>
            <SwatchRow items={[['--success', '#15803d'], ['--warning', '#b45309'], ['--danger', '#c2410c'], ['--info', '#1d4ed8'], ['--violet', '#7c3aed']]} />
            <Sub>Semantic - soft fills</Sub>
            <SwatchRow items={[['--success-soft', '#ecfdf3'], ['--warning-soft', '#fffbeb'], ['--danger-soft', '#fef2f2'], ['--info-soft', '#eff6ff'], ['--violet-soft', '#f5f3ff']]} />
            <Sub>Accents</Sub>
            <SwatchRow items={[['--pink', '#db2777'], ['--orange', '#ea580c'], ['--emerald', '#16a34a']]} />
            <Sub>AI gradients</Sub>
            <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
              <div style={{ width: 280 }}>
                <div style={{ height: 56, borderRadius: 10, background: 'var(--ai-grad)' }} />
                <div style={{ fontSize: 11, color: 'var(--muted)', fontFamily: 'var(--font-mono)', marginTop: 7 }}>--ai-grad</div>
              </div>
              <div style={{ width: 280 }}>
                <div style={{ height: 56, borderRadius: 10, background: 'var(--ai-grad-soft)', border: '1px solid var(--border)' }} />
                <div style={{ fontSize: 11, color: 'var(--muted)', fontFamily: 'var(--font-mono)', marginTop: 7 }}>--ai-grad-soft</div>
              </div>
            </div>
          </Section>

          {/* TYPOGRAPHY */}
          <Section id="type" title="Typography" sub="Base is 14px / 1.45. The app leans on a compact, functional scale - large display type is reserved for greetings and hero metrics. Weights run 300-700; Space Mono carries tabular numbers and code.">
            <div className="card card-pad" style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              {[
                ['Display', 32, 700, '-0.02em', 'Good morning, Nischay'],
                ['Title', 22, 600, '-0.015em', 'Your Morning Briefing'],
                ['Heading', 18, 600, '-0.01em', 'Team workload'],
                ['Subheading / modal-title', 16, 600, '-0.015em', 'Rename workspace'],
                ['Card title', 14, 600, '-0.005em', 'Quick actions'],
                ['Body', 14, 400, '0', 'FlowAI keeps your team aligned in one workspace.'],
                ['Body medium', 14, 500, '0', 'Jump straight in with a quick action.'],
                ['Small', 12.5, 400, '0', 'Billed monthly. Cancel anytime.'],
              ].map(([name, size, weight, ls, sample]) => (
                <div key={name as string} style={{ display: 'grid', gridTemplateColumns: '210px 1fr', gap: 20, alignItems: 'baseline', padding: '10px 0', borderBottom: '1px solid var(--border)' }}>
                  <div>
                    <div style={{ fontSize: 12.5, fontWeight: 500 }}>{name}</div>
                    <Spec>{size}px · {weight} · ls {ls}</Spec>
                  </div>
                  <div style={{ fontSize: size as number, fontWeight: weight as number, letterSpacing: ls as string }}>{sample}</div>
                </div>
              ))}
              <div style={{ display: 'grid', gridTemplateColumns: '210px 1fr', gap: 20, alignItems: 'baseline', padding: '10px 0' }}>
                <div><div style={{ fontSize: 12.5, fontWeight: 500 }}>Section label</div><Spec>.section-label · 10.5px · 600 · uppercase</Spec></div>
                <div className="section-label" style={{ padding: 0, margin: 0 }}>Workspace</div>
              </div>
            </div>

            <Sub>Weights</Sub>
            <Panel>
              {[[300, 'Light'], [400, 'Regular'], [500, 'Medium'], [600, 'Semibold'], [700, 'Bold']].map(([w, n]) => (
                <div key={w as number} style={{ textAlign: 'center' }}>
                  <div style={{ fontSize: 22, fontWeight: w as number }}>Ag</div>
                  <Spec>{n} {w}</Spec>
                </div>
              ))}
            </Panel>

            <Sub>Text roles &amp; mono</Sub>
            <Panel>
              <span style={{ fontSize: 14 }}>Default text</span>
              <span className="muted" style={{ fontSize: 14 }}>.muted secondary</span>
              <span style={{ fontSize: 14, color: 'var(--muted-2)' }}>--muted-2 tertiary</span>
              <span className="mono tnum" style={{ fontSize: 15, fontWeight: 700 }}>1,627</span>
              <span className="mono" style={{ fontSize: 13 }}>const x = 1</span>
              <span style={{ display: 'inline-flex', gap: 3 }}><span className="kbd">⌘</span><span className="kbd">K</span></span>
            </Panel>
          </Section>

          {/* SPACING & RADII */}
          <Section id="space" title="Spacing & Radii" sub="An 8px-based spacing scale (with 4/12/20 half-steps) and a five-step radius ramp. Prefer these over magic pixel values so rhythm stays consistent.">
            <Sub>Spacing scale</Sub>
            <Panel style={{ alignItems: 'flex-end' }}>
              {[['1', 4], ['2', 8], ['3', 12], ['4', 16], ['5', 20], ['6', 24], ['8', 32], ['10', 40]].map(([n, px]) => (
                <div key={n as string} style={{ textAlign: 'center' }}>
                  <div style={{ width: px as number, height: px as number, background: 'var(--primary)', borderRadius: 3, margin: '0 auto 6px' }} />
                  <Spec>--space-{n}</Spec><div style={{ fontSize: 10.5, color: 'var(--muted-2)' }}>{px}px</div>
                </div>
              ))}
            </Panel>
            <Sub>Radii</Sub>
            <Panel>
              {[['sm', 6], ['(base)', 8], ['md', 10], ['lg', 12], ['xl', 16]].map(([n, px]) => (
                <div key={n as string} style={{ textAlign: 'center' }}>
                  <div style={{ width: 56, height: 56, background: 'var(--surface-3)', border: '1px solid var(--border-strong)', borderRadius: px as number, marginBottom: 6 }} />
                  <Spec>--radius{n === '(base)' ? '' : '-' + n}</Spec><div style={{ fontSize: 10.5, color: 'var(--muted-2)' }}>{px}px</div>
                </div>
              ))}
            </Panel>
          </Section>

          {/* ELEVATION */}
          <Section id="elevation" title="Elevation" sub="Four soft, layered shadows. Cards use sm at rest and md on hover; menus/modals/toasts use progressively deeper custom shadows. Always token-based, never ad-hoc rgba.">
            <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap' }}>
              {[['sm', 'shadow-sm'], ['(base)', 'shadow'], ['md', 'shadow-md'], ['lg', 'shadow-lg']].map(([n, v]) => (
                <div key={v as string} style={{ textAlign: 'center' }}>
                  <div style={{ width: 120, height: 78, background: 'var(--surface)', borderRadius: 12, boxShadow: `var(--${v})`, marginBottom: 10 }} />
                  <Spec>--{v}</Spec>
                </div>
              ))}
            </div>
          </Section>

          {/* BUTTONS */}
          <Section id="buttons" title="Buttons" sub="One .btn base with semantic modifiers and three sizes. Coloured variants keep their fill on hover; ghost is for low-emphasis actions; btn-ai carries the gradient for AI actions.">
            <Sub>Variants</Sub>
            <Panel>
              <button className="btn">Default</button>
              <button className="btn btn-primary">Primary</button>
              <button className="btn btn-dark">Dark</button>
              <button className="btn btn-danger">Danger</button>
              <button className="btn btn-ghost">Ghost</button>
              <button className="btn btn-ai"><Icon name="sparkles" size={13} /> AI action</button>
            </Panel>
            <Sub>Sizes</Sub>
            <Panel>
              <button className="btn btn-primary btn-sm">Small · 28px</button>
              <button className="btn btn-primary">Default · 32px</button>
              <button className="btn btn-primary btn-lg">Large · 40px</button>
              <button className="btn btn-icon" aria-label="Add"><Icon name="plus" size={15} /></button>
            </Panel>
            <Sub>With icon &amp; states</Sub>
            <Panel>
              <button className="btn"><Icon name="download" size={13} /> Export</button>
              <button className="btn btn-primary"><Icon name="check" size={13} /> Save</button>
              <button className="btn btn-primary" disabled>Disabled</button>
              <button className="btn" disabled><span className="spinner" /> Loading</button>
            </Panel>
          </Section>

          {/* BADGES & AVATARS */}
          <Section id="badges" title="Badges, Pills & Avatars" sub="Status/type indicators share one .badge family so a green pill always means the same category. Avatars come in four sizes with an initials fallback.">
            <Sub>Badges</Sub>
            <Panel>
              <span className="badge">Default</span>
              <span className="badge badge-soft">Soft</span>
              <span className="badge badge-success">Active</span>
              <span className="badge badge-warning">Pending</span>
              <span className="badge badge-danger">Blocked</span>
              <span className="badge badge-info">Info</span>
              <span className="badge badge-violet">Beta</span>
              <span className="badge badge-ai">AI</span>
            </Panel>
            <Sub>Status dots</Sub>
            <Panel>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13 }}><span className="dot" style={{ background: 'var(--success)' }} /> Online</span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13 }}><span className="dot" style={{ background: 'var(--warning)' }} /> Away</span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13 }}><span className="dot" style={{ background: 'var(--muted-2)' }} /> Offline</span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13 }}><span className="live-dot" /> Live</span>
            </Panel>
            <Sub>Avatars</Sub>
            <Panel>
              <span className="av av-sm" style={{ background: '#6366f1' }}>NM</span>
              <span className="av" style={{ background: '#0ea5e9' }}>TW</span>
              <span className="av av-lg" style={{ background: '#16a34a' }}>SP</span>
              <span className="av av-xl" style={{ background: '#f59e0b' }}>RT</span>
              <Spec>.av · .av-sm · .av-lg · .av-xl</Spec>
            </Panel>
          </Section>

          {/* FORMS */}
          <Section id="forms" title="Forms" sub="Inputs, textareas and field groups with label / hint / error. Focus lights up with the primary ring. The segment and switch handle compact binary/enum choices.">
            <div className="grid grid-2" style={{ gap: 20, alignItems: 'start' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div className="input"><input placeholder="Default input" /></div>
                <div className="input"><Icon name="search" size={14} style={{ color: 'var(--muted)', marginRight: 6 }} /><input placeholder="With icon" /></div>
                <div className="input input-lg"><input placeholder="Large (.input-lg)" /></div>
                <textarea className="input" placeholder="Multiline textarea" rows={3} />
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div className="field">
                  <label className="field-label">Workspace name</label>
                  <div className="input"><input defaultValue="MedKodr" /></div>
                  <span className="field-hint">Shown to everyone in the workspace.</span>
                </div>
                <div className="field">
                  <label className="field-label">Slug</label>
                  <div className="input" style={{ borderColor: 'var(--danger)' }}><input defaultValue="med kodr" /></div>
                  <span className="field-error">Only lowercase letters, numbers and dashes.</span>
                </div>
                <div className="row" style={{ gap: 16 }}>
                  {/* Segment */}
                  <div className="segment">
                    {['list', 'board', 'calendar'].map(o => (
                      <button key={o} className={seg === o ? 'active' : ''} onClick={() => setSeg(o)} style={{ textTransform: 'capitalize' }}>{o}</button>
                    ))}
                  </div>
                  {/* Switch (native-ish) */}
                  <button onClick={() => setSw(v => !v)} aria-pressed={sw} style={{ width: 38, height: 22, borderRadius: 999, background: sw ? 'var(--primary)' : 'var(--border-strong)', position: 'relative', transition: 'background 120ms', flexShrink: 0 }}>
                    <span style={{ position: 'absolute', top: 3, left: sw ? 18 : 3, width: 16, height: 16, borderRadius: 999, background: 'var(--surface)', boxShadow: 'var(--shadow-sm)', transition: 'left 120ms' }} />
                  </button>
                </div>
              </div>
            </div>
          </Section>

          {/* CARDS */}
          <Section id="cards" title="Cards" sub="The primary container. .card gives surface + border + sm shadow; add card-interactive for a hover lift, card-header/card-pad for structure.">
            <div className="grid grid-3" style={{ gap: 16 }}>
              <div className="card card-pad">
                <div className="card-title">Static card</div>
                <div className="card-sub">.card + .card-pad</div>
                <p style={{ fontSize: 13, color: 'var(--fg-2)', margin: '10px 0 0' }}>The default surface for content regions.</p>
              </div>
              <div className="card card-interactive card-pad">
                <div className="card-title">Interactive card</div>
                <div className="card-sub">Hover me · .card-interactive</div>
                <p style={{ fontSize: 13, color: 'var(--fg-2)', margin: '10px 0 0' }}>Lifts and highlights - for cards that navigate.</p>
              </div>
              <div className="card" style={{ overflow: 'hidden' }}>
                <div className="card-header">
                  <div><div className="card-title">With header</div><div className="card-sub">.card-header</div></div>
                  <button className="btn btn-sm">Action</button>
                </div>
                <div style={{ padding: 20, fontSize: 13, color: 'var(--fg-2)' }}>Header sits above a padded body.</div>
              </div>
            </div>
          </Section>

          {/* NAVIGATION */}
          <Section id="navigation" title="Navigation" sub="Sidebar nav items, underline tabs and the section label - the wayfinding primitives used across the shell.">
            <div className="grid grid-2" style={{ gap: 20, alignItems: 'start' }}>
              <div className="card card-pad" style={{ padding: 12 }}>
                <div className="section-label" style={{ margin: '2px 0 6px' }}>Workspace</div>
                {[['home', 'Home', null, true], ['msg', 'Chat', null, false], ['inbox', 'Inbox', 1, false], ['checks', 'Tasks', 12, false]].map(([ico, label, count, active]) => (
                  <div key={label as string} className={`nav-item ${active ? 'active' : ''}`}>
                    <span className="ico"><Icon name={ico as string} size={16} /></span>{label}
                    {count != null && <span className={`count ${label === 'Inbox' ? 'alert-count' : ''}`}>{count as number}</span>}
                  </div>
                ))}
              </div>
              <div>
                <div className="tabs">
                  {[['overview', 'Overview', null], ['members', 'Members', 6], ['billing', 'Billing', null]].map(([id, label, count]) => (
                    <button key={id as string} className={`tab ${tab === id ? 'active' : ''}`} onClick={() => setTab(id as string)}>
                      {label}{count != null && <span className="count">{count as number}</span>}
                    </button>
                  ))}
                </div>
                <div style={{ fontSize: 13, color: 'var(--muted)', padding: '14px 2px' }}>Content for the “{tab}” tab.</div>
              </div>
            </div>
          </Section>

          {/* OVERLAYS */}
          <Section id="overlays" title="Overlays" sub="Menus, toasts, tooltips and modals - rendered inline here so you can see their styling without triggering them.">
            <div className="grid grid-3" style={{ gap: 20, alignItems: 'start' }}>
              <div>
                <Sub>Dropdown menu</Sub>
                <div className="menu" style={{ position: 'static', animation: 'none' }}>
                  <div className="menu-label">Account</div>
                  <button className="menu-item"><span className="ico"><Icon name="user" size={14} /></span> Profile</button>
                  <button className="menu-item"><span className="ico"><Icon name="settings" size={14} /></span> Settings</button>
                  <div className="menu-divider" />
                  <button className="menu-item danger"><span className="ico"><Icon name="external" size={14} /></span> Sign out</button>
                </div>
              </div>
              <div>
                <Sub>Toasts</Sub>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {[['success', 'check', 'Saved', 'Settings updated.'], ['danger', 'alert', 'Failed', 'Try again.'], ['ai', 'sparkles', 'Briefing ready', 'Summary generated.']].map(([k, ico, title, msg]) => (
                    <div key={k as string} className={`toast toast-${k}`} style={{ position: 'static', minWidth: 0, animation: 'none' }}>
                      <span className="icon-cell"><Icon name={ico as string} size={13} /></span>
                      <div style={{ flex: 1 }}><div className="toast-title">{title}</div><div className="toast-msg">{msg}</div></div>
                    </div>
                  ))}
                </div>
              </div>
              <div>
                <Sub>Tooltip &amp; modal</Sub>
                <div className="tip" data-tip="Add a new task (⌘N)" style={{ display: 'inline-block', marginBottom: 16 }}>
                  <button className="btn btn-sm">Hover for tooltip</button>
                </div>
                <div className="modal" style={{ maxWidth: '100%', animation: 'none' }}>
                  <div className="modal-header">
                    <div style={{ width: 34, height: 34, borderRadius: 999, background: 'var(--primary-soft)', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}><Icon name="users" size={15} /></div>
                    <div><h3 className="modal-title">Transfer ownership</h3><div className="modal-sub">Choose a new owner.</div></div>
                  </div>
                  <div className="modal-footer"><button className="btn btn-sm">Cancel</button><button className="btn btn-primary btn-sm">Confirm</button></div>
                </div>
              </div>
            </div>
          </Section>

          {/* FEEDBACK */}
          <Section id="feedback" title="Feedback & Status" sub="Progress, loading and empty states. The skeleton pulses and sweeps; the spinner and progress bar share the primary colour (AI variants use the gradient).">
            <div className="grid grid-2" style={{ gap: 20, alignItems: 'start' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div>
                  <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 6 }}>Progress · 65%</div>
                  <div className="progress"><div className="fill" style={{ width: '65%' }} /></div>
                </div>
                <div>
                  <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 6 }}>Progress · AI variant</div>
                  <div className="progress ai"><div className="fill" style={{ width: '80%' }} /></div>
                </div>
                <div className="row" style={{ gap: 16 }}>
                  <span className="spinner" />
                  <span className="typing-dots" style={{ color: 'var(--muted)' }}><span /><span /><span /></span>
                  <span style={{ fontSize: 12.5, color: 'var(--muted)' }}>spinner · typing dots</span>
                </div>
                <div className="card card-pad" style={{ display: 'flex', gap: 12, alignItems: 'center', padding: 16 }}>
                  <div className="skeleton" style={{ width: 40, height: 40, borderRadius: '50%' }} />
                  <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <div className="skeleton" style={{ height: 12, width: '70%' }} />
                    <div className="skeleton" style={{ height: 12, width: '45%' }} />
                  </div>
                </div>
              </div>
              <div className="card">
                <div className="empty-state">
                  <span className="icon-wrap"><Icon name="inbox" size={22} /></span>
                  <div style={{ fontWeight: 600, color: 'var(--fg)', fontSize: 14 }}>Nothing scheduled</div>
                  <div style={{ fontSize: 13, marginTop: 2 }}>Schedule a meeting or start one instantly.</div>
                  <button className="btn btn-primary btn-sm" style={{ marginTop: 14 }}><Icon name="plus" size={13} /> New meeting</button>
                </div>
              </div>
            </div>
          </Section>

          {/* AI SURFACES */}
          <Section id="ai" title="AI surfaces" sub="AI features get a distinct visual language: the tri-colour gradient, a soft gradient wash, a 1px gradient border, and the AI badge/button - so “this is AI” reads instantly and consistently.">
            <div className="grid grid-2" style={{ gap: 16, alignItems: 'start' }}>
              <div className="ai-surface" style={{ borderRadius: 12, padding: 18 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                  <span className="badge badge-ai">AI</span>
                  <span style={{ fontWeight: 600, fontSize: 14 }}>.ai-surface</span>
                </div>
                <p style={{ fontSize: 13, color: 'var(--fg-2)', margin: 0 }}>Soft gradient wash for AI panels and briefings.</p>
              </div>
              <div className="ai-border">
                <div className="inner" style={{ padding: 18 }}>
                  <div style={{ fontWeight: 600, fontSize: 14, marginBottom: 6 }}>.ai-border</div>
                  <p style={{ fontSize: 13, color: 'var(--fg-2)', margin: '0 0 12px' }}>A 1px gradient border around a normal surface.</p>
                  <button className="btn btn-ai"><Icon name="sparkles" size={13} /> Ask FlowAI</button>
                </div>
              </div>
            </div>
          </Section>

          <footer style={{ borderTop: '1px solid var(--border)', paddingTop: 20, marginTop: 8, fontSize: 12.5, color: 'var(--muted)' }}>
            Source of truth: <Spec>frontend/app/flowai-scope.css</Spec> · Written reference: <Spec>docs/DESIGN-SYSTEM.md</Spec> · Isolated component catalogue: Storybook (<Spec>pnpm storybook</Spec>).
          </footer>
        </main>
      </div>
    </div>
  )
}
