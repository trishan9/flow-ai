'use client'

// AI Content Studio - three calm modes behind one clean switcher:
//   • Write  - pick a template, describe the idea, stream a draft, then refine,
//              save to the library, send to a channel/DM, or push to Docs.
//   • Voice  - an ElevenLabs-style studio: filterable voice library, advanced
//              settings (stability/similarity/style/speed/model) and a real
//              waveform player.
//   • Library- everything you saved, reopenable / sendable / removable.
// Every datum is live (credits from /billing/usage, saved items from the API).

import React from 'react'
import { useRouter } from 'next/navigation'
import { Icon, Badge, Avatar } from '@/components/flowai/primitives'
import { useToast, useModal } from '@/components/flowai/overlays'
import { ConfirmDialog } from '@/components/flowai/modals'
import { Select } from '@/components/ui/Select'
import { streamSSE } from '@/lib/api/stream'
import { getUsage, type Usage } from '@/lib/api/billing'
import { listVoices, generateVoice, type Voice, type VoiceSettings } from '@/lib/api/voice'
import { createDoc } from '@/lib/api/docs'
import { listContentItems, saveContentItem, deleteContentItem, type ContentItem } from '@/lib/api/content'
import { listChannels, sendMessage, openDM, type Channel } from '@/lib/api/chat'
import { listMembers, memberLabel, type Member } from '@/lib/api/members'
import { useWorkspace } from '@/contexts/workspace-context'

type Mode = 'write' | 'voice' | 'library'

interface Template { ico: string; title: string; hint: string; tag: string; type: string; placeholder?: string }

const TEMPLATES: Template[] = [
  { ico: 'doc', title: 'Blog post', hint: 'SEO long-form article', tag: 'Marketing', type: 'SEO blog post', placeholder: 'Announce our new AI code-review feature and why it matters for teams' },
  { ico: 'share', title: 'X / Twitter thread', hint: '5-7 tweets with a hook', tag: 'Marketing', type: 'engaging X/Twitter thread (5-7 tweets)', placeholder: 'A thread on shipping AI features responsibly' },
  { ico: 'sparkles', title: 'Landing page copy', hint: 'Hero + sections + CTA', tag: 'Marketing', type: 'high-converting landing page copy with hero, benefits and CTA' },
  { ico: 'msg', title: 'LinkedIn post', hint: 'Professional & personable', tag: 'Marketing', type: 'LinkedIn post' },
  { ico: 'mail', title: 'Newsletter', hint: 'Monthly update email', tag: 'Marketing', type: 'email newsletter' },
  { ico: 'inbox', title: 'Cold email', hint: 'Personalized outbound', tag: 'Sales', type: 'personalized cold outbound email', placeholder: 'Reaching a Head of Eng at a 50-person startup about our platform' },
  { ico: 'send', title: 'Follow-up email', hint: 'Nudge after no reply', tag: 'Sales', type: 'polite sales follow-up email' },
  { ico: 'card', title: 'Sales proposal', hint: 'Value + pricing outline', tag: 'Sales', type: 'sales proposal outline' },
  { ico: 'doc', title: 'PRD draft', hint: 'Problem · goals · scope', tag: 'Product', type: 'product requirements doc (PRD) with problem, goals, scope, success metrics' },
  { ico: 'star', title: 'Release notes', hint: 'Changelog-style', tag: 'Product', type: 'changelog-style release notes' },
  { ico: 'list', title: 'User stories', hint: 'As a… I want… so that…', tag: 'Product', type: 'set of agile user stories with acceptance criteria' },
  { ico: 'flow', title: 'Feature spec', hint: 'Detailed spec doc', tag: 'Product', type: 'detailed feature specification' },
  { ico: 'code', title: 'Tech design doc', hint: 'Architecture + tradeoffs', tag: 'Engineering', type: 'technical design document with architecture and tradeoffs' },
  { ico: 'branch', title: 'PR description', hint: 'What/why/testing', tag: 'Engineering', type: 'pull request description with summary, changes and testing notes' },
  { ico: 'doc', title: 'README', hint: 'Project docs', tag: 'Engineering', type: 'project README' },
  { ico: 'hash', title: 'Slack announcement', hint: 'Concise team update', tag: 'Team', type: 'concise Slack team announcement' },
  { ico: 'calendar', title: 'Meeting agenda', hint: 'Bullet-pointed outline', tag: 'Team', type: 'structured meeting agenda' },
  { ico: 'checks', title: 'Standup update', hint: 'Done / doing / blockers', tag: 'Team', type: 'daily standup update (done, doing, blockers)' },
  { ico: 'users', title: 'Job posting', hint: 'Role + responsibilities', tag: 'HR', type: 'job posting with responsibilities and requirements' },
  { ico: 'user', title: 'Offer letter', hint: 'Warm & professional', tag: 'HR', type: 'job offer letter' },
  { ico: 'info', title: 'Help article', hint: 'Step-by-step guide', tag: 'Support', type: 'help center article with step-by-step instructions' },
  { ico: 'alert', title: 'Incident update', hint: 'Status page post', tag: 'Support', type: 'incident status update for a status page' },
]
const CATEGORIES = ['All', 'Marketing', 'Sales', 'Product', 'Engineering', 'Team', 'HR', 'Support']

const REFINEMENTS: { label: string; ico: string; instruction: string }[] = [
  { label: 'Shorten', ico: 'minus', instruction: 'Make this significantly more concise while keeping the key points. Keep the same format.' },
  { label: 'Expand', ico: 'plus', instruction: 'Expand this with more detail, examples and depth. Keep the same tone and format.' },
  { label: 'More formal', ico: 'shield', instruction: 'Rewrite this in a more formal, professional tone. Keep the meaning and structure.' },
  { label: 'More casual', ico: 'smile', instruction: 'Rewrite this in a warmer, more casual and conversational tone. Keep the meaning.' },
  { label: 'Simplify', ico: 'zap', instruction: 'Simplify the language so it is clear and easy to read. Remove jargon. Keep all key points.' },
  { label: 'Fix grammar', ico: 'check', instruction: 'Fix any grammar, spelling and punctuation issues. Do not change the meaning or tone.' },
]

const VOICE_MODELS = [
  { value: 'eleven_multilingual_v2', label: 'Multilingual v2 · best quality' },
  { value: 'eleven_turbo_v2_5', label: 'Turbo v2.5 · fast' },
  { value: 'eleven_flash_v2_5', label: 'Flash v2.5 · fastest' },
]
const VOICE_PRESETS: { name: string; ico: string; s: Required<Pick<VoiceSettings, 'stability' | 'similarity_boost' | 'style'>> }[] = [
  { name: 'Natural', ico: 'smile', s: { stability: 0.5, similarity_boost: 0.75, style: 0.0 } },
  { name: 'Expressive', ico: 'sparkles', s: { stability: 0.3, similarity_boost: 0.8, style: 0.5 } },
  { name: 'Stable', ico: 'shield', s: { stability: 0.8, similarity_boost: 0.85, style: 0.0 } },
]

const uid = () => Math.random().toString(36).slice(2, 10)

function mdToBlocks(md: string): { id: string; type: string; text: string }[] {
  const out: { id: string; type: string; text: string }[] = []
  for (const raw of md.split('\n')) {
    const line = raw.trim()
    if (!line) continue
    let m: RegExpExecArray | null
    if ((m = /^#{1}\s+(.*)/.exec(line))) out.push({ id: uid(), type: 'h1', text: m[1] })
    else if ((m = /^#{2}\s+(.*)/.exec(line))) out.push({ id: uid(), type: 'h2', text: m[1] })
    else if ((m = /^#{3,}\s+(.*)/.exec(line))) out.push({ id: uid(), type: 'h3', text: m[1] })
    else if ((m = /^[-*+]\s+(.*)/.exec(line))) out.push({ id: uid(), type: 'ul', text: m[1] })
    else if ((m = /^\d+[.)]\s+(.*)/.exec(line))) out.push({ id: uid(), type: 'ul', text: m[1] })
    else if ((m = /^>\s+(.*)/.exec(line))) out.push({ id: uid(), type: 'quote', text: m[1] })
    else out.push({ id: uid(), type: 'p', text: line })
  }
  if (!out.length) out.push({ id: uid(), type: 'p', text: md.trim() })
  return out
}

const fmtTime = (s: number) => {
  if (!isFinite(s) || s < 0) s = 0
  const m = Math.floor(s / 60), sec = Math.floor(s % 60)
  return `${m}:${sec.toString().padStart(2, '0')}`
}
const wordCount = (t: string) => (t.trim() ? t.trim().split(/\s+/).length : 0)

// ── Mode switcher ────────────────────────────────────────────────────────────
function ModeSwitch({ mode, onChange }: { mode: Mode; onChange: (m: Mode) => void }) {
  const items: { id: Mode; label: string; ico: string }[] = [
    { id: 'write', label: 'Write', ico: 'pencil' },
    { id: 'voice', label: 'Voice', ico: 'mic' },
    { id: 'library', label: 'Library', ico: 'bookmark' },
  ]
  return (
    <div style={{ display: 'inline-flex', gap: 3, padding: 3, borderRadius: 11, background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
      {items.map(it => {
        const on = mode === it.id
        return (
          <button key={it.id} onClick={() => onChange(it.id)}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 7, padding: '7px 15px', borderRadius: 8, fontSize: 13, fontWeight: on ? 600 : 500, cursor: 'pointer',
              color: on ? 'var(--fg)' : 'var(--muted)', background: on ? 'var(--surface)' : 'transparent',
              boxShadow: on ? '0 1px 3px rgba(0,0,0,0.08)' : 'none', transition: 'background 140ms, color 140ms' }}>
            <Icon name={it.ico} size={13} style={{ color: on ? 'var(--primary)' : 'var(--muted)' }} /> {it.label}
          </button>
        )
      })}
    </div>
  )
}

// ── Send to chat (channel or person) ─────────────────────────────────────────
function SendToChatModal({ wsId, text, heading }: { wsId: string; text: string; heading: string }) {
  const { close } = useModal()
  const { push } = useToast()
  const [tab, setTab] = React.useState<'channels' | 'people'>('channels')
  const [channels, setChannels] = React.useState<Channel[]>([])
  const [members, setMembers] = React.useState<Member[]>([])
  const [q, setQ] = React.useState('')
  const [target, setTarget] = React.useState<string>('')
  const [note, setNote] = React.useState('')
  const [busy, setBusy] = React.useState(false)

  React.useEffect(() => {
    listChannels(wsId).then(cs => setChannels(cs.filter(c => c.kind !== 'dm'))).catch(() => {})
    listMembers(wsId).then(setMembers).catch(() => {})
  }, [wsId])

  const list = tab === 'channels'
    ? channels.filter(c => !q || c.name.toLowerCase().includes(q.toLowerCase())).map(c => ({ id: c.id, label: `# ${c.name}`, sub: c.description || '' }))
    : members.filter(m => { const l = memberLabel(m); return !q || l.toLowerCase().includes(q.toLowerCase()) }).map(m => ({ id: m.user_id, label: memberLabel(m), sub: m.email || '' }))

  const send = async () => {
    if (!target || busy) return
    setBusy(true)
    try {
      const body = (note.trim() ? note.trim() + '\n\n' : '') + text
      let channelId = target
      if (tab === 'people') { const dm = await openDM(wsId, target); channelId = dm.id }
      await sendMessage(channelId, body)
      push({ kind: 'success', title: 'Sent to chat' })
      close()
    } catch (e) { push({ kind: 'danger', title: 'Could not send', msg: e instanceof Error ? e.message : undefined }); setBusy(false) }
  }

  return (
    <div className="modal" style={{ width: 520, maxWidth: '94vw' }}>
      <div className="modal-header">
        <div>
          <h3 className="modal-title">Send to chat</h3>
          <div className="modal-sub">Share “{heading}” to a channel or teammate.</div>
        </div>
      </div>
      <div style={{ padding: '14px 20px 0' }}>
        <div style={{ display: 'inline-flex', gap: 3, padding: 3, borderRadius: 9, background: 'var(--surface-2)', marginBottom: 12 }}>
          {(['channels', 'people'] as const).map(t => (
            <button key={t} onClick={() => { setTab(t); setTarget('') }}
              style={{ padding: '5px 14px', borderRadius: 7, fontSize: 12.5, fontWeight: tab === t ? 600 : 500, cursor: 'pointer', textTransform: 'capitalize',
                background: tab === t ? 'var(--surface)' : 'transparent', color: tab === t ? 'var(--fg)' : 'var(--muted)', boxShadow: tab === t ? '0 1px 2px rgba(0,0,0,0.06)' : 'none' }}>
              <Icon name={t === 'channels' ? 'hash' : 'users'} size={11} /> {t}
            </button>
          ))}
        </div>
        <div className="input" style={{ height: 34, marginBottom: 8 }}>
          <Icon name="search" size={13} style={{ color: 'var(--muted)', marginRight: 6 }} />
          <input value={q} onChange={e => setQ(e.target.value)} placeholder={`Search ${tab}…`} style={{ fontSize: 13 }} />
        </div>
      </div>
      <div style={{ maxHeight: '32vh', overflowY: 'auto', padding: '0 20px' }}>
        {list.length === 0 && <div style={{ padding: 18, textAlign: 'center', color: 'var(--muted)', fontSize: 13 }}>Nothing here yet.</div>}
        {list.map(o => {
          const on = target === o.id
          return (
            <button key={o.id} onClick={() => setTarget(o.id)}
              style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', padding: '9px 10px', borderRadius: 8, textAlign: 'left', cursor: 'pointer', background: on ? 'var(--primary-soft)' : 'transparent', marginBottom: 2 }}>
              {tab === 'people'
                ? <Avatar name={o.label} size="sm" />
                : <div style={{ width: 26, height: 26, borderRadius: 7, background: 'var(--surface-2)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--muted)', flexShrink: 0 }}><Icon name="hash" size={12} /></div>}
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{o.label}</div>
                {o.sub && <div style={{ fontSize: 11.5, color: 'var(--muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{o.sub}</div>}
              </div>
              {on && <Icon name="check" size={14} style={{ color: 'var(--primary)' }} stroke={3} />}
            </button>
          )
        })}
      </div>
      <div style={{ padding: '10px 20px 0' }}>
        <input value={note} onChange={e => setNote(e.target.value)} placeholder="Add a note (optional)…"
          style={{ width: '100%', height: 34, padding: '0 12px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--surface)', fontSize: 13, outline: 'none' }} />
      </div>
      <div className="modal-footer">
        <span style={{ fontSize: 12, color: 'var(--muted)', marginRight: 'auto' }}>{text.length.toLocaleString()} chars</span>
        <button className="btn btn-sm" onClick={close}>Cancel</button>
        <button className="btn btn-primary btn-sm" onClick={send} disabled={!target || busy}>
          {busy ? <span className="spinner" /> : <Icon name="send" size={12} />} Send
        </button>
      </div>
    </div>
  )
}

// ── Waveform audio player ────────────────────────────────────────────────────
function WaveformPlayer({ blob, onSave, saving, saved }: { blob: Blob; onSave?: () => void; saving?: boolean; saved?: boolean }) {
  const audioRef = React.useRef<HTMLAudioElement | null>(null)
  const urlRef = React.useRef<string>('')
  const [peaks, setPeaks] = React.useState<number[]>([])
  const [playing, setPlaying] = React.useState(false)
  const [cur, setCur] = React.useState(0)
  const [dur, setDur] = React.useState(0)
  const [rate, setRate] = React.useState(1)

  // Object URL for the <audio> element.
  React.useEffect(() => {
    const url = URL.createObjectURL(blob)
    urlRef.current = url
    if (audioRef.current) { audioRef.current.src = url; audioRef.current.load() }
    return () => URL.revokeObjectURL(url)
  }, [blob])

  // Decode the blob into normalized peaks for the bars.
  React.useEffect(() => {
    let cancelled = false
    setPeaks([]); setCur(0); setPlaying(false)
    blob.arrayBuffer().then(async ab => {
      try {
        const AC: typeof AudioContext = (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)
        const ctx = new AC()
        const buf = await ctx.decodeAudioData(ab.slice(0))
        const raw = buf.getChannelData(0)
        const N = 96
        const block = Math.floor(raw.length / N) || 1
        const arr: number[] = []
        for (let i = 0; i < N; i++) {
          let max = 0
          const start = i * block
          for (let j = 0; j < block; j++) { const v = Math.abs(raw[start + j] || 0); if (v > max) max = v }
          arr.push(max)
        }
        const m = Math.max(...arr, 0.01)
        if (!cancelled) setPeaks(arr.map(p => Math.max(0.08, p / m)))
        ctx.close()
      } catch { if (!cancelled) setPeaks(Array.from({ length: 96 }, (_, i) => 0.3 + 0.35 * Math.abs(Math.sin(i / 4)))) }
    })
    return () => { cancelled = true }
  }, [blob])

  React.useEffect(() => { if (audioRef.current) audioRef.current.playbackRate = rate }, [rate])

  const toggle = () => {
    const a = audioRef.current
    if (!a) return
    if (a.paused) { a.play(); setPlaying(true) } else { a.pause(); setPlaying(false) }
  }
  const seek = (e: React.MouseEvent<HTMLDivElement>) => {
    const a = audioRef.current
    if (!a || !dur) return
    const rect = e.currentTarget.getBoundingClientRect()
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width))
    a.currentTime = ratio * dur
    setCur(a.currentTime)
  }
  const download = () => {
    const a = document.createElement('a')
    a.href = urlRef.current; a.download = 'flowai-voiceover.mp3'
    document.body.appendChild(a); a.click(); a.remove()
  }

  const progress = dur ? cur / dur : 0
  const playedIdx = Math.floor(progress * peaks.length)

  return (
    <div style={{ borderRadius: 12, border: '1px solid var(--border)', background: 'var(--surface)', overflow: 'hidden' }}>
      <audio ref={audioRef} onTimeUpdate={e => setCur(e.currentTarget.currentTime)}
        onLoadedMetadata={e => setDur(e.currentTarget.duration)} onEnded={() => setPlaying(false)} />
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '16px 18px' }}>
        <button onClick={toggle}
          style={{ width: 46, height: 46, borderRadius: 999, border: 'none', flexShrink: 0, cursor: 'pointer', background: 'var(--ai-grad)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 4px 14px color-mix(in oklch, var(--primary) 40%, transparent)' }}>
          <Icon name={playing ? 'pause' : 'play'} size={18} style={{ marginLeft: playing ? 0 : 2 }} />
        </button>

        <div style={{ flex: 1, minWidth: 0 }}>
          <div onClick={seek} style={{ display: 'flex', alignItems: 'center', gap: 2, height: 46, cursor: 'pointer' }}>
            {peaks.length === 0
              ? <div style={{ fontSize: 12, color: 'var(--muted)' }}>Analyzing waveform…</div>
              : peaks.map((p, i) => (
                <div key={i} style={{ flex: 1, height: `${Math.round(p * 100)}%`, minHeight: 2, borderRadius: 2,
                  background: i <= playedIdx ? 'var(--primary)' : 'var(--border-strong)', transition: 'background 80ms' }} />
              ))}
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 4, fontSize: 11 }} className="mono">
            <span style={{ color: 'var(--primary)' }}>{fmtTime(cur)}</span>
            <span style={{ color: 'var(--muted)' }}>{fmtTime(dur)}</span>
          </div>
        </div>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 18px', borderTop: '1px solid var(--border)', background: 'var(--surface-2)' }}>
        <span style={{ fontSize: 11.5, color: 'var(--muted)' }}>Speed</span>
        <div style={{ display: 'inline-flex', gap: 2 }}>
          {[0.75, 1, 1.25, 1.5].map(r => (
            <button key={r} onClick={() => setRate(r)}
              style={{ padding: '3px 8px', borderRadius: 6, fontSize: 11, cursor: 'pointer', fontWeight: rate === r ? 600 : 500,
                background: rate === r ? 'var(--primary-soft)' : 'transparent', color: rate === r ? 'var(--primary)' : 'var(--muted)' }} className="mono">
              {r}×
            </button>
          ))}
        </div>
        <span className="spacer" />
        {onSave && <button className="btn btn-ghost btn-sm" onClick={onSave} disabled={saving || saved}>
          {saving ? <span className="spinner" /> : <Icon name={saved ? 'check' : 'bookmark'} size={11} />} {saved ? 'Saved' : 'Save'}
        </button>}
        <button className="btn btn-ghost btn-sm" onClick={download}><Icon name="download" size={11} /> MP3</button>
      </div>
    </div>
  )
}

// ── Slider row ───────────────────────────────────────────────────────────────
function Slider({ label, value, min, max, step, onChange, hint }: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; hint?: string }) {
  return (
    <div style={{ marginBottom: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 5 }}>
        <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--fg-2)' }}>{label}</span>
        <span className="mono" style={{ fontSize: 11.5, color: 'var(--muted)' }}>{value.toFixed(2)}</span>
      </div>
      <input type="range" min={min} max={max} step={step} value={value} onChange={e => onChange(parseFloat(e.target.value))}
        style={{ width: '100%', accentColor: 'var(--primary)', cursor: 'pointer' }} />
      {hint && <div style={{ fontSize: 10.5, color: 'var(--muted-2)', marginTop: 2 }}>{hint}</div>}
    </div>
  )
}

// ── Voice studio ─────────────────────────────────────────────────────────────
function VoiceStudio({ wsId, seedText, onCredits }: { wsId: string | undefined; seedText: string; onCredits: () => void }) {
  const { push } = useToast()
  const [enabled, setEnabled] = React.useState<boolean | null>(null)
  const [voices, setVoices] = React.useState<Voice[]>([])
  const [voiceId, setVoiceId] = React.useState('')
  const [text, setText] = React.useState(seedText)
  const [q, setQ] = React.useState('')
  const [gender, setGender] = React.useState('all')
  const [accent, setAccent] = React.useState('all')
  const [showSettings, setShowSettings] = React.useState(false)
  const [settings, setSettings] = React.useState<Required<VoiceSettings>>({
    model_id: 'eleven_multilingual_v2', stability: 0.5, similarity_boost: 0.75, style: 0.0, use_speaker_boost: true, speed: 1.0,
  })
  const [busy, setBusy] = React.useState(false)
  const [result, setResult] = React.useState<Blob | null>(null)
  const [saving, setSaving] = React.useState(false)
  const [saved, setSaved] = React.useState(false)
  const previewRef = React.useRef<HTMLAudioElement | null>(null)
  const [previewing, setPreviewing] = React.useState('')

  React.useEffect(() => {
    listVoices().then(r => {
      setEnabled(r.enabled); setVoices(r.voices)
      setVoiceId(v => v || r.voices[0]?.voice_id || '')
    }).catch(() => setEnabled(false))
  }, [])
  React.useEffect(() => { if (seedText && !text) setText(seedText) }, [seedText]) // eslint-disable-line react-hooks/exhaustive-deps

  const genders = React.useMemo(() => Array.from(new Set(voices.map(v => v.labels?.gender).filter(Boolean))) as string[], [voices])
  const accents = React.useMemo(() => Array.from(new Set(voices.map(v => v.labels?.accent).filter(Boolean))) as string[], [voices])
  const shown = voices.filter(v =>
    (!q || v.name.toLowerCase().includes(q.toLowerCase())) &&
    (gender === 'all' || v.labels?.gender === gender) &&
    (accent === 'all' || v.labels?.accent === accent))
  const activeVoice = voices.find(v => v.voice_id === voiceId)

  const preview = (v: Voice) => {
    if (!v.preview_url) return
    if (previewRef.current) { previewRef.current.pause() }
    if (previewing === v.voice_id) { setPreviewing(''); return }
    const a = new Audio(v.preview_url)
    previewRef.current = a
    a.onended = () => setPreviewing('')
    a.play().then(() => setPreviewing(v.voice_id)).catch(() => setPreviewing(''))
  }

  const chars = text.trim().length
  const generate = async () => {
    if (!wsId || !text.trim() || !voiceId || busy) return
    setBusy(true); setResult(null); setSaved(false)
    try {
      const { blob } = await generateVoice(wsId, text.trim(), voiceId, settings)
      setResult(blob)
      onCredits()
      push({ kind: 'success', title: 'Voiceover ready' })
    } catch (e) { push({ kind: 'danger', title: 'Could not generate voice', msg: e instanceof Error ? e.message : undefined }) }
    finally { setBusy(false) }
  }

  const saveToLibrary = async () => {
    if (!wsId || !result || saving) return
    setSaving(true)
    try {
      const title = text.trim().split('\n')[0].slice(0, 70) || 'Voiceover'
      await saveContentItem(wsId, {
        title, body: text.trim(), kind: 'voice',
        meta: { voice_id: voiceId, voice_name: activeVoice?.name || '', settings },
      })
      setSaved(true)
      push({ kind: 'success', title: 'Saved to library' })
    } catch (e) { push({ kind: 'danger', title: 'Could not save', msg: e instanceof Error ? e.message : undefined }) }
    finally { setSaving(false) }
  }

  if (enabled === false) {
    return (
      <div className="card" style={{ padding: 40, textAlign: 'center', maxWidth: 560, margin: '20px auto' }}>
        <div style={{ width: 56, height: 56, borderRadius: 14, background: 'var(--surface-2)', color: 'var(--muted)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', marginBottom: 12 }}><Icon name="mic" size={26} /></div>
        <div style={{ fontSize: 16, fontWeight: 600 }}>Voice generation isn’t configured</div>
        <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 6, lineHeight: 1.55 }}>
          Add an <span className="mono">ELEVENLABS_API_KEY</span> to the backend <span className="mono">.env</span> to enable high-quality text-to-speech with selectable voices, waveform playback and download.
        </div>
      </div>
    )
  }

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) 360px', gap: 16, alignItems: 'flex-start' }}>
      {/* Left: script + player */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16, minWidth: 0 }}>
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '12px 16px', borderBottom: '1px solid var(--border)' }}>
            <div style={{ width: 24, height: 24, borderRadius: 7, background: 'var(--ai-grad)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="mic" size={12} /></div>
            <span style={{ fontSize: 14, fontWeight: 600 }}>Script</span>
            {activeVoice && <Badge kind="soft">{activeVoice.name}</Badge>}
            <span className="spacer" />
            <span className="mono" style={{ fontSize: 11, color: chars > 5000 ? 'var(--danger)' : 'var(--muted)' }}>{chars}/5000</span>
          </div>
          <textarea value={text} onChange={e => setText(e.target.value)} maxLength={5000}
            placeholder="Type or paste what you want spoken aloud. Tip: write it in the Write tab first, then switch here - your draft carries over."
            style={{ width: '100%', minHeight: 200, fontSize: 15, lineHeight: 1.7, padding: 18, border: 'none', background: 'transparent', resize: 'vertical', outline: 'none', color: 'var(--fg)' }} />
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 16px', borderTop: '1px solid var(--border)', background: 'var(--surface-2)' }}>
            <span style={{ fontSize: 12, color: 'var(--muted)' }}>4 credits · {activeVoice ? activeVoice.name : 'no voice'}</span>
            <span className="spacer" />
            <button className="btn btn-ai" onClick={generate} disabled={busy || !text.trim() || !voiceId || chars > 5000} style={{ height: 38, padding: '0 20px' }}>
              {busy ? <><span className="spinner" style={{ borderColor: 'rgba(255,255,255,0.3)', borderTopColor: 'white' }} /> Generating…</> : <><Icon name="mic" size={14} /> Generate voiceover</>}
            </button>
          </div>
        </div>

        {busy && !result && (
          <div className="card" style={{ padding: 20, display: 'flex', alignItems: 'center', gap: 12 }}>
            <span className="spinner" style={{ borderTopColor: 'var(--primary)', width: 18, height: 18 }} />
            <div style={{ fontSize: 13, color: 'var(--muted)' }}>Synthesizing speech with {activeVoice?.name || 'the selected voice'}…</div>
          </div>
        )}
        {result && (
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--muted)', marginBottom: 8 }}>Output</div>
            <WaveformPlayer blob={result} onSave={saveToLibrary} saving={saving} saved={saved} />
          </div>
        )}
      </div>

      {/* Right: voice library + settings */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="card" style={{ padding: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 10 }}>
            <Icon name="mic" size={13} style={{ color: 'var(--primary)' }} />
            <span style={{ fontWeight: 600, fontSize: 13 }}>Voice library</span>
            <span className="mono" style={{ fontSize: 10.5, color: 'var(--muted)', background: 'var(--surface-2)', padding: '1px 6px', borderRadius: 999 }}>{voices.length}</span>
          </div>
          <div className="input" style={{ height: 32, marginBottom: 8 }}>
            <Icon name="search" size={13} style={{ color: 'var(--muted)', marginRight: 6 }} />
            <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search voices…" style={{ fontSize: 12.5 }} />
          </div>
          <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
            <div style={{ flex: 1 }}>
              <Select value={gender} onChange={setGender} ariaLabel="Gender"
                options={[{ value: 'all', label: 'Any gender' }, ...genders.map(g => ({ value: g, label: g[0].toUpperCase() + g.slice(1) }))]} />
            </div>
            <div style={{ flex: 1 }}>
              <Select value={accent} onChange={setAccent} ariaLabel="Accent"
                options={[{ value: 'all', label: 'Any accent' }, ...accents.map(a => ({ value: a, label: a[0].toUpperCase() + a.slice(1) }))]} />
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, maxHeight: 320, overflowY: 'auto' }}>
            {enabled === null && [0, 1, 2].map(i => <div key={i} className="skeleton" style={{ height: 46, borderRadius: 9 }} />)}
            {shown.map(v => {
              const on = v.voice_id === voiceId
              const l = v.labels || {}
              return (
                <div key={v.voice_id} onClick={() => setVoiceId(v.voice_id)}
                  style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 9px', borderRadius: 9, cursor: 'pointer',
                    background: on ? 'var(--primary-soft)' : 'transparent', border: '1px solid ' + (on ? 'color-mix(in oklch, var(--primary) 30%, transparent)' : 'transparent') }}>
                  <div style={{ width: 30, height: 30, borderRadius: 999, background: on ? 'var(--ai-grad)' : 'var(--surface-2)', color: on ? '#fff' : 'var(--fg-2)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 600, flexShrink: 0 }}>
                    {v.name[0]?.toUpperCase()}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 12.5, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{v.name}</div>
                    <div style={{ fontSize: 10.5, color: 'var(--muted)' }}>{[l.gender, l.accent].filter(Boolean).join(' · ') || v.category}</div>
                  </div>
                  {v.preview_url && (
                    <button onClick={e => { e.stopPropagation(); preview(v) }} title="Preview"
                      style={{ width: 26, height: 26, borderRadius: 999, border: '1px solid var(--border)', background: 'var(--surface)', color: 'var(--fg-2)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, cursor: 'pointer' }}>
                      <Icon name={previewing === v.voice_id ? 'pause' : 'play'} size={11} />
                    </button>
                  )}
                  {on && <Icon name="check" size={13} style={{ color: 'var(--primary)', flexShrink: 0 }} stroke={3} />}
                </div>
              )
            })}
            {enabled !== null && shown.length === 0 && <div style={{ padding: 14, textAlign: 'center', fontSize: 12, color: 'var(--muted)' }}>No voices match those filters.</div>}
          </div>
        </div>

        <div className="card" style={{ padding: 14 }}>
          <button onClick={() => setShowSettings(s => !s)} style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%', background: 'transparent', cursor: 'pointer' }}>
            <Icon name="settings" size={13} style={{ color: 'var(--muted)' }} />
            <span style={{ fontWeight: 600, fontSize: 13 }}>Advanced settings</span>
            <span className="spacer" />
            <Icon name={showSettings ? 'chevron_d' : 'chevron_r'} size={13} style={{ color: 'var(--muted)' }} />
          </button>
          {showSettings && (
            <div style={{ marginTop: 14 }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--muted)', marginBottom: 6 }}>Presets</div>
              <div style={{ display: 'flex', gap: 6, marginBottom: 14, flexWrap: 'wrap' }}>
                {VOICE_PRESETS.map(p => (
                  <button key={p.name} className="btn btn-ghost btn-sm" onClick={() => setSettings(s => ({ ...s, ...p.s }))}>
                    <Icon name={p.ico} size={11} /> {p.name}
                  </button>
                ))}
              </div>
              <Slider label="Stability" value={settings.stability} min={0} max={1} step={0.05} onChange={v => setSettings(s => ({ ...s, stability: v }))} hint="Lower = more expressive, higher = more consistent" />
              <Slider label="Similarity" value={settings.similarity_boost} min={0} max={1} step={0.05} onChange={v => setSettings(s => ({ ...s, similarity_boost: v }))} />
              <Slider label="Style" value={settings.style} min={0} max={1} step={0.05} onChange={v => setSettings(s => ({ ...s, style: v }))} hint="Exaggerates the voice's speaking style" />
              <Slider label="Speed" value={settings.speed} min={0.7} max={1.2} step={0.05} onChange={v => setSettings(s => ({ ...s, speed: v }))} />
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '4px 0 14px' }}>
                <button onClick={() => setSettings(s => ({ ...s, use_speaker_boost: !s.use_speaker_boost }))}
                  style={{ width: 38, height: 22, borderRadius: 999, padding: 2, cursor: 'pointer', border: 'none', background: settings.use_speaker_boost ? 'var(--primary)' : 'var(--border-strong)', display: 'flex', justifyContent: settings.use_speaker_boost ? 'flex-end' : 'flex-start' }}>
                  <span style={{ width: 18, height: 18, borderRadius: 999, background: 'var(--surface)', display: 'block' }} />
                </button>
                <span style={{ fontSize: 12.5, color: 'var(--fg-2)' }}>Speaker boost</span>
              </div>
              <div style={{ fontSize: 12, fontWeight: 500, color: 'var(--fg-2)', marginBottom: 5 }}>Model</div>
              <Select value={settings.model_id} onChange={v => setSettings(s => ({ ...s, model_id: v }))} ariaLabel="Model" options={VOICE_MODELS} />
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

// ── Write studio ─────────────────────────────────────────────────────────────
function WriteStudio({ wsId, seed, onSeedUsed, onReadAloud, onCredits }: {
  wsId: string | undefined; seed: ContentItem | null; onSeedUsed: () => void; onReadAloud: (text: string) => void; onCredits: () => void
}) {
  const router = useRouter()
  const { push } = useToast()
  const { open } = useModal()
  const [selectedType, setSelectedType] = React.useState(TEMPLATES[0].title)
  const [search, setSearch] = React.useState('')
  const [category, setCategory] = React.useState('All')
  const [prompt, setPrompt] = React.useState('')
  const [audience, setAudience] = React.useState('')
  const [tone, setTone] = React.useState('Friendly')
  const [length, setLength] = React.useState('Medium')
  const [keywords, setKeywords] = React.useState<string[]>([])
  const [keywordDraft, setKeywordDraft] = React.useState('')
  const [showContext, setShowContext] = React.useState(false)
  const [busy, setBusy] = React.useState(false)
  const [refineLabel, setRefineLabel] = React.useState<string | null>(null)
  const [hasOutput, setHasOutput] = React.useState(false)
  const [streamed, setStreamed] = React.useState('')
  const [savingDoc, setSavingDoc] = React.useState(false)
  const [savingLib, setSavingLib] = React.useState(false)
  const [savedLib, setSavedLib] = React.useState(false)
  const [copied, setCopied] = React.useState(false)

  // Reopen a saved item from the Library.
  React.useEffect(() => {
    if (!seed) return
    setStreamed(seed.body); setHasOutput(true); setSavedLib(true)
    if (seed.tone) setTone(seed.tone[0].toUpperCase() + seed.tone.slice(1))
    if (seed.length) setLength(seed.length[0].toUpperCase() + seed.length.slice(1))
    if (seed.audience) setAudience(seed.audience)
    const tpl = TEMPLATES.find(t => t.title === seed.template)
    if (tpl) setSelectedType(tpl.title)
    onSeedUsed()
  }, [seed]) // eslint-disable-line react-hooks/exhaustive-deps

  const visible = TEMPLATES.filter(t =>
    (category === 'All' || t.tag === category) &&
    (!search || `${t.title} ${t.hint} ${t.tag}`.toLowerCase().includes(search.toLowerCase())))
  const tpl = TEMPLATES.find(t => t.title === selectedType) ?? TEMPLATES[0]

  const addKeyword = () => {
    const k = keywordDraft.trim()
    if (k && !keywords.includes(k)) setKeywords(ks => [...ks, k])
    setKeywordDraft('')
  }

  const generate = async () => {
    if (!prompt.trim() || busy) return
    setBusy(true); setRefineLabel(null); setHasOutput(true); setStreamed(''); setSavedLib(false)
    try {
      await streamSSE('/ai/content/generate',
        { type: tpl.type, topic: prompt, tone: tone.toLowerCase(), length: length.toLowerCase(),
          keywords, audience: audience.trim() || undefined, workspace_id: wsId },
        (_d, full) => setStreamed(full))
      onCredits()
    } catch (e) { setStreamed(`⚠️ ${e instanceof Error ? e.message : 'Generation failed'}`) }
    finally { setBusy(false) }
  }

  const refine = async (instruction: string, label: string) => {
    if (!streamed.trim() || busy) return
    const base = streamed
    setBusy(true); setRefineLabel(label); setStreamed(''); setSavedLib(false)
    try {
      await streamSSE('/ai/docs/edit', { text: base, instruction, workspace_id: wsId }, (_d, full) => setStreamed(full))
      onCredits()
    } catch (e) { setStreamed(base); push({ kind: 'danger', title: 'Refine failed', msg: e instanceof Error ? e.message : undefined }) }
    finally { setBusy(false) }
  }

  const copyOut = async () => {
    try { await navigator.clipboard?.writeText(streamed); setCopied(true); setTimeout(() => setCopied(false), 1400) }
    catch { push({ kind: 'danger', title: 'Could not copy' }) }
  }
  const downloadMd = () => {
    const blob = new Blob([streamed], { type: 'text/markdown' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url; a.download = `${tpl.title.toLowerCase().replace(/\s+/g, '-')}.md`
    document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url)
  }
  const titleOf = () => {
    const heading = mdToBlocks(streamed).find(b => b.type.startsWith('h'))?.text
    return heading || prompt.trim().split('\n')[0].slice(0, 80) || tpl.title
  }
  const saveToLibrary = async () => {
    if (!wsId || !streamed.trim() || savingLib) return
    setSavingLib(true)
    try {
      await saveContentItem(wsId, {
        title: titleOf(), body: streamed, kind: 'text', template: tpl.title,
        tone: tone.toLowerCase(), length: length.toLowerCase(), audience: audience.trim() || null,
      })
      setSavedLib(true)
      push({ kind: 'success', title: 'Saved to library' })
    } catch (e) { push({ kind: 'danger', title: 'Could not save', msg: e instanceof Error ? e.message : undefined }) }
    finally { setSavingLib(false) }
  }
  const saveToDocs = async () => {
    if (!wsId || !streamed.trim() || savingDoc) return
    setSavingDoc(true)
    try {
      const doc = await createDoc(wsId, { title: titleOf(), content: { blocks: mdToBlocks(streamed) } })
      push({ kind: 'success', title: 'Saved to Docs', msg: titleOf() })
      router.push(`/w/${wsId}/docs?doc=${doc.id}`)
    } catch (e) { push({ kind: 'danger', title: 'Could not save', msg: e instanceof Error ? e.message : undefined }) }
    finally { setSavingDoc(false) }
  }
  const sendToChat = () => {
    if (!wsId || !streamed.trim()) return
    open(<SendToChatModal wsId={wsId} text={streamed} heading={titleOf()} />)
  }

  const words = wordCount(streamed)
  const readMins = Math.max(1, Math.round(words / 200))

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '288px minmax(0,1fr)', gap: 16, alignItems: 'flex-start' }}>
      {/* Templates */}
      <div className="card" style={{ padding: 14, alignSelf: 'flex-start', position: 'sticky', top: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 10 }}>
          <span style={{ fontWeight: 600, fontSize: 13 }}>Templates</span>
          <span className="mono" style={{ fontSize: 10.5, color: 'var(--muted)', background: 'var(--surface-2)', padding: '1px 6px', borderRadius: 999 }}>{TEMPLATES.length}</span>
        </div>
        <div className="input" style={{ height: 32, marginBottom: 8 }}>
          <Icon name="search" size={13} style={{ color: 'var(--muted)', marginRight: 6 }} />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Find a template…" style={{ fontSize: 12.5 }} />
        </div>
        <div style={{ marginBottom: 10 }}>
          <Select value={category} onChange={setCategory} ariaLabel="Category" options={CATEGORIES.map(c => ({ value: c, label: c === 'All' ? 'All categories' : c }))} />
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2, maxHeight: 'calc(100vh - 280px)', overflowY: 'auto' }}>
          {visible.map(t => {
            const on = t.title === selectedType
            return (
              <button key={t.title} onClick={() => setSelectedType(t.title)}
                style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 10px', borderRadius: 8, textAlign: 'left', width: '100%',
                  background: on ? 'var(--primary-soft)' : 'transparent', border: '1px solid ' + (on ? 'color-mix(in oklch, var(--primary) 25%, transparent)' : 'transparent') }}
                onMouseEnter={e => { if (!on) (e.currentTarget as HTMLButtonElement).style.background = 'var(--surface-2)' }}
                onMouseLeave={e => { if (!on) (e.currentTarget as HTMLButtonElement).style.background = 'transparent' }}>
                <div style={{ width: 26, height: 26, borderRadius: 7, background: on ? 'var(--surface)' : 'var(--surface-2)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: on ? 'var(--primary)' : 'var(--muted)', flexShrink: 0 }}>
                  <Icon name={t.ico} size={12} />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 12.5, fontWeight: 500 }}>{t.title}</div>
                  <div style={{ fontSize: 11, color: 'var(--muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.hint}</div>
                </div>
              </button>
            )
          })}
          {visible.length === 0 && <div style={{ padding: '14px 10px', fontSize: 12, color: 'var(--muted)', textAlign: 'center' }}>No templates here.</div>}
        </div>
      </div>

      {/* Composer + output */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16, minWidth: 0 }}>
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '12px 16px', borderBottom: '1px solid var(--border)' }}>
            <div style={{ width: 24, height: 24, borderRadius: 7, background: 'var(--ai-grad)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name={tpl.ico} size={12} /></div>
            <span style={{ fontSize: 14, fontWeight: 600 }}>{tpl.title}</span>
            <span style={{ fontSize: 11.5, color: 'var(--muted)' }}>· {tpl.tag}</span>
          </div>
          <div style={{ padding: 18 }}>
            <textarea value={prompt} onChange={e => setPrompt(e.target.value)}
              placeholder={tpl.placeholder ? `e.g. ${tpl.placeholder}` : `Describe the ${tpl.title.toLowerCase()} you want to write…`}
              style={{ width: '100%', minHeight: 96, fontSize: 15, lineHeight: 1.6, padding: 14, borderRadius: 10, border: '1px solid var(--border)', background: 'var(--surface)', resize: 'vertical', outline: 'none', color: 'var(--fg)' }} />

            <button onClick={() => setShowContext(s => !s)} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginTop: 10, fontSize: 12.5, color: 'var(--muted)', background: 'transparent', cursor: 'pointer' }}>
              <Icon name={showContext ? 'chevron_d' : 'chevron_r'} size={12} /> Add context {(audience || keywords.length > 0) && !showContext ? <span style={{ color: 'var(--primary)' }}>· set</span> : <span style={{ color: 'var(--muted-2)' }}>· audience, keywords</span>}
            </button>
            {showContext && (
              <div style={{ marginTop: 10, padding: 14, borderRadius: 10, background: 'var(--surface-2)', display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div>
                  <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--fg-2)', marginBottom: 5 }}>Audience</div>
                  <div className="input" style={{ height: 34, background: 'var(--surface)' }}>
                    <Icon name="users" size={13} style={{ color: 'var(--muted)', marginRight: 6 }} />
                    <input value={audience} onChange={e => setAudience(e.target.value)} placeholder="Who is this for? e.g. engineering leads" style={{ fontSize: 13 }} />
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--fg-2)', marginBottom: 5 }}>Keywords to include</div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                    {keywords.map(k => (
                      <button key={k} onClick={() => setKeywords(ks => ks.filter(x => x !== k))}
                        style={{ fontSize: 11, padding: '3px 8px', borderRadius: 6, background: 'var(--surface)', color: 'var(--fg-2)', display: 'inline-flex', alignItems: 'center', gap: 4, border: '1px solid var(--border)' }}>
                        {k} <Icon name="x" size={9} />
                      </button>
                    ))}
                    <input value={keywordDraft} onChange={e => setKeywordDraft(e.target.value)}
                      onKeyDown={e => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); addKeyword() } }} onBlur={addKeyword}
                      placeholder="+ keyword"
                      style={{ fontSize: 11.5, padding: '3px 8px', borderRadius: 6, color: 'var(--fg-2)', border: '1px dashed var(--border-strong)', background: 'transparent', width: 100, outline: 'none' }} />
                  </div>
                </div>
              </div>
            )}

            <div style={{ display: 'flex', gap: 14, marginTop: 14, flexWrap: 'wrap', alignItems: 'center' }}>
              <div>
                <div style={{ fontSize: 11, color: 'var(--muted)', marginBottom: 5 }}>Tone</div>
                <div className="segment">
                  {['Friendly', 'Formal', 'Concise', 'Bold'].map(s => <button key={s} className={tone === s ? 'active' : ''} onClick={() => setTone(s)}>{s}</button>)}
                </div>
              </div>
              <div>
                <div style={{ fontSize: 11, color: 'var(--muted)', marginBottom: 5 }}>Length</div>
                <div className="segment">
                  {['Short', 'Medium', 'Long'].map(s => <button key={s} className={length === s ? 'active' : ''} onClick={() => setLength(s)}>{s}</button>)}
                </div>
              </div>
              <span className="spacer" />
              <button className="btn btn-ai" onClick={generate} disabled={busy || !prompt.trim()} style={{ height: 38, padding: '0 20px', alignSelf: 'flex-end' }}>
                {busy && !refineLabel ? <><span className="spinner" style={{ borderColor: 'rgba(255,255,255,0.3)', borderTopColor: 'white' }} /> Generating</> : <><Icon name="sparkles" size={14} /> {hasOutput ? 'Regenerate' : 'Generate'}</>}
              </button>
            </div>
          </div>
        </div>

        {hasOutput ? (
          <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '11px 16px', borderBottom: '1px solid var(--border)', flexWrap: 'wrap' }}>
              <span style={{ fontWeight: 600, fontSize: 13 }}>Draft</span>
              {busy ? <Badge kind="ai">{refineLabel ? `${refineLabel}…` : 'Writing…'}</Badge> : <Badge kind="success"><Icon name="check" size={9} /> Ready</Badge>}
              <span className="spacer" />
              <button className="btn btn-ghost btn-sm" onClick={copyOut} disabled={busy || !streamed.trim()}><Icon name={copied ? 'check' : 'copy'} size={11} /> {copied ? 'Copied' : 'Copy'}</button>
              <button className="btn btn-ghost btn-sm" onClick={() => onReadAloud(streamed)} disabled={busy || !streamed.trim()}><Icon name="mic" size={11} /> Read aloud</button>
              <button className="btn btn-ghost btn-sm" onClick={downloadMd} disabled={busy || !streamed.trim()}><Icon name="download" size={11} /></button>
              <button className="btn btn-ghost btn-sm" onClick={saveToDocs} disabled={busy || savingDoc || !streamed.trim()}>{savingDoc ? <span className="spinner" /> : <Icon name="doc" size={11} />} Docs</button>
              <button className="btn btn-ghost btn-sm" onClick={sendToChat} disabled={busy || !streamed.trim()}><Icon name="send" size={11} /> Send</button>
              <button className="btn btn-primary btn-sm" onClick={saveToLibrary} disabled={busy || savingLib || savedLib || !streamed.trim()}>
                {savingLib ? <span className="spinner" /> : <Icon name={savedLib ? 'check' : 'bookmark'} size={11} />} {savedLib ? 'Saved' : 'Save'}
              </button>
            </div>
            <div style={{ padding: 20 }}>
              {!streamed && busy && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: 'var(--muted)', fontSize: 13, padding: '4px 0 12px' }}>
                  <span className="spinner" style={{ borderTopColor: 'var(--primary)' }} /> {refineLabel ? `${refineLabel} the draft…` : 'Drafting your content…'}
                </div>
              )}
              <div style={{ whiteSpace: 'pre-wrap', fontSize: 14.5, lineHeight: 1.75, color: 'var(--fg)' }}>
                {streamed}{busy && <span className="caret" style={{ color: 'var(--primary)' }}>▍</span>}
              </div>
              {streamed.trim() && !busy && (
                <div style={{ marginTop: 16, paddingTop: 14, borderTop: '1px solid var(--border)' }}>
                  <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 8 }}>Refine</div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {REFINEMENTS.map(r => (
                      <button key={r.label} className="btn btn-ghost btn-sm" onClick={() => refine(r.instruction, r.label)} disabled={busy}>
                        <Icon name={r.ico} size={11} /> {r.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <div style={{ display: 'flex', gap: 16, marginTop: 14, fontSize: 12, color: 'var(--muted)', flexWrap: 'wrap' }}>
                <span><b style={{ color: 'var(--fg-2)' }}>{words}</b> words</span>
                <span><b style={{ color: 'var(--fg-2)' }}>{streamed.trim().length}</b> characters</span>
                <span><b style={{ color: 'var(--fg-2)' }}>~{readMins}</b> min read</span>
              </div>
            </div>
          </div>
        ) : (
          <div className="card" style={{ padding: 44, textAlign: 'center', color: 'var(--muted)' }}>
            <div style={{ width: 52, height: 52, borderRadius: 14, background: 'var(--ai-grad)', color: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', marginBottom: 12 }}><Icon name="sparkles" size={24} /></div>
            <div style={{ fontSize: 15, fontWeight: 600, color: 'var(--fg)' }}>Pick a template and describe your idea</div>
            <div style={{ fontSize: 13, marginTop: 6, lineHeight: 1.55, maxWidth: 420, margin: '6px auto 0' }}>
              FlowAI drafts it in seconds - then refine, save to your library, send to chat, or push to Docs.
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

// ── Library ──────────────────────────────────────────────────────────────────
function LibraryView({ wsId, onEdit }: { wsId: string | undefined; onEdit: (item: ContentItem) => void }) {
  const { push } = useToast()
  const { open } = useModal()
  const [items, setItems] = React.useState<ContentItem[] | null>(null)
  const [filter, setFilter] = React.useState<'all' | 'text' | 'voice'>('all')
  const [openId, setOpenId] = React.useState<string | null>(null)

  const load = React.useCallback(() => {
    if (!wsId) return
    listContentItems(wsId).then(setItems).catch(() => setItems([]))
  }, [wsId])
  React.useEffect(() => { load() }, [load])

  const shown = (items ?? []).filter(i => filter === 'all' || i.kind === filter)

  const remove = (item: ContentItem) => {
    open(<ConfirmDialog title="Delete saved content" message={`Remove “${item.title}” from your library? This can't be undone.`} confirmText="Delete" danger icon="trash"
      onConfirm={async () => {
        try { await deleteContentItem(item.id); setItems(list => (list ?? []).filter(x => x.id !== item.id)); push({ kind: 'success', title: 'Deleted' }) }
        catch (e) { push({ kind: 'danger', title: 'Could not delete', msg: e instanceof Error ? e.message : undefined }) }
      }} />)
  }
  const send = (item: ContentItem) => { if (wsId) open(<SendToChatModal wsId={wsId} text={item.body} heading={item.title} />) }
  const copy = async (item: ContentItem) => { try { await navigator.clipboard?.writeText(item.body); push({ kind: 'success', title: 'Copied' }) } catch { /* */ } }

  if (items === null) {
    return <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px,1fr))', gap: 14 }}>{[0, 1, 2, 3].map(i => <div key={i} className="skeleton" style={{ height: 150, borderRadius: 12 }} />)}</div>
  }
  if (items.length === 0) {
    return (
      <div className="card" style={{ padding: 48, textAlign: 'center', color: 'var(--muted)' }}>
        <div style={{ width: 52, height: 52, borderRadius: 14, background: 'var(--surface-2)', color: 'var(--muted)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', marginBottom: 12 }}><Icon name="bookmark" size={24} /></div>
        <div style={{ fontSize: 15, fontWeight: 600, color: 'var(--fg)' }}>Nothing saved yet</div>
        <div style={{ fontSize: 13, marginTop: 6 }}>Generate a draft or voiceover and hit <b>Save</b> - it'll show up here.</div>
      </div>
    )
  }

  return (
    <div>
      <div style={{ display: 'inline-flex', gap: 3, padding: 3, borderRadius: 9, background: 'var(--surface-2)', marginBottom: 16 }}>
        {(['all', 'text', 'voice'] as const).map(f => (
          <button key={f} onClick={() => setFilter(f)}
            style={{ padding: '5px 14px', borderRadius: 7, fontSize: 12.5, fontWeight: filter === f ? 600 : 500, cursor: 'pointer', textTransform: 'capitalize',
              background: filter === f ? 'var(--surface)' : 'transparent', color: filter === f ? 'var(--fg)' : 'var(--muted)', boxShadow: filter === f ? '0 1px 2px rgba(0,0,0,0.06)' : 'none' }}>
            {f === 'all' ? 'All' : f === 'text' ? 'Drafts' : 'Voice'}
          </button>
        ))}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px,1fr))', gap: 14 }}>
        {shown.map(item => {
          const isOpen = openId === item.id
          return (
            <div key={item.id} className="card" style={{ padding: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
              <div style={{ padding: '14px 16px 10px', flex: 1 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                  <div style={{ width: 24, height: 24, borderRadius: 7, background: item.kind === 'voice' ? 'var(--ai-grad)' : 'var(--surface-2)', color: item.kind === 'voice' ? '#fff' : 'var(--muted)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <Icon name={item.kind === 'voice' ? 'mic' : 'doc'} size={12} />
                  </div>
                  <Badge kind={item.kind === 'voice' ? 'ai' : 'soft'}>{item.kind === 'voice' ? 'Voice' : item.template || 'Draft'}</Badge>
                  <span className="spacer" />
                  <span className="mono" style={{ fontSize: 10.5, color: 'var(--muted-2)' }}>{new Date(item.created_at).toLocaleDateString()}</span>
                </div>
                <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 6, lineHeight: 1.35 }}>{item.title}</div>
                <div style={{ fontSize: 12.5, color: 'var(--muted)', lineHeight: 1.55, whiteSpace: 'pre-wrap', maxHeight: isOpen ? 'none' : 66, overflow: 'hidden' }}>
                  {item.body}
                </div>
                {item.body.length > 160 && (
                  <button onClick={() => setOpenId(isOpen ? null : item.id)} style={{ fontSize: 11.5, color: 'var(--primary)', background: 'transparent', cursor: 'pointer', marginTop: 6 }}>
                    {isOpen ? 'Show less' : 'Show more'}
                  </button>
                )}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '9px 12px', borderTop: '1px solid var(--border)', background: 'var(--surface-2)' }}>
                <span style={{ fontSize: 11, color: 'var(--muted)' }}>{item.word_count} words</span>
                <span className="spacer" />
                <button className="btn btn-ghost btn-sm" onClick={() => copy(item)} title="Copy"><Icon name="copy" size={11} /></button>
                {item.kind === 'text' && <button className="btn btn-ghost btn-sm" onClick={() => onEdit(item)} title="Open in editor"><Icon name="pencil" size={11} /></button>}
                <button className="btn btn-ghost btn-sm" onClick={() => send(item)} title="Send to chat"><Icon name="send" size={11} /></button>
                <button className="btn btn-ghost btn-sm" onClick={() => remove(item)} title="Delete" style={{ color: 'var(--danger)' }}><Icon name="trash" size={11} /></button>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

// ── Screen ───────────────────────────────────────────────────────────────────
export function AIContentScreen() {
  const wsId = useWorkspace().activeWorkspace?.id
  const [mode, setMode] = React.useState<Mode>('write')
  const [usage, setUsage] = React.useState<Usage | null>(null)
  const [voiceSeed, setVoiceSeed] = React.useState('')
  const [writeSeed, setWriteSeed] = React.useState<ContentItem | null>(null)

  const loadUsage = React.useCallback(() => {
    if (!wsId) return
    getUsage(wsId).then(setUsage).catch(() => setUsage(null))
  }, [wsId])
  React.useEffect(() => { loadUsage() }, [loadUsage])

  const readAloud = (text: string) => { setVoiceSeed(text); setMode('voice') }
  const editItem = (item: ContentItem) => { setWriteSeed(item); setMode('write') }

  return (
    <div className="content content-pad">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18, gap: 12, flexWrap: 'wrap' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <h1 style={{ fontSize: 21, fontWeight: 600, margin: 0, letterSpacing: '-0.015em' }}>AI Content Studio</h1>
            <Badge kind="ai">Beta</Badge>
          </div>
          {usage && (
            <div className="mono" style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>
              {(usage.limit - usage.total).toLocaleString()} / {usage.limit.toLocaleString()} credits left this month
            </div>
          )}
        </div>
        <ModeSwitch mode={mode} onChange={setMode} />
      </div>

      {mode === 'write' && <WriteStudio wsId={wsId} seed={writeSeed} onSeedUsed={() => setWriteSeed(null)} onReadAloud={readAloud} onCredits={loadUsage} />}
      {mode === 'voice' && <VoiceStudio wsId={wsId} seedText={voiceSeed} onCredits={loadUsage} />}
      {mode === 'library' && <LibraryView wsId={wsId} onEdit={editItem} />}
    </div>
  )
}
