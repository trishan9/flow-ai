'use client'

import React from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

const HTML_TAG = /<\/?[a-z][\s\S]*>/i
const ALLOWED_TAGS = ['p', 'br', 'strong', 'b', 'em', 'i', 's', 'del', 'code', 'pre', 'a', 'ul', 'ol', 'li', 'blockquote', 'span']
const ALLOWED_ATTR = ['href', 'target', 'rel', 'class', 'data-mention-id']

/** Strip every tag → plain text. The SSR-safe fallback shown before DOMPurify
 * (browser-only) loads; never injects markup. */
function stripTags(html: string): string {
  return html.replace(/<[^>]*>/g, '')
}

/** Render chat message body - HTML from TipTap or legacy markdown/plain text.
 *
 * DOMPurify is imported lazily on the client only. `isomorphic-dompurify` pulls
 * in jsdom when evaluated on the server, which crashes Next SSR (it tries to
 * open a stylesheet that doesn't exist in the dev build) - so we must never let
 * that module load during SSR. */
export function MessageContent({ content }: { content: string }) {
  const isHtml = HTML_TAG.test(content)
  const [safe, setSafe] = React.useState<string | null>(null)

  React.useEffect(() => {
    if (!isHtml) return
    let alive = true
    import('dompurify').then(({ default: DOMPurify }) => {
      if (alive) setSafe(DOMPurify.sanitize(content, { ALLOWED_TAGS, ALLOWED_ATTR }))
    }).catch(() => { if (alive) setSafe(stripTags(content)) })
    return () => { alive = false }
  }, [content, isHtml])

  if (!content.trim()) return null

  if (isHtml) {
    // Before the client sanitizer loads (and during SSR), render escaped plain
    // text so no unsanitized HTML is ever committed to the DOM.
    if (safe == null) return <div className="chat-message-body">{stripTags(content)}</div>
    return <div className="chat-message-body" dangerouslySetInnerHTML={{ __html: safe }} />
  }

  return (
    <div className="chat-message-body chat-message-markdown">
      <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>
    </div>
  )
}
