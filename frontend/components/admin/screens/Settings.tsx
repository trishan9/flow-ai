'use client'

// Admin → Settings. Live platform-wide switches: signup gate, maintenance
// banner, and the default plan for new workspaces. All persisted server-side.

import React from 'react'
import { Icon } from '@/components/flowai/primitives'
import { useToast } from '@/components/flowai/overlays'
import { Select } from '@/components/ui/Select'
import { Switch } from '@/components/ui/switch'
import { getPlatformSettings, savePlatformSettings, type PlatformSettings } from '@/lib/api/admin'
import { PageHeader, TableError } from '@/components/admin/ui'

const Toggle = ({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) => (
  <Switch checked={on} onCheckedChange={onChange} aria-label={label} />
)

export function AdminSettingsScreen() {
  const { push } = useToast()

  const [settings, setSettings] = React.useState<PlatformSettings | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [saving, setSaving] = React.useState(false)
  const [dirty, setDirty] = React.useState(false)

  const load = React.useCallback(async () => {
    setError(null)
    try { setSettings(await getPlatformSettings()); setDirty(false) }
    catch (e) { setError(e instanceof Error ? e.message : 'Failed to load platform settings') }
  }, [])

  React.useEffect(() => { load() }, [load])

  const patch = (partial: Partial<PlatformSettings>) => {
    setSettings(s => (s ? { ...s, ...partial } : s))
    setDirty(true)
  }

  const save = async () => {
    if (!settings) return
    setSaving(true)
    try {
      setSettings(await savePlatformSettings(settings))
      setDirty(false)
      push({ kind: 'success', title: 'Platform settings saved' })
    } catch (e) {
      push({ kind: 'danger', title: e instanceof Error ? e.message : 'Save failed' })
    } finally {
      setSaving(false)
    }
  }

  const loading = !settings && !error

  return (
    <div className="content content-pad" style={{ maxWidth: 720 }}>
      <PageHeader
        title="Platform settings"
        sub="These switches take effect immediately for every user."
        actions={
          <button className="btn btn-primary btn-sm" disabled={!dirty || saving} onClick={save}>
            {saving ? 'Saving…' : 'Save changes'}
          </button>
        }
      />

      {error && <div className="card"><TableError message={error} onRetry={load} /></div>}
      {loading && <div className="skeleton" style={{ height: 220, borderRadius: 12 }} />}

      {settings && (
        <div style={{ display: 'grid', gap: 12 }}>
          {/* Signups */}
          <div className="card" style={{ padding: 16, display: 'flex', alignItems: 'center', gap: 14 }}>
            <div style={{ width: 34, height: 34, borderRadius: 9, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--success-soft)', color: 'var(--primary)', flexShrink: 0 }}>
              <Icon name="users" size={15} />
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 13.5, fontWeight: 600 }}>Allow new signups</div>
              <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>
                When off, the signup endpoint rejects new registrations. Existing users can still sign in.
              </div>
            </div>
            <Toggle on={settings.signups_enabled} label="Allow new signups"
              onChange={v => patch({ signups_enabled: v })} />
          </div>

          {/* Maintenance banner */}
          <div className="card" style={{ padding: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 10 }}>
              <div style={{ width: 34, height: 34, borderRadius: 9, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--warning-soft)', color: 'var(--warning)', flexShrink: 0 }}>
                <Icon name="alert" size={15} />
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 13.5, fontWeight: 600 }}>Maintenance banner</div>
                <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>
                  Shown as a banner across the workspace app for every user. Leave empty to hide.
                </div>
              </div>
            </div>
            <div className="input" style={{ height: 'auto', padding: 0 }}>
              <textarea
                value={settings.maintenance_message}
                onChange={e => patch({ maintenance_message: e.target.value })}
                placeholder="e.g. Scheduled maintenance Saturday 02:00-03:00 UTC - expect brief interruptions."
                maxLength={300}
                rows={2}
                style={{ width: '100%', border: 'none', outline: 'none', resize: 'vertical', background: 'transparent', font: 'inherit', fontSize: 12.5, padding: '8px 10px' }}
              />
            </div>
          </div>

          {/* Default plan */}
          <div className="card" style={{ padding: 16, display: 'flex', alignItems: 'center', gap: 14 }}>
            <div style={{ width: 34, height: 34, borderRadius: 9, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--info-soft)', color: 'var(--info)', flexShrink: 0 }}>
              <Icon name="card" size={15} />
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 13.5, fontWeight: 600 }}>Default plan for new workspaces</div>
              <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>
                Applied when a user creates a workspace (e.g. run a promo that starts everyone on Pro).
              </div>
            </div>
            <div style={{ width: 140 }}>
              <Select
                value={settings.default_plan}
                onChange={v => patch({ default_plan: v })}
                ariaLabel="Default plan"
                options={[
                  { value: 'free', label: 'Free' },
                  { value: 'pro', label: 'Pro' },
                  { value: 'business', label: 'Business' },
                ]}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
