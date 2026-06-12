'use client'

import React from 'react'
import '@livekit/components-styles'
import {
  LiveKitRoom, GridLayout, ParticipantTile, RoomAudioRenderer,
  useTracks, useTrackToggle,
} from '@livekit/components-react'
import { Track } from 'livekit-client'
import { Loader2, X, Mic, MicOff, Video, VideoOff, MonitorUp, PhoneOff, Sparkles } from 'lucide-react'
import { getMeetingToken, appendTranscript, endMeeting, type Meeting, type MeetingToken } from '@/lib/api/meetings'

/* ── Live speech-to-text via the browser SpeechRecognition API ──
   Each participant transcribes their own mic; lines are persisted server-side
   and tagged with their name, so the meeting transcript builds automatically. */
function useTranscription(meetingId: string, speaker: string, enabled: boolean) {
  const [listening, setListening] = React.useState(false)
  const [supported, setSupported] = React.useState(true)
  const recRef = React.useRef<any>(null)

  React.useEffect(() => {
    if (!enabled) return
    const SR = (typeof window !== 'undefined') && ((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition)
    if (!SR) { setSupported(false); return }
    const rec = new SR()
    rec.continuous = true
    rec.interimResults = false
    rec.lang = 'en-US'
    let stopped = false
    rec.onresult = (e: any) => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        if (e.results[i].isFinal) {
          const text = (e.results[i][0]?.transcript || '').trim()
          if (text) appendTranscript(meetingId, speaker, text).catch(() => {})
        }
      }
    }
    rec.onstart = () => setListening(true)
    rec.onend = () => { setListening(false); if (!stopped) { try { rec.start() } catch { /* ignore */ } } }
    try { rec.start() } catch { /* ignore */ }
    recRef.current = rec
    return () => { stopped = true; try { rec.stop() } catch { /* ignore */ }; recRef.current = null }
  }, [meetingId, speaker, enabled])

  return { listening, supported }
}

function TranscriptionIndicator({ meetingId, speaker }: { meetingId: string; speaker: string }) {
  const { listening, supported } = useTranscription(meetingId, speaker, true)
  return (
    <div style={{ position: 'absolute', top: 12, left: 16, zIndex: 5, display: 'flex', alignItems: 'center', gap: 7, padding: '5px 11px', borderRadius: 999, background: 'rgba(11,20,16,0.7)', color: 'white', fontSize: 12, fontWeight: 500, backdropFilter: 'blur(8px)' }}>
      {supported ? (listening ? <Mic size={13} color="#34d399" /> : <Mic size={13} />) : <MicOff size={13} color="#f59e0b" />}
      {supported ? 'Live transcription on' : 'Transcription unsupported in this browser'}
    </div>
  )
}

/* ── Video grid (camera + screen-share tiles) ── */
function ConferenceView() {
  const tracks = useTracks(
    [
      { source: Track.Source.Camera, withPlaceholder: true },
      { source: Track.Source.ScreenShare, withPlaceholder: false },
    ],
    { onlySubscribed: false },
  )
  return (
    <GridLayout tracks={tracks} style={{ height: '100%' }}>
      <ParticipantTile />
    </GridLayout>
  )
}

/* ── Custom control dock with real icons + FlowAI styling ── */
type DockTone = 'neutral' | 'danger' | 'active'
function DockButton({ icon, label, tone, pending, ...rest }: {
  icon: React.ReactNode; label: string; tone: DockTone; pending?: boolean
} & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const bg = tone === 'danger' ? '#ef4444' : tone === 'active' ? 'var(--primary)' : 'rgba(255,255,255,0.12)'
  const hover = tone === 'danger' ? '#dc2626' : tone === 'active' ? '#126e34' : 'rgba(255,255,255,0.2)'
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 5 }}>
      <button {...rest} title={label} style={{
        width: 52, height: 52, borderRadius: 15, border: 'none', cursor: pending ? 'default' : 'pointer',
        display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white', background: bg,
        transition: 'background 140ms', opacity: pending ? 0.7 : 1,
      }}
        onMouseEnter={e => { e.currentTarget.style.background = hover }}
        onMouseLeave={e => { e.currentTarget.style.background = bg }}>
        {pending ? <Loader2 size={18} className="animate-spin" /> : icon}
      </button>
      <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.6)', fontWeight: 500 }}>{label}</span>
    </div>
  )
}

// Call the toggle function directly on click - more robust than spreading
// buttonProps through DockButton (which reorders props). `enabled` drives the
// icon so the state always reflects the real track.
function MicToggle() {
  const { toggle, enabled, pending } = useTrackToggle({ source: Track.Source.Microphone })
  return <DockButton onClick={() => { void toggle() }} pending={pending} tone={enabled ? 'neutral' : 'danger'}
    icon={enabled ? <Mic size={20} /> : <MicOff size={20} />} label={enabled ? 'Mute' : 'Unmute'} />
}
function CameraToggle() {
  const { toggle, enabled, pending } = useTrackToggle({ source: Track.Source.Camera })
  return <DockButton onClick={() => { void toggle() }} pending={pending} tone={enabled ? 'neutral' : 'danger'}
    icon={enabled ? <Video size={20} /> : <VideoOff size={20} />} label={enabled ? 'Stop video' : 'Start video'} />
}
function ScreenShareToggle() {
  const { toggle, enabled, pending } = useTrackToggle({ source: Track.Source.ScreenShare })
  return <DockButton onClick={() => { void toggle() }} pending={pending} tone={enabled ? 'active' : 'neutral'}
    icon={<MonitorUp size={20} />} label={enabled ? 'Stop share' : 'Share'} />
}

function ControlDock({ onLeave, ending }: { onLeave: () => void; ending: boolean }) {
  return (
    <div style={{ flexShrink: 0, display: 'flex', alignItems: 'flex-start', justifyContent: 'center', gap: 14, padding: '14px 16px 18px', background: 'linear-gradient(to top, rgba(11,20,16,0.9), transparent)' }}>
      <MicToggle />
      <CameraToggle />
      <ScreenShareToggle />
      <div style={{ width: 1, height: 44, background: 'rgba(255,255,255,0.12)', alignSelf: 'flex-start', marginTop: 4 }} />
      <DockButton onClick={onLeave} pending={ending} tone="danger" icon={<PhoneOff size={20} />} label={ending ? 'Ending…' : 'Leave'} />
    </div>
  )
}

export function MeetingRoom({ meeting, displayName, onEnded, onCancel }: {
  meeting: Meeting; displayName: string
  onEnded: (m: Meeting) => void; onCancel: () => void
}) {
  const [conn, setConn] = React.useState<MeetingToken | null>(null)
  const [tokenError, setTokenError] = React.useState<string | null>(null)
  const [attempt, setAttempt] = React.useState(0)
  const [error, setError] = React.useState<string | null>(null)
  const [ending, setEnding] = React.useState(false)
  const endedRef = React.useRef(false)

  React.useEffect(() => {
    let alive = true
    setTokenError(null)
    getMeetingToken(meeting.id)
      .then(t => { if (alive) setConn(t) })
      .catch((e: unknown) => {
        if (alive) setTokenError(e instanceof Error ? e.message : 'Could not reach the video server.')
      })
    return () => { alive = false }
  }, [meeting.id, attempt])

  const end = React.useCallback(async () => {
    if (endedRef.current) return
    endedRef.current = true
    setEnding(true)
    try { onEnded(await endMeeting(meeting.id)) }
    catch { setError('Could not generate summary.'); onCancel() }
  }, [meeting.id, onEnded, onCancel])

  const header = (
    <div style={{ height: 48, display: 'flex', alignItems: 'center', gap: 10, padding: '0 16px', color: 'white', flexShrink: 0, background: 'var(--fg)' }}>
      <Sparkles size={15} color="#34d399" />
      <span style={{ fontWeight: 600, fontSize: 14 }}>{meeting.title}</span>
      <span style={{ fontSize: 11.5, opacity: 0.6 }}>{conn ? 'LiveKit · live' : tokenError ? 'Video unavailable' : 'Connecting…'}</span>
      <span style={{ flex: 1 }} />
      <button onClick={end} disabled={ending} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '7px 14px', borderRadius: 8, background: '#ef4444', color: 'white', border: 'none', fontSize: 12.5, fontWeight: 600, cursor: 'pointer' }}>
        {ending ? <Loader2 size={13} className="animate-spin" /> : <X size={13} />} {ending ? 'Summarizing…' : 'End & summarize'}
      </button>
    </div>
  )

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 1000, background: 'var(--fg)', display: 'flex', flexDirection: 'column' }}>
      {header}
      <div style={{ flex: 1, position: 'relative', minHeight: 0 }}>
        {ending && (
          <div style={{ position: 'absolute', inset: 0, zIndex: 20, background: 'rgba(11,20,16,0.85)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12, color: 'white' }}>
            <Loader2 size={28} className="animate-spin" />
            <div style={{ fontSize: 15, fontWeight: 600 }}>Generating AI summary…</div>
            <div style={{ fontSize: 13, opacity: 0.7 }}>Extracting decisions &amp; action items from the transcript.</div>
          </div>
        )}

        {!conn && !tokenError && (
          <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white', gap: 10 }}>
            <Loader2 size={22} className="animate-spin" /> Connecting to the room…
          </div>
        )}

        {conn && (
          <div style={{ position: 'absolute', inset: 0 }} data-lk-theme="default">
            <LiveKitRoom
              serverUrl={conn.url}
              token={conn.token}
              connect
              video
              audio
              onDisconnected={end}
              style={{ height: '100%' }}
            >
              <div style={{ height: '100%', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
                <div style={{ flex: 1, position: 'relative', minHeight: 0 }}>
                  <TranscriptionIndicator meetingId={meeting.id} speaker={displayName} />
                  <ConferenceView />
                </div>
                <ControlDock onLeave={end} ending={ending} />
              </div>
              <RoomAudioRenderer />
            </LiveKitRoom>
          </div>
        )}

        {tokenError && (
          <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12, color: 'white', textAlign: 'center', padding: 24 }}>
            <div style={{ fontSize: 16, fontWeight: 600 }}>Video server unavailable</div>
            <div style={{ fontSize: 13, opacity: 0.75, maxWidth: 440 }}>{tokenError}</div>
            <div style={{ fontSize: 12.5, opacity: 0.55, maxWidth: 440 }}>
              Make sure the LiveKit server is running (locally: <code>livekit-server --dev</code>) and
              LIVEKIT_URL / LIVEKIT_API_KEY / LIVEKIT_API_SECRET are set in the backend .env.
            </div>
            <div style={{ display: 'flex', gap: 10, marginTop: 6 }}>
              <button onClick={() => setAttempt(a => a + 1)} style={{ padding: '8px 18px', borderRadius: 8, background: '#34d399', color: 'var(--fg)', border: 'none', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
                Retry
              </button>
              <button onClick={onCancel} style={{ padding: '8px 18px', borderRadius: 8, background: 'transparent', color: 'white', border: '1px solid rgba(255,255,255,0.25)', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
                Leave
              </button>
            </div>
          </div>
        )}
        {error && <div style={{ position: 'absolute', bottom: 16, left: 16, color: '#fca5a5', fontSize: 13 }}>{error}</div>}
      </div>
    </div>
  )
}
