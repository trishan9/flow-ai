'use client'

import { useMemo, useRef, useState } from 'react'
import { DynamicIcon } from 'lucide-react/dynamic'
import { Loader2, Search, Upload } from 'lucide-react'
import { toast } from 'sonner'
import { uploadImage } from '@/lib/api/uploads'
import { filterLucideIcons, pascalToKebab } from '@/lib/lucide-icons'
import type { IconKind, WorkspaceIcon } from '@/types/workspace'

type AvatarInput = {
  name?: string
  color?: string
  icon?: string
  icon_kind?: IconKind | string | null
  icon_name?: string | null
  image_url?: string | null
}

function LucideGlyph({ name, size, color }: { name: string; size: number; color: string }) {
  const kebab = pascalToKebab(name)
  if (!kebab) return null
  return <DynamicIcon name={kebab} size={size} color={color} strokeWidth={2} />
}

/** Render a workspace's avatar (uploaded image, Lucide icon, or letter glyph). */
export function WorkspaceAvatar({ ws, size = 36, radius = 9 }: { ws: AvatarInput; size?: number; radius?: number }) {
  const color = ws.color || 'var(--primary)'
  const kind = (ws.icon_kind || 'letter') as IconKind
  const common: React.CSSProperties = {
    width: size, height: size, borderRadius: radius, flexShrink: 0,
    display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
  }

  if (kind === 'image' && ws.image_url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={ws.image_url} alt={ws.name ?? 'Workspace'} style={{ ...common, objectFit: 'cover' }} />
  }
  if (kind === 'lucide' && ws.icon_name && pascalToKebab(ws.icon_name)) {
    return (
      <div style={{ ...common, background: color }}>
        <LucideGlyph name={ws.icon_name} size={Math.round(size * 0.52)} color="#fff" />
      </div>
    )
  }
  const letter = (ws.icon || ws.name?.trim()?.[0] || 'W').toUpperCase().slice(0, 1)
  return (
    <div style={{ ...common, background: color, color: '#fff', fontWeight: 700, fontSize: Math.round(size * 0.42) }}>
      {letter}
    </div>
  )
}

/** Minimal picker: letter + search all Lucide icons + upload. */
export function WorkspaceIconPicker({
  name, color, value, onChange,
}: {
  name: string
  color: string
  value: WorkspaceIcon
  onChange: (v: WorkspaceIcon) => void
}) {
  const kind = (value.icon_kind || 'letter') as IconKind
  const [query, setQuery] = useState('')
  const [uploading, setUploading] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const icons = useMemo(() => {
    const list = filterLucideIcons(query)
    if (!query.trim() && value.icon_kind === 'lucide' && value.icon_name && !list.includes(value.icon_name)) {
      return [value.icon_name, ...list]
    }
    return list
  }, [query, value.icon_kind, value.icon_name])

  const handleUpload = async (file: File) => {
    if (!file.type.startsWith('image/')) { toast.error('Please choose an image file'); return }
    if (file.size > 3 * 1024 * 1024) { toast.error('Image must be under 3MB'); return }
    setUploading(true)
    try {
      const url = await uploadImage(file, 'flowai/workspaces')
      onChange({ icon_kind: 'image', image_url: url, icon_name: null })
    } catch (e) {
      toast.error('Upload failed', { description: e instanceof Error ? e.message : 'Image uploads may not be configured.' })
    } finally {
      setUploading(false)
    }
  }

  const isLetter = kind === 'letter' || (!value.icon_name && !value.image_url)
  const chip = (active: boolean): React.CSSProperties => ({
    height: 32, padding: '0 10px', borderRadius: 8, display: 'inline-flex', alignItems: 'center', gap: 5,
    border: `1px solid ${active ? color : 'var(--surface-3)'}`, background: active ? 'var(--surface-2)' : 'var(--surface)',
    fontSize: 12.5, fontWeight: 500, color: active ? color : 'var(--muted)', cursor: 'pointer',
  })
  const iconBtn = (active: boolean): React.CSSProperties => ({
    width: 34, height: 34, borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center',
    border: `1px solid ${active ? color : 'var(--surface-3)'}`, background: active ? 'var(--surface-2)' : 'var(--surface)', cursor: 'pointer',
  })

  return (
    <div style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>
      <WorkspaceAvatar
        ws={{ name, color, icon_kind: kind, icon_name: value.icon_name, image_url: value.image_url }}
        size={48}
        radius={11}
      />

      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', gap: 6, marginBottom: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => onChange({ icon_kind: 'letter', icon_name: null, image_url: null })}
            style={chip(isLetter)}
          >
            {(name.trim()[0] || 'W').toUpperCase()} Letter
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/jpg,image/webp"
            style={{ display: 'none' }}
            onChange={(e) => { const f = e.target.files?.[0]; if (f) handleUpload(f) }}
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={uploading}
            style={{ ...chip(kind === 'image'), opacity: uploading ? 0.6 : 1 }}
          >
            {uploading ? <Loader2 size={13} className="animate-spin" /> : <Upload size={13} />}
            {uploading ? 'Uploading…' : 'Upload'}
          </button>
        </div>

        <div style={{
          display: 'flex', alignItems: 'center', gap: 8, padding: '7px 10px', borderRadius: 8,
          border: '1px solid var(--border)', marginBottom: 8, background: 'var(--surface)',
        }}>
          <Search size={14} color="var(--muted-2)" style={{ flexShrink: 0 }} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search all Lucide icons…"
            style={{ flex: 1, border: 'none', outline: 'none', fontSize: 13, background: 'transparent', color: 'var(--fg)' }}
          />
        </div>

        <div style={{
          display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(34px, 1fr))', gap: 6,
          maxHeight: 176, overflowY: 'auto', padding: 2,
        }}>
          {icons.map((n) => {
            const active = kind === 'lucide' && value.icon_name === n
            return (
              <button
                key={n}
                type="button"
                title={n}
                onClick={() => onChange({ icon_kind: 'lucide', icon_name: n, image_url: null })}
                style={iconBtn(active)}
              >
                <LucideGlyph name={n} size={17} color={active ? color : 'var(--muted)'} />
              </button>
            )
          })}
        </div>

        <p style={{ fontSize: 11.5, color: 'var(--muted-2)', margin: '6px 0 0' }}>
          {query.trim()
            ? `${icons.length} match${icons.length === 1 ? '' : 'es'}`
            : `${icons.length} popular icons · search to browse all Lucide icons`}
        </p>
      </div>
    </div>
  )
}
