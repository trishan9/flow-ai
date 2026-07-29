'use client'

// Dedicated Help & resources page (Nielsen H10). A calm, task-focused landing:
// getting-started steps, a guide to each feature, the full keyboard-shortcut
// reference, and a way to reach support. Reached from the top-bar Help (?) menu.

import Link from 'next/link'
import {
  LifeBuoy, MessageSquare, BookOpen, Rocket, Keyboard as KeyboardIcon,
  MessagesSquare, FileText, CheckSquare, Video, GitBranch, Sparkles,
  Users, Settings as SettingsIcon, ArrowRight, Mail,
} from 'lucide-react'
import { Topbar } from '@/components/layout/Topbar'
import { useWorkspace } from '@/contexts/workspace-context'
import { shortcutGroups } from '@/lib/shortcuts'

const T = {
  border: 'var(--border)', fg: 'var(--fg)', fg2: 'var(--fg-2)', muted: 'var(--muted)',
  muted2: 'var(--muted-2)', surface: 'var(--surface)', surface2: 'var(--surface-2)', primary: 'var(--primary)',
}

function Card({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) {
  return <div style={{ background: T.surface, border: `1px solid ${T.border}`, borderRadius: 14, padding: 20, ...style }}>{children}</div>
}

const STEPS = [
  { n: 1, title: 'Set up your workspace', body: 'Invite teammates from Members and set their roles. Everyone lands on the Home dashboard.' },
  { n: 2, title: 'Work where you are', body: 'Chat in channels, write in Docs, track work in Tasks, and record outcomes in Decisions.' },
  { n: 3, title: 'Let AI help', body: 'Type “/” in a doc, @FlowAI in chat, or use the AI tools to draft, summarise, and plan.' },
  { n: 4, title: 'Move faster', body: 'Press Ctrl/⌘+K to jump anywhere, Ctrl/⌘+B to focus, and “?” anytime for shortcuts.' },
]

export default function HelpPage() {
  const { activeWorkspace } = useWorkspace()
  const wsId = activeWorkspace?.id
  const base = wsId ? `/w/${wsId}` : ''
  const groups = shortcutGroups()

  const FEATURES = [
    { icon: <MessagesSquare size={16} />, name: 'Chat', href: `${base}/chat`, desc: 'Channels & DMs with @mentions, reactions, and @FlowAI answers in-thread.' },
    { icon: <FileText size={16} />, name: 'Docs', href: `${base}/docs`, desc: 'Block editor with “/” commands, AI writing, comments, and publish-to-web.' },
    { icon: <CheckSquare size={16} />, name: 'Tasks', href: `${base}/tasks`, desc: 'Plan work with priorities, assignees, and due dates across board or list.' },
    { icon: <Video size={16} />, name: 'Meetings', href: `${base}/meetings`, desc: 'Schedule calls, capture transcripts, and get AI summaries & action items.' },
    { icon: <GitBranch size={16} />, name: 'Decisions', href: `${base}/decisions`, desc: 'A searchable log of what was decided, by whom, and why.' },
    { icon: <Sparkles size={16} />, name: 'AI tools', href: `${base}/ai-content`, desc: 'Generate content, code, and designs - metered per workspace.' },
    { icon: <Users size={16} />, name: 'Members & roles', href: `${base}/members`, desc: 'Invite people and control access with roles and permissions.' },
    { icon: <SettingsIcon size={16} />, name: 'Settings', href: `${base}/settings`, desc: 'Theme, language, and a sidebar you can reorder and hide per person.' },
  ]

  return (
    <>
      <Topbar title="Help" />
      <div style={{ flex: 1, overflowY: 'auto', background: T.surface, padding: '28px 32px 80px' }}>
        <div style={{ maxWidth: 940, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 22 }}>

          {/* Hero */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <div style={{ width: 44, height: 44, borderRadius: 12, background: 'var(--primary-soft)', color: T.primary, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              <LifeBuoy size={22} />
            </div>
            <div>
              <h1 style={{ fontSize: 24, fontWeight: 700, margin: 0, letterSpacing: '-0.02em', color: T.fg }}>Help &amp; resources</h1>
              <div style={{ fontSize: 13.5, color: T.muted, marginTop: 3 }}>Everything you need to get productive in FlowAI - guides, shortcuts, and support.</div>
            </div>
          </div>

          {/* Getting started */}
          <Card>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
              <Rocket size={16} color={T.primary} />
              <div style={{ fontSize: 15, fontWeight: 600, color: T.fg }}>Getting started</div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 14 }}>
              {STEPS.map(s => (
                <div key={s.n} style={{ display: 'flex', gap: 11 }}>
                  <div style={{ width: 24, height: 24, borderRadius: 999, background: 'var(--primary-soft)', color: T.primary, fontWeight: 700, fontSize: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>{s.n}</div>
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 600, color: T.fg, marginBottom: 2 }}>{s.title}</div>
                    <div style={{ fontSize: 12.5, color: T.muted, lineHeight: 1.5 }}>{s.body}</div>
                  </div>
                </div>
              ))}
            </div>
          </Card>

          {/* Feature guides */}
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
              <BookOpen size={16} color={T.primary} />
              <div style={{ fontSize: 15, fontWeight: 600, color: T.fg }}>Guides by feature</div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 14 }}>
              {FEATURES.map(f => (
                <Link key={f.name} href={f.href} style={{ textDecoration: 'none' }}>
                  <div className="help-feature-card" style={{ background: T.surface, border: `1px solid ${T.border}`, borderRadius: 12, padding: 16, height: '100%', transition: 'border-color 120ms, box-shadow 120ms' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 9, marginBottom: 7 }}>
                      <span style={{ width: 30, height: 30, borderRadius: 8, background: T.surface2, color: T.primary, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>{f.icon}</span>
                      <span style={{ fontSize: 13.5, fontWeight: 600, color: T.fg, flex: 1 }}>{f.name}</span>
                      <ArrowRight size={13} color={T.muted2} />
                    </div>
                    <div style={{ fontSize: 12.5, color: T.muted, lineHeight: 1.5 }}>{f.desc}</div>
                  </div>
                </Link>
              ))}
            </div>
          </div>

          {/* Keyboard shortcuts */}
          <Card>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
              <KeyboardIcon size={16} color={T.primary} />
              <div style={{ fontSize: 15, fontWeight: 600, color: T.fg, flex: 1 }}>Keyboard shortcuts</div>
              <span style={{ fontSize: 12, color: T.muted }}>Tip: press <kbd style={kbd}>?</kbd> anywhere</span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '2px 28px' }}>
              {groups.map(g => (
                <div key={g.title} style={{ marginTop: 12 }}>
                  <div style={{ fontSize: 10.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: T.muted, marginBottom: 2 }}>{g.title}</div>
                  {g.items.map(s => (
                    <div key={s.label} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '8px 0', borderTop: '1px solid var(--surface-3)', fontSize: 12.5, color: T.fg2 }}>
                      <span style={{ flex: 1 }}>{s.label}</span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        {s.keys.map((k, i) => (
                          <span key={i} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                            {i > 0 && <span style={{ fontSize: 10.5, color: T.muted2 }}>+</span>}
                            <kbd style={kbd}>{k}</kbd>
                          </span>
                        ))}
                      </span>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </Card>

          {/* Contact support */}
          <Card style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
            <div style={{ width: 40, height: 40, borderRadius: 10, background: T.surface2, color: T.primary, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              <MessageSquare size={18} />
            </div>
            <div style={{ flex: 1, minWidth: 200 }}>
              <div style={{ fontSize: 14, fontWeight: 600, color: T.fg }}>Still need a hand?</div>
              <div style={{ fontSize: 12.5, color: T.muted, marginTop: 2 }}>Our team usually replies within one business day.</div>
            </div>
            <a href="mailto:support@flowai.dev" className="btn btn-primary btn-sm" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, textDecoration: 'none' }}>
              <Mail size={13} /> Contact support
            </a>
          </Card>

        </div>
      </div>

      <style>{`
        .help-feature-card:hover { border-color: var(--border-strong) !important; box-shadow: var(--shadow-sm); }
      `}</style>
    </>
  )
}

const kbd: React.CSSProperties = {
  fontSize: 11, fontWeight: 600, minWidth: 20, textAlign: 'center', padding: '2px 6px', borderRadius: 6,
  border: '1px solid var(--border)', borderBottomWidth: 2, background: 'var(--surface-2)', color: 'var(--fg)',
  fontFamily: 'var(--font-mono)', lineHeight: 1.5,
}
