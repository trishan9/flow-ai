'use client'

import { useEffect, useRef, useState, useCallback } from 'react'
import { Loader2, Upload, Trash2, Check, Lock, Monitor, LogOut, ShieldCheck, MapPin, Briefcase, ImagePlus, ListTodo, CheckSquare } from 'lucide-react'
import { toast } from 'sonner'
import { getMeClient, updateProfile } from '@/lib/api/profile'
import { getMemberProfile } from '@/lib/api/people'
import { uploadImage } from '@/lib/api/uploads'
import { changePassword, getSessions, revokeSession, revokeOtherSessions, getConnectedAccounts, type Session, type ConnectedAccount } from '@/lib/api/security'
import { Select } from '@/components/ui/Select'
import { TIMEZONES, LANGUAGES, REGIONS, guessTimezone } from '@/lib/data/locale'
import { useCurrentUser } from '@/contexts/current-user'
import { useWorkspace } from '@/contexts/workspace-context'
import { useI18n } from '@/lib/i18n'
import type { User } from '@/types/auth'

function Avatar({ url, name, size = 72 }: { url: string | null; name: string; size?: number }) {
  const letter = (name?.trim()?.[0] || 'U').toUpperCase()
  const common: React.CSSProperties = {
    width: size, height: size, borderRadius: 999, flexShrink: 0,
    display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
  }
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt={name} style={{ ...common, objectFit: 'cover' }} />
  }
  return (
    <div style={{ ...common, background: 'linear-gradient(135deg,#16a34a,#14b8a6,#0ea5e9)', color: '#fff', fontWeight: 700, fontSize: size * 0.4 }}>
      {letter}
    </div>
  )
}

export function ProfileScreen() {
  const [tab, setTab] = useState<'profile' | 'security'>('profile')
  const [user, setUser] = useState<User | null>(null)
  const [name, setName] = useState('')
  const [avatar, setAvatar] = useState<string | null>(null)
  const [cover, setCover] = useState<string | null>(null)
  const [jobTitle, setJobTitle] = useState('')
  const [bio, setBio] = useState('')
  const [location, setLocation] = useState('')
  const [timezone, setTimezone] = useState('')
  const [locale, setLocale] = useState('en-US')
  const [region, setRegion] = useState('NP')
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [coverUploading, setCoverUploading] = useState(false)
  const [stats, setStats] = useState<{ open: number; done: number } | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const coverRef = useRef<HTMLInputElement>(null)
  const { setUser: syncUser } = useCurrentUser()
  const { activeWorkspace } = useWorkspace()
  const { t, setLang } = useI18n()

  useEffect(() => {
    getMeClient()
      .then((u) => {
        setUser(u)
        setName(u.name ?? '')
        setAvatar(u.avatar_url)
        setCover(u.cover_url ?? null)
        setJobTitle(u.job_title ?? '')
        setBio(u.bio ?? '')
        setLocation(u.location ?? '')
        setTimezone(u.preferences?.timezone ?? guessTimezone())
        setLocale(u.preferences?.locale ?? 'en-US')
        setRegion(u.preferences?.region ?? 'NP')
        // Task stats come from the shared member-profile endpoint (the is_self view).
        if (activeWorkspace?.id) {
          getMemberProfile(u.id, activeWorkspace.id)
            .then(pr => setStats({ open: pr.open_tasks, done: pr.completed_tasks }))
            .catch(() => {})
        }
      })
      .catch(() => toast.error('Could not load your profile'))
  }, [activeWorkspace?.id])

  const handleUpload = async (file: File) => {
    if (!file.type.startsWith('image/')) { toast.error('Please choose an image file'); return }
    if (file.size > 3 * 1024 * 1024) { toast.error('Image must be under 3MB'); return }
    setUploading(true)
    try {
      setAvatar(await uploadImage(file, 'flowai/avatars'))
    } catch (e) {
      toast.error('Upload failed', { description: e instanceof Error ? e.message : 'Image uploads may not be configured.' })
    } finally {
      setUploading(false)
    }
  }

  const handleCoverUpload = async (file: File) => {
    if (!file.type.startsWith('image/')) { toast.error('Please choose an image file'); return }
    if (file.size > 5 * 1024 * 1024) { toast.error('Cover must be under 5MB'); return }
    setCoverUploading(true)
    try {
      setCover(await uploadImage(file, 'flowai/covers'))
    } catch (e) {
      toast.error('Upload failed', { description: e instanceof Error ? e.message : 'Image uploads may not be configured.' })
    } finally {
      setCoverUploading(false)
    }
  }

  const save = async () => {
    setSaving(true)
    try {
      const updated = await updateProfile({
        name: name.trim(), avatar_url: avatar, cover_url: cover,
        job_title: jobTitle.trim() || null, bio: bio.trim() || null, location: location.trim() || null,
        timezone, locale, region,
      })
      setUser(updated)
      syncUser(updated)  // keep the sidebar and everything reading current-user in sync
      toast.success('Profile saved')
    } catch (e) {
      toast.error('Could not save', { description: e instanceof Error ? e.message : undefined })
    } finally {
      setSaving(false)
    }
  }

  if (!user) {
    return (
      <div className="content" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--muted)' }}>
        <Loader2 size={22} className="animate-spin" />
      </div>
    )
  }

  const initials = (name || user.email || 'U').trim()[0]?.toUpperCase() ?? 'U'

  return (
    <div className="content" style={{ overflowY: 'auto', background: 'var(--bg)' }}>
      {/* ── Cover + identity header (full width) ── */}
      <div style={{ background: 'var(--surface)', borderBottom: '1px solid var(--border)' }}>
        {/* Cover photo */}
        <div style={{ position: 'relative', height: 160, overflow: 'hidden',
          background: cover ? undefined : 'linear-gradient(120deg,#0f766e 0%,var(--primary) 45%,#0ea5e9 100%)' }}>
          {cover && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={cover} alt="Cover" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          )}
          <div style={{ position: 'absolute', top: 12, right: 16, display: 'flex', gap: 8 }}>
            <button onClick={() => coverRef.current?.click()} disabled={coverUploading}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '7px 12px', borderRadius: 8, border: 'none', background: 'rgba(0,0,0,0.42)', color: '#fff', fontSize: 12.5, fontWeight: 500, cursor: 'pointer', backdropFilter: 'blur(4px)' }}>
              {coverUploading ? <Loader2 size={13} className="animate-spin" /> : <ImagePlus size={13} />} {cover ? 'Change cover' : 'Add cover'}
            </button>
            {cover && (
              <button onClick={() => setCover(null)} title="Remove cover"
                style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 32, height: 32, borderRadius: 8, border: 'none', background: 'rgba(0,0,0,0.42)', color: '#fff', cursor: 'pointer', backdropFilter: 'blur(4px)' }}>
                <Trash2 size={13} />
              </button>
            )}
          </div>
          <input ref={coverRef} type="file" accept="image/png,image/jpeg,image/jpg,image/webp" style={{ display: 'none' }}
            onChange={(e) => { const f = e.target.files?.[0]; if (f) handleCoverUpload(f) }} />
        </div>
        <div style={{ padding: '0 32px 16px', display: 'flex', alignItems: 'flex-end', gap: 18, flexWrap: 'wrap' }}>
          <div style={{ marginTop: -40, position: 'relative' }}>
            <div style={{ padding: 4, background: 'var(--surface)', borderRadius: 999, display: 'inline-flex' }}>
              <Avatar url={avatar} name={name || user.email} size={84} />
            </div>
            <button onClick={() => fileRef.current?.click()} disabled={uploading} title="Change photo"
              style={{ position: 'absolute', bottom: 4, right: 4, width: 30, height: 30, borderRadius: 999, border: '2px solid #fff', background: 'var(--primary)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
              {uploading ? <Loader2 size={13} className="animate-spin" /> : <Upload size={13} />}
            </button>
            <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/jpg,image/webp" style={{ display: 'none' }}
              onChange={(e) => { const f = e.target.files?.[0]; if (f) handleUpload(f) }} />
          </div>
          <div style={{ flex: 1, minWidth: 0, paddingBottom: 4 }}>
            <div style={{ fontSize: 22, fontWeight: 700, color: 'var(--fg)', letterSpacing: '-0.02em' }}>{name || 'Your name'}</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '2px 14px', marginTop: 4, fontSize: 13.5, color: 'var(--muted)' }}>
              <span>{user.email}</span>
              {jobTitle && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><Briefcase size={13} /> {jobTitle}</span>}
              {location && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><MapPin size={13} /> {location}</span>}
            </div>
          </div>
          {avatar && (
            <button onClick={() => setAvatar(null)} style={{ ...btn, color: '#ef4444', marginBottom: 6 }}>
              <Trash2 size={13} /> Remove photo
            </button>
          )}
        </div>
        <div style={{ padding: '0 32px' }}>
          <div className="tabs">
            {(['profile', 'security'] as const).map((id) => (
              <button key={id} className={`tab ${tab === id ? 'active' : ''}`} onClick={() => setTab(id)}>{t(`profile.tab.${id}`)}</button>
            ))}
          </div>
        </div>
      </div>

      <div style={{ padding: '24px 32px 60px' }}>
        {tab === 'security' && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(330px, 1fr))', gap: 20, alignItems: 'start' }}>
            <SecurityTab hasPassword={!!user.email} />
            <SessionsTab />
          </div>
        )}

        {tab === 'profile' && (
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.5fr) minmax(280px, 1fr)', gap: 20, alignItems: 'start' }}>
            {/* Left column - editable details */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div style={card}>
                <SectionTitle>{t('profile.personalInfo')}</SectionTitle>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                  <Field label={t('profile.fullName')}>
                    <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" style={input} />
                  </Field>
                  <Field label={t('profile.email')}>
                    <input value={user.email} readOnly style={{ ...input, background: 'var(--bg)', color: 'var(--muted)' }} />
                  </Field>
                  <Field label={t('profile.jobTitle')}>
                    <input value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} placeholder="e.g. Product Designer" style={input} />
                  </Field>
                  <Field label={t('profile.location')}>
                    <input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="e.g. Kathmandu, Nepal" style={input} />
                  </Field>
                </div>
                <Field label={t('profile.bio')}>
                  <textarea value={bio} onChange={(e) => setBio(e.target.value)} rows={3} maxLength={600}
                    placeholder="A short intro your teammates will see on your profile…"
                    style={{ ...input, resize: 'vertical', lineHeight: 1.55, fontFamily: 'inherit' }} />
                  <div style={{ fontSize: 11, color: 'var(--muted-2)', marginTop: 4, textAlign: 'right' }}>{bio.length}/600</div>
                </Field>
              </div>

              <div style={card}>
                <SectionTitle>{t('profile.languageRegion')}</SectionTitle>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                  <Field label={t('profile.timezone')}>
                    <Select value={timezone} onChange={setTimezone} options={TIMEZONES} searchable ariaLabel="Timezone" />
                  </Field>
                  <Field label={t('profile.language')}>
                    <Select value={locale} onChange={(v) => { setLocale(v); setLang(v) }} options={LANGUAGES} ariaLabel="Language" />
                  </Field>
                  <Field label={t('profile.region')}>
                    <Select value={region} onChange={setRegion} options={REGIONS} searchable ariaLabel="Region" />
                  </Field>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button onClick={save} disabled={saving} style={primaryBtn}>
                  {saving ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
                  {saving ? t('common.saving') : t('common.saveChanges')}
                </button>
              </div>
            </div>

            {/* Right column */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              {stats && (
                <div style={card}>
                  <SectionTitle>{t('profile.yourWork')}</SectionTitle>
                  <div style={{ display: 'flex', gap: 12 }}>
                    <div style={statBox}>
                      <div style={{ display: 'inline-flex', color: 'var(--primary)', marginBottom: 4 }}><ListTodo size={16} /></div>
                      <div style={{ fontSize: 20, fontWeight: 700, color: 'var(--fg)' }}>{stats.open}</div>
                      <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>{t('profile.openTasks')}</div>
                    </div>
                    <div style={statBox}>
                      <div style={{ display: 'inline-flex', color: 'var(--primary)', marginBottom: 4 }}><CheckSquare size={16} /></div>
                      <div style={{ fontSize: 20, fontWeight: 700, color: 'var(--fg)' }}>{stats.done}</div>
                      <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>{t('profile.completed')}</div>
                    </div>
                  </div>
                </div>
              )}
              <ConnectedAccounts />
              <div style={card}>
                <SectionTitle>Account</SectionTitle>
                <Row label="Member since" value={new Date(user.created_at).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })} />
                <Row label="Signed-in initial" value={initials} />
                {user.is_superadmin && <Row label="Role" value="Platform admin" />}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--fg)', marginBottom: 14 }}>{children}</div>
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 0', fontSize: 13, borderTop: '1px solid var(--surface-3)' }}>
      <span style={{ color: 'var(--muted)' }}>{label}</span>
      <span style={{ color: 'var(--fg)', fontWeight: 500 }}>{value}</span>
    </div>
  )
}

// ── Connected OAuth accounts ────────────────────────────────────────────────

const PROVIDERS: { id: string; label: string; sub: string; connectUrl: (next: string) => string; glyph: React.ReactNode }[] = [
  {
    id: 'google', label: 'Google', sub: 'Sign in with Google',
    connectUrl: () => '/api/v1/oauth/google',
    glyph: <GoogleGlyph />,
  },
  {
    id: 'github', label: 'GitHub', sub: 'Link your GitHub account',
    connectUrl: (next) => `/api/v1/oauth/github/connect?next=${encodeURIComponent(next)}`,
    glyph: <GithubGlyph />,
  },
  {
    id: 'gdrive', label: 'Google Drive', sub: 'Sync files from Drive',
    connectUrl: (next) => `/api/v1/gdrive/connect?next=${encodeURIComponent(next)}`,
    glyph: <GoogleGlyph />,
  },
]

function ConnectedAccounts() {
  const [accounts, setAccounts] = useState<ConnectedAccount[] | null>(null)

  useEffect(() => {
    getConnectedAccounts().then(setAccounts).catch(() => setAccounts([]))
  }, [])

  const byProvider = new Map((accounts ?? []).map(a => [a.provider, a]))
  const next = typeof window !== 'undefined' ? window.location.pathname : '/'

  return (
    <div style={card}>
      <SectionTitle>Connected accounts</SectionTitle>
      {accounts === null ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: 16 }}><Loader2 size={18} className="animate-spin" color="var(--muted-2)" /></div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {PROVIDERS.map(p => {
            const acct = byProvider.get(p.id)
            const connected = !!acct
            return (
              <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '11px 12px', borderRadius: 10, border: '1px solid var(--surface-3)' }}>
                <div style={{ width: 34, height: 34, borderRadius: 8, background: 'var(--surface-2)', border: '1px solid var(--surface-3)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  {p.glyph}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--fg)' }}>{p.label}</div>
                  <div style={{ fontSize: 11.5, color: connected ? 'var(--primary)' : 'var(--muted-2)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {connected ? (acct!.account_label || 'Connected') : p.sub}
                  </div>
                </div>
                {connected ? (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11.5, fontWeight: 600, color: 'var(--primary)', background: 'var(--primary-soft)', padding: '4px 9px', borderRadius: 999 }}>
                    <Check size={12} strokeWidth={3} /> Linked
                  </span>
                ) : (
                  <a href={p.connectUrl(next)} style={{ ...btn, textDecoration: 'none' }}>Connect</a>
                )}
              </div>
            )
          })}
        </div>
      )}
      <p style={{ fontSize: 11.5, color: 'var(--muted-2)', margin: '10px 0 0' }}>
        Linking an account lets you sign in with it and unlocks its integrations.
      </p>
    </div>
  )
}

function GoogleGlyph() {
  return (
    <svg width={18} height={18} viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.76h3.56c2.08-1.92 3.28-4.74 3.28-8.09z" />
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.56-2.76c-.98.66-2.23 1.06-3.72 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z" />
      <path fill="#FBBC05" d="M5.84 14.09a6.6 6.6 0 0 1 0-4.18V7.07H2.18a11 11 0 0 0 0 9.86l3.66-2.84z" />
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38z" />
    </svg>
  )
}

function GithubGlyph() {
  return (
    <svg width={18} height={18} viewBox="0 0 24 24" fill="var(--fg)" aria-hidden="true">
      <path d="M12 2C6.48 2 2 6.58 2 12.25c0 4.53 2.87 8.37 6.84 9.73.5.1.68-.22.68-.49l-.01-1.7c-2.78.62-3.37-1.37-3.37-1.37-.46-1.18-1.11-1.5-1.11-1.5-.9-.63.07-.62.07-.62 1 .07 1.53 1.05 1.53 1.05.89 1.56 2.34 1.11 2.91.85.09-.66.35-1.11.63-1.36-2.22-.26-4.56-1.14-4.56-5.06 0-1.12.39-2.03 1.03-2.75-.1-.26-.45-1.3.1-2.71 0 0 .84-.28 2.75 1.05a9.3 9.3 0 0 1 5 0c1.91-1.33 2.75-1.05 2.75-1.05.55 1.41.2 2.45.1 2.71.64.72 1.03 1.63 1.03 2.75 0 3.93-2.34 4.79-4.57 5.05.36.32.68.94.68 1.9l-.01 2.82c0 .27.18.6.69.49A10.02 10.02 0 0 0 22 12.25C22 6.58 17.52 2 12 2z" />
    </svg>
  )
}

// ── Security: change password ───────────────────────────────────────────────

function SecurityTab({ hasPassword }: { hasPassword: boolean }) {
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)

  const tooShort = next.length > 0 && next.length < 8
  const mismatch = confirm.length > 0 && next !== confirm
  const canSubmit = !!current && next.length >= 8 && next === confirm && !busy

  const submit = async () => {
    if (!canSubmit) return
    setBusy(true)
    try {
      await changePassword(current, next)
      toast.success('Password changed')
      setCurrent(''); setNext(''); setConfirm('')
    } catch (e) {
      toast.error('Could not change password', { description: e instanceof Error ? e.message : undefined })
    } finally { setBusy(false) }
  }

  return (
    <div style={card}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
        <div style={{ width: 34, height: 34, borderRadius: 9, background: 'var(--primary-soft)', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Lock size={16} />
        </div>
        <div>
          <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--fg)' }}>Change password</div>
          <div style={{ fontSize: 12, color: 'var(--muted)' }}>Use at least 8 characters.</div>
        </div>
      </div>

      {!hasPassword ? (
        <p style={{ fontSize: 13, color: 'var(--muted)' }}>This account signs in with a social provider.</p>
      ) : (
        <>
          <Field label="Current password">
            <input type="password" value={current} onChange={e => setCurrent(e.target.value)} placeholder="••••••••" style={input} autoComplete="current-password" />
          </Field>
          <Field label="New password">
            <input type="password" value={next} onChange={e => setNext(e.target.value)} placeholder="At least 8 characters" style={input} autoComplete="new-password" />
            {tooShort && <div style={{ fontSize: 11.5, color: '#ef4444', marginTop: 5 }}>Must be at least 8 characters.</div>}
          </Field>
          <Field label="Confirm new password">
            <input type="password" value={confirm} onChange={e => setConfirm(e.target.value)} placeholder="Re-enter new password" style={input} autoComplete="new-password" />
            {mismatch && <div style={{ fontSize: 11.5, color: '#ef4444', marginTop: 5 }}>Passwords don’t match.</div>}
          </Field>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button onClick={submit} disabled={!canSubmit} style={{ ...primaryBtn, opacity: canSubmit ? 1 : 0.55, cursor: canSubmit ? 'pointer' : 'not-allowed' }}>
              {busy ? <Loader2 size={14} className="animate-spin" /> : <ShieldCheck size={14} />}
              {busy ? 'Updating…' : 'Update password'}
            </button>
          </div>
        </>
      )}
    </div>
  )
}

// ── Devices: active sessions ────────────────────────────────────────────────

function SessionsTab() {
  const [sessions, setSessions] = useState<Session[] | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(() => {
    getSessions().then(setSessions).catch(() => setSessions([]))
  }, [])
  useEffect(() => { load() }, [load])

  const revoke = async (id: string) => {
    setBusy(true)
    try { await revokeSession(id); toast.success('Signed out of that device'); load() }
    catch (e) { toast.error('Could not sign out', { description: e instanceof Error ? e.message : undefined }) }
    finally { setBusy(false) }
  }
  const revokeOthers = async () => {
    setBusy(true)
    try { const r = await revokeOtherSessions(); toast.success(r.message || 'Other devices signed out'); load() }
    catch (e) { toast.error('Could not sign out others', { description: e instanceof Error ? e.message : undefined }) }
    finally { setBusy(false) }
  }

  return (
    <div style={card}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
        <div style={{ width: 34, height: 34, borderRadius: 9, background: 'var(--primary-soft)', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Monitor size={16} />
        </div>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--fg)' }}>Signed-in devices</div>
          <div style={{ fontSize: 12, color: 'var(--muted)' }}>Sign out anywhere you don’t recognise.</div>
        </div>
        {(sessions?.length ?? 0) > 1 && (
          <button onClick={revokeOthers} disabled={busy} style={btn}><LogOut size={13} /> Sign out others</button>
        )}
      </div>

      {sessions === null && <div style={{ display: 'flex', justifyContent: 'center', padding: 20, color: 'var(--muted)' }}><Loader2 size={18} className="animate-spin" /></div>}
      {sessions?.length === 0 && <p style={{ fontSize: 13, color: 'var(--muted)' }}>No active sessions found.</p>}

      {sessions?.map((s, i) => (
        <div key={s.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 0', borderTop: i ? '1px solid var(--surface-3)' : 'none' }}>
          <Monitor size={16} color="var(--muted)" />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--fg)' }}>
              {s.device || 'Unknown device'}
              {s.current && <span style={{ marginLeft: 8, fontSize: 10.5, fontWeight: 600, padding: '1px 7px', borderRadius: 999, background: 'var(--primary-soft)', color: 'var(--primary)' }}>This device</span>}
            </div>
            <div style={{ fontSize: 11.5, color: 'var(--muted-2)' }}>
              {[s.ip, s.last_seen_at ? new Date(s.last_seen_at).toLocaleString() : null].filter(Boolean).join(' · ')}
            </div>
          </div>
          {!s.current && <button onClick={() => revoke(s.id)} disabled={busy} style={{ ...btn, color: '#ef4444' }}>Sign out</button>}
        </div>
      ))}
    </div>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div style={{ marginBottom: 16 }}>
      <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: 'var(--fg-2)', marginBottom: 7 }}>{label}</label>
      {children}
    </div>
  )
}

const card: React.CSSProperties = {
  background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, padding: 20, marginBottom: 16,
}
const input: React.CSSProperties = {
  width: '100%', padding: '9px 12px', borderRadius: 8, border: '1px solid var(--border)',
  fontSize: 13.5, color: 'var(--fg)', outline: 'none', background: 'var(--surface)', boxSizing: 'border-box',
}
const btn: React.CSSProperties = {
  display: 'inline-flex', alignItems: 'center', gap: 6, padding: '7px 12px', borderRadius: 8,
  border: '1px solid var(--border)', background: 'var(--surface)', fontSize: 12.5, fontWeight: 500, color: 'var(--fg-2)', cursor: 'pointer',
}
const primaryBtn: React.CSSProperties = {
  display: 'inline-flex', alignItems: 'center', gap: 7, padding: '10px 20px', borderRadius: 9,
  border: 'none', background: 'var(--primary)', color: '#fff', fontSize: 13.5, fontWeight: 600, cursor: 'pointer',
}
const statBox: React.CSSProperties = {
  flex: 1, textAlign: 'center', padding: '12px 8px', borderRadius: 10, background: 'var(--surface-2)', border: '1px solid var(--surface-3)',
}
