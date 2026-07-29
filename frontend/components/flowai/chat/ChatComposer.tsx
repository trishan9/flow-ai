'use client'

import React from 'react'
import { useEditor, EditorContent } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import Placeholder from '@tiptap/extension-placeholder'
import Mention from '@tiptap/extension-mention'
import { Icon } from '@/components/flowai/primitives'
import { makeMentionSuggestion, type MentionItem } from '@/lib/tiptap/mentionSuggestion'
import type { Attachment } from '@/lib/api/chat'

type Props = {
  placeholder: string
  pending: Attachment[]
  uploading: boolean
  aiBusy: boolean
  mentionItems?: MentionItem[]
  injectedContent?: { id: number; text: string } | null
  onDraftChange?: (text: string) => void
  onSend: (html: string) => void
  onTyping: () => void
  onTypingStop: () => void
  onAttach: () => void
  onRemovePending: (index: number) => void
  onAiCompose: () => void
}

export function ChatComposer({
  placeholder, pending, uploading, aiBusy, mentionItems, injectedContent, onDraftChange,
  onSend, onTyping, onTypingStop, onAttach, onRemovePending, onAiCompose,
}: Props) {
  const [hasText, setHasText] = React.useState(false)
  const [linkPop, setLinkPop] = React.useState<{ left: number; value: string } | null>(null)
  const linkBtnRef = React.useRef<HTMLButtonElement>(null)
  const linkInputRef = React.useRef<HTMLInputElement>(null)

  // Keep the latest mention list in a ref so the suggestion (built once) always reads fresh data.
  const mentionRef = React.useRef<MentionItem[]>(mentionItems ?? [])
  mentionRef.current = mentionItems ?? []
  const mentionOpenRef = React.useRef(false)

  const handleSend = React.useCallback((editor: NonNullable<ReturnType<typeof useEditor>>) => {
    const html = editor.getHTML()
    const text = editor.getText().trim()
    if (!text && pending.length === 0) return
    onSend(html === '<p></p>' ? '' : html)
    editor.commands.clearContent()
    setHasText(false)
    onTypingStop()
  }, [pending.length, onSend, onTypingStop])

  const editorRef = React.useRef<ReturnType<typeof useEditor> | null>(null)

  const applyLink = React.useCallback(() => {
    const ed = editorRef.current
    if (!ed || !linkPop) return
    const url = linkPop.value.trim()
    if (!url) { ed.chain().focus().extendMarkRange('link').unsetLink().run() }
    else {
      const href = /^https?:\/\//i.test(url) ? url : `https://${url}`
      ed.chain().focus().extendMarkRange('link').setLink({ href }).run()
    }
    setLinkPop(null)
  }, [linkPop])

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      // StarterKit bundles Link in TipTap v3 - configure it here, never register it twice.
      StarterKit.configure({
        heading: false, codeBlock: false,
        link: { openOnClick: false, HTMLAttributes: { rel: 'noopener noreferrer', target: '_blank' } },
      }),
      Placeholder.configure({ placeholder }),
      Mention.configure({
        HTMLAttributes: { class: 'chat-mention' },
        renderText: ({ node }) => `@${node.attrs.label ?? node.attrs.id}`,
        renderHTML: ({ node }) => ['span', { class: 'chat-mention', 'data-mention-id': node.attrs.id }, `@${node.attrs.label ?? node.attrs.id}`],
        suggestion: makeMentionSuggestion(() => mentionRef.current, (open) => { mentionOpenRef.current = open }),
      }),
    ],
    editorProps: {
      attributes: { class: 'chat-composer-editor', 'data-placeholder': placeholder },
    },
    onUpdate: ({ editor: ed }) => {
      const t = ed.getText().trim()
      setHasText(!!t)
      onDraftChange?.(ed.getText())
      onTyping()
    },
    onBlur: () => onTypingStop(),
  })

  React.useEffect(() => { editorRef.current = editor }, [editor])

  // Keep the empty-composer placeholder in sync with the active channel. TipTap
  // bakes the Placeholder option in at editor creation, so switching channels
  // otherwise leaves it stuck on the first channel's name (e.g. "Message #kkk").
  React.useEffect(() => {
    if (!editor) return
    const ext = editor.extensionManager.extensions.find((e) => e.name === 'placeholder')
    if (ext) ext.options.placeholder = placeholder
    // The CSS placeholder reads `data-placeholder` on the editor root too.
    editor.view.dom.setAttribute('data-placeholder', placeholder)
    // Re-run the placeholder plugin's decorations with the new text.
    editor.view.dispatch(editor.state.tr)
  }, [placeholder, editor])

  // Wire Enter-to-send once editor exists
  React.useEffect(() => {
    if (!editor) return
    const prev = editor.options.editorProps?.handleKeyDown
    editor.setOptions({
      editorProps: {
        ...editor.options.editorProps,
        handleKeyDown: (view, event) => {
          // Let the @-mention popup consume Enter/Tab/arrows while it is open.
          if (mentionOpenRef.current) return prev?.(view, event) ?? false
          if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault()
            handleSend(editor)
            return true
          }
          return prev?.(view, event) ?? false
        },
      },
    })
  }, [editor, handleSend])

  React.useEffect(() => {
    if (!editor || !injectedContent) return
    editor.commands.setContent(`<p>${injectedContent.text.replace(/</g, '&lt;')}</p>`)
    setHasText(!!injectedContent.text.trim())
    onDraftChange?.(injectedContent.text)
  }, [editor, injectedContent?.id, injectedContent, onDraftChange])

  if (!editor) return null

  const tb = (active: boolean): React.CSSProperties =>
    ({ width: 28, height: 28, background: active ? 'var(--surface-2)' : undefined })

  return (
    <div style={{ border: '1px solid var(--border-strong)', borderRadius: 12, background: 'var(--surface)', boxShadow: 'var(--shadow-sm)', position: 'relative' }}>
      {linkPop && (
        <>
          <div onClick={() => setLinkPop(null)} style={{ position: 'fixed', inset: 0, zIndex: 20 }} />
          <div style={{ position: 'absolute', top: 42, left: Math.max(8, linkPop.left - 40), zIndex: 21, background: 'var(--surface)', border: '1px solid var(--border-strong)', borderRadius: 10, boxShadow: 'var(--shadow-lg)', padding: 10, width: 300 }}>
            <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--muted)', marginBottom: 6 }}>Link URL</div>
            <div style={{ display: 'flex', gap: 6 }}>
              <input ref={linkInputRef} value={linkPop.value} autoFocus
                onChange={e => setLinkPop(p => p ? { ...p, value: e.target.value } : p)}
                onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); applyLink() } if (e.key === 'Escape') { e.preventDefault(); setLinkPop(null); editor.commands.focus() } }}
                placeholder="https://example.com"
                style={{ flex: 1, height: 32, padding: '0 10px', fontSize: 13, border: '1px solid var(--border-strong)', borderRadius: 8, outline: 'none' }} />
              <button type="button" className="btn btn-primary btn-sm" onClick={applyLink} style={{ height: 32, padding: '0 12px' }}>Apply</button>
            </div>
            {editor.isActive('link') && (
              <button type="button" onClick={() => { editor.chain().focus().extendMarkRange('link').unsetLink().run(); setLinkPop(null) }}
                style={{ marginTop: 8, fontSize: 12, color: 'var(--danger)', background: 'none', border: 'none', cursor: 'pointer', padding: 0, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <Icon name="trash" size={12} /> Remove link
              </button>
            )}
          </div>
        </>
      )}
      <div style={{ display: 'flex', alignItems: 'center', gap: 2, padding: '6px 8px', borderBottom: '1px solid var(--border)' }}>
        <button type="button" className="btn btn-ghost btn-icon btn-sm" title="Bold"
          onClick={() => editor.chain().focus().toggleBold().run()} style={tb(editor.isActive('bold'))}>
          <Icon name="bold" size={13} />
        </button>
        <button type="button" className="btn btn-ghost btn-icon btn-sm" title="Italic"
          onClick={() => editor.chain().focus().toggleItalic().run()} style={tb(editor.isActive('italic'))}>
          <Icon name="italic" size={13} />
        </button>
        <button type="button" className="btn btn-ghost btn-icon btn-sm" title="Strikethrough"
          onClick={() => editor.chain().focus().toggleStrike().run()} style={tb(editor.isActive('strike'))}>
          <Icon name="strikethrough" size={13} />
        </button>
        <button type="button" className="btn btn-ghost btn-icon btn-sm" title="Code"
          onClick={() => editor.chain().focus().toggleCode().run()} style={tb(editor.isActive('code'))}>
          <Icon name="code" size={13} />
        </button>
        <button ref={linkBtnRef} type="button" className="btn btn-ghost btn-icon btn-sm" title="Link"
          onClick={() => {
            if (linkPop) { setLinkPop(null); return }
            const prev = editor.getAttributes('link').href as string | undefined
            setLinkPop({ left: linkBtnRef.current?.offsetLeft ?? 8, value: prev ?? 'https://' })
          }}
          style={tb(editor.isActive('link') || !!linkPop)}>
          <Icon name="link" size={13} />
        </button>
        <button type="button" className="btn btn-ghost btn-icon btn-sm" title="Bullet list"
          onClick={() => editor.chain().focus().toggleBulletList().run()} style={tb(editor.isActive('bulletList'))}>
          <Icon name="list" size={13} />
        </button>
        <div style={{ width: 1, height: 16, background: 'var(--border)', margin: '0 6px' }} />
        <button type="button" className="btn btn-ghost btn-sm" onClick={onAiCompose} disabled={aiBusy}
          style={{ height: 28, padding: '0 8px', fontSize: 12, color: 'var(--violet)', fontWeight: 500, gap: 4 }}>
          <Icon name="sparkles" size={11} /> {aiBusy ? 'Writing…' : 'Compose with AI'}
        </button>
      </div>

      {pending.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, padding: '10px 12px 0' }}>
          {pending.map((a, i) => (
            <div key={i} style={{ position: 'relative' }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={a.url} alt={a.name ?? ''} style={{ width: 56, height: 56, objectFit: 'cover', borderRadius: 8, border: '1px solid var(--border)' }} />
              <button type="button" onClick={() => onRemovePending(i)}
                style={{ position: 'absolute', top: -6, right: -6, width: 18, height: 18, borderRadius: 999, background: 'var(--fg)', color: 'white', border: '2px solid white', fontSize: 10, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>×</button>
            </div>
          ))}
        </div>
      )}

      <EditorContent editor={editor} />

      <div style={{ display: 'flex', alignItems: 'center', gap: 2, padding: '6px 10px' }}>
        <button type="button" className="btn btn-ghost btn-icon btn-sm" title="Attach image" onClick={onAttach} disabled={uploading} style={{ width: 30, height: 30 }}>
          <Icon name={uploading ? 'loader' : 'paperclip'} size={14} />
        </button>
        <button type="button" className="btn btn-ghost btn-icon btn-sm" title="Mention"
          onClick={() => editor.chain().focus().insertContent('@').run()} style={{ width: 30, height: 30 }}>
          <Icon name="at_sign" size={14} />
        </button>
        <span style={{ flex: 1 }} />
        <button type="button" className="btn btn-primary btn-sm" onClick={() => handleSend(editor)}
          disabled={!hasText && pending.length === 0} style={{ height: 28, padding: '0 12px', gap: 4 }}>
          <Icon name="send" size={12} /> Send
        </button>
      </div>
    </div>
  )
}

/** Read plain text from the composer (for AI compose prompts). */
export function useComposerText(editor: ReturnType<typeof useEditor>) {
  return editor?.getText() ?? ''
}
