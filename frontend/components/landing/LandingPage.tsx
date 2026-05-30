'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import {
  Sparkles, MessageSquare, CheckSquare, FileText, Video, Star, Calendar, BarChart3,
  Code2, PenTool, Zap, GitBranch, ArrowRight, Check, Menu, X, ShieldCheck,
  Globe, Cpu, Sun, Moon,
} from 'lucide-react'
import { BrandMark } from '@/components/layout/BrandMark'
import { Brand } from '@/components/flowai/brand-logos'
import { useTheme } from '@/lib/theme'

/* ────────────────────────────────────────────────────────────────
   FlowAI marketing landing page. Theme-aware (light/dark via the app
   ThemeProvider, with its own toggle in the nav), self-contained
   styling. Rendered at "/" for logged-out visitors; signed-in users
   are redirected to their workspace.
   ──────────────────────────────────────────────────────────────── */

type Pal = typeof LIGHT
const LIGHT = {
  fg: '#0b1410', fg2: '#2f3a34', muted: '#5b6660', faint: '#8b968f',
  bg: '#ffffff', bg2: '#f6f9f7', card: '#ffffff', line: '#e6ece9', lineSoft: '#eef2f0',
  heroBg: 'linear-gradient(180deg,#f2faf5 0%,#fff 62%)',
  winBg: '#ffffff', winBar: '#f6f9f7', winUrlBg: '#ffffff',
  navBg: 'rgba(255,255,255,.82)',
  green: '#15803d', greenH: '#126e34', greenSoft: '#ecfdf3', greenBorder: '#cdeede',
  cardHoverBorder: '#cfe6da', chipBase: 'white',
  footBg: '#ffffff', logoTone: 'dark' as 'dark' | 'light', scheme: 'light',
  btnGhostBg: '#ffffff', shadowCard: '0 14px 34px -18px rgba(11,20,16,.2)',
}
const DARK: typeof LIGHT = {
  fg: '#e8ede9', fg2: '#c2ccc6', muted: '#98a39d', faint: '#727d77',
  bg: '#0b100e', bg2: '#0e1512', card: '#141b18', line: '#232c28', lineSoft: '#1b2320',
  heroBg: 'linear-gradient(180deg,#0e1e15 0%,#0b100e 60%)',
  winBg: '#141b18', winBar: '#0e1512', winUrlBg: '#0b100e',
  navBg: 'rgba(11,16,14,.82)',
  green: '#2ea043', greenH: '#3fb457', greenSoft: '#102a1a', greenBorder: '#1e3a29',
  cardHoverBorder: '#2ea04355', chipBase: '#141b18',
  footBg: '#0b100e', logoTone: 'light', scheme: 'dark',
  btnGhostBg: '#141b18', shadowCard: '0 14px 34px -18px rgba(0,0,0,.55)',
}
// The AI section, the hero briefing card and the final CTA are dark in BOTH
// themes (a product-brand constant), so they read as one intentional surface.
const GRAD = 'linear-gradient(135deg,#16a34a 0%,#14b8a6 52%,#0ea5e9 100%)'

const CORE = [
  { icon: Sparkles, c: '#16a34a', title: 'AI Daily Briefing', body: 'Every morning, FlowAI summarizes overnight activity - tasks, decisions and meetings - with one-click actions.' },
  { icon: MessageSquare, c: '#0ea5e9', title: 'Team Chat', body: 'Channels, DMs, presence and threads. Ask AI to summarize a busy channel into a few bullets.' },
  { icon: CheckSquare, c: '#7c3aed', title: 'Tasks, your way', body: 'Board, list or calendar - drag to plan, with priorities, story points, assignees and sprints.' },
  { icon: FileText, c: '#f59e0b', title: 'Docs with AI', body: 'A collaborative editor where you can @mention AI to rewrite, expand or draft in place.' },
  { icon: Star, c: '#14b8a6', title: 'Decisions', body: "AI pulls decisions out of chat and meetings so your team's calls never get lost in a thread." },
  { icon: Video, c: '#a855f7', title: 'Meetings', body: 'Transcribed and summarized automatically, with action items and speaking-time stats.' },
  { icon: Calendar, c: '#0d9488', title: 'Calendar', body: 'Tasks and meetings on one shared calendar, in every timezone your team works across.' },
  { icon: BarChart3, c: '#ea580c', title: 'Analytics', body: 'Interactive charts for workload, contribution, task trends and AI adoption across the team.' },
]
const AI_TOOLS = [
  { icon: Code2, title: 'AI Code', body: 'A pair-programmer that writes, edits and runs code in a live sandbox.' },
  { icon: PenTool, title: 'AI Design', body: 'Describe a screen and get high-fidelity UI you can iterate on.' },
  { icon: Sparkles, title: 'AI Content', body: 'Blog posts, social copy and marketing content with tone and length controls.' },
  { icon: Zap, title: 'Automation', body: 'A visual builder to wire triggers to actions - no code required.' },
  { icon: GitBranch, title: 'Code Review', body: 'FlowAI reviews your pull requests and suggests fixes with severity.' },
  { icon: Cpu, title: 'Meeting Intelligence', body: 'Summaries, decisions and action items extracted from every call.' },
]
const INTEGRATIONS = ['github', 'slack', 'notion', 'figma', 'linear', 'jira', 'drive', 'gmail', 'gcalendar', 'sheets', 'discord', 'stripe', 'openai', 'anthropic', 'elevenlabs', 'esewa']
const STATS = [
  { v: '15+', l: 'Modules in one app' },
  { v: '3', l: 'AI providers built in' },
  { v: '12+', l: 'Native integrations' },
  { v: '99.9%', l: 'Uptime target' },
]
const PRICING = [
  { name: 'Starter', price: 'Free', period: 'forever', cta: 'Get started', highlight: false, features: ['Up to 5 members', 'Chat, tasks & docs', 'AI daily briefing', '1 workspace', 'Community support'] },
  { name: 'Pro', price: 'Rs 2,499', period: '/month', cta: 'Start free trial', highlight: true, features: ['Everything in Starter', 'All AI tools (Code, Content, Design)', 'Meetings & decisions AI', 'Automations & integrations', '10,000 AI credits / month', 'Priority support'] },
  { name: 'Team', price: 'Rs 5,399', period: '/month', cta: 'Upgrade to Team', highlight: false, features: ['Everything in Pro', 'Unlimited projects', 'Advanced analytics', 'Roles & permissions', 'SSO & audit log', 'Dedicated success manager'] },
]

export function LandingPage() {
  const { theme, toggle } = useTheme()
  const p = theme === 'dark' ? DARK : LIGHT
  const [scrolled, setScrolled] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    const els = document.querySelectorAll('.lp-reveal')
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('lp-in'); io.unobserve(e.target) } }),
      { threshold: 0.12 },
    )
    els.forEach((el) => io.observe(el))
    return () => io.disconnect()
  }, [])

  const ThemeToggle = ({ className = '' }: { className?: string }) => (
    <button className={`lp-theme-toggle ${className}`} onClick={toggle} aria-label="Toggle theme" title="Toggle light / dark">
      {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
    </button>
  )

  return (
    <div style={{ background: p.bg, color: p.fg, fontFamily: 'var(--font-inter), Inter, sans-serif', overflowX: 'hidden', colorScheme: p.scheme, transition: 'background .25s ease, color .25s ease' }}>
      <style dangerouslySetInnerHTML={{ __html: styles(p) }} />

      {/* NAV */}
      <header className="lp-nav" data-scrolled={scrolled}>
        <div className="lp-container lp-nav-inner">
          <Link href="/" className="lp-brand"><BrandMark size={26} tone={p.logoTone} /><span>FlowAI</span></Link>
          <nav className="lp-nav-links">
            <a href="#features">Features</a><a href="#ai">AI</a><a href="#integrations">Integrations</a><a href="#pricing">Pricing</a>
          </nav>
          <div className="lp-nav-cta">
            <ThemeToggle />
            <Link href="/login" className="lp-link-btn">Sign in</Link>
            <Link href="/signup" className="lp-btn lp-btn-primary lp-btn-sm">Get started free</Link>
          </div>
          <div className="lp-nav-mobile-right">
            <ThemeToggle />
            <button className="lp-burger" aria-label="Menu" onClick={() => setMenuOpen((v) => !v)}>{menuOpen ? <X size={20} /> : <Menu size={20} />}</button>
          </div>
        </div>
        {menuOpen && (
          <div className="lp-mobile-menu">
            <a href="#features" onClick={() => setMenuOpen(false)}>Features</a>
            <a href="#ai" onClick={() => setMenuOpen(false)}>AI</a>
            <a href="#integrations" onClick={() => setMenuOpen(false)}>Integrations</a>
            <a href="#pricing" onClick={() => setMenuOpen(false)}>Pricing</a>
            <Link href="/login">Sign in</Link>
            <Link href="/signup" className="lp-btn lp-btn-primary" style={{ justifyContent: 'center' }}>Get started free</Link>
          </div>
        )}
      </header>

      {/* HERO */}
      <section className="lp-hero">
        <div className="lp-hero-glow" />
        <div className="lp-container lp-hero-inner">
          <span className="lp-eyebrow"><span className="lp-dot" /> The AI-native workspace</span>
          <h1 className="lp-h1">Your team&apos;s work,<br /><span className="lp-grad-text">unified and intelligent.</span></h1>
          <p className="lp-sub">Chat, tasks, docs, meetings, decisions and a full AI suite - in one workspace. FlowAI plans your day, summarizes your meetings and turns conversations into decisions, so your team spends time building, not switching tabs.</p>
          <div className="lp-hero-cta">
            <Link href="/signup" className="lp-btn lp-btn-primary lp-btn-lg">Get started free <ArrowRight size={17} /></Link>
            <a href="#features" className="lp-btn lp-btn-ghost lp-btn-lg">Explore features</a>
          </div>
          <div className="lp-hero-note"><Check size={14} /> No credit card required · Free forever plan</div>

          {/* Product mockup */}
          <div className="lp-mock lp-reveal">
            <div className="lp-window">
              <div className="lp-window-bar">
                <span className="lp-wdot" style={{ background: '#ff5f57' }} /><span className="lp-wdot" style={{ background: '#febc2e' }} /><span className="lp-wdot" style={{ background: '#28c840' }} />
                <div className="lp-url">app.flowai.dev</div>
              </div>
              <div className="lp-window-body">
                <aside className="lp-m-side">
                  <div className="lp-m-ws"><span className="lp-m-wsico">M</span> MedKodr</div>
                  {[['Home', Sparkles, true], ['Chat', MessageSquare], ['Tasks', CheckSquare], ['Meetings', Video], ['Docs', FileText], ['Decisions', Star], ['Analytics', BarChart3]].map(([l, Ic, active], i) => {
                    const Icon = Ic as typeof Sparkles
                    return <div key={i} className="lp-m-nav" data-active={!!active}><Icon size={12} /> <span>{l as string}</span></div>
                  })}
                  <div className="lp-m-side-label">AI Tools</div>
                  {[['AI Code', Code2], ['Automation', Zap], ['AI Content', PenTool]].map(([l, Ic], i) => {
                    const Icon = Ic as typeof Sparkles
                    return <div key={i} className="lp-m-nav"><Icon size={12} /> <span>{l as string}</span></div>
                  })}
                </aside>
                <div className="lp-m-main">
                  <div className="lp-m-briefing">
                    <div className="lp-m-brief-top">
                      <span className="lp-m-brief-ico"><Sparkles size={13} color="#fff" /></span>
                      <div><div className="lp-m-brief-title">Good morning, Trishan</div><div className="lp-m-brief-sub">Your workspace briefing · 3 things need attention</div></div>
                    </div>
                    <div className="lp-m-brief-row">You have 13 tasks awaiting your attention <span className="lp-pill">Review</span></div>
                    <div className="lp-m-brief-row">6 decisions are pending your input today <span className="lp-pill">View</span></div>
                  </div>
                  <div className="lp-m-stats">
                    {[['Tasks in flight', '10', '#16a34a'], ['Meetings', '3', '#a855f7'], ['Decisions', '6', '#0ea5e9'], ['AI credits', '6.8k', '#14b8a6']].map(([l, v, c], i) => (
                      <div key={i} className="lp-m-stat"><span className="lp-m-stat-dot" style={{ background: c as string }} /><div className="lp-m-stat-v">{v}</div><div className="lp-m-stat-l">{l}</div></div>
                    ))}
                  </div>
                  <div className="lp-m-chart">
                    <div className="lp-m-chart-head"><span>Task completion</span><span className="lp-m-chart-badge">This sprint</span></div>
                    <svg viewBox="0 0 320 90" preserveAspectRatio="none" className="lp-m-svg">
                      <defs><linearGradient id="lpg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#16a34a" stopOpacity="0.25" /><stop offset="100%" stopColor="#16a34a" stopOpacity="0" /></linearGradient></defs>
                      <path d="M0,70 L45,60 L90,64 L135,44 L180,50 L225,30 L270,34 L320,14" fill="none" stroke="#16a34a" strokeWidth="2.5" />
                      <path d="M0,70 L45,60 L90,64 L135,44 L180,50 L225,30 L270,34 L320,14 L320,90 L0,90 Z" fill="url(#lpg)" />
                    </svg>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* WORKS WITH */}
      <section className="lp-logos">
        <div className="lp-container">
          <p className="lp-logos-label">Works with the tools your team already uses</p>
          <div className="lp-logos-row">
            {['github', 'slack', 'notion', 'figma', 'linear', 'jira', 'drive', 'gcalendar'].map((n) => (
              <div key={n} className="lp-logo-chip"><Brand name={n} size={22} /><span>{cap(n)}</span></div>
            ))}
          </div>
        </div>
      </section>

      {/* FEATURES BENTO */}
      <section id="features" className="lp-section">
        <div className="lp-container">
          <div className="lp-head lp-reveal">
            <span className="lp-kicker">One workspace</span>
            <h2 className="lp-h2">Everything your team needs, in one place</h2>
            <p className="lp-lead">Stop stitching together six tools. FlowAI brings communication, planning, knowledge and AI into a single, fast, beautifully consistent app.</p>
          </div>
          <div className="lp-bento lp-reveal">
            {CORE.map((f) => (
              <div key={f.title} className="lp-card">
                <span className="lp-card-ico" style={{ background: tint(f.c, p.chipBase), color: f.c }}><f.icon size={18} /></span>
                <div className="lp-card-title">{f.title}</div>
                <div className="lp-card-body">{f.body}</div>
              </div>
            ))}
          </div>
          <div className="lp-stats lp-reveal">
            {STATS.map((s) => (<div key={s.l} className="lp-stat"><div className="lp-stat-v">{s.v}</div><div className="lp-stat-l">{s.l}</div></div>))}
          </div>
        </div>
      </section>

      {/* AI SUITE (always dark) */}
      <section id="ai" className="lp-ai">
        <div className="lp-ai-glow" />
        <div className="lp-container lp-ai-inner">
          <div className="lp-head lp-reveal">
            <span className="lp-kicker lp-kicker-grad">AI, woven through everything</span>
            <h2 className="lp-h2" style={{ color: '#fff' }}>Not a chatbot bolted on. AI in every corner.</h2>
            <p className="lp-lead" style={{ color: 'rgba(255,255,255,0.66)' }}>FlowAI writes code, drafts docs, designs screens, runs automations and turns your meetings into decisions - powered by OpenAI, Gemini and Anthropic.</p>
          </div>
          <div className="lp-ai-grid lp-reveal">
            {AI_TOOLS.map((t) => (
              <div key={t.title} className="lp-ai-card">
                <span className="lp-ai-ico"><t.icon size={18} color="#fff" /></span>
                <div className="lp-ai-card-title">{t.title}</div>
                <div className="lp-ai-card-body">{t.body}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* DEEP-DIVE ROWS */}
      <section className="lp-section">
        <div className="lp-container lp-rows">
          {[
            { k: 'Conversation → decision', t: 'Chat that turns into decisions', b: 'FlowAI reads your channels and meetings and surfaces the decisions your team actually made - each with an owner, a date and a link back to the source.', pts: ['AI channel summaries', 'Auto-extracted decisions', 'Threaded discussion'], icon: MessageSquare, c: '#0ea5e9' },
            { k: 'Plan your way', t: 'Board, list, or calendar - your call', b: 'The same tasks, three views. Drag on the Kanban board, scan in the table, or plan on the calendar. Filter by assignee, priority, sprint or project in a click.', pts: ['Kanban, list & calendar', 'Priorities & story points', 'Sprints & filters'], icon: CheckSquare, c: '#7c3aed' },
            { k: 'Never take notes again', t: 'Meetings that summarize themselves', b: 'Record a meeting and FlowAI writes the summary, extracts action items, lists the decisions and even shows who spoke how much.', pts: ['AI summary & transcript', 'Action items & decisions', 'Speaking-time stats'], icon: Video, c: '#a855f7' },
          ].map((r, i) => (
            <div key={r.t} className="lp-row lp-reveal" data-flip={i % 2 === 1}>
              <div className="lp-row-copy">
                <span className="lp-kicker" style={{ color: r.c }}>{r.k}</span>
                <h3 className="lp-h3">{r.t}</h3>
                <p className="lp-lead" style={{ margin: '0 0 18px' }}>{r.b}</p>
                <ul className="lp-checks">{r.pts.map((pt) => <li key={pt}><Check size={16} color={r.c} /> {pt}</li>)}</ul>
              </div>
              <div className="lp-row-visual" style={{ ['--rc' as string]: r.c }}>
                <div className="lp-row-visual-inner">
                  <r.icon size={40} color={r.c} />
                  <div className="lp-row-visual-bars"><span style={{ width: '82%' }} /><span style={{ width: '64%' }} /><span style={{ width: '90%' }} /><span style={{ width: '48%' }} /></div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* INTEGRATIONS */}
      <section id="integrations" className="lp-section lp-section-alt">
        <div className="lp-container">
          <div className="lp-head lp-reveal">
            <span className="lp-kicker">Connected</span>
            <h2 className="lp-h2">Plugs into your stack</h2>
            <p className="lp-lead">Connect the tools you already rely on. FlowAI syncs with your code, docs, calendars and payments - so everything stays in one flow.</p>
          </div>
          <div className="lp-int-grid lp-reveal">
            {INTEGRATIONS.map((n) => (<div key={n} className="lp-int-cell" title={cap(n)}><Brand name={n} size={30} /><span>{cap(n)}</span></div>))}
          </div>
        </div>
      </section>

      {/* PRICING */}
      <section id="pricing" className="lp-section">
        <div className="lp-container">
          <div className="lp-head lp-reveal">
            <span className="lp-kicker">Pricing</span>
            <h2 className="lp-h2">Simple plans that scale with you</h2>
            <p className="lp-lead">Start free. Upgrade when your team grows. Pay in NPR with eSewa or card - cancel anytime.</p>
          </div>
          <div className="lp-price-grid lp-reveal">
            {PRICING.map((pl) => (
              <div key={pl.name} className="lp-price" data-hot={pl.highlight}>
                {pl.highlight && <span className="lp-price-badge">Most popular</span>}
                <div className="lp-price-name">{pl.name}</div>
                <div className="lp-price-amt"><span className="lp-price-num">{pl.price}</span><span className="lp-price-per">{pl.period}</span></div>
                <Link href="/signup" className={`lp-btn ${pl.highlight ? 'lp-btn-primary' : 'lp-btn-outline'}`} style={{ width: '100%', justifyContent: 'center', marginTop: 4 }}>{pl.cta}</Link>
                <ul className="lp-price-feats">{pl.features.map((f) => <li key={f}><Check size={15} color={p.green} /> {f}</li>)}</ul>
              </div>
            ))}
          </div>
          <div className="lp-price-foot"><ShieldCheck size={15} color={p.green} /> Roles, permissions and audit logs on every paid plan · Your data is encrypted at rest</div>
        </div>
      </section>

      {/* FINAL CTA */}
      <section className="lp-cta-wrap">
        <div className="lp-container">
          <div className="lp-cta lp-reveal">
            <div className="lp-cta-glow" />
            <h2 className="lp-cta-h">Bring your team&apos;s work together</h2>
            <p className="lp-cta-p">Join the teams replacing five tools with one intelligent workspace. Set up in minutes - free to start.</p>
            <div className="lp-hero-cta" style={{ justifyContent: 'center' }}>
              <Link href="/signup" className="lp-btn lp-btn-white lp-btn-lg">Get started free <ArrowRight size={17} /></Link>
              <Link href="/login" className="lp-btn lp-btn-glass lp-btn-lg">Sign in</Link>
            </div>
          </div>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="lp-footer">
        <div className="lp-container lp-footer-inner">
          <div className="lp-footer-brand">
            <div className="lp-brand" style={{ color: p.fg }}><BrandMark size={24} tone={p.logoTone} /><span>FlowAI</span></div>
            <p>The AI-native workspace for modern teams. Chat, tasks, docs, meetings and AI - unified.</p>
          </div>
          <div className="lp-footer-cols">
            <FooterCol title="Product" links={[['Features', '#features'], ['AI', '#ai'], ['Integrations', '#integrations'], ['Pricing', '#pricing']]} />
            <FooterCol title="Modules" links={['Chat', 'Tasks', 'Docs', 'Meetings', 'Automations']} />
            <FooterCol title="Company" links={['About', 'Blog', 'Careers', 'Contact']} />
            <FooterCol title="Legal" links={[['Terms', '/legal/terms'], ['Privacy', '/legal/privacy']]} />
          </div>
        </div>
        <div className="lp-container lp-footer-bottom">
          <span>© 2026 FlowAI. All rights reserved.</span>
          <span className="lp-footer-made"><Globe size={13} /> Built for teams everywhere</span>
        </div>
      </footer>
    </div>
  )
}

function FooterCol({ title, links }: { title: string; links: (string | [string, string])[] }) {
  return (
    <div className="lp-footer-col">
      <div className="lp-footer-col-t">{title}</div>
      {links.map((l) => {
        const [label, href] = Array.isArray(l) ? l : [l, '#']
        return <Link key={label} href={href}>{label}</Link>
      })}
    </div>
  )
}

const cap = (s: string) => ({ github: 'GitHub', gcalendar: 'Calendar', drive: 'Drive', gmail: 'Gmail', esewa: 'eSewa', openai: 'OpenAI', elevenlabs: 'ElevenLabs' }[s] ?? s.charAt(0).toUpperCase() + s.slice(1))
const tint = (hex: string, base: string) => `color-mix(in oklch, ${hex} 13%, ${base})`

/* ─────────── styles (palette-driven) ─────────── */
const styles = (p: Pal) => `
.lp-container{max-width:1160px;margin:0 auto;padding:0 24px}
.lp-btn{display:inline-flex;align-items:center;gap:8px;font-weight:600;border-radius:10px;cursor:pointer;border:1px solid transparent;transition:all .16s ease;text-decoration:none;white-space:nowrap;font-size:14px;padding:10px 16px}
.lp-btn-sm{padding:8px 14px;font-size:13px}
.lp-btn-lg{padding:13px 22px;font-size:15px}
.lp-btn-primary{background:${p.green};color:#fff;box-shadow:0 1px 2px rgba(21,128,61,.2)}
.lp-btn-primary:hover{background:${p.greenH};transform:translateY(-1px);box-shadow:0 6px 18px rgba(21,128,61,.28)}
.lp-btn-ghost{background:${p.btnGhostBg};color:${p.fg};border-color:${p.line}}
.lp-btn-ghost:hover{border-color:${p.green};background:${p.bg2}}
.lp-btn-outline{background:${p.card};color:${p.fg};border-color:${p.line}}
.lp-btn-outline:hover{border-color:${p.green};color:${p.green}}
.lp-btn-white{background:#fff;color:#0b1410}
.lp-btn-white:hover{transform:translateY(-1px);box-shadow:0 8px 22px rgba(0,0,0,.18)}
.lp-btn-glass{background:rgba(255,255,255,.12);color:#fff;border-color:rgba(255,255,255,.25)}
.lp-btn-glass:hover{background:rgba(255,255,255,.2)}
.lp-link-btn{color:${p.fg2};font-weight:600;font-size:14px;text-decoration:none;padding:8px 10px}
.lp-link-btn:hover{color:${p.green}}
.lp-theme-toggle{display:inline-flex;align-items:center;justify-content:center;width:36px;height:36px;border-radius:9px;border:1px solid ${p.line};background:${p.card};color:${p.fg2};cursor:pointer;transition:all .16s ease}
.lp-theme-toggle:hover{border-color:${p.green};color:${p.green}}

/* nav */
.lp-nav{position:sticky;top:0;z-index:50;transition:all .2s ease;background:transparent;border-bottom:1px solid transparent}
.lp-nav[data-scrolled="true"]{background:${p.navBg};backdrop-filter:blur(12px);border-bottom-color:${p.line}}
.lp-nav-inner{display:flex;align-items:center;gap:24px;height:64px}
.lp-brand{display:flex;align-items:center;gap:9px;font-weight:700;font-size:17px;letter-spacing:-.02em;color:${p.fg};text-decoration:none}
.lp-nav-links{display:flex;gap:26px;margin-left:14px}
.lp-nav-links a{color:${p.fg2};font-size:14px;font-weight:500;text-decoration:none}
.lp-nav-links a:hover{color:${p.green}}
.lp-nav-cta{margin-left:auto;display:flex;align-items:center;gap:10px}
.lp-nav-mobile-right{display:none;margin-left:auto;align-items:center;gap:8px}
.lp-burger{display:inline-flex;background:none;border:none;color:${p.fg};cursor:pointer}
.lp-mobile-menu{display:none;flex-direction:column;gap:6px;padding:12px 24px 18px;background:${p.card};border-bottom:1px solid ${p.line}}
.lp-mobile-menu a{color:${p.fg2};font-weight:600;padding:8px 0;text-decoration:none}

/* hero */
.lp-hero{position:relative;padding:64px 0 40px;text-align:center;background:${p.heroBg}}
.lp-hero-glow{position:absolute;top:-120px;left:50%;transform:translateX(-50%);width:900px;height:520px;background:radial-gradient(closest-side,rgba(22,163,74,.16),transparent 70%);pointer-events:none}
.lp-hero-inner{position:relative;z-index:1;display:flex;flex-direction:column;align-items:center}
.lp-eyebrow{display:inline-flex;align-items:center;gap:8px;font-size:13px;font-weight:600;color:${p.green};background:${p.greenSoft};border:1px solid ${p.greenBorder};padding:6px 14px;border-radius:999px}
.lp-dot{width:7px;height:7px;border-radius:50%;background:${p.green};box-shadow:0 0 0 4px rgba(21,128,61,.15)}
.lp-h1{font-size:clamp(34px,6vw,60px);line-height:1.05;letter-spacing:-.035em;font-weight:800;margin:22px 0 0;max-width:900px}
.lp-grad-text{background:${GRAD};-webkit-background-clip:text;background-clip:text;color:transparent}
.lp-sub{font-size:clamp(15px,2vw,18px);color:${p.muted};line-height:1.6;max-width:640px;margin:20px 0 0}
.lp-hero-cta{display:flex;gap:12px;margin-top:28px;flex-wrap:wrap;justify-content:center}
.lp-hero-note{margin-top:16px;font-size:13px;color:${p.faint};display:inline-flex;align-items:center;gap:6px}
.lp-hero-note svg{color:${p.green}}

/* mockup */
.lp-mock{margin-top:44px;width:100%;max-width:980px}
.lp-window{border-radius:14px;overflow:hidden;border:1px solid ${p.line};background:${p.winBg};box-shadow:0 40px 80px -30px rgba(0,0,0,.32),0 12px 30px -12px rgba(0,0,0,.14);text-align:left}
.lp-window-bar{display:flex;align-items:center;gap:7px;padding:11px 14px;background:${p.winBar};border-bottom:1px solid ${p.line}}
.lp-wdot{width:11px;height:11px;border-radius:50%}
.lp-url{margin:0 auto;font-size:11.5px;color:${p.faint};background:${p.winUrlBg};border:1px solid ${p.line};border-radius:6px;padding:3px 40px;font-family:var(--font-space-mono),monospace}
.lp-window-body{display:grid;grid-template-columns:180px 1fr;min-height:340px}
.lp-m-side{background:${p.winBar};border-right:1px solid ${p.line};padding:12px 10px}
.lp-m-ws{display:flex;align-items:center;gap:8px;font-weight:700;font-size:13px;padding:6px 8px;margin-bottom:8px;color:${p.fg}}
.lp-m-wsico{width:22px;height:22px;border-radius:6px;background:${p.green};color:#fff;display:flex;align-items:center;justify-content:center;font-size:11px}
.lp-m-nav{display:flex;align-items:center;gap:9px;padding:6px 8px;border-radius:7px;font-size:12.5px;color:${p.fg2};margin-bottom:2px}
.lp-m-nav[data-active="true"]{background:${p.greenSoft};color:${p.green};font-weight:600}
.lp-m-side-label{font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:${p.faint};padding:10px 8px 4px}
.lp-m-main{padding:16px;display:flex;flex-direction:column;gap:14px}
.lp-m-briefing{border-radius:12px;padding:16px;color:#fff;background:linear-gradient(135deg,#0f3a26,#0a3e3a)}
.lp-m-brief-top{display:flex;align-items:center;gap:10px;margin-bottom:12px}
.lp-m-brief-ico{width:28px;height:28px;border-radius:8px;background:${GRAD};display:flex;align-items:center;justify-content:center;flex-shrink:0}
.lp-m-brief-title{font-weight:700;font-size:14px}
.lp-m-brief-sub{font-size:11.5px;color:rgba(255,255,255,.6)}
.lp-m-brief-row{display:flex;align-items:center;justify-content:space-between;font-size:12px;color:rgba(255,255,255,.85);background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.1);border-radius:8px;padding:8px 10px;margin-top:7px}
.lp-pill{font-size:11px;font-weight:600;background:#fff;color:#0b1410;border-radius:6px;padding:3px 9px}
.lp-m-stats{display:grid;grid-template-columns:repeat(4,1fr);gap:10px}
.lp-m-stat{border:1px solid ${p.line};border-radius:10px;padding:11px}
.lp-m-stat-dot{width:9px;height:9px;border-radius:50%;display:inline-block}
.lp-m-stat-v{font-size:20px;font-weight:700;margin-top:6px;font-family:var(--font-space-mono),monospace;color:${p.fg}}
.lp-m-stat-l{font-size:10.5px;color:${p.faint}}
.lp-m-chart{border:1px solid ${p.line};border-radius:10px;padding:12px;flex:1}
.lp-m-chart-head{display:flex;justify-content:space-between;align-items:center;font-size:12px;font-weight:600;margin-bottom:8px;color:${p.fg}}
.lp-m-chart-badge{font-size:10px;font-weight:600;color:${p.green};background:${p.greenSoft};border-radius:999px;padding:2px 8px}
.lp-m-svg{width:100%;height:70px}

/* logos strip */
.lp-logos{padding:34px 0;border-top:1px solid ${p.lineSoft};border-bottom:1px solid ${p.lineSoft};background:${p.bg}}
.lp-logos-label{text-align:center;font-size:13px;font-weight:600;color:${p.faint};margin:0 0 18px}
.lp-logos-row{display:flex;flex-wrap:wrap;justify-content:center;gap:14px 30px}
.lp-logo-chip{display:flex;align-items:center;gap:9px;color:${p.fg2};font-weight:600;font-size:14px;opacity:.9}

/* sections */
.lp-section{padding:84px 0}
.lp-section-alt{background:${p.bg2}}
.lp-head{text-align:center;max-width:680px;margin:0 auto 44px}
.lp-kicker{font-size:13px;font-weight:700;text-transform:uppercase;letter-spacing:.08em;color:${p.green}}
.lp-kicker-grad{background:${GRAD};-webkit-background-clip:text;background-clip:text;color:transparent}
.lp-h2{font-size:clamp(26px,4vw,40px);font-weight:800;letter-spacing:-.03em;line-height:1.12;margin:12px 0 0;color:${p.fg}}
.lp-h3{font-size:clamp(22px,3vw,30px);font-weight:800;letter-spacing:-.025em;margin:10px 0 0;color:${p.fg}}
.lp-lead{font-size:16px;color:${p.muted};line-height:1.6;margin:16px 0 0}

/* bento */
.lp-bento{display:grid;grid-template-columns:repeat(4,1fr);gap:16px}
.lp-card{background:${p.card};border:1px solid ${p.line};border-radius:16px;padding:22px;transition:all .18s ease}
.lp-card:hover{border-color:${p.cardHoverBorder};box-shadow:${p.shadowCard};transform:translateY(-3px)}
.lp-card-ico{width:40px;height:40px;border-radius:11px;display:flex;align-items:center;justify-content:center;margin-bottom:14px}
.lp-card-title{font-weight:700;font-size:16px;letter-spacing:-.01em;color:${p.fg}}
.lp-card-body{font-size:13.5px;color:${p.muted};line-height:1.55;margin-top:7px}

/* stats */
.lp-stats{display:grid;grid-template-columns:repeat(4,1fr);gap:16px;margin-top:44px;border-top:1px solid ${p.line};padding-top:34px}
.lp-stat{text-align:center}
.lp-stat-v{font-size:34px;font-weight:800;letter-spacing:-.02em;background:${GRAD};-webkit-background-clip:text;background-clip:text;color:transparent}
.lp-stat-l{font-size:13px;color:${p.muted};margin-top:4px}

/* AI dark (constant) */
.lp-ai{position:relative;background:#07130d;padding:88px 0;overflow:hidden;border-top:1px solid ${p.line};border-bottom:1px solid ${p.line}}
.lp-ai-glow{position:absolute;top:-10%;right:-5%;width:600px;height:600px;background:radial-gradient(closest-side,rgba(14,165,233,.16),transparent 70%);pointer-events:none}
.lp-ai-inner{position:relative;z-index:1}
.lp-ai .lp-lead{color:rgba(255,255,255,.66)}
.lp-ai-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:16px}
.lp-ai-card{background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.1);border-radius:16px;padding:22px;transition:all .18s ease}
.lp-ai-card:hover{background:rgba(255,255,255,.07);border-color:rgba(20,184,166,.4);transform:translateY(-3px)}
.lp-ai-ico{width:42px;height:42px;border-radius:11px;display:flex;align-items:center;justify-content:center;background:${GRAD};margin-bottom:14px}
.lp-ai-card-title{color:#fff;font-weight:700;font-size:16px}
.lp-ai-card-body{color:rgba(255,255,255,.6);font-size:13.5px;line-height:1.55;margin-top:7px}

/* deep rows */
.lp-rows{display:flex;flex-direction:column;gap:72px}
.lp-row{display:grid;grid-template-columns:1fr 1fr;gap:52px;align-items:center}
.lp-row[data-flip="true"] .lp-row-copy{order:2}
.lp-checks{list-style:none;padding:0;margin:0;display:flex;flex-direction:column;gap:10px}
.lp-checks li{display:flex;align-items:center;gap:10px;font-size:14.5px;color:${p.fg2};font-weight:500}
.lp-row-visual{border-radius:20px;padding:34px;background:linear-gradient(135deg,color-mix(in oklch,var(--rc) 10%,${p.card}),${p.card});border:1px solid ${p.line};min-height:260px;display:flex;align-items:center;justify-content:center}
.lp-row-visual-inner{width:100%;max-width:320px;background:${p.card};border:1px solid ${p.line};border-radius:14px;padding:26px;box-shadow:${p.shadowCard}}
.lp-row-visual-bars{margin-top:20px;display:flex;flex-direction:column;gap:9px}
.lp-row-visual-bars span{height:10px;border-radius:6px;background:color-mix(in oklch,var(--rc) 18%,${p.lineSoft});display:block}

/* integrations */
.lp-int-grid{display:grid;grid-template-columns:repeat(8,1fr);gap:14px}
.lp-int-cell{background:${p.card};border:1px solid ${p.line};border-radius:14px;padding:20px 8px;display:flex;flex-direction:column;align-items:center;gap:10px;transition:all .16s ease}
.lp-int-cell:hover{border-color:${p.cardHoverBorder};transform:translateY(-3px);box-shadow:${p.shadowCard}}
.lp-int-cell span{font-size:11.5px;color:${p.muted};font-weight:600}

/* pricing */
.lp-price-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:20px;align-items:start}
.lp-price{position:relative;background:${p.card};border:1px solid ${p.line};border-radius:18px;padding:28px}
.lp-price[data-hot="true"]{border-color:${p.green};box-shadow:0 24px 54px -28px rgba(21,128,61,.4);transform:scale(1.03)}
.lp-price-badge{position:absolute;top:-12px;left:50%;transform:translateX(-50%);background:${p.green};color:#fff;font-size:11.5px;font-weight:700;padding:5px 12px;border-radius:999px}
.lp-price-name{font-weight:700;font-size:17px;color:${p.fg}}
.lp-price-amt{display:flex;align-items:baseline;gap:6px;margin:12px 0 18px}
.lp-price-num{font-size:34px;font-weight:800;letter-spacing:-.02em;color:${p.fg}}
.lp-price-per{font-size:14px;color:${p.faint}}
.lp-price-feats{list-style:none;padding:18px 0 0;margin:18px 0 0;border-top:1px solid ${p.lineSoft};display:flex;flex-direction:column;gap:11px}
.lp-price-feats li{display:flex;align-items:center;gap:9px;font-size:13.5px;color:${p.fg2}}
.lp-price-foot{text-align:center;margin-top:26px;font-size:13px;color:${p.muted};display:inline-flex;align-items:center;gap:8px;width:100%;justify-content:center}

/* final cta */
.lp-cta-wrap{padding:20px 0 84px}
.lp-cta{position:relative;overflow:hidden;text-align:center;background:linear-gradient(135deg,#0b3a24,#0a3e3a);border-radius:26px;padding:64px 24px}
.lp-cta-glow{position:absolute;inset:0;background:radial-gradient(700px 300px at 50% -20%,rgba(20,184,166,.28),transparent 70%)}
.lp-cta-h{position:relative;font-size:clamp(26px,4vw,40px);font-weight:800;letter-spacing:-.03em;color:#fff;margin:0}
.lp-cta-p{position:relative;font-size:16px;color:rgba(255,255,255,.72);max-width:520px;margin:14px auto 26px;line-height:1.6}

/* footer */
.lp-footer{background:${p.footBg};border-top:1px solid ${p.line};padding:52px 0 28px}
.lp-footer-inner{display:grid;grid-template-columns:1.4fr 2.6fr;gap:40px}
.lp-footer-brand p{font-size:13.5px;color:${p.muted};line-height:1.6;margin:14px 0 0;max-width:300px}
.lp-footer-cols{display:grid;grid-template-columns:repeat(4,1fr);gap:24px}
.lp-footer-col-t{font-weight:700;font-size:13px;margin-bottom:12px;color:${p.fg}}
.lp-footer-col a{display:block;font-size:13.5px;color:${p.muted};text-decoration:none;padding:5px 0}
.lp-footer-col a:hover{color:${p.green}}
.lp-footer-bottom{display:flex;justify-content:space-between;align-items:center;margin-top:40px;padding-top:22px;border-top:1px solid ${p.lineSoft};font-size:12.5px;color:${p.faint}}
.lp-footer-made{display:inline-flex;align-items:center;gap:6px}

/* reveal */
.lp-reveal{opacity:0;transform:translateY(18px);transition:opacity .6s ease,transform .6s cubic-bezier(.16,1,.3,1)}
.lp-reveal.lp-in{opacity:1;transform:none}

/* responsive */
@media(max-width:1024px){.lp-bento{grid-template-columns:repeat(2,1fr)}.lp-ai-grid{grid-template-columns:repeat(2,1fr)}.lp-int-grid{grid-template-columns:repeat(4,1fr)}}
@media(max-width:768px){
  .lp-nav-links,.lp-nav-cta{display:none}
  .lp-nav-mobile-right{display:flex}
  .lp-mobile-menu{display:flex}
  .lp-window-body{grid-template-columns:1fr}
  .lp-m-side{display:none}
  .lp-m-stats{grid-template-columns:repeat(2,1fr)}
  .lp-stats{grid-template-columns:repeat(2,1fr);gap:24px}
  .lp-price-grid{grid-template-columns:1fr;max-width:400px;margin:0 auto}
  .lp-price[data-hot="true"]{transform:none}
  .lp-row{grid-template-columns:1fr;gap:26px}
  .lp-row[data-flip="true"] .lp-row-copy{order:0}
  .lp-footer-inner{grid-template-columns:1fr;gap:28px}
  .lp-footer-cols{grid-template-columns:repeat(2,1fr)}
  .lp-footer-bottom{flex-direction:column;gap:8px}
  .lp-section{padding:60px 0}
  .lp-ai{padding:64px 0}
}
@media(max-width:520px){.lp-bento,.lp-ai-grid{grid-template-columns:1fr}.lp-int-grid{grid-template-columns:repeat(3,1fr)}.lp-m-stats{grid-template-columns:repeat(2,1fr)}}
`
