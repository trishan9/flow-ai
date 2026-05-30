'use client'

// Public, no-auth read-only view of a published document ("Publish to web").
// Deliberately unbranded - it renders exactly what the document contains.

import React from 'react'
import { useParams } from 'next/navigation'
import { DocView } from '@/components/flowai/DocView'
import { getSharedDoc } from '@/lib/api/docs'
import type { Block } from '@/lib/doc-export'

export default function PublicDocPage() {
  const params = useParams<{ token: string }>()
  const token = params?.token
  const [doc, setDoc] = React.useState<{ title: string; icon: string | null; blocks: Block[]; updated: string | null } | null>(null)
  const [state, setState] = React.useState<'loading' | 'ready' | 'error'>('loading')

  React.useEffect(() => {
    if (!token) return
    getSharedDoc(token).then(d => {
      const raw = (d.content as { blocks?: Block[] })?.blocks
      setDoc({ title: d.title, icon: d.icon, blocks: Array.isArray(raw) ? raw : [], updated: d.updated_at })
      setState('ready')
    }).catch(() => setState('error'))
  }, [token])

  if (state === 'loading') {
    return <Shell><div style={{ color: '#71717a', fontSize: 14 }}>Loading…</div></Shell>
  }
  if (state === 'error' || !doc) {
    return (
      <Shell>
        <div style={{ textAlign: 'center', color: '#71717a' }}>
          <div style={{ fontSize: 19, fontWeight: 600, color: '#18181b' }}>Document not found</div>
          <div style={{ fontSize: 13.5, marginTop: 6 }}>This link may have been unpublished.</div>
        </div>
      </Shell>
    )
  }

  return (
    <div style={{ minHeight: '100vh', background: '#fff', color: '#18181b', fontFamily: 'var(--font-inter), Inter, system-ui, sans-serif' }}>
      <article style={{ maxWidth: 760, margin: '0 auto', padding: '72px 24px 120px' }}>
        {doc.icon && <div style={{ fontSize: 52, lineHeight: 1, marginBottom: 14 }}>{doc.icon}</div>}
        <h1 style={{ fontSize: 42, fontWeight: 800, letterSpacing: '-0.03em', lineHeight: 1.12, margin: 0 }}>{doc.title || 'Untitled'}</h1>
        {doc.updated && (
          <div style={{ fontSize: 13, color: '#a1a1aa', marginTop: 12 }}>
            Last updated {new Date(doc.updated).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })}
          </div>
        )}
        <div style={{ height: 1, background: '#e4e4e7', margin: '28px 0 24px' }} />
        <div style={{ fontSize: 16 }}><DocView blocks={doc.blocks} /></div>
      </article>
    </div>
  )
}

const Shell = ({ children }: { children: React.ReactNode }) => (
  <div style={{ minHeight: '100vh', background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'var(--font-inter), Inter, system-ui, sans-serif' }}>{children}</div>
)
