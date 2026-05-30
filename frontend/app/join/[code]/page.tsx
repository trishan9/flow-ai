'use client'

import { useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { Loader2, Check, AlertCircle, Users, ArrowRight, LogIn } from 'lucide-react'
import { BrandMark } from '@/components/layout/BrandMark'
import { toast } from 'sonner'
import { joinPreview, joinByCode, type JoinPreview } from '@/lib/api/workspaces'
import { getMeClient } from '@/lib/api/profile'
import { WorkspaceAvatar } from '@/components/flowai/workspace-icon'

export default function JoinPage() {
  const params = useParams<{ code: string }>()
  const code = (params?.code ?? '').toUpperCase()
  const router = useRouter()

  const [preview, setPreview] = useState<JoinPreview | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [joining, setJoining] = useState(false)
  const [authed, setAuthed] = useState<boolean | null>(null)

  useEffect(() => {
    let alive = true
    getMeClient().then(() => alive && setAuthed(true)).catch(() => alive && setAuthed(false))
    joinPreview(code)
      .then((p) => { if (alive) { setPreview(p); setLoading(false) } })
      .catch((e) => { if (alive) { setError(e instanceof Error ? e.message : 'This invite is not valid.'); setLoading(false) } })
    return () => { alive = false }
  }, [code])

  const handleJoin = async () => {
    if (authed === false) { router.push(`/login?next=${encodeURIComponent(`/join/${code}`)}`); return }
    setJoining(true)
    try {
      const ws = await joinByCode(code)
      toast.success(`Welcome to ${ws.name}!`)
      router.push(`/w/${ws.id}/dashboard`)
    } catch (e) {
      toast.error('Could not join', { description: e instanceof Error ? e.message : 'Please try again.' })
      setJoining(false)
    }
  }

  return (
    <div style={{ minHeight: '100svh', display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: 'radial-gradient(1100px 520px at 50% -10%, #eafaf0 0%, #f5f7f6 55%)', padding: 24 }}>
      <div style={{ width: 460, maxWidth: '100%' }}>
        {/* Brand */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 9, marginBottom: 22 }}>
          <BrandMark size={30} />
          <span style={{ fontSize: 17, fontWeight: 700, letterSpacing: '-0.02em', color: '#0b1410' }}>FlowAI</span>
        </div>

        <div style={{ background: '#fff', borderRadius: 18, border: '1px solid #e1e8e4', boxShadow: '0 18px 50px rgba(11,20,16,0.10)', overflow: 'hidden' }}>
          <div style={{ height: 4, background: 'linear-gradient(90deg,#16a34a,#14b8a6,#0ea5e9)' }} />
          <div style={{ padding: '34px 30px', textAlign: 'center' }}>
            {loading && (
              <div style={{ padding: '44px 0', color: '#6a7570' }}>
                <Loader2 size={26} className="animate-spin" style={{ margin: '0 auto 12px', display: 'block' }} />
                Checking your invitation…
              </div>
            )}

            {!loading && error && (
              <div style={{ padding: '20px 0' }}>
                <div style={{ width: 52, height: 52, borderRadius: 999, background: 'rgba(239,68,68,0.1)', color: '#ef4444', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
                  <AlertCircle size={24} />
                </div>
                <h1 style={{ fontSize: 19, fontWeight: 700, color: '#0b1410', margin: '0 0 6px' }}>Invite not found</h1>
                <p style={{ fontSize: 13.5, color: '#6a7570', margin: '0 0 22px', lineHeight: 1.5 }}>{error}</p>
                <button onClick={() => router.push('/')} style={primaryBtn}>Go to FlowAI</button>
              </div>
            )}

            {!loading && preview && (
              <div>
                <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 18 }}>
                  <div style={{ position: 'relative' }}>
                    <WorkspaceAvatar ws={preview} size={72} radius={18} />
                    {preview.already_member && (
                      <div style={{ position: 'absolute', bottom: -4, right: -4, width: 26, height: 26, borderRadius: 999, background: '#15803d', border: '3px solid #fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <Check size={13} color="#fff" strokeWidth={3} />
                      </div>
                    )}
                  </div>
                </div>

                <div style={{ fontSize: 12, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#99a39d', marginBottom: 6 }}>
                  {preview.already_member ? 'Already a member' : "You're invited to join"}
                </div>
                <h1 style={{ fontSize: 23, fontWeight: 700, color: '#0b1410', margin: '0 0 10px', letterSpacing: '-0.02em' }}>
                  {preview.name}
                </h1>

                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '5px 12px', borderRadius: 999, background: '#f5f7f6', color: '#6a7570', fontSize: 12.5, marginBottom: 24 }}>
                  <Users size={13} /> {preview.members_count} member{preview.members_count === 1 ? '' : 's'}
                </div>

                <p style={{ fontSize: 13.5, color: '#6a7570', margin: '0 0 24px', lineHeight: 1.55 }}>
                  Collaborate on tasks, docs, chat and meetings - with AI woven throughout.
                </p>

                {preview.already_member ? (
                  <button onClick={() => router.push(`/w/${preview.id}/dashboard`)} style={primaryBtn}>
                    Open workspace <ArrowRight size={15} />
                  </button>
                ) : authed === false ? (
                  <>
                    <button onClick={handleJoin} style={primaryBtn}>
                      <LogIn size={15} /> Sign in to join
                    </button>
                    <p style={{ fontSize: 12, color: '#99a39d', margin: '12px 0 0' }}>
                      New here?{' '}
                      <button onClick={() => router.push(`/signup?next=${encodeURIComponent(`/join/${code}`)}`)}
                        style={{ color: '#15803d', fontWeight: 600, background: 'none', border: 'none', cursor: 'pointer' }}>
                        Create an account
                      </button>
                    </p>
                  </>
                ) : (
                  <button onClick={handleJoin} disabled={joining} style={{ ...primaryBtn, opacity: joining ? 0.7 : 1 }}>
                    {joining ? <Loader2 size={15} className="animate-spin" /> : null}
                    {joining ? 'Joining…' : 'Join workspace'}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        <p style={{ textAlign: 'center', fontSize: 11.5, color: '#99a39d', marginTop: 18 }}>
          Invite code <span style={{ fontFamily: 'var(--font-mono, monospace)', fontWeight: 600, color: '#6a7570' }}>{code}</span>
        </p>
      </div>
    </div>
  )
}

const primaryBtn: React.CSSProperties = {
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8,
  width: '100%', padding: '12px 20px', borderRadius: 10, border: 'none',
  background: '#15803d', color: '#fff', fontSize: 14, fontWeight: 600, cursor: 'pointer',
  boxShadow: '0 2px 8px rgba(21,128,61,0.25)',
}
