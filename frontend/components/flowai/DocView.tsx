'use client'

// Read-only rendering of document blocks. Used by the public "publish to web"
// page. Styling is self-contained so it works outside the app shell.

import React from 'react'
import { olIndex, fmtBytes, type Block } from '@/lib/doc-export'

const T = {
  ink: '#18181b', muted: '#71717a', line: '#e4e4e7', soft: '#f4f4f5', code: '#f6f8fa',
}

export function DocView({ blocks }: { blocks: Block[] }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      {blocks.map((b, i) => {
        const t = b.text ?? ''
        switch (b.type) {
          case 'ai':
            return null
          case 'h1':
            return <h1 key={b.id} style={{ fontSize: 30, fontWeight: 700, letterSpacing: '-0.02em', margin: '28px 0 8px', color: T.ink }}>{t}</h1>
          case 'h2':
            return <h2 key={b.id} style={{ fontSize: 23, fontWeight: 700, letterSpacing: '-0.015em', margin: '24px 0 6px', color: T.ink }}>{t}</h2>
          case 'h3':
            return <h3 key={b.id} style={{ fontSize: 18, fontWeight: 650, margin: '20px 0 4px', color: T.ink }}>{t}</h3>
          case 'ul':
            return (
              <div key={b.id} style={{ display: 'flex', gap: 10, margin: '3px 0', lineHeight: 1.7 }}>
                <span style={{ color: T.muted, lineHeight: 1.7 }}>•</span><span>{t}</span>
              </div>
            )
          case 'ol':
            return (
              <div key={b.id} style={{ display: 'flex', gap: 10, margin: '3px 0', lineHeight: 1.7 }}>
                <span style={{ color: T.muted, minWidth: 16 }}>{olIndex(blocks, i)}.</span><span>{t}</span>
              </div>
            )
          case 'todo':
            return (
              <div key={b.id} style={{ display: 'flex', gap: 10, margin: '3px 0', alignItems: 'flex-start', lineHeight: 1.7 }}>
                <span style={{ width: 16, height: 16, marginTop: 4, borderRadius: 4, flexShrink: 0, border: `1.5px solid ${b.checked ? '#16a34a' : '#a1a1aa'}`, background: b.checked ? '#16a34a' : 'transparent', color: '#fff', fontSize: 11, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{b.checked ? '✓' : ''}</span>
                <span style={{ textDecoration: b.checked ? 'line-through' : 'none', color: b.checked ? T.muted : undefined }}>{t}</span>
              </div>
            )
          case 'quote':
            return (
              <blockquote key={b.id} style={{ margin: '14px 0', paddingLeft: 16, borderLeft: `3px solid ${T.line}`, color: T.muted, fontStyle: 'italic', lineHeight: 1.7 }}>{t}</blockquote>
            )
          case 'callout':
            return (
              <div key={b.id} style={{ margin: '14px 0', padding: '14px 16px', borderRadius: 10, background: T.soft, lineHeight: 1.7 }}>{t}</div>
            )
          case 'code':
            return (
              <pre key={b.id} style={{ margin: '14px 0', padding: 16, borderRadius: 10, background: T.code, border: `1px solid ${T.line}`, overflowX: 'auto', fontSize: 13, lineHeight: 1.6, fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' }}>
                <code>{t}</code>
              </pre>
            )
          case 'hr':
            return <hr key={b.id} style={{ border: 'none', borderTop: `1px solid ${T.line}`, margin: '26px 0' }} />
          case 'img':
            return (
              <figure key={b.id} style={{ margin: '18px 0' }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={b.url || ''} alt={t} style={{ maxWidth: '100%', borderRadius: 10, display: 'block' }} />
                {t && <figcaption style={{ fontSize: 13, color: T.muted, marginTop: 8 }}>{t}</figcaption>}
              </figure>
            )
          case 'file':
            return (
              <a key={b.id} href={b.url || '#'} target="_blank" rel="noreferrer"
                style={{ display: 'flex', alignItems: 'center', gap: 12, margin: '10px 0', padding: '12px 14px', borderRadius: 10, border: `1px solid ${T.line}`, textDecoration: 'none', color: T.ink }}>
                <span style={{ fontSize: 18 }}>↓</span>
                <span style={{ flex: 1, fontSize: 14, fontWeight: 500 }}>{b.name || 'Attachment'}</span>
                <span style={{ fontSize: 12, color: T.muted }}>{fmtBytes(b.size)}</span>
              </a>
            )
          default:
            return <p key={b.id} style={{ margin: '8px 0', lineHeight: 1.75, color: T.ink }}>{t || ' '}</p>
        }
      })}
    </div>
  )
}
