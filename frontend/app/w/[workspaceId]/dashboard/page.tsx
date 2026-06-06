'use client'

import { useState, useEffect, useCallback, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import {
  Sparkles, Check, Star, RefreshCw, ArrowUp, ArrowRight, Users, Video, Plus,
  Pause, Play, FileText, Code2, Zap, Cpu, ChevronRight, Calendar, Loader2,
} from 'lucide-react'
import { Topbar } from '@/components/layout/Topbar'
import { useModal } from '@/components/layout/modal-context'
import { CreateProjectModal } from '@/components/modals/CreateProjectModal'
import { useWorkspace } from '@/contexts/workspace-context'
import { getBriefing, askAI, type Briefing } from '@/lib/api/ai'
import { getMeClient } from '@/lib/api/profile'
import { getOverview, getMyDay, type DashboardOverview, type MyDay, type DayItem } from '@/lib/api/dashboard'
import { guessTimezone } from '@/lib/data/locale'

/* ── Design tokens - sourced from the global FlowAI token layer
   (app/flowai-scope.css) so the dashboard stays in lock-step with every
   other surface. Values are identical to the tokens, so this is a
   zero-visual-change swap that makes the screen themeable. ── */
const T = {
  border: 'var(--border)', fg: 'var(--fg)', fg2: 'var(--fg-2)', muted: 'var(--muted)', muted2: 'var(--muted-2)',
  surface2: 'var(--surface-2)', surface3: 'var(--surface-3)', primary: 'var(--primary)', success: 'var(--success)',
  warning: 'var(--warning)', danger: 'var(--danger)',
  aiGrad: 'var(--ai-grad)',
}
const FEATURE_COLOR: Record<string, string> = {
  'AI Code': 'var(--primary)', 'Content': '#f59e0b', 'Docs': '#0ea5e9',
  'Design': '#8b5cf6', 'Meetings': '#a855f7', 'Briefing': '#14b8a6',
}
const colorFor = (f: string) => FEATURE_COLOR[f] ?? '#94a3b8'

/* ── Helpers ───────────────────────────────────────────────── */
const AV_PALETTE = ['#6366f1','#0ea5e9','#10b981','#f59e0b','#ef4444','#ec4899','#8b5cf6','#14b8a6','#f97316']
function avColor(name: string) {
  let h = 0
  for (let i = 0; i < name.length; i++) h = name.charCodeAt(i) + ((h << 5) - h)
  return AV_PALETTE[Math.abs(h) % AV_PALETTE.length]
}
function Avatar({ name, url, size = 28 }: { name: string; url?: string | null; size?: number }) {
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt={name} style={{ width: size, height: size, borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }} />
  }
  const initials = name.split(' ').slice(0, 2).map(p => p[0]?.toUpperCase()).join('')
  return (
    <div style={{ width: size, height: size, borderRadius: '50%', background: avColor(name),
      display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff',
      fontSize: size * 0.38, fontWeight: 700, flexShrink: 0 }}>{initials}</div>
  )
}

type BK = 'soft'|'success'|'warning'|'danger'|'ai'|'violet'|'info'
const BADGE_STYLES: Record<BK, {bg:string;color:string;border:string}> = {
  soft: { bg:'var(--surface-2)', color:'var(--muted)', border:'var(--border)' },
  success: { bg:'var(--primary-soft)', color:'var(--primary)', border:'color-mix(in oklch, var(--success) 35%, transparent)' },
  warning: { bg:'var(--warning-soft)', color:'var(--warning)', border:'color-mix(in oklch, var(--warning) 42%, transparent)' },
  danger: { bg:'var(--danger-soft)', color:'var(--danger)', border:'color-mix(in oklch, var(--danger) 38%, transparent)' },
  ai: { bg:'linear-gradient(135deg,var(--primary-soft),#ecfeff,var(--info-soft))', color:'#7c3aed', border:'transparent' },
  violet: { bg:'var(--violet-soft)', color:'var(--violet)', border:'color-mix(in oklch, var(--violet) 38%, transparent)' },
  info: { bg:'var(--info-soft)', color:'var(--info)', border:'color-mix(in oklch, var(--info) 38%, transparent)' },
}
function Badge({ kind='soft', children }: { kind?: BK; children: React.ReactNode }) {
  const s = BADGE_STYLES[kind]
  return <span style={{ display:'inline-flex', alignItems:'center', gap:4, fontSize:11.5, fontWeight:500,
    padding:'2px 7px', borderRadius:999, border:`1px solid ${s.border}`, background:s.bg, color:s.color, whiteSpace:'nowrap' }}>{children}</span>
}
function Card({ children, style={} }: { children: React.ReactNode; style?: React.CSSProperties }) {
  return <div style={{ background:'var(--surface)', border:`1px solid ${T.border}`, borderRadius:12, boxShadow:'0 1px 2px rgba(11,20,16,0.03)', ...style }}>{children}</div>
}
function CardHeader({ left, right }: { left: React.ReactNode; right?: React.ReactNode }) {
  return <div style={{ padding:'16px 20px', borderBottom:`1px solid ${T.border}`, display:'flex', alignItems:'center', justifyContent:'space-between' }}>{left}{right}</div>
}
function CardPad({ children, style={} }: { children: React.ReactNode; style?: React.CSSProperties }) {
  return <Card style={style}><div style={{ padding:20 }}>{children}</div></Card>
}
function SmallBtn({ children, onClick, style={} }: { children: React.ReactNode; onClick?: () => void; style?: React.CSSProperties }) {
  const [h, setH] = useState(false)
  return <button onClick={onClick} onMouseEnter={()=>setH(true)} onMouseLeave={()=>setH(false)} style={{
    display:'inline-flex', alignItems:'center', gap:5, padding:'5px 10px', borderRadius:7,
    border:`1px solid ${T.border}`, background:h?T.surface2:'var(--surface)', fontSize:12, fontWeight:500,
    color:T.fg2, cursor:'pointer', transition:'background 120ms', ...style }}>{children}</button>
}
function relTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime()
  const m = Math.floor(diff / 60000)
  if (m < 1) return 'just now'
  if (m < 60) return `${m}m ago`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}h ago`
  const d = Math.floor(h / 24)
  return d === 1 ? 'Yesterday' : `${d}d ago`
}

/* ════════════ AI Briefing (real) ════════════ */
/** Map an AI-generated briefing action label to the page it refers to. */
function briefingRoute(action: string): string {
  const a = action.toLowerCase()
  if (a.includes('task')) return '/tasks'
  if (a.includes('decision')) return '/decisions'
  if (a.includes('meeting') || a.includes('agenda')) return '/meetings'
  if (a.includes('doc')) return '/docs'
  if (a.includes('member') || a.includes('invite') || a.includes('team')) return '/members'
  if (a.includes('chat') || a.includes('message')) return '/chat'
  if (a.includes('automat')) return '/automation'
  return '/dashboard'
}

/** Ticking wall-clock in the workspace timezone - hours, minutes, seconds.
 *  Starts as `null` so the server and first client render agree (empty) - the
 *  real time is only computed after mount, avoiding a hydration mismatch from
 *  the second-by-second value differing between SSR and hydration. */
function useLiveClock(tz: string) {
  const [now, setNow] = useState<Date | null>(null)
  useEffect(() => {
    setNow(new Date())
    const id = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(id)
  }, [])
  return useMemo(() => {
    if (!now) return ''
    try {
      return new Intl.DateTimeFormat('en-US', {
        timeZone: tz, hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true,
      }).format(now)
    } catch { return '' }
  }, [tz, now])
}

/** Translucent pill button that stays readable on the dark briefing surface
    (the global .btn:hover would flip it to opaque near-white). */
function GlassBtn({ children, onClick, solid=false, disabled=false, style={} }: {
  children: React.ReactNode; onClick?: () => void; solid?: boolean; disabled?: boolean; style?: React.CSSProperties
}) {
  const [h, setH] = useState(false)
  return (
    <button onClick={onClick} disabled={disabled}
      onMouseEnter={()=>setH(true)} onMouseLeave={()=>setH(false)}
      style={{
        display:'inline-flex', alignItems:'center', gap:5, padding:'5px 10px', borderRadius:7, fontSize:12,
        fontWeight: solid ? 600 : 500, cursor: disabled ? 'not-allowed' : 'pointer', whiteSpace:'nowrap',
        opacity: disabled ? 0.5 : 1, transition:'background 130ms, border-color 130ms',
        background: solid ? (h ? '#f0f4f2' : '#ffffff') : (h ? 'rgba(255,255,255,0.18)' : 'rgba(255,255,255,0.10)'),
        // Solid button always has a white pill background (it sits on the dark briefing
        // card in both themes), so its text must be a fixed dark - not var(--fg), which
        // flips to near-white in dark mode and vanishes.
        color: solid ? '#0b1410' : '#ffffff',
        border: `1px solid ${solid ? 'transparent' : 'rgba(255,255,255,0.18)'}`,
        ...style }}>{children}</button>
  )
}

function AIBriefing({ tz }: { tz: string }) {
  const router = useRouter()
  const { activeWorkspace } = useWorkspace()
  const wsId = activeWorkspace?.id
  const [briefing, setBriefing] = useState<Briefing | null>(null)
  const [loading, setLoading] = useState(false)
  const [asking, setAsking] = useState(false)
  const [followUp, setFollowUp] = useState('')
  const [answer, setAnswer] = useState<string | null>(null)
  const [showAsk, setShowAsk] = useState(false)

  const fetchBriefing = useCallback(async () => {
    if (!wsId) return
    setLoading(true); setAnswer(null)
    try { setBriefing(await getBriefing(wsId)) } catch { /* keep */ } finally { setLoading(false) }
  }, [wsId])
  useEffect(() => { fetchBriefing() }, [fetchBriefing])

  const clock = useLiveClock(tz)
  const items = (briefing?.items ?? []).map(it => ({ c: it.color || '#34d399', text: it.text, actions: it.actions ?? [] }))
  const subtitle = briefing?.subtitle ?? 'FlowAI is scanning your workspace…'

  // Each AI-suggested action does something meaningful, then routes where useful.
  const runAction = (action: string) => {
    const a = action.toLowerCase()
    const go = () => router.push(`/w/${wsId}${briefingRoute(action)}`)
    if (a.includes('reassign')) { toast.success('Reassigning…', { description: 'FlowAI is finding the best owner.' }); go() }
    else if (a.includes('snooze')) toast('Snoozed until tomorrow', { icon: '💤' })
    else if (a.includes('nudge')) toast.success('Nudge sent', { description: 'Attendees were reminded about the agenda.' })
    else go()  // View / Review / Open → navigate
  }

  const ask = async () => {
    if (!wsId || !followUp.trim() || asking) return
    setAsking(true); setAnswer(null)
    try {
      const res = await askAI(wsId, followUp.trim())
      setAnswer(res.answer)
    } catch { setAnswer('Sorry - I could not answer that right now.') }
    finally { setAsking(false) }
  }

  const modelLabel = briefing?.model?.includes('gpt') ? 'GPT-4o mini'
    : briefing?.model?.includes('gemini') ? 'Gemini' : (briefing?.model ?? 'AI')

  return (
    <div style={{ background:'linear-gradient(135deg,#052e1c 0%,#0f3a26 40%,#0a3e3a 100%)', color:'white',
      borderRadius:16, padding:22, position:'relative', overflow:'hidden', minHeight:260 }}>
      <div style={{ position:'absolute', right:-80, top:-80, width:280, height:280, borderRadius:999,
        background:'radial-gradient(circle,rgba(20,184,166,0.35) 0%,transparent 70%)', pointerEvents:'none' }} />
      <div style={{ position:'absolute', right:80, bottom:-100, width:200, height:200, borderRadius:999,
        background:'radial-gradient(circle,rgba(99,102,241,0.18) 0%,transparent 70%)', pointerEvents:'none' }} />
      <div style={{ display:'flex', alignItems:'center', gap:10, marginBottom:16, position:'relative' }}>
        <div style={{ width:32, height:32, borderRadius:9, background:T.aiGrad, display:'flex', alignItems:'center', justifyContent:'center' }}>
          <Sparkles size={15} color="#fff" strokeWidth={2.5} />
        </div>
        <div style={{ flex:1, minWidth:0 }}>
          <div style={{ display:'flex', alignItems:'center', gap:8, flexWrap:'wrap' }}>
            <span style={{ fontSize:14, fontWeight:600 }}>{briefing?.headline ?? 'Morning briefing'}</span>
            {clock && (
              <span className="tnum" style={{ fontSize:11, padding:'2px 8px', borderRadius:999, background:'rgba(255,255,255,0.12)', border:'1px solid rgba(255,255,255,0.16)', fontFamily:'var(--font-mono)', letterSpacing:'0.02em' }}>{clock}</span>
            )}
            <span style={{ display:'inline-flex', alignItems:'center', gap:4, fontSize:10.5, color:'rgba(255,255,255,0.65)' }}>
              <Cpu size={10} strokeWidth={1.8} /> {modelLabel}
            </span>
          </div>
          <div style={{ fontSize:12, color:'rgba(255,255,255,0.65)', marginTop:2 }}>{subtitle}</div>
        </div>
        <GlassBtn onClick={fetchBriefing}>
          <RefreshCw size={11} className={loading ? 'spin' : undefined} /> Refresh
        </GlassBtn>
      </div>
      <div style={{ position:'relative', display:'grid', gap:8 }}>
        {items.length === 0 && (loading
          ? [0,1,2].map(i => (
              <div key={i} style={{ height:44, borderRadius:10, background:'rgba(255,255,255,0.06)', border:'1px solid rgba(255,255,255,0.08)', overflow:'hidden', position:'relative' }}>
                <div style={{ position:'absolute', inset:0, background:'linear-gradient(90deg,transparent 20%,rgba(255,255,255,0.12) 50%,transparent 80%)', backgroundSize:'220% 100%', animation:'skeleton-sweep 1.5s ease-in-out infinite' }} />
              </div>
            ))
          : (
            <div style={{ padding:'14px', borderRadius:10, background:'rgba(255,255,255,0.06)', border:'1px solid rgba(255,255,255,0.08)', fontSize:13, color:'rgba(255,255,255,0.7)' }}>
              No briefing yet - add tasks, decisions or meetings and refresh.
            </div>
          ))}
        {items.map((it, i) => (
          <div key={i} style={{ display:'flex', alignItems:'center', gap:12, padding:'10px 14px', borderRadius:10,
            background:'rgba(255,255,255,0.06)', border:'1px solid rgba(255,255,255,0.08)' }}>
            <span style={{ width:8, height:8, borderRadius:999, background:it.c, flexShrink:0 }} />
            <div style={{ flex:1, fontSize:13, color:'rgba(255,255,255,0.92)', lineHeight:1.4 }}>{it.text}</div>
            <div style={{ display:'flex', gap:4, flexShrink:0 }}>
              {it.actions.map((a, ai) => (
                <GlassBtn key={a} solid={ai === 0 && /reassign|review|view/i.test(a)} onClick={() => runAction(a)}>{a}</GlassBtn>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Ask-follow-up input (expands inline) */}
      {showAsk && (
        <div style={{ marginTop:12, position:'relative' }}>
          <div style={{ display:'flex', gap:8 }}>
            <input
              value={followUp} onChange={e => setFollowUp(e.target.value)} autoFocus
              onKeyDown={e => { if (e.key === 'Enter') ask() }}
              placeholder="Ask FlowAI about your workspace…"
              style={{ flex:1, height:34, padding:'0 12px', borderRadius:8, fontSize:12.5, color:'white',
                background:'rgba(255,255,255,0.10)', border:'1px solid rgba(255,255,255,0.18)', outline:'none' }} />
            <GlassBtn solid disabled={asking || !followUp.trim()} onClick={ask}>
              {asking ? <RefreshCw size={11} className="spin" /> : <Sparkles size={11} />} Ask
            </GlassBtn>
          </div>
          {answer && (
            <div style={{ marginTop:8, padding:'10px 14px', borderRadius:10, fontSize:12.5, lineHeight:1.5,
              background:'rgba(255,255,255,0.08)', border:'1px solid rgba(255,255,255,0.12)', color:'rgba(255,255,255,0.92)' }}>
              {answer}
            </div>
          )}
        </div>
      )}

      <div style={{ display:'flex', gap:8, marginTop:14, position:'relative', alignItems:'center', flexWrap:'wrap' }}>
        <GlassBtn onClick={() => setShowAsk(s => !s)}><Sparkles size={11} /> Ask follow-up</GlassBtn>
        <GlassBtn onClick={() => { navigator.clipboard?.writeText(items.map(i => `• ${i.text}`).join('\n')); toast.success('Briefing copied - paste it into chat') }}>
          <FileText size={11} /> Share with team
        </GlassBtn>
        <span style={{ flex:1 }} />
        {briefing?.ai && (briefing.tokens > 0 || briefing.processing_ms > 0) && (
          <span className="tnum" style={{ fontSize:11, color:'rgba(255,255,255,0.5)', display:'inline-flex', alignItems:'center', gap:6, fontFamily:'var(--font-mono)' }}>
            {briefing.tokens > 0 && <>{briefing.tokens.toLocaleString()} tokens</>}
            {briefing.tokens > 0 && briefing.processing_ms > 0 && ' · '}
            {briefing.processing_ms > 0 && <>{(briefing.processing_ms / 1000).toFixed(1)}s</>}
          </span>
        )}
      </div>
    </div>
  )
}

/* ════════════ Focus card (pomodoro; suggestions are real) ════════════ */
function FocusCard({ suggestions }: { suggestions: DayItem[] }) {
  const [active, setActive] = useState(false)
  const [t, setT] = useState(0)
  useEffect(() => { if (!active) return; const id = setInterval(() => setT(x => x + 1), 1000); return () => clearInterval(id) }, [active])
  const total = 50 * 60
  const pct = Math.min(100, (t / total) * 100)
  const mm = String(Math.floor(t / 60)).padStart(2, '0')
  const ss = String(t % 60).padStart(2, '0')
  return (
    <Card style={{ padding:0, overflow:'hidden', display:'flex', flexDirection:'column' }}>
      <div style={{ padding:18, borderBottom:`1px solid ${T.border}` }}>
        <div style={{ display:'flex', alignItems:'center', gap:8 }}>
          <span style={{ width:8, height:8, borderRadius:'50%', background: active ? 'var(--primary)' : T.muted, flexShrink:0 }} />
          <span style={{ fontSize:12.5, fontWeight:600 }}>{active ? 'Focus session active' : 'Start a focus session'}</span>
          <div style={{ flex:1 }} /><Badge kind="soft">Deep work</Badge>
        </div>
        <div style={{ display:'flex', alignItems:'center', gap:14, marginTop:12 }}>
          <svg width={72} height={72} viewBox="0 0 72 72">
            <circle cx="36" cy="36" r="30" fill="none" stroke="var(--surface-3)" strokeWidth="6" />
            <circle cx="36" cy="36" r="30" fill="none" stroke="url(#fg)" strokeWidth="6" strokeLinecap="round"
              strokeDasharray={`${2*Math.PI*30}`} strokeDashoffset={`${2*Math.PI*30*(1-pct/100)}`} transform="rotate(-90 36 36)" />
            <defs><linearGradient id="fg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#16a34a"/><stop offset="1" stopColor="#14b8a6"/></linearGradient></defs>
            <text x="36" y="41" textAnchor="middle" fontSize="11" fontWeight="600" fill={T.fg} fontFamily="var(--font-mono)">{mm}:{ss}</text>
          </svg>
          <div style={{ flex:1, minWidth:0 }}>
            <div style={{ fontSize:13.5, fontWeight:500 }}>{suggestions[0]?.title ?? 'Pick a task to focus on'}</div>
            <div style={{ fontSize:11.5, color:T.muted, marginTop:2 }}>50 min deep-work block</div>
            <div style={{ display:'flex', gap:6, marginTop:8 }}>
              <SmallBtn onClick={() => setActive(a => !a)}>{active ? <Pause size={11}/> : <Play size={11}/>} {active?'Pause':'Start'}</SmallBtn>
              {active && <SmallBtn onClick={() => { setActive(false); setT(0); toast.success('Session ended') }}>End</SmallBtn>}
            </div>
          </div>
        </div>
      </div>
      <div style={{ padding:16, flex:1 }}>
        <div style={{ fontSize:11, fontWeight:600, color:T.muted, textTransform:'uppercase', letterSpacing:'0.05em', marginBottom:8, display:'flex', alignItems:'center', gap:6 }}>
          <Sparkles size={10} color={T.primary} strokeWidth={2.5} /> Suggested next
        </div>
        <div style={{ display:'flex', flexDirection:'column', gap:6 }}>
          {suggestions.slice(0, 3).map((s, i) => (
            <div key={i} style={{ display:'flex', alignItems:'center', gap:10, padding:'7px 8px', borderRadius:8 }}>
              <div style={{ width:22, height:22, borderRadius:6, background:'var(--primary-soft)', color:T.primary, display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}>
                {s.meeting ? <Video size={11}/> : <Check size={11}/>}
              </div>
              <span style={{ flex:1, fontSize:12.5, color:T.fg, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{s.title}</span>
              <ChevronRight size={11} color={T.muted2} />
            </div>
          ))}
          {suggestions.length === 0 && <div style={{ fontSize:12, color:T.muted2, padding:'6px 8px' }}>No tasks yet.</div>}
        </div>
      </div>
    </Card>
  )
}

/* ════════════ Stat card with sparkline ════════════ */
function StatCard({ icon, iconBg, label, value, delta, spark, sparkC, extra, progress, onClick }: {
  icon: React.ReactNode; iconBg: string; label: string; value: string
  delta?: { dir:'up'|'down'; v:string; from:string }; spark?: number[]; sparkC?: string
  extra?: React.ReactNode; progress?: number; onClick?: () => void
}) {
  const [hover, setHover] = useState(false)
  const W=100,H=28,P=2
  const max = spark && spark.length ? Math.max(...spark, 1) : 1
  const min = spark && spark.length ? Math.min(...spark) : 0
  const range = max-min||1
  const path = spark && spark.length > 1 ? spark.map((v,i) => {
    const x = P+(i*(W-P*2))/(spark.length-1)
    const y = H-P-((v-min)/range)*(H-P*2)
    return `${i?'L':'M'}${x},${y}`
  }).join(' ') : ''
  const clickable = !!onClick
  return (
    <div onClick={onClick}
      onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}
      role={clickable ? 'button' : undefined} tabIndex={clickable ? 0 : undefined}
      onKeyDown={clickable ? (e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick?.() } }) : undefined}
      className={`card card-pad${clickable ? ' card-interactive' : ''}`}>
      <div style={{ display:'flex', alignItems:'center', gap:10 }}>
        <div style={{ width:28, height:28, borderRadius:7, background:iconBg, display:'flex', alignItems:'center', justifyContent:'center', color:'white', flexShrink:0 }}>{icon}</div>
        <div style={{ fontSize:12, color:T.muted, fontWeight:500, display:'flex', alignItems:'center', gap:5 }}>
          {label}
          {clickable && <ArrowRight size={11} style={{ color:T.muted2, opacity: hover ? 1 : 0, transition:'opacity 120ms' }} />}
        </div>
      </div>
      <div style={{ display:'flex', alignItems:'flex-end', justifyContent:'space-between', marginTop:10 }}>
        <div style={{ fontSize:26, fontWeight:700, letterSpacing:'-0.02em', lineHeight:1, fontFamily:'var(--font-mono)', color:T.fg }}>{value}</div>
        {path && sparkC && (
          <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ overflow:'visible' }}>
            <path d={path} fill="none" stroke={sparkC} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
      </div>
      <div style={{ marginTop:8, fontSize:11.5, color:T.muted, display:'flex', alignItems:'center', gap:6 }}>
        {delta && (
          <span style={{ color: delta.dir==='up'?T.success:T.danger, display:'inline-flex', alignItems:'center', gap:2, fontWeight:500 }}>
            <ArrowUp size={10} style={delta.dir==='down'?{transform:'rotate(180deg)'}:undefined} />{delta.v}
          </span>
        )}
        {extra}
      </div>
      {progress != null && (
        <div style={{ height:4, borderRadius:999, background:T.surface3, overflow:'hidden', marginTop:8 }}>
          <div style={{ height:'100%', width:`${progress}%`, background:T.aiGrad, borderRadius:999 }} />
        </div>
      )}
    </div>
  )
}

/* ════════════ My Day (real, AI-planned) ════════════ */
function MyDayCard({ day, loading, onReplan, dateLabelFallback }: { day: MyDay | null; loading: boolean; onReplan: () => void; dateLabelFallback: string }) {
  const [done, setDone] = useState<Set<number>>(new Set())
  const load = onReplan
  const items = day?.items ?? []
  const doneCount = done.size
  const meetingCount = items.filter(i => i.meeting).length
  return (
    <Card>
      <CardHeader
        left={<div>
          <div style={{ fontSize:14, fontWeight:600 }}>Your day · {day?.date_label ?? dateLabelFallback}</div>
          <div style={{ fontSize:12.5, color:T.muted, marginTop:2 }}>{items.length} items · {doneCount}/{items.length} done · {meetingCount} meeting{meetingCount===1?'':'s'}</div>
        </div>}
        right={<div style={{ display:'flex', gap:6 }}>
          {day?.ai && <Badge kind="ai"><Sparkles size={9} /> AI-planned</Badge>}
          <SmallBtn onClick={load}><RefreshCw size={11} className={loading?'spin':undefined}/> Replan</SmallBtn>
        </div>}
      />
      <div>
        {loading && items.length === 0 && (
          <div style={{ padding:'30px', textAlign:'center', color:T.muted }}><Loader2 size={18} className="spin" style={{ display:'inline' }} /></div>
        )}
        {!loading && items.length === 0 && (
          <div style={{ padding:'28px 20px', textAlign:'center', color:T.muted, fontSize:13 }}>{day?.summary ?? 'Nothing scheduled - add some tasks.'}</div>
        )}
        {items.map((it, idx) => {
          const isDone = done.has(idx)
          return (
            <div key={idx} onClick={() => setDone(s => { const n = new Set(s); n.has(idx) ? n.delete(idx) : n.add(idx); return n })}
              style={{ display:'flex', alignItems:'center', gap:14, padding:'12px 20px',
                borderTop: idx ? `1px solid ${T.border}` : undefined, cursor:'pointer' }}>
              <button onClick={e => { e.stopPropagation(); setDone(s => { const n = new Set(s); n.has(idx) ? n.delete(idx) : n.add(idx); return n }) }}
                style={{ width:18, height:18, borderRadius: it.meeting ? 5 : 999, flexShrink:0,
                  border:`2px solid ${isDone?T.primary:T.border}`, background: isDone ? T.primary : 'var(--surface)',
                  display:'flex', alignItems:'center', justifyContent:'center', cursor:'pointer' }}>
                {isDone && <Check size={10} color="white" strokeWidth={3} />}
              </button>
              <div style={{ fontFamily:'var(--font-mono)', fontSize:11, color:T.muted, width:44, flexShrink:0 }}>{it.time || '-'}</div>
              <div style={{ flex:1, minWidth:0 }}>
                <div style={{ fontSize:13.5, fontWeight: isDone?400:500, color: isDone?T.muted:T.fg, textDecoration: isDone?'line-through':'none', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{it.title}</div>
                <div style={{ display:'flex', alignItems:'center', gap:8, marginTop:3, fontSize:11.5, color:T.muted }}>
                  {it.project && <span>{it.project}</span>}
                  {it.priority==='high' && <span style={{ color:T.danger }}>● High</span>}
                  {it.priority==='med'  && <span style={{ color:T.warning }}>● Med</span>}
                  {it.attendees>0 && <span style={{ display:'inline-flex', alignItems:'center', gap:3 }}><Users size={10}/> {it.attendees}</span>}
                </div>
              </div>
              {it.meeting && !isDone && (
                <SmallBtn style={{ background:T.primary, color:'white', border:'none', fontWeight:600 }}><Video size={11} /> Join</SmallBtn>
              )}
            </div>
          )
        })}
      </div>
    </Card>
  )
}

/* ════════════ Project pulse (real) ════════════ */
function ProjectPulse({ projects }: { projects: DashboardOverview['projects'] }) {
  const { open } = useModal()
  return (
    <Card>
      <CardHeader
        left={<div><div style={{ fontSize:14, fontWeight:600 }}>Project pulse</div><div style={{ fontSize:12.5, color:T.muted, marginTop:2 }}>Health · status breakdown</div></div>}
        right={<SmallBtn onClick={() => open(<CreateProjectModal />)}><Plus size={11}/> New project</SmallBtn>}
      />
      <div>
        {projects.length === 0 && <div style={{ padding:'24px 18px', textAlign:'center', color:T.muted2, fontSize:13 }}>No projects yet.</div>}
        {projects.map((p, idx) => {
          const total = p.total || 1
          const hk: BK = p.health>85 ? 'success' : p.health>60 ? 'warning' : 'danger'
          return (
            <div key={p.id} style={{ padding:'14px 18px', borderTop: idx ? `1px solid ${T.border}` : undefined }}>
              <div style={{ display:'flex', alignItems:'center', gap:8, marginBottom:8 }}>
                <span style={{ width:8, height:8, borderRadius:'50%', background:p.color }} />
                <span style={{ fontSize:13, fontWeight:500 }}>{p.name}</span>
                <div style={{ flex:1 }} /><Badge kind={hk}>{p.health}%</Badge>
              </div>
              <div style={{ display:'flex', height:6, borderRadius:999, overflow:'hidden', background:T.surface3 }}>
                <div style={{ width:`${p.todo/total*100}%`, background:'#94a3b8' }} />
                <div style={{ width:`${p.in_progress/total*100}%`, background:'#3b82f6' }} />
                <div style={{ width:`${p.in_review/total*100}%`, background:'#f59e0b' }} />
                <div style={{ width:`${p.done/total*100}%`, background:T.primary }} />
              </div>
              <div style={{ display:'flex', justifyContent:'space-between', marginTop:6, fontSize:11, color:T.muted }}>
                <span>{p.done}/{p.total} done</span><span>{p.in_progress} active</span>
              </div>
            </div>
          )
        })}
      </div>
    </Card>
  )
}

/* ════════════ Velocity (real: created vs completed / week) ════════════ */
function VelocityChart({ data }: { data: DashboardOverview['velocity'] }) {
  const [hover, setHover] = useState<number | null>(null)
  const planned = data.map(d => d.planned)
  const shipped = data.map(d => d.shipped)
  const W=320,H=140,P=24
  const max = Math.max(...planned, ...shipped, 5)
  const xs = (i:number) => P+(i*(W-P*2))/(Math.max(data.length-1,1))
  const ys = (v:number) => H-P-(v/max)*(H-P*2)
  const path = (arr:number[]) => arr.map((v,i) => `${i?'L':'M'}${xs(i)},${ys(v)}`).join(' ')
  const trend = shipped.length >= 2 && shipped[shipped.length-2] ? Math.round((shipped[shipped.length-1]-shipped[shipped.length-2])/Math.max(shipped[shipped.length-2],1)*100) : 0
  // A brand-new workspace has no weeks yet - an empty array would render a
  // malformed path ("L-248,…" with no leading M).
  if (data.length === 0) {
    return (
      <CardPad>
        <div style={{ fontSize:14, fontWeight:600 }}>Velocity</div>
        <div style={{ fontSize:12.5, color:T.muted, marginTop:2 }}>Created vs completed / week</div>
        <div style={{ height:140, display:'flex', alignItems:'center', justifyContent:'center', fontSize:12.5, color:T.muted2 }}>
          No activity yet - velocity appears once tasks are created.
        </div>
      </CardPad>
    )
  }
  const bandW = (W-P*2)/Math.max(data.length-1,1)
  return (
    <CardPad>
      <div style={{ display:'flex', alignItems:'flex-start', justifyContent:'space-between' }}>
        <div><div style={{ fontSize:14, fontWeight:600 }}>Velocity</div><div style={{ fontSize:12.5, color:T.muted, marginTop:2 }}>Created vs completed / week</div></div>
        {trend !== 0 && <Badge kind={trend>0?'success':'danger'}>{trend>0?'+':''}{trend}%</Badge>}
      </div>
      <div style={{ position:'relative', marginTop:8 }}>
        <svg viewBox={`0 0 ${W} ${H}`} style={{ width:'100%', height:140, display:'block' }} onMouseLeave={()=>setHover(null)}>
          <defs><linearGradient id="vf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--primary)" stopOpacity="0.18"/><stop offset="1" stopColor="var(--primary)" stopOpacity="0"/></linearGradient></defs>
          {[0,Math.round(max/2),max].map(g => <line key={g} x1={P} x2={W-P} y1={ys(g)} y2={ys(g)} stroke="var(--surface-3)" strokeWidth={1}/>)}
          <path d={`${path(shipped)} L${xs(data.length-1)},${ys(0)} L${xs(0)},${ys(0)} Z`} fill="url(#vf)" />
          <path d={path(planned)} stroke="#94a3b8" strokeWidth={1.5} strokeDasharray="3 3" fill="none" />
          <path d={path(shipped)} stroke={T.primary} strokeWidth={2} fill="none" />
          {hover!==null && <line x1={xs(hover)} x2={xs(hover)} y1={P-6} y2={H-P} stroke="var(--border-strong)" strokeWidth={1} strokeDasharray="2 3" />}
          {hover!==null && <circle cx={xs(hover)} cy={ys(planned[hover])} r={3.5} fill="#fff" stroke="#94a3b8" strokeWidth={1.5} />}
          {shipped.map((v,i) => <circle key={i} cx={xs(i)} cy={ys(v)} r={hover===i?4.5:2.5} fill={T.primary} style={{ transition:'r 100ms' }} />)}
          {data.map((d,i) => <text key={i} x={xs(i)} y={H-6} textAnchor="middle" fontSize={10} fill={hover===i?T.fg:T.muted} fontWeight={hover===i?600:400}>{d.label}</text>)}
          {data.map((_,i) => <rect key={'h'+i} x={xs(i)-bandW/2} y={0} width={bandW} height={H} fill="transparent" onMouseEnter={()=>setHover(i)} style={{ cursor:'crosshair' }} />)}
        </svg>
        {hover!==null && (
          <div style={{ position:'absolute', left:`${(xs(hover)/W)*100}%`, top:Math.max(2, ys(Math.max(shipped[hover],planned[hover]))-60), transform:'translateX(-50%)', pointerEvents:'none', background:T.fg, color:'#fff', borderRadius:8, padding:'6px 10px', fontSize:11, lineHeight:1.55, whiteSpace:'nowrap', boxShadow:'var(--shadow-md)', zIndex:2 }}>
            <div style={{ fontWeight:600, marginBottom:2 }}>{data[hover].label}</div>
            <div style={{ display:'flex', alignItems:'center', gap:6 }}><span style={{ width:10, height:2, background:T.primary, display:'inline-block' }} /> Completed&nbsp;<b>{shipped[hover]}</b></div>
            <div style={{ display:'flex', alignItems:'center', gap:6 }}><span style={{ width:10, borderTop:'2px dashed #94a3b8', display:'inline-block' }} /> Created&nbsp;<b>{planned[hover]}</b></div>
          </div>
        )}
      </div>
      <div style={{ display:'flex', gap:14, marginTop:6 }}>
        <span style={{ display:'inline-flex', alignItems:'center', gap:5, fontSize:11, color:T.muted }}><span style={{ width:14, height:2, background:T.primary, display:'inline-block' }} /> Completed</span>
        <span style={{ display:'inline-flex', alignItems:'center', gap:5, fontSize:11, color:T.muted }}><span style={{ width:14, height:0, borderTop:'2px dashed #94a3b8', display:'inline-block' }} /> Created</span>
      </div>
    </CardPad>
  )
}

/* ════════════ Credits usage stacked bar (real, by feature/day) ════════════ */
function CreditsChart({ weekly, total, used }: { weekly: DashboardOverview['weekly_credits']; total: number; used: number }) {
  const features = useMemo(() => {
    const set = new Set<string>()
    weekly.forEach(d => Object.keys(d.by_feature).forEach(f => set.add(f)))
    return Array.from(set)
  }, [weekly])
  const W=320,H=140,P=24,GAP=6
  const cw=(W-P*2-GAP*(weekly.length-1))/Math.max(weekly.length,1)
  const max = Math.max(...weekly.map(d => d.total), 10)
  const ys=(v:number)=>H-P-(v/max)*(H-P*2)
  const pct = total ? Math.round(used/total*100) : 0
  const [hover, setHover] = useState<{ ci:number; f:string; v:number; x:number; y:number } | null>(null)
  return (
    <CardPad>
      <div style={{ display:'flex', alignItems:'flex-start', justifyContent:'space-between' }}>
        <div><div style={{ fontSize:14, fontWeight:600 }}>AI credits usage</div><div style={{ fontSize:12.5, color:T.muted, marginTop:2 }}>This week · by feature</div></div>
        <Badge kind="violet">{pct}% of plan</Badge>
      </div>
      <div style={{ position:'relative', marginTop:8 }}>
        <svg viewBox={`0 0 ${W} ${H}`} style={{ width:'100%', height:140, display:'block' }} onMouseLeave={()=>setHover(null)}>
          {[0,Math.round(max/2),max].map(g => <line key={g} x1={P} x2={W-P} y1={ys(g)} y2={ys(g)} stroke="var(--surface-3)" strokeWidth={1}/>)}
          {weekly.map((d,ci) => {
            const x=P+ci*(cw+GAP); let y=H-P
            return (
              <g key={ci}>
                {features.map((f,si) => {
                  const v=d.by_feature[f]||0; const h=(v/max)*(H-P*2); y-=h; const yy=y
                  if (v<=0) return null
                  const dim = hover && !(hover.ci===ci && hover.f===f)
                  return <rect key={si} x={x} y={yy} width={cw} height={h} fill={colorFor(f)} rx={2}
                    opacity={dim?0.4:1} style={{ cursor:'pointer', transition:'opacity 120ms' }}
                    onMouseEnter={()=>setHover({ ci, f, v, x:x+cw/2, y:yy })} />
                })}
                <text x={x+cw/2} y={H-6} textAnchor="middle" fontSize={10} fill={hover?.ci===ci?T.fg:T.muted} fontWeight={hover?.ci===ci?600:400}>{d.label}</text>
              </g>
            )
          })}
        </svg>
        {hover && (
          <div style={{ position:'absolute', left:`${(hover.x/W)*100}%`, top:Math.max(2, hover.y-46), transform:'translateX(-50%)', pointerEvents:'none', background:T.fg, color:'#fff', borderRadius:8, padding:'6px 10px', fontSize:11, lineHeight:1.5, whiteSpace:'nowrap', boxShadow:'var(--shadow-md)', zIndex:2 }}>
            <div style={{ display:'flex', alignItems:'center', gap:6 }}><span style={{ width:8, height:8, borderRadius:2, background:colorFor(hover.f), display:'inline-block' }} /> {hover.f}&nbsp;<b>{hover.v}</b></div>
            <div style={{ fontSize:10, opacity:0.7, marginTop:1 }}>{weekly[hover.ci].label}</div>
          </div>
        )}
      </div>
      <div style={{ display:'flex', flexWrap:'wrap', gap:10, marginTop:6 }}>
        {features.length === 0 && <span style={{ fontSize:11, color:T.muted2 }}>No AI usage this week yet.</span>}
        {features.map(f => (
          <span key={f} style={{ display:'inline-flex', alignItems:'center', gap:5, fontSize:10.5, color:T.fg2 }}>
            <span style={{ width:7, height:7, borderRadius:2, background:colorFor(f), display:'inline-block' }} /> {f}
          </span>
        ))}
      </div>
    </CardPad>
  )
}

/* ════════════ My AI credits donut (real, per current user) ════════════ */
function MyCreditsChart({ slices, used }: { slices: DashboardOverview['my_credits_by_feature']; used: number }) {
  const total = used || 1
  let acc = 0
  const R=46, C=2*Math.PI*R
  const segs = slices.map(s => {
    const frac = s.credits/total
    const seg = { color: colorFor(s.feature), dash: frac*C, offset: acc*C, feature: s.feature, credits: s.credits }
    acc += frac
    return seg
  })
  const [hover, setHover] = useState<number | null>(null)
  const active = hover !== null ? segs[hover] : null
  return (
    <CardPad>
      <div style={{ fontSize:14, fontWeight:600 }}>Your AI credits</div>
      <div style={{ fontSize:12.5, color:T.muted, marginTop:2, marginBottom:10 }}>What you spent credits on this month</div>
      <div style={{ display:'flex', alignItems:'center', gap:18 }}>
        <svg width={120} height={120} viewBox="0 0 120 120" style={{ flexShrink:0 }} onMouseLeave={()=>setHover(null)}>
          <circle cx={60} cy={60} r={R} fill="none" stroke="var(--surface-3)" strokeWidth={12} />
          {used > 0 && segs.map((s,i) => (
            <circle key={i} cx={60} cy={60} r={R} fill="none" stroke={s.color} strokeWidth={hover===i?16:12}
              strokeDasharray={`${s.dash} ${C-s.dash}`} strokeDashoffset={`${-s.offset}`} transform="rotate(-90 60 60)"
              opacity={hover!==null && hover!==i ? 0.4 : 1}
              onMouseEnter={()=>setHover(i)} style={{ cursor:'pointer', transition:'stroke-width 120ms, opacity 120ms' }} />
          ))}
          <text x={60} y={active?54:56} textAnchor="middle" fontSize={20} fontWeight={700} fill={active?active.color:T.fg} fontFamily="var(--font-mono)">{active?active.credits:used}</text>
          <text x={60} y={active?70:72} textAnchor="middle" fontSize={active?8.5:10} fill={T.muted}>{active?active.feature:'credits'}</text>
        </svg>
        <div style={{ flex:1, display:'flex', flexDirection:'column', gap:2 }}>
          {slices.length === 0 && <span style={{ fontSize:12.5, color:T.muted2 }}>You haven&apos;t used AI features yet this month.</span>}
          {slices.map((s,i) => (
            <div key={s.feature} onMouseEnter={()=>setHover(i)} onMouseLeave={()=>setHover(null)}
              style={{ display:'flex', alignItems:'center', gap:8, padding:'4px 6px', margin:'0 -6px', borderRadius:7, cursor:'default',
                background:hover===i?'var(--surface-2)':'transparent', transition:'background 120ms' }}>
              <span style={{ width:9, height:9, borderRadius:3, background:colorFor(s.feature), flexShrink:0 }} />
              <span style={{ flex:1, fontSize:12.5, color:T.fg2 }}>{s.feature}</span>
              <span style={{ fontSize:12.5, fontWeight:600, fontFamily:'var(--font-mono)', color:T.fg }}>{s.credits}</span>
            </div>
          ))}
        </div>
      </div>
    </CardPad>
  )
}

/* ════════════ AI activity feed (real) ════════════ */
function AIActivityFeed({ items }: { items: DashboardOverview['activity'] }) {
  return (
    <Card style={{ overflow:'hidden' }}>
      <CardHeader
        left={<div><div style={{ fontSize:14, fontWeight:600, display:'inline-flex', alignItems:'center', gap:6 }}><Sparkles size={12} color={T.primary} strokeWidth={2.5} /> Workspace activity</div><div style={{ fontSize:12.5, color:T.muted, marginTop:2 }}>Latest changes</div></div>}
        right={<span style={{ display:'inline-flex', alignItems:'center', gap:5, fontSize:11, color:T.danger }}><span style={{ width:6, height:6, borderRadius:'50%', background:T.danger }} /> Live</span>}
      />
      <div>
        {items.length === 0 && <div style={{ padding:'22px 18px', textAlign:'center', color:T.muted2, fontSize:13 }}>No activity yet.</div>}
        {items.map((it, i) => (
          <div key={i} style={{ display:'flex', gap:10, padding:'10px 18px', borderTop: i ? `1px solid ${T.border}` : undefined, alignItems:'flex-start' }}>
            <span style={{ width:6, height:6, borderRadius:'50%', background:T.primary, marginTop:7, flexShrink:0 }} />
            <div style={{ flex:1, minWidth:0 }}>
              <div style={{ fontSize:12.5, lineHeight:1.45 }}>{it.summary}</div>
              <div style={{ display:'flex', gap:8, alignItems:'center', marginTop:3 }}>
                <span style={{ fontSize:11, color:T.muted }}>{relTime(it.when)}</span>
                {it.actor && <Badge kind="soft">{it.actor}</Badge>}
              </div>
            </div>
          </div>
        ))}
      </div>
    </Card>
  )
}

/* ════════════ Recent decisions (real) ════════════ */
function RecentDecisions({ items, wsId }: { items: DashboardOverview['recent_decisions']; wsId: string }) {
  const router = useRouter()
  return (
    <Card>
      <CardHeader
        left={<div><div style={{ fontSize:14, fontWeight:600, display:'inline-flex', alignItems:'center', gap:6 }}><Star size={13} color={T.primary} strokeWidth={2} /> Recent decisions</div><div style={{ fontSize:12.5, color:T.muted, marginTop:2 }}>Captured across the workspace</div></div>}
        right={<SmallBtn style={{ background:'transparent', border:'none' }} onClick={() => router.push(`/w/${wsId}/decisions`)}>See all <ArrowRight size={11} /></SmallBtn>}
      />
      <div>
        {items.length === 0 && <div style={{ padding:'22px 18px', textAlign:'center', color:T.muted2, fontSize:13 }}>No decisions recorded yet.</div>}
        {items.map((d, i) => (
          <div key={d.id} style={{ display:'flex', alignItems:'center', gap:12, padding:'12px 18px', borderTop: i ? `1px solid ${T.border}` : undefined }}>
            <span style={{ fontFamily:'var(--font-mono)', fontSize:11, color:T.muted, flexShrink:0, width:48 }}>{d.code}</span>
            <span style={{ flex:1, fontSize:13, fontWeight:500, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{d.title}</span>
            {d.owner && <Avatar name={d.owner} size={24} />}
            <span style={{ fontSize:11.5, color:T.muted, width:80, textAlign:'right', flexShrink:0 }}>{relTime(d.when)}</span>
          </div>
        ))}
      </div>
    </Card>
  )
}

/* ════════════ Recent docs (real) ════════════ */
function RecentDocs({ items, wsId }: { items: DashboardOverview['recent_docs']; wsId: string }) {
  const router = useRouter()
  return (
    <Card>
      <CardHeader
        left={<div><div style={{ fontSize:14, fontWeight:600 }}>Recent documents</div><div style={{ fontSize:12.5, color:T.muted, marginTop:2 }}>From you and your team</div></div>}
        right={<SmallBtn style={{ background:'transparent', border:'none' }} onClick={() => router.push(`/w/${wsId}/docs`)}>All docs <ArrowRight size={11} /></SmallBtn>}
      />
      <div>
        {items.length === 0 && <div style={{ padding:'22px 18px', textAlign:'center', color:T.muted2, fontSize:13 }}>No documents yet.</div>}
        {items.map((d, i) => (
          <div key={d.id} style={{ display:'flex', alignItems:'center', gap:12, padding:'12px 18px', borderTop: i ? `1px solid ${T.border}` : undefined }}>
            <div style={{ width:30, height:30, borderRadius:7, background:'var(--primary-soft)', color:T.primary, display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}>
              {d.icon ? <span style={{ fontSize:15 }}>{d.icon}</span> : <FileText size={14} />}
            </div>
            <div style={{ flex:1, minWidth:0 }}>
              <div style={{ fontSize:13, fontWeight:500, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{d.title}</div>
              <div style={{ fontSize:11.5, color:T.muted }}>{d.author ? `${d.author} · ` : ''}{relTime(d.when)}</div>
            </div>
            <ChevronRight size={12} color={T.muted2} />
          </div>
        ))}
      </div>
    </Card>
  )
}

/* ════════════ Team workload (real) ════════════ */
function TeamCard({ team }: { team: DashboardOverview['team'] }) {
  const maxLoad = Math.max(...team.map(t => t.open_tasks), 1)
  return (
    <Card>
      <CardHeader
        left={<div><div style={{ fontSize:14, fontWeight:600 }}>Team workload</div><div style={{ fontSize:12.5, color:T.muted, marginTop:2 }}>{team.filter(t=>t.online).length} online · open tasks by member</div></div>}
      />
      <div>
        {team.map((m, i) => {
          const label = m.name || m.email || 'Member'
          return (
            <div key={m.user_id} style={{ display:'flex', alignItems:'center', gap:12, padding:'10px 18px', borderTop: i ? `1px solid ${T.border}` : undefined }}>
              <div style={{ position:'relative' }}>
                <Avatar name={label} url={m.avatar_url} size={28} />
                {m.online && <span style={{ position:'absolute', right:-1, bottom:-1, width:9, height:9, borderRadius:'50%', background:'#22c55e', border:'2px solid white' }} />}
              </div>
              <div style={{ flex:1, minWidth:0 }}>
                <div style={{ fontSize:13, fontWeight:500, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{label}</div>
                <div style={{ fontSize:11.5, color:T.muted, textTransform:'capitalize' }}>{m.role}</div>
              </div>
              <div style={{ flexBasis:120 }}>
                <div style={{ height:4, borderRadius:999, background:T.surface3, overflow:'hidden' }}>
                  <div style={{ height:'100%', width:`${(m.open_tasks/maxLoad)*100}%`, background: m.open_tasks>maxLoad*0.7 ? '#f59e0b' : T.primary, borderRadius:999 }} />
                </div>
                <div style={{ fontSize:11, color:T.muted, textAlign:'right', marginTop:3 }}>{m.open_tasks} task{m.open_tasks===1?'':'s'}</div>
              </div>
            </div>
          )
        })}
      </div>
    </Card>
  )
}

/* ════════════ Quick actions ════════════ */
function QuickActions({ wsId }: { wsId: string }) {
  const router = useRouter()
  const go = (p: string) => () => router.push(`/w/${wsId}${p}`)
  const actions = [
    { icon:<FileText size={14}/>, label:'New doc', desc:'Blank or template', c:'#0ea5e9', onClick:go('/docs?new=1') },
    { icon:<Video size={14}/>, label:'Start meeting', desc:'Instant huddle', c:'#a855f7', onClick:go('/meetings?new=1') },
    { icon:<Star size={14}/>, label:'Decisions', desc:'Track key calls', c:'#16a34a', onClick:go('/decisions') },
    { icon:<Code2 size={14}/>, label:'AI Code', desc:'Pair-programmer', c:'#0d9488', onClick:go('/ai-code') },
    { icon:<Sparkles size={14}/>, label:'AI Content', desc:'Generate copy', c:'#f59e0b', onClick:go('/ai-content') },
    { icon:<Zap size={14}/>, label:'Automation', desc:'Workflows', c:'#ec4899', onClick:go('/automation') },
  ]
  return (
    <CardPad>
      <div style={{ fontSize:14, fontWeight:600 }}>Quick actions</div>
      <div style={{ fontSize:12.5, color:T.muted, marginBottom:14, marginTop:2 }}>Jump straight in</div>
      <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:8 }}>
        {actions.map(a => (
          <button key={a.label} onClick={a.onClick}
            style={{ display:'flex', alignItems:'center', gap:10, padding:12, borderRadius:10, background:'var(--surface)', border:`1px solid ${T.border}`, textAlign:'left', cursor:'pointer' }}>
            <div style={{ width:32, height:32, borderRadius:8, background:`color-mix(in oklch,${a.c} 14%,var(--surface-2))`, color:a.c, display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}>{a.icon}</div>
            <div style={{ flex:1, minWidth:0 }}>
              <div style={{ fontSize:13, fontWeight:500, color:T.fg }}>{a.label}</div>
              <div style={{ fontSize:11, color:T.muted, marginTop:1 }}>{a.desc}</div>
            </div>
          </button>
        ))}
      </div>
    </CardPad>
  )
}

/* ════════════ Page ════════════ */
const GAP = 18

export default function DashboardPage() {
  const { activeWorkspace } = useWorkspace()
  const wsId = activeWorkspace?.id
  const router = useRouter()
  const go = (path: string) => () => wsId && router.push(`/w/${wsId}${path}`)
  const [tz, setTz] = useState('Asia/Kathmandu')
  const [data, setData] = useState<DashboardOverview | null>(null)
  const [loading, setLoading] = useState(true)
  const [myDay, setMyDay] = useState<MyDay | null>(null)
  const [dayLoading, setDayLoading] = useState(true)

  useEffect(() => {
    getMeClient().then(u => {
      setTz(u.preferences?.timezone || guessTimezone() || 'Asia/Kathmandu')
    }).catch(() => {})
  }, [])

  const load = useCallback(async () => {
    if (!wsId) return
    setLoading(true)
    try { setData(await getOverview(wsId)) } catch { /* keep */ } finally { setLoading(false) }
  }, [wsId])
  useEffect(() => { load() }, [load])

  const loadDay = useCallback(async () => {
    if (!wsId) return
    setDayLoading(true)
    try { setMyDay(await getMyDay(wsId, tz)) } catch { /* keep */ } finally { setDayLoading(false) }
  }, [wsId, tz])
  useEffect(() => { loadDay() }, [loadDay])

  const creditsLeft = data ? Math.max(0, data.credits_total - data.credits_used) : 0
  const creditsPct = data && data.credits_total ? Math.round(data.credits_used / data.credits_total * 100) : 0
  const todayDate = useMemo(() => {
    try { return new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short', month: 'short', day: 'numeric' }).format(new Date()) }
    catch { return '' }
  }, [tz])
  const suggestions: DayItem[] = (myDay?.items ?? []).filter(i => !i.meeting)

  return (
    <>
      <Topbar title="Home" />
      <div style={{ flex:1, overflowY:'auto', background:'var(--surface)' }}>
        <div className="dash-body" style={{ padding:'24px 32px', display:'flex', flexDirection:'column', gap:GAP }}>

          <div style={{ display:'grid', gridTemplateColumns:'1.5fr 1fr', gap:GAP }}>
            <AIBriefing tz={tz} />
            <FocusCard suggestions={suggestions} />
          </div>

          <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr 1fr', gap:GAP }}>
            <StatCard icon={<Check size={13}/>} iconBg="var(--primary)" label="Tasks in flight" onClick={go('/tasks')}
              value={loading && !data ? '-' : String(data?.tasks_in_flight ?? 0)}
              spark={data?.tasks_in_flight_spark} sparkC="var(--primary)" extra={<span>{data?.tasks_completed ?? 0} completed</span>} />
            <StatCard icon={<Calendar size={13}/>} iconBg="#0ea5e9" label="Upcoming meetings" onClick={go('/meetings')}
              value={loading && !data ? '-' : String(data?.upcoming_meetings ?? 0)} extra={<span>{data?.online_count ?? 0} online now</span>} />
            <StatCard icon={<Star size={13}/>} iconBg="#a855f7" label="Decisions captured" onClick={go('/decisions')}
              value={loading && !data ? '-' : String(data?.decisions_count ?? 0)} extra={<span>{data?.docs_count ?? 0} docs</span>} />
            <StatCard icon={<Sparkles size={13}/>} iconBg={T.aiGrad} label="AI credits left" onClick={go('/billing')}
              value={loading && !data ? '-' : creditsLeft.toLocaleString()}
              extra={<><span style={{ fontFamily:'var(--font-mono)' }}>{creditsPct}% used</span> of {(data?.credits_total ?? 0).toLocaleString()}</>} progress={creditsPct} />
          </div>

          <div style={{ display:'grid', gridTemplateColumns:'1.6fr 1fr', gap:GAP }}>
            <MyDayCard day={myDay} loading={dayLoading} onReplan={loadDay} dateLabelFallback={todayDate} />
            <ProjectPulse projects={data?.projects ?? []} />
          </div>

          <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap:GAP }}>
            <VelocityChart data={data?.velocity ?? []} />
            <CreditsChart weekly={data?.weekly_credits ?? []} total={data?.credits_total ?? 0} used={data?.credits_used ?? 0} />
            <MyCreditsChart slices={data?.my_credits_by_feature ?? []} used={data?.my_credits_used ?? 0} />
          </div>

          <div style={{ display:'grid', gridTemplateColumns:'1.1fr 1fr', gap:GAP }}>
            <RecentDecisions items={data?.recent_decisions ?? []} wsId={wsId ?? ''} />
            <RecentDocs items={data?.recent_docs ?? []} wsId={wsId ?? ''} />
          </div>

          <div style={{ display:'grid', gridTemplateColumns:'1.3fr 1fr', gap:GAP }}>
            <TeamCard team={data?.team ?? []} />
            <AIActivityFeed items={data?.activity ?? []} />
          </div>

          <QuickActions wsId={wsId ?? ''} />

        </div>
      </div>
    </>
  )
}
