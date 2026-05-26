import {
  Sparkles, Home, MessageSquare, Inbox, Video, CheckSquare,
  Star, Users, FileText, Code2, Zap, PenTool, GitBranch,
  CreditCard, Settings,
} from 'lucide-react'

/* ── Animation config for each geometric shape ───────────────── */
const SHAPES = [
  { top: '12%',   left: '10%',   w: 120, h: 120, r: 12,  border: 'rgba(20,184,166,0.22)', bg: 'rgba(20,184,166,0.07)', rot:  8,  dur: 5.2, delay: 0    },
  { top: '18%',   right: '15%',  w: 80,  h: 80,  r: 999, border: 'rgba(21,128,61,0.28)',  bg: 'rgba(21,128,61,0.09)',  rot:  0,  dur: 4.6, delay: 0.7  },
  { bottom: '30%',left: '8%',    w: 60,  h: 60,  r: 8,   border: 'rgba(20,184,166,0.32)', bg: 'rgba(20,184,166,0.1)',  rot: -15, dur: 6.1, delay: 1.1  },
  { bottom: '20%',right: '8%',   w: 100, h: 100, r: 10,  border: 'rgba(21,128,61,0.22)',  bg: 'rgba(21,128,61,0.07)',  rot:  12, dur: 5.7, delay: 1.6  },
  { top: '45%',   right: '5%',   w: 50,  h: 50,  r: 999, border: 'rgba(20,184,166,0.38)', bg: 'rgba(20,184,166,0.13)', rot:  0,  dur: 4.1, delay: 0.4  },
  { top: '65%',   left: '12%',   w: 70,  h: 70,  r: 10,  border: 'rgba(21,128,61,0.26)',  bg: 'rgba(21,128,61,0.09)',  rot: -8,  dur: 6.4, delay: 0.9  },
  { top: '35%',   left: '5%',    w: 40,  h: 40,  r: 6,   border: 'rgba(20,184,166,0.32)', bg: 'rgba(20,184,166,0.1)',  rot:  20, dur: 5.0, delay: 1.4  },
] as const

export function ProductShowcase() {
  return (
    <>
      {/* ── Grid pattern ─────────────────────────────────────── */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          backgroundImage:
            'linear-gradient(rgba(255,255,255,0.03) 1px, transparent 1px),' +
            'linear-gradient(90deg, rgba(255,255,255,0.03) 1px, transparent 1px)',
          backgroundSize: '60px 60px',
        }}
      />

      {/* ── Gradient orbs - breathing pulse ──────────────────── */}
      <div
        className="absolute pointer-events-none"
        style={{
          top: '10%', right: '5%', width: 280, height: 280, borderRadius: 999,
          background: 'radial-gradient(circle, rgba(20,184,166,0.25) 0%, transparent 70%)',
          filter: 'blur(40px)',
          animation: 'orbPulse 7s ease-in-out infinite',
        }}
      />
      <div
        className="absolute pointer-events-none"
        style={{
          bottom: '15%', left: '-5%', width: 320, height: 320, borderRadius: 999,
          background: 'radial-gradient(circle, rgba(21,128,61,0.2) 0%, transparent 70%)',
          filter: 'blur(50px)',
          animation: 'orbPulse 9s ease-in-out 1.5s infinite',
        }}
      />
      <div
        className="absolute pointer-events-none"
        style={{
          top: '50%', left: '50%', transform: 'translate(-50%,-50%)',
          width: 500, height: 500, borderRadius: 999,
          background: 'radial-gradient(circle, rgba(20,184,166,0.12) 0%, transparent 70%)',
          filter: 'blur(60px)',
          animation: 'orbPulse 11s ease-in-out 0.8s infinite',
        }}
      />

      {/* ── Geometric floating shapes - independent float cadence ── */}
      {SHAPES.map((s, i) => (
        <div
          key={i}
          className="absolute pointer-events-none"
          style={{
            top: (s as any).top,
            bottom: (s as any).bottom,
            left: (s as any).left,
            right: (s as any).right,
            animation: `floatY ${s.dur}s ease-in-out ${s.delay}s infinite`,
          }}
        >
          <div
            style={{
              width: s.w, height: s.h, borderRadius: s.r,
              border: `1px solid ${s.border}`,
              background: s.bg,
              backdropFilter: 'blur(10px)',
              transform: `rotate(${s.rot}deg)`,
              transition: 'border-color 400ms, box-shadow 400ms',
            }}
          />
        </div>
      ))}

      {/* ── Content - staggered entrance ─────────────────────── */}
      <div className="relative z-10 flex flex-col gap-5">

        {/* Heading */}
        <div className="anim-slide-up" style={{ animationDelay: '0.05s' }}>
          <h2 style={{ fontSize: 28, fontWeight: 700, margin: '0 0 10px', letterSpacing: '-0.03em', lineHeight: 1.2, color: 'white' }}>
            Everything your team needs
          </h2>
          <p style={{ fontSize: 14, color: 'rgba(255,255,255,0.7)', lineHeight: 1.6, margin: 0 }}>
            Chat, tasks, docs, meetings, decisions and a full AI suite - one intelligent workspace
          </p>
        </div>

        {/* ── App window - slide-up entrance + subtle window glow ── */}
        <div
          className="anim-slide-up"
          style={{
            animationDelay: '0.18s',
            background: 'var(--surface)',
            borderRadius: 12,
            overflow: 'hidden',
            border: '1px solid rgba(225,232,228,0.5)',
            animation: 'slideUpFade 0.6s cubic-bezier(0.16,1,0.3,1) 0.18s both, windowGlow 6s ease-in-out 1s infinite',
          }}
        >
          {/* Chrome */}
          <div style={{ height: 38, background: 'linear-gradient(180deg,#fafafa 0%,#f5f5f5 100%)', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', padding: '0 14px', gap: 8 }}>
            <div style={{ display: 'flex', gap: 5 }}>
              {['#ff5f56','#ffbd2e','#27c93f'].map(c => <div key={c} style={{ width: 9, height: 9, borderRadius: 999, background: c }} />)}
            </div>
            <div style={{ flex: 1, textAlign: 'center', fontSize: 10, color: '#aaa', fontFamily: 'var(--font-mono)', fontWeight: 500 }}>
              app.flowai.dev
            </div>
          </div>

          {/* Layout */}
          <div style={{ display: 'flex', height: 320 }}>
            {/* Sidebar */}
            <div style={{ width: 162, background: 'var(--bg)', borderRight: '1px solid var(--border)', padding: '8px 6px', display: 'flex', flexDirection: 'column', flexShrink: 0 }}>
              <div style={{ padding: '4px 6px', display: 'flex', alignItems: 'center', gap: 5, marginBottom: 5 }}>
                <div style={{ width: 19, height: 19, borderRadius: 4, background: 'linear-gradient(135deg,#16a34a,#14b8a6,#0ea5e9)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Sparkles size={8} color="white" strokeWidth={2.5} />
                </div>
                <span style={{ fontSize: 10.5, fontWeight: 700 }}>FlowAI</span>
              </div>

              <SidebarSection label="Workspace" />
              {[
                { icon: <Home size={10} />,          label: 'Home',      active: true },
                { icon: <MessageSquare size={10} />,  label: 'Chat',      badge: '12'  },
                { icon: <Inbox size={10} />,          label: 'Inbox',     badge: '3'   },
                { icon: <Video size={10} />,          label: 'Meetings'               },
                { icon: <CheckSquare size={10} />,    label: 'Tasks',     badge: '4'   },
                { icon: <Star size={10} />,           label: 'Decisions', badge: '2'   },
                { icon: <Users size={10} />,          label: 'Members'                },
              ].map((p, i) => <SidebarItem key={i} {...p} />)}

              <SidebarSection label="AI Tools" />
              {[
                { icon: <FileText size={10} />,  label: 'Docs'       },
                { icon: <Code2 size={10} />,     label: 'AI Code'    },
                { icon: <Zap size={10} />,       label: 'Automation' },
                { icon: <Sparkles size={10} />,  label: 'AI Content' },
                { icon: <PenTool size={10} />,   label: 'AI Design'  },
                { icon: <GitBranch size={10} />, label: 'GitHub'     },
              ].map((p, i) => <SidebarItem key={i} {...p} />)}

              <SidebarSection label="Settings" />
              {[
                { icon: <CreditCard size={10} />, label: 'Billing'  },
                { icon: <Settings size={10} />,   label: 'Settings' },
              ].map((p, i) => <SidebarItem key={i} {...p} />)}
            </div>

            {/* Main */}
            <div style={{ flex: 1, background: 'var(--bg)', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
              {/* Topbar */}
              <div style={{ background: 'var(--surface)', borderBottom: '1px solid var(--border)', padding: '8px 11px', display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: 11, fontWeight: 600, flex: 1 }}>Home Dashboard</span>
                <div style={{ height: 22, background: 'var(--surface-2)', borderRadius: 5, padding: '0 8px', display: 'flex', alignItems: 'center', fontSize: 10, color: 'var(--muted)', minWidth: 130, gap: 4, border: '1px solid var(--border)' }}>
                  <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                  Ask AI...
                </div>
              </div>

              {/* Content */}
              <div style={{ padding: 11, display: 'flex', flexDirection: 'column', gap: 8 }}>
                {/* AI Briefing - live dot indicator */}
                <div style={{ background: 'linear-gradient(135deg,#052e1c 0%,#0f3a26 40%,#0a3e3a 100%)', color: 'white', borderRadius: 8, padding: '9px 10px', position: 'relative', overflow: 'hidden' }}>
                  <div style={{ position: 'absolute', right: -25, top: -25, width: 70, height: 70, borderRadius: 999, background: 'radial-gradient(circle, rgba(20,184,166,0.3) 0%, transparent 70%)' }} />
                  <div style={{ position: 'relative' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginBottom: 5 }}>
                      <div style={{ width: 15, height: 15, borderRadius: 4, background: 'linear-gradient(135deg,#16a34a,#14b8a6)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <Sparkles size={7} color="white" strokeWidth={2.5} />
                      </div>
                      <span style={{ fontSize: 9, fontWeight: 600 }}>Morning briefing</span>
                      <span style={{ fontSize: 7.5, padding: '1px 4px', borderRadius: 999, background: 'rgba(255,255,255,0.1)', border: '1px solid rgba(255,255,255,0.15)' }}>8:14 AM</span>
                      {/* Live indicator */}
                      <div style={{ marginLeft: 'auto', width: 6, height: 6, borderRadius: 999, background: '#22c55e', animation: 'liveDot 2s ease-in-out infinite' }} />
                    </div>
                    <p style={{ fontSize: 8.5, color: 'rgba(255,255,255,0.65)', lineHeight: 1.4, margin: '0 0 6px' }}>
                      FlowAI scanned 47 events across your workspace overnight.
                    </p>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                      {['PR #42 has 3 AI-flagged issues', 'Sprint Review meeting in 1h 23m'].map((t, i) => (
                        <div key={i} style={{ padding: '4px 7px', borderRadius: 5, background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.08)', fontSize: 8, lineHeight: 1.3 }}>{t}</div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Quick stats */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                  {[{ icon: <CheckSquare size={10} />, label: 'Tasks', value: '4' }, { icon: <MessageSquare size={10} />, label: 'Messages', value: '12' }].map((c, i) => (
                    <div key={i} style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 7, padding: '7px 8px', display: 'flex', alignItems: 'center', gap: 6 }}>
                      <div style={{ width: 22, height: 22, borderRadius: 5, background: 'var(--primary-soft)', border: '1px solid rgba(21,128,61,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--primary)' }}>{c.icon}</div>
                      <div>
                        <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--fg)', fontFamily: 'var(--font-mono)' }}>{c.value}</div>
                        <div style={{ fontSize: 8, color: 'var(--muted)' }}>{c.label}</div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Activity */}
                <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 7, overflow: 'hidden' }}>
                  <div style={{ padding: '5px 8px', borderBottom: '1px solid var(--border)', fontSize: 9, fontWeight: 600 }}>Recent Activity</div>
                  {[
                    { user: 'SK', action: 'completed Review PR #247', time: '2m'  },
                    { user: 'BP', action: 'updated API docs',          time: '15m' },
                    { user: 'DK', action: 'created new automation',    time: '1h'  },
                  ].map((item, i, a) => (
                    <div key={i} style={{ padding: '4px 8px', borderBottom: i < a.length - 1 ? '1px solid var(--border)' : 'none', display: 'flex', alignItems: 'center', gap: 5, fontSize: 8.5 }}>
                      <div style={{ width: 16, height: 16, borderRadius: 999, background: 'var(--primary)', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 6.5, fontWeight: 700, flexShrink: 0 }}>{item.user}</div>
                      <span style={{ flex: 1, color: 'var(--fg-2)' }}>{item.action}</span>
                      <span style={{ color: 'var(--muted)' }}>{item.time}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ── Features grid - staggered entrance ───────────────── */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,1fr)', gap: 10 }}>
          {[
            { icon: <Sparkles size={14} />,      label: 'AI Briefings', delay: '0.30s' },
            { icon: <MessageSquare size={14} />, label: 'Team Chat',    delay: '0.35s' },
            { icon: <CheckSquare size={14} />,   label: 'Smart Tasks',  delay: '0.40s' },
            { icon: <Video size={14} />,         label: 'Meetings AI',  delay: '0.45s' },
            { icon: <Code2 size={14} />,         label: 'AI Code',      delay: '0.50s' },
            { icon: <Zap size={14} />,           label: 'Automation',   delay: '0.55s' },
          ].map((item, i) => (
            <div
              key={i}
              className="showcase-feature anim-slide-up"
              style={{
                display: 'flex', alignItems: 'center', gap: 10,
                padding: '10px 12px',
                background: 'rgba(255,255,255,0.08)',
                border: '1px solid rgba(255,255,255,0.12)',
                borderRadius: 8,
                backdropFilter: 'blur(10px)',
                cursor: 'default',
                animationDelay: item.delay,
              }}
            >
              <div style={{ width: 30, height: 30, borderRadius: 6, background: 'rgba(20,184,166,0.15)', border: '1px solid rgba(20,184,166,0.3)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'rgba(20,184,166,1)', flexShrink: 0 }}>
                {item.icon}
              </div>
              <span style={{ fontSize: 12.5, fontWeight: 600, color: 'white' }}>{item.label}</span>
            </div>
          ))}
        </div>

        {/* ── Stats - staggered entrance ────────────────────────── */}
        <div
          className="anim-slide-up"
          style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 14, paddingTop: 4, animationDelay: '0.56s' }}
        >
          {[{ value: '10K+', label: 'Teams' }, { value: '99.9%', label: 'Uptime' }, { value: '24/7', label: 'Support' }].map((s, i) => (
            <div key={i}>
              <div style={{ fontSize: 19, fontWeight: 700, color: 'white', fontFamily: 'var(--font-mono)' }}>{s.value}</div>
              <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.6)', marginTop: 2 }}>{s.label}</div>
            </div>
          ))}
        </div>

      </div>
    </>
  )
}

/* ── Sub-components ─────────────────────────────────────────── */

function SidebarSection({ label }: { label: string }) {
  return (
    <div style={{ fontSize: 8, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--muted-2)', padding: '7px 6px 2px', marginTop: 1 }}>
      {label}
    </div>
  )
}

function SidebarItem({ icon, label, active, badge }: { icon: React.ReactNode; label: string; active?: boolean; badge?: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '3px 6px', borderRadius: 4, fontSize: 10, color: active ? 'var(--primary)' : 'var(--fg-2)', background: active ? 'var(--primary-soft)' : 'transparent', fontWeight: active ? 600 : 400, position: 'relative', marginBottom: 1 }}>
      {active && <div style={{ position: 'absolute', left: 1, top: '25%', bottom: '25%', width: 2, borderRadius: 999, background: 'var(--primary)' }} />}
      {icon}
      <span style={{ flex: 1 }}>{label}</span>
      {badge && (
        <span style={{ fontSize: 7.5, fontWeight: 600, background: active ? 'var(--primary)' : 'var(--surface-3)', color: active ? 'white' : 'var(--muted)', padding: '0 3px', borderRadius: 999, minWidth: 12, textAlign: 'center' }}>
          {badge}
        </span>
      )}
    </div>
  )
}
