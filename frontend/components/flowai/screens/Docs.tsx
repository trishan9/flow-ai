'use client'

// Docs - backed block editor. Documents are stored as { blocks: Block[] } JSON.
// Supports paragraph / headings / bullet / to-do / quote / code / divider blocks,
// a "/" slash menu to insert/convert, Enter to add, Backspace to merge-up,
// debounced autosave, create/delete, and a streaming inline AI rewrite.

import React from 'react'
import { Icon, Avatar } from '@/components/flowai/primitives'
import { useToast, useModal, Dropdown, MenuItem, Tip } from '@/components/flowai/overlays'
import { Select } from '@/components/ui/Select'
import { DocAccessModal } from '@/components/flowai/DocAccessModal'
import { DocComments } from '@/components/flowai/DocComments'
import { getDocAccess, type DocAccess } from '@/lib/api/docs'
import { DropdownMenuSeparator } from '@/components/ui/dropdown-menu'
import { useWorkspace } from '@/contexts/workspace-context'
import { createDoc, deleteDoc, listDocs, updateDoc, type Doc } from '@/lib/api/docs'
import { listMembers, memberLabel, type Member } from '@/lib/api/members'
import { uploadWorkspaceFile } from '@/lib/api/files'
import { streamSSE } from '@/lib/api/stream'
import { publishDoc, unpublishDoc } from '@/lib/api/docs'
import { uploadImage } from '@/lib/api/uploads'
import { blocksToMarkdown, exportDocPdf, olIndex, fmtBytes, type Block, type BlockType } from '@/lib/doc-export'

const uid = () => Math.random().toString(36).slice(2, 10)

// `upload` items open a file picker instead of inserting an empty block.
const SLASH_ITEMS: { ico: string; type: BlockType; label: string; hint: string; ai?: boolean; upload?: 'image' | 'file' }[] = [
  { ico: 'sparkles', type: 'ai', label: 'Ask AI to write', hint: 'Generate content with AI', ai: true },
  { ico: 'text', type: 'p', label: 'Text', hint: 'Plain paragraph' },
  { ico: 'h1', type: 'h1', label: 'Heading 1', hint: 'Large section title' },
  { ico: 'h2', type: 'h2', label: 'Heading 2', hint: 'Sub-section' },
  { ico: 'h3', type: 'h3', label: 'Heading 3', hint: 'Tertiary' },
  { ico: 'list', type: 'ul', label: 'Bullet list', hint: '• item' },
  { ico: 'todo', type: 'ol', label: 'Numbered list', hint: '1. ordered item' },
  { ico: 'todo', type: 'todo', label: 'To-do', hint: '☐ checkbox' },
  { ico: 'quote', type: 'quote', label: 'Quote', hint: 'Block quote' },
  { ico: 'info', type: 'callout', label: 'Callout', hint: 'Highlighted note' },
  { ico: 'code', type: 'code', label: 'Code', hint: 'Monospace block' },
  { ico: 'image', type: 'img', label: 'Image', hint: 'Upload a picture', upload: 'image' },
  { ico: 'paperclip', type: 'file', label: 'File attachment', hint: 'Upload any file', upload: 'file' },
  { ico: 'minus', type: 'hr', label: 'Divider', hint: 'Horizontal rule' },
]

const CODE_LANGS = ['plain', 'ts', 'tsx', 'js', 'jsx', 'python', 'go', 'rust', 'json', 'bash', 'sql', 'html', 'css']

// Per-block AI actions. `mode: 'replace'` rewrites the block, 'after' appends new
// blocks below it.
const AI_ACTIONS: { id: string; label: string; ico: string; instruction: string; mode: 'replace' | 'after' }[] = [
  { id: 'improve', label: 'Improve writing', ico: 'sparkles', mode: 'replace', instruction: 'Improve the writing: clearer, tighter and better flowing. Keep the meaning, tone and approximate length. Return only the rewritten text.' },
  { id: 'grammar', label: 'Fix spelling & grammar', ico: 'check', mode: 'replace', instruction: 'Fix spelling, grammar and punctuation. Do not change meaning, tone or length. Return only the corrected text.' },
  { id: 'shorter', label: 'Make shorter', ico: 'minus', mode: 'replace', instruction: 'Make this significantly more concise while keeping every key point. Return only the shortened text.' },
  { id: 'longer', label: 'Make longer', ico: 'plus', mode: 'replace', instruction: 'Expand this with more useful detail and examples. Keep the same tone. Return only the expanded text.' },
  { id: 'simplify', label: 'Simplify language', ico: 'zap', mode: 'replace', instruction: 'Rewrite in plain, simple language. Remove jargon. Keep all key points. Return only the simplified text.' },
  { id: 'summarize', label: 'Summarize', ico: 'list', mode: 'after', instruction: 'Summarize the following into 3-5 short bullet points. Return only the bullets, one per line, without bullet characters.' },
  { id: 'continue', label: 'Continue writing', ico: 'arrow_r', mode: 'after', instruction: 'Continue writing naturally from where this text stops. Return only the new prose, no preamble or repetition.' },
  { id: 'translate', label: 'Translate to English', ico: 'globe', mode: 'replace', instruction: 'Translate the text into natural English. If it is already English, improve its fluency. Return only the translation.' },
]

function blocksFromContent(content: Record<string, unknown> | undefined): Block[] {
  if (content && Array.isArray(content.blocks)) {
    const bs = (content.blocks as Block[]).filter(b => b && typeof b.text === 'string')
    if (bs.length) return bs.map(b => ({
      id: b.id || uid(), type: b.type || 'p', text: b.text, checked: b.checked,
      url: b.url, name: b.name, size: b.size, lang: b.lang,
    }))
  }
  if (content && typeof content.text === 'string' && content.text.trim()) {
    return content.text.split('\n').map(line => ({ id: uid(), type: 'p' as BlockType, text: line }))
  }
  return [{ id: uid(), type: 'p', text: '' }]
}

const plainText = (blocks: Block[]) => blocks.map(b => b.text).filter(Boolean).join('\n\n')

const HEADING_STYLE: Record<string, React.CSSProperties> = {
  h1: { fontSize: 30, fontWeight: 700, letterSpacing: '-0.02em' },
  h2: { fontSize: 23, fontWeight: 600, letterSpacing: '-0.01em' },
  h3: { fontSize: 18, fontWeight: 600 },
}

export function DocsScreen() {
  const { activeWorkspace } = useWorkspace()
  const wsId = activeWorkspace?.id
  const { push } = useToast()

  const [docs, setDocs] = React.useState<Doc[]>([])
  const [loading, setLoading] = React.useState(true)
  const [activeId, setActiveId] = React.useState<string | null>(null)
  const [docSearch, setDocSearch] = React.useState('')
  const [title, setTitle] = React.useState('')
  const [blocks, setBlocks] = React.useState<Block[]>([])
  const [saveState, setSaveState] = React.useState<'idle' | 'saving' | 'saved'>('idle')

  const [slash, setSlash] = React.useState<{ blockId: string; query: string; index: number } | null>(null)
  const [aiOpen, setAiOpen] = React.useState(false)
  const [aiInstruction, setAiInstruction] = React.useState('')
  const [aiBusy, setAiBusy] = React.useState(false)
  const [members, setMembers] = React.useState<Member[]>([])
  const [sharingBusy, setSharingBusy] = React.useState(false)

  const active = activeId ? docs.find(d => d.id === activeId) ?? null : null
  const saveTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null)
  const focusRef = React.useRef<string | null>(null)
  const inputs = React.useRef<Record<string, HTMLTextAreaElement | null>>({})

  const [ready, setReady] = React.useState(false)

  const load = React.useCallback(async () => {
    if (!wsId) return
    setLoading(true)
    try {
      const list = await listDocs(wsId)
      setDocs(list)
      setActiveId(prev => (prev && list.some(d => d.id === prev)) ? prev : list[0]?.id ?? null)
    } catch { /* ignore */ }
    finally { setLoading(false); setReady(true) }
  }, [wsId])

  React.useEffect(() => { load() }, [load])
  React.useEffect(() => { if (wsId) listMembers(wsId).then(setMembers).catch(() => {}) }, [wsId])

  React.useEffect(() => {
    setTitle(active?.title ?? '')
    setBlocks(blocksFromContent(active?.content))
    setSaveState('idle')
    setSlash(null)
  }, [activeId]) // eslint-disable-line react-hooks/exhaustive-deps

  // Focus a newly created/targeted block after render.
  React.useEffect(() => {
    if (focusRef.current) {
      const el = inputs.current[focusRef.current]
      if (el) { el.focus(); const v = el.value; el.setSelectionRange(v.length, v.length) }
      focusRef.current = null
    }
  })

  // Mirrors `canEdit` so the save path can bail without a render-order dependency.
  const canEditRef = React.useRef(true)

  const persist = React.useCallback(async (id: string, nextTitle: string, nextBlocks: Block[]) => {
    if (!canEditRef.current) return  // view/comment-only: never attempt a write
    setSaveState('saving')
    // Drop transient UI fields (streaming flags) from what we store.
    const clean = nextBlocks.map(({ busy, prompt, ...b }) => b)  // eslint-disable-line @typescript-eslint/no-unused-vars
    try {
      const updated = await updateDoc(id, { title: nextTitle || 'Untitled', content: { blocks: clean } })
      setDocs(ds => ds.map(d => d.id === id ? updated : d))
      setSaveState('saved')
    } catch {
      setSaveState('idle')
      push({ kind: 'danger', title: 'Could not save document' })
    }
  }, [push])

  const scheduleSave = (nextTitle: string, nextBlocks: Block[]) => {
    if (!activeId) return
    setSaveState('saving')
    if (saveTimer.current) clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(() => persist(activeId, nextTitle, nextBlocks), 900)
  }

  const mutate = (next: Block[]) => { setBlocks(next); scheduleSave(title, next) }

  const updateBlock = (id: string, patch: Partial<Block>) => mutate(blocks.map(b => b.id === id ? { ...b, ...patch } : b))

  const onBlockInput = (b: Block, text: string) => {
    if (text.startsWith('/') && b.type !== 'code') {
      setSlash({ blockId: b.id, query: text.slice(1), index: 0 })
    } else if (slash?.blockId === b.id) {
      setSlash(null)
    }
    updateBlock(b.id, { text })
  }

  const insertAfter = (id: string) => {
    const i = blocks.findIndex(b => b.id === id)
    const nb: Block = { id: uid(), type: 'p', text: '' }
    const next = [...blocks.slice(0, i + 1), nb, ...blocks.slice(i + 1)]
    focusRef.current = nb.id
    mutate(next)
  }

  const removeBlock = (id: string) => {
    const i = blocks.findIndex(b => b.id === id)
    if (i <= 0) return
    focusRef.current = blocks[i - 1].id
    mutate(blocks.filter(b => b.id !== id))
  }

  const pickSlash = (type: BlockType) => {
    if (!slash) return
    const id = slash.blockId
    // Image / file blocks start empty and open the OS file picker straight away.
    if (type === 'img' || type === 'file') {
      mutate(blocks.map(b => (b.id === id ? { ...b, type, text: '' } : b)))
      setSlash(null)
      pickUpload(type === 'img' ? 'image' : 'file', id)
      return
    }
    if (type === 'ai') {
      // Carry whatever was typed after "/" through as the prompt seed.
      const seed = slash.query.replace(/^(ask ai( to write)?|ai)\s*/i, '').trim()
      focusRef.current = id
      mutate(blocks.map(b => b.id === id ? { ...b, type: 'ai' as BlockType, text: '', prompt: seed } : b))
      setSlash(null)
      return
    }
    if (type === 'hr') {
      // turn current into divider and add a fresh paragraph after
      const i = blocks.findIndex(b => b.id === id)
      const nb: Block = { id: uid(), type: 'p', text: '' }
      const next = blocks.map(b => b.id === id ? { ...b, type, text: '' } : b)
      next.splice(i + 1, 0, nb)
      focusRef.current = nb.id
      mutate(next)
    } else {
      focusRef.current = id
      mutate(blocks.map(b => b.id === id ? { ...b, type, text: '' } : b))
    }
    setSlash(null)
  }

  const filteredSlash = slash ? SLASH_ITEMS.filter(s => !slash.query || s.label.toLowerCase().includes(slash.query.toLowerCase())) : []

  const onKeyDown = (e: React.KeyboardEvent, b: Block) => {
    if (slash?.blockId === b.id && filteredSlash.length) {
      if (e.key === 'ArrowDown') { e.preventDefault(); setSlash(s => s && ({ ...s, index: Math.min(s.index + 1, filteredSlash.length - 1) })); return }
      if (e.key === 'ArrowUp') { e.preventDefault(); setSlash(s => s && ({ ...s, index: Math.max(s.index - 1, 0) })); return }
      if (e.key === 'Enter') { e.preventDefault(); pickSlash(filteredSlash[slash.index].type); return }
      if (e.key === 'Escape') { setSlash(null); return }
    }
    if (e.key === 'Enter' && !e.shiftKey && b.type !== 'code') { e.preventDefault(); insertAfter(b.id) }
    if (e.key === 'Backspace' && b.text === '' && b.type !== 'code') { e.preventDefault(); removeBlock(b.id) }
  }

  const newDoc = async () => {
    if (!wsId) return
    try {
      const created = await createDoc(wsId, { title: 'Untitled', content: { blocks: [{ id: uid(), type: 'p', text: '' }] } })
      setDocs(ds => [created, ...ds]); setActiveId(created.id)
    } catch { push({ kind: 'danger', title: 'Could not create document' }) }
  }

  const removeDoc = async (id: string) => {
    const prev = docs
    setDocs(ds => ds.filter(d => d.id !== id))
    if (activeId === id) setActiveId(docs.find(d => d.id !== id)?.id ?? null)
    try { await deleteDoc(id) } catch { setDocs(prev); push({ kind: 'danger', title: 'Could not delete document' }) }
  }

  const duplicateDoc = async () => {
    if (!wsId || !active) return
    try {
      const copy = await createDoc(wsId, { title: `${title || 'Untitled'} (copy)`, content: { blocks } })
      setDocs(ds => [copy, ...ds]); setActiveId(copy.id)
      push({ kind: 'success', title: 'Document duplicated' })
    } catch { push({ kind: 'danger', title: 'Could not duplicate' }) }
  }

  // Quick-create deep link (?new=1) → create and focus a fresh doc once. Waits
  // for the initial list load: creating in parallel lets the stale list land
  // last and wipe the new doc's selection.
  React.useEffect(() => {
    if (!wsId || !ready) return
    const params = new URLSearchParams(window.location.search)
    // Open a specific doc (?doc=<id>) - e.g. from the Files page.
    const openId = params.get('doc')
    if (openId) {
      params.delete('doc')
      window.history.replaceState(null, '', window.location.pathname + (params.size ? `?${params}` : ''))
      setActiveId(openId)
      return
    }
    if (params.get('new') !== '1') return
    params.delete('new')
    window.history.replaceState(null, '', window.location.pathname + (params.size ? `?${params}` : ''))
    newDoc()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wsId, ready])

  const runAiEdit = async () => {
    if (!activeId || !aiInstruction.trim() || aiBusy) return
    setAiBusy(true)
    const source = plainText(blocks) || title
    try {
      const result = await streamSSE('/ai/docs/edit', { text: source, instruction: aiInstruction, workspace_id: wsId }, () => { /* stream */ })
      const newBlocks: Block[] = result.split('\n').filter(l => l.trim() !== '').map(line => ({ id: uid(), type: 'p', text: line }))
      const finalBlocks = newBlocks.length ? newBlocks : [{ id: uid(), type: 'p' as BlockType, text: result }]
      setBlocks(finalBlocks)
      setAiOpen(false); setAiInstruction('')
      persist(activeId, title, finalBlocks)
    } catch (e) {
      push({ kind: 'danger', title: 'AI edit failed', msg: e instanceof Error ? e.message : undefined })
    } finally {
      setAiBusy(false)
    }
  }

  /** Run an AI action against a single block (improve / summarize / continue…). */
  const [aiBlockId, setAiBlockId] = React.useState<string | null>(null)
  const runBlockAi = async (blockId: string, actionId: string) => {
    const action = AI_ACTIONS.find(a => a.id === actionId)
    const block = blocks.find(b => b.id === blockId)
    if (!action || !block || aiBlockId) return
    const source = block.text.trim()
    if (!source) { push({ kind: 'warning', title: 'Nothing to work with', msg: 'Write something in this block first.' }); return }
    setAiBlockId(blockId)
    try {
      const result = await streamSSE('/ai/docs/edit',
        { text: source, instruction: action.instruction, workspace_id: wsId },
        () => { /* streamed below */ })
      const lines = result.split('\n').map(l => l.trim()).filter(Boolean)
      if (action.mode === 'replace') {
        const [first, ...rest] = lines.length ? lines : [result]
        const extra: Block[] = rest.map(line => ({ id: uid(), type: block.type, text: line }))
        const next = blocks.flatMap(b => (b.id === blockId ? [{ ...b, text: first }, ...extra] : [b]))
        mutate(next)
      } else {
        const asBullets = action.id === 'summarize'
        const made: Block[] = (lines.length ? lines : [result]).map(line => ({
          id: uid(), type: (asBullets ? 'ul' : 'p') as BlockType, text: line.replace(/^[-•*]\s*/, ''),
        }))
        const i = blocks.findIndex(b => b.id === blockId)
        const next = [...blocks]
        next.splice(i + 1, 0, ...made)
        focusRef.current = made[made.length - 1].id
        mutate(next)
      }
      push({ kind: 'success', title: action.label })
    } catch (e) {
      push({ kind: 'danger', title: 'AI action failed', msg: e instanceof Error ? e.message : undefined })
    } finally { setAiBlockId(null) }
  }

  /** Drag-to-reorder. `to` is the slot in the ORIGINAL array the block should land
   *  in; removing the dragged item first shifts later slots down by one. */
  const moveBlock = (from: number, to: number) => {
    if (from < 0 || from >= blocks.length || to < 0 || to > blocks.length) return
    if (to === from || to === from + 1) return // dropped where it already is
    const next = [...blocks]
    const [moved] = next.splice(from, 1)
    next.splice(from < to ? to - 1 : to, 0, moved)
    mutate(next)
  }

  /** Stream real AI prose into an `ai` block, then split it into normal blocks. */
  const runAiBlock = async (blockId: string, prompt: string) => {
    const p = prompt.trim()
    if (!p || !activeId) return
    updateBlock(blockId, { busy: true, text: '' })
    const context = plainText(blocks.filter(b => b.id !== blockId)).slice(0, 2000)
    try {
      const result = await streamSSE(
        '/ai/docs/edit',
        {
          text: context || title,
          instruction: `Write a section for this document about: ${p}. Return only the prose, no preamble.`,
          workspace_id: wsId,
        },
        (_d, full) => updateBlock(blockId, { text: full }),
      )
      // Replace the AI block with real editable paragraph blocks.
      const lines = result.split('\n').map(l => l.trim()).filter(Boolean)
      const made: Block[] = lines.length
        ? lines.map(line => ({ id: uid(), type: 'p' as BlockType, text: line }))
        : [{ id: uid(), type: 'p' as BlockType, text: result }]
      const next = blocks.flatMap(b => (b.id === blockId ? made : [b]))
      focusRef.current = made[made.length - 1].id
      mutate(next)
      push({ kind: 'success', title: 'AI wrote a section', msg: `${lines.length || 1} paragraph(s) inserted` })
    } catch (e) {
      updateBlock(blockId, { busy: false })
      push({ kind: 'danger', title: 'Could not generate', msg: e instanceof Error ? e.message : undefined })
    }
  }

  // ── Share / export ────────────────────────────────────────────────────────
  // Both exports render exactly what the doc contains - no branding, no template.
  const asMarkdown = React.useCallback(() => blocksToMarkdown(title || 'Untitled', blocks), [blocks, title])

  // Per-document access (who can view / comment / edit) + collaborator rail.
  const { open: openModal } = useModal()
  const [access, setAccess] = React.useState<DocAccess | null>(null)
  const loadAccess = React.useCallback(() => {
    if (!activeId) { setAccess(null); return }
    getDocAccess(activeId).then(setAccess).catch(() => setAccess(null))
  }, [activeId])
  React.useEffect(() => { loadAccess() }, [loadAccess])

  const myRole = access?.my_role ?? 'edit'
  const canEdit = myRole === 'edit'
  React.useEffect(() => { canEditRef.current = canEdit }, [canEdit])

  // Everyone who can reach this doc: workspace-wide, or the explicit grant list.
  const accessList = React.useMemo(() => {
    if (!access) return [] as { member: Member; role: string }[]
    if (access.visibility !== 'restricted') {
      return members.map(m => ({ member: m, role: m.user_id === access.owner_id ? 'owner' : 'edit' }))
    }
    const out: { member: Member; role: string }[] = []
    const owner = members.find(m => m.user_id === access.owner_id)
    if (owner) out.push({ member: owner, role: 'owner' })
    for (const c of access.collaborators) {
      const m = members.find(x => x.user_id === c.user_id)
      if (m) out.push({ member: m, role: c.role })
    }
    return out
  }, [access, members])

  const openAccess = () => {
    if (!activeId || !wsId) return
    openModal(<DocAccessModal docId={activeId} wsId={wsId} title={title} onChanged={loadAccess} />)
  }

  // Publish to web
  const [publishToken, setPublishToken] = React.useState<string | null>(null)
  const [publishBusy, setPublishBusy] = React.useState(false)
  React.useEffect(() => {
    setPublishToken(docs.find(d => d.id === activeId)?.share_token ?? null)
  }, [docs, activeId])
  const publicUrl = publishToken ? `${typeof window !== 'undefined' ? window.location.origin : ''}/d/${publishToken}` : ''

  const togglePublish = async () => {
    if (!activeId || publishBusy) return
    setPublishBusy(true)
    try {
      if (publishToken) {
        await unpublishDoc(activeId)
        setPublishToken(null)
        setDocs(ds => ds.map(d => (d.id === activeId ? { ...d, share_token: null } : d)))
        push({ kind: 'success', title: 'Unpublished' })
      } else {
        const { share_token } = await publishDoc(activeId)
        setPublishToken(share_token)
        setDocs(ds => ds.map(d => (d.id === activeId ? { ...d, share_token } : d)))
        navigator.clipboard?.writeText(`${window.location.origin}/d/${share_token}`)
        push({ kind: 'success', title: 'Published to web', msg: 'Public link copied to clipboard.' })
      }
    } catch (e) {
      push({ kind: 'danger', title: 'Could not change publish state', msg: e instanceof Error ? e.message : undefined })
    } finally { setPublishBusy(false) }
  }

  const copyLink = () => {
    const url = `${window.location.origin}/w/${wsId}/docs?doc=${activeId}`
    navigator.clipboard.writeText(url).then(
      () => push({ kind: 'success', title: 'Link copied', msg: 'Anyone in this workspace can open it.' }),
      () => push({ kind: 'danger', title: 'Could not copy link' }),
    )
  }

  const downloadMarkdown = () => {
    const blob = new Blob([asMarkdown()], { type: 'text/markdown;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url; a.download = `${(title || 'untitled').replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.md`
    document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url)
    push({ kind: 'success', title: 'Markdown downloaded' })
  }

  const downloadPdf = async () => {
    try {
      await exportDocPdf(title || 'Untitled', blocks, (title || 'untitled').replace(/[^a-z0-9]+/gi, '-').toLowerCase())
      push({ kind: 'success', title: 'PDF exported' })
    } catch (e) {
      push({ kind: 'danger', title: 'Could not export PDF', msg: e instanceof Error ? e.message : undefined })
    }
  }

  // ── Uploads (image + file attachment blocks) ──────────────────────────────
  const uploadRef = React.useRef<HTMLInputElement | null>(null)
  const uploadModeRef = React.useRef<'image' | 'file'>('image')
  const uploadTargetRef = React.useRef<string | null>(null)

  const pickUpload = (mode: 'image' | 'file', blockId: string) => {
    uploadModeRef.current = mode
    uploadTargetRef.current = blockId
    if (uploadRef.current) {
      uploadRef.current.accept = mode === 'image' ? 'image/*' : ''
      uploadRef.current.click()
    }
  }

  const onUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.currentTarget.value = ''
    const id = uploadTargetRef.current
    if (!file || !id || !wsId) return
    const mode = uploadModeRef.current
    setBlocks(bs => bs.map(b => (b.id === id ? { ...b, busy: true } : b)))
    try {
      let url: string
      if (mode === 'image') {
        url = await uploadImage(file, 'docs')
      } else {
        const saved = await uploadWorkspaceFile(wsId, file)
        url = saved.url
      }
      setBlocks(bs => bs.map(b => (b.id === id
        ? { ...b, type: mode === 'image' ? 'img' : 'file', url, name: file.name, size: file.size, busy: false }
        : b)))
    } catch (err) {
      setBlocks(bs => bs.map(b => (b.id === id ? { ...b, busy: false } : b)))
      push({ kind: 'danger', title: 'Upload failed', msg: err instanceof Error ? err.message : undefined })
    }
  }

  const saveToFiles = async () => {
    if (!wsId) return
    setSharingBusy(true)
    try {
      const name = `${(title || 'untitled').replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.md`
      const file = new File([asMarkdown()], name, { type: 'text/markdown' })
      await uploadWorkspaceFile(wsId, file)
      push({ kind: 'success', title: 'Saved to Files', msg: `${name} is now shared with the team.` })
    } catch (e) {
      push({ kind: 'danger', title: 'Could not save to Files', msg: e instanceof Error ? e.message : undefined })
    } finally { setSharingBusy(false) }
  }

  const headings = blocks.filter(b => ['h1', 'h2', 'h3'].includes(b.type) && b.text.trim())
  const wordCount = plainText(blocks).split(/\s+/).filter(Boolean).length
  const q = docSearch.trim().toLowerCase()
  const shownDocs = q ? docs.filter(d => (d.title || 'Untitled').toLowerCase().includes(q)) : docs

  return (
    <div style={{ display: 'flex', flex: 1, minHeight: 0 }}>
      {/* Tree */}
      <div style={{ width: 240, background: 'var(--surface)', borderRight: '1px solid var(--border)', display: 'flex', flexDirection: 'column', minHeight: 0, flexShrink: 0 }}>
        <div style={{ padding: '0 12px', height: 52, display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid var(--border)' }}>
          <span style={{ fontWeight: 600, fontSize: 14 }}>Docs</span>
          <Tip label="New doc">
            <button className="btn btn-ghost btn-icon btn-sm" aria-label="New doc" disabled={!wsId} onClick={newDoc}><Icon name="plus" size={13} /></button>
          </Tip>
        </div>
        <div style={{ padding: '8px 10px 0' }}>
          <div className="input" style={{ height: 30, display: 'flex', alignItems: 'center' }}>
            <Icon name="search" size={12} style={{ color: 'var(--muted)', marginRight: 6 }} />
            <input value={docSearch} onChange={e => setDocSearch(e.target.value)} placeholder="Find a doc…" style={{ fontSize: 12.5, border: 0, outline: 'none', background: 'transparent', flex: 1 }} />
          </div>
        </div>
        <div style={{ flex: 1, overflowY: 'auto', padding: '8px 6px' }}>
          <div style={{ padding: '4px 8px 6px', fontSize: 10.5, fontWeight: 600, color: 'var(--muted-2)', textTransform: 'uppercase', letterSpacing: '0.06em', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span>Pages</span>
            {!loading && <span>{docs.length}</span>}
          </div>
          {loading && [0, 1, 2].map(i => (
            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '7px 8px' }}>
              <div className="skeleton" style={{ width: 12, height: 12, borderRadius: 3 }} />
              <div className="skeleton" style={{ width: `${75 - i * 12}%`, height: 11 }} />
            </div>
          ))}
          {!loading && docs.length === 0 && (
            <div style={{ padding: '16px 10px', fontSize: 12.5, color: 'var(--muted)', lineHeight: 1.5 }}>
              No documents yet.
              <button className="btn btn-primary btn-sm" style={{ marginTop: 10, width: '100%', justifyContent: 'center' }} disabled={!wsId} onClick={newDoc}><Icon name="plus" size={11} /> New page</button>
            </div>
          )}
          {!loading && docs.length > 0 && shownDocs.length === 0 && <div style={{ padding: '12px 10px', fontSize: 12.5, color: 'var(--muted)' }}>No docs match “{docSearch}”.</div>}
          {shownDocs.map(d => (
            <button key={d.id} onClick={() => setActiveId(d.id)} className="doc-row" style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 7, padding: '6px 8px', borderRadius: 7, fontSize: 12.5, background: d.id === activeId ? 'var(--surface-2)' : 'transparent', border: d.id === activeId ? '1px solid var(--border)' : '1px solid transparent', boxShadow: d.id === activeId ? 'var(--shadow-sm)' : 'none', fontWeight: d.id === activeId ? 500 : 400, textAlign: 'left', color: d.id === activeId ? 'var(--primary)' : 'var(--fg-2)' }}
              onMouseEnter={e => { if (d.id !== activeId) e.currentTarget.style.background = 'var(--surface-2)' }}
              onMouseLeave={e => { if (d.id !== activeId) e.currentTarget.style.background = 'transparent' }}>
              <Icon name="doc" size={12} style={{ color: d.id === activeId ? 'var(--primary)' : 'var(--muted-2)', flexShrink: 0 }} />
              <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{d.title || 'Untitled'}</span>
            </button>
          ))}
        </div>
        <div style={{ borderTop: '1px solid var(--border)', padding: 8 }}>
          <button className="btn btn-sm" style={{ width: '100%', justifyContent: 'center', gap: 6 }} disabled={!wsId} onClick={newDoc}>
            <Icon name="plus" size={12} /> New page
          </button>
        </div>
      </div>

      {/* Editor */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0, background: 'var(--surface)' }}>
        {active ? (
          <>
            <div style={{ padding: '0 24px', height: 52, borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
              {/* Breadcrumb: Docs / <title> - matches the reference header */}
              <span style={{ fontSize: 13, color: 'var(--muted)', flexShrink: 0 }}>Docs</span>
              <span style={{ fontSize: 13, color: 'var(--muted-2)' }}>/</span>
              <span style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--fg)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{title || 'Untitled'}</span>
              <span style={{ fontSize: 12, color: 'var(--muted)', display: 'inline-flex', alignItems: 'center', gap: 5, flexShrink: 0 }}>
                {saveState === 'saving' ? <><span className="spinner" /> Saving…</> : saveState === 'saved' ? <><Icon name="check" size={11} style={{ color: 'var(--success)' }} /> Saved</> : ''}
              </span>
              <span style={{ flex: 1 }} />
              {/* Collaborator avatars (real workspace members) */}
              {members.length > 0 && (
                <div style={{ display: 'inline-flex', marginRight: 4 }}>
                  {!canEdit && (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, fontWeight: 600, padding: '3px 9px', borderRadius: 999, background: 'var(--surface-2)', color: 'var(--muted)', marginRight: 8 }}>
                      <Icon name="lock" size={10} /> {myRole === 'comment' ? 'Comment only' : 'View only'}
                    </span>
                  )}
                  {members.slice(0, 4).map((m, i) => <Avatar key={m.user_id} name={memberLabel(m)} size="sm" style={{ marginLeft: i ? -6 : 0, border: '2px solid var(--surface)' }} />)}
                  {members.length > 4 && <span style={{ width: 22, height: 22, borderRadius: 999, marginLeft: -6, border: '2px solid var(--surface)', background: 'var(--surface-2)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 9, color: 'var(--muted)', fontWeight: 600 }}>+{members.length - 4}</span>}
                </div>
              )}
              <button className="btn btn-sm btn-ai" style={{ height: 28, gap: 5 }} onClick={() => setAiOpen(o => !o)}><Icon name="sparkles" size={11} /> Ask AI</button>
              <Dropdown align="right" trigger={({ toggle }) => (
                <button className="btn btn-sm" style={{ height: 28, gap: 5 }} onClick={toggle}><Icon name="share" size={11} /> Share</button>
              )}>
                <MenuItem icon="users" label="Manage access" onClick={openAccess} />
                <MenuItem icon="link" label="Copy link" onClick={copyLink} />
                <MenuItem icon="folder" label={sharingBusy ? 'Saving…' : 'Save to Files'} onClick={saveToFiles} />
                <DropdownMenuSeparator />
                <MenuItem icon="download" label="Export as PDF" onClick={downloadPdf} />
                <MenuItem icon="doc" label="Download as Markdown" onClick={downloadMarkdown} />
                <DropdownMenuSeparator />
                <MenuItem icon="globe" label={publishBusy ? 'Working…' : publishToken ? 'Unpublish from web' : 'Publish to web'} onClick={togglePublish} />
                {publishToken && (
                  <MenuItem icon="external" label="Copy public link"
                    onClick={() => { navigator.clipboard?.writeText(publicUrl); push({ kind: 'success', title: 'Public link copied' }) }} />
                )}
              </Dropdown>
              <Dropdown align="right" width={180} trigger={({ toggle }) => (
                <button className="btn btn-ghost btn-icon btn-sm" onClick={toggle}><Icon name="more" size={13} /></button>
              )}>
                <MenuItem icon="copy" label="Duplicate" onClick={duplicateDoc} />
                <DropdownMenuSeparator />
                <MenuItem icon="trash" label="Delete doc" danger onClick={() => removeDoc(active.id)} />
              </Dropdown>
            </div>

            {aiOpen && (
              <div style={{ padding: '12px 24px', borderBottom: '1px solid var(--border)', background: 'var(--ai-grad-soft)', display: 'flex', gap: 8, alignItems: 'center' }}>
                <Icon name="sparkles" size={14} style={{ color: 'var(--primary)' }} />
                <input value={aiInstruction} onChange={e => setAiInstruction(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') runAiEdit() }} placeholder="Tell AI how to rewrite this doc… (e.g. tighten it up, add a summary)" autoFocus
                  style={{ flex: 1, border: '1px solid var(--border)', borderRadius: 8, padding: '7px 10px', fontSize: 13, outline: 'none', background: 'var(--surface)' }} />
                <button className="btn btn-ai btn-sm" disabled={aiBusy || !aiInstruction.trim()} onClick={runAiEdit}>{aiBusy ? 'Rewriting…' : 'Rewrite'}</button>
                <button className="btn btn-ghost btn-sm" onClick={() => { setAiOpen(false); setAiInstruction('') }}>Cancel</button>
              </div>
            )}

            <div style={{ flex: 1, overflowY: 'auto' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) 220px', gap: 28, padding: '40px 32px 100px', maxWidth: 980, margin: '0 auto' }}>
                <div>
                  <input value={title} onChange={e => { setTitle(e.target.value); scheduleSave(e.target.value, blocks) }} placeholder="Untitled"
                    style={{ width: '100%', fontSize: 34, fontWeight: 700, letterSpacing: '-0.02em', border: 0, outline: 'none', background: 'transparent', color: 'var(--fg)', marginBottom: 14 }} />
                  {blocks.map((b, bi) => (
                    <BlockRow
                      key={b.id}
                      b={b}
                      index={bi}
                      aiBusy={aiBlockId === b.id}
                      onAiAction={(action) => runBlockAi(b.id, action)}
                      onMove={moveBlock}
                      onSetLang={(lang) => updateBlock(b.id, { lang })}
                      ordinal={b.type === 'ol' ? olIndex(blocks, bi) : undefined}
                      registerRef={(el) => { inputs.current[b.id] = el }}
                      onInput={(t) => onBlockInput(b, t)}
                      onKeyDown={(e) => onKeyDown(e, b)}
                      onToggle={() => updateBlock(b.id, { checked: !b.checked })}
                      slash={slash?.blockId === b.id ? { items: filteredSlash, index: slash.index } : null}
                      onPick={pickSlash}
                      onGenerate={(prompt) => runAiBlock(b.id, prompt)}
                      onRemove={() => removeBlock(b.id)}
                    />
                  ))}
                  <div style={{ marginTop: 16, fontSize: 12, color: 'var(--muted-2)' }}>
                    Type <kbd style={{ padding: '1px 5px', borderRadius: 3, border: '1px solid var(--border)', fontSize: 10.5, fontFamily: 'var(--font-mono)' }}>/</kbd> for blocks · Enter for a new line
                  </div>
                  <input ref={uploadRef} type="file" onChange={onUploadFile} style={{ display: 'none' }} />
                </div>

                <div style={{ position: 'sticky', top: 0, alignSelf: 'flex-start', display: 'flex', flexDirection: 'column', gap: 18 }}>
                  <div>
                    <div style={{ fontSize: 10.5, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 10 }}>On this page</div>
                    {headings.length === 0 && <div style={{ fontSize: 12, color: 'var(--muted-2)' }}>Add headings to build an outline.</div>}
                    {headings.map(h => (
                      <button key={h.id} onClick={() => inputs.current[h.id]?.focus()} style={{ display: 'block', width: '100%', textAlign: 'left', fontSize: 12.5, padding: '3px 0', cursor: 'pointer', background: 'none', border: 0, color: 'var(--fg-2)', paddingLeft: h.type === 'h2' ? 12 : h.type === 'h3' ? 24 : 0, fontWeight: h.type === 'h1' ? 600 : 400, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{h.text}</button>
                    ))}
                  </div>

                  {/* Who actually has access to THIS doc (not just workspace members) */}
                  <div style={{ padding: 12, borderRadius: 10, background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
                    <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
                      <Icon name="users" size={12} /> Collaborators
                      <span className="spacer" />
                      <button onClick={openAccess} style={{ fontSize: 11, color: 'var(--primary)', background: 'transparent', border: 0, cursor: 'pointer', padding: 0 }}>Manage</button>
                    </div>
                    {accessList.map(({ member, role }) => (
                      <div key={member.user_id} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                        <Avatar name={memberLabel(member)} url={member?.avatar_url} size="sm" style={{ width: 20, height: 20, fontSize: 9 }} />
                        <span style={{ fontSize: 12, flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{memberLabel(member)}</span>
                        <span style={{ fontSize: 10, color: 'var(--muted)' }}>{role}</span>
                      </div>
                    ))}
                    {accessList.length === 0 && <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>Only you.</div>}
                  </div>

                  {/* Comments */}
                  <div style={{ maxHeight: 380, display: 'flex', flexDirection: 'column' }}>
                    <DocComments docId={active.id} members={members} myRole={myRole} meId={access?.owner_id ?? undefined} />
                  </div>

                  <div>
                    <div style={{ fontSize: 10.5, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 8 }}>Info</div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 12, color: 'var(--fg-2)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}><span style={{ color: 'var(--muted)' }}>Words</span><span className="mono">{wordCount.toLocaleString()}</span></div>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}><span style={{ color: 'var(--muted)' }}>Blocks</span><span className="mono">{blocks.filter(b => b.text.trim() || b.type === 'hr').length}</span></div>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}><span style={{ color: 'var(--muted)' }}>Updated</span><span>{active.updated_at ? new Date(active.updated_at).toLocaleDateString() : '-'}</span></div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </>
        ) : (
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: 'var(--muted)', gap: 12 }}>
            <Icon name="doc" size={28} style={{ opacity: 0.35 }} />
            <div style={{ fontSize: 14, fontWeight: 500 }}>No document selected</div>
            <button className="btn btn-primary btn-sm" disabled={!wsId} onClick={newDoc}><Icon name="plus" size={12} /> New page</button>
          </div>
        )}
      </div>
    </div>
  )
}

function BlockRow({ b, ordinal, index, aiBusy, onAiAction, onMove, onSetLang, registerRef, onInput, onKeyDown, onToggle, slash, onPick, onGenerate, onRemove }: {
  b: Block
  ordinal?: number
  index: number
  aiBusy: boolean
  onAiAction: (action: string) => void
  onMove: (from: number, to: number) => void
  onSetLang: (lang: string) => void
  registerRef: (el: HTMLTextAreaElement | null) => void
  onInput: (text: string) => void
  onKeyDown: (e: React.KeyboardEvent) => void
  onToggle: () => void
  slash: { items: typeof SLASH_ITEMS; index: number } | null
  onPick: (type: BlockType) => void
  onGenerate: (prompt: string) => void
  onRemove: () => void
}) {
  const ref = React.useRef<HTMLTextAreaElement | null>(null)
  const autoGrow = (el: HTMLTextAreaElement | null) => { if (el) { el.style.height = 'auto'; el.style.height = `${el.scrollHeight}px` } }
  React.useEffect(() => { autoGrow(ref.current) }, [b.text, b.type])
  const [hover, setHover] = React.useState(false)
  const [aiOpen, setAiOpen] = React.useState(false)
  const [dropSide, setDropSide] = React.useState<'top' | 'bottom' | null>(null)

  // Wraps every block with a hover rail (drag handle + AI) and drop targets.
  const shell = (inner: React.ReactNode) => (
    <div
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => { setHover(false); setAiOpen(false) }}
      onDragOver={e => {
        e.preventDefault()
        const r = e.currentTarget.getBoundingClientRect()
        setDropSide(e.clientY < r.top + r.height / 2 ? 'top' : 'bottom')
      }}
      onDragLeave={() => setDropSide(null)}
      onDrop={e => {
        e.preventDefault()
        const from = Number(e.dataTransfer.getData('text/block-index'))
        const side = dropSide
        setDropSide(null)
        if (Number.isFinite(from)) onMove(from, side === 'bottom' ? index + 1 : index)
      }}
      style={{ position: 'relative', paddingLeft: 44 }}
    >
      {dropSide && (
        <div style={{ position: 'absolute', left: 44, right: 0, height: 2, borderRadius: 2, background: 'var(--primary)', [dropSide === 'top' ? 'top' : 'bottom']: -1 } as React.CSSProperties} />
      )}
      {/* hover rail */}
      <div style={{ position: 'absolute', left: 0, top: 2, display: 'flex', alignItems: 'center', gap: 2, opacity: hover || aiOpen || aiBusy ? 1 : 0, transition: 'opacity 120ms' }}>
        <button
          draggable
          onDragStart={e => { e.dataTransfer.setData('text/block-index', String(index)); e.dataTransfer.effectAllowed = 'move' }}
          title="Drag to reorder"
          style={{ width: 18, height: 22, borderRadius: 4, border: 'none', background: 'transparent', color: 'var(--muted-2)', cursor: 'grab', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="drag" size={13} />
        </button>
        <div style={{ position: 'relative' }}>
          <button onClick={() => setAiOpen(o => !o)} title="Ask AI"
            style={{ width: 20, height: 22, borderRadius: 4, border: 'none', background: 'transparent', color: aiBusy ? 'var(--primary)' : 'var(--muted-2)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            {aiBusy ? <span className="spinner" style={{ width: 11, height: 11, borderTopColor: 'var(--primary)' }} /> : <Icon name="sparkles" size={12} />}
          </button>
          {aiOpen && !aiBusy && (
            <>
              <div style={{ position: 'fixed', inset: 0, zIndex: 40 }} onClick={() => setAiOpen(false)} />
              <div style={{ position: 'absolute', top: 26, left: 0, width: 230, background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, boxShadow: 'var(--shadow-lg)', zIndex: 50, padding: 5 }}>
                <div style={{ padding: '5px 9px', fontSize: 10.5, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Ask AI</div>
                {AI_ACTIONS.map(a => (
                  <button key={a.id} onClick={() => { setAiOpen(false); onAiAction(a.id) }}
                    style={{ display: 'flex', alignItems: 'center', gap: 9, width: '100%', padding: '7px 9px', borderRadius: 6, fontSize: 12.5, textAlign: 'left', border: 0, background: 'transparent', cursor: 'pointer' }}
                    onMouseEnter={e => (e.currentTarget as HTMLButtonElement).style.background = 'var(--surface-2)'}
                    onMouseLeave={e => (e.currentTarget as HTMLButtonElement).style.background = 'transparent'}>
                    <Icon name={a.ico} size={12} style={{ color: 'var(--muted)' }} /> {a.label}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
      {inner}
    </div>
  )

  if (b.type === 'hr') {
    return shell(<hr style={{ border: 0, borderTop: '1px solid var(--border)', margin: '16px 0' }} />)
  }

  // AI block: a prompt box that streams real generated prose in place.
  if (b.type === 'ai') {
    return <div style={{ paddingLeft: 44 }}><DocAiBlock b={b} onGenerate={onGenerate} onRemove={onRemove} /></div>
  }

  // Image block - the caption stays editable below the picture.
  if (b.type === 'img') {
    return shell(
      <div style={{ margin: '10px 0' }}>
        {b.busy ? (
          <div style={{ height: 160, borderRadius: 10, background: 'var(--surface-2)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 9, color: 'var(--muted)', fontSize: 13 }}>
            <span className="spinner" style={{ width: 14, height: 14, borderTopColor: 'var(--primary)' }} /> Uploading image…
          </div>
        ) : b.url ? (
          <div style={{ position: 'relative' }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={b.url} alt={b.text} style={{ maxWidth: '100%', borderRadius: 10, display: 'block' }} />
            <button onClick={onRemove} title="Remove"
              style={{ position: 'absolute', top: 8, right: 8, width: 26, height: 26, borderRadius: 7, border: 'none', cursor: 'pointer', background: 'rgba(0,0,0,0.55)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="x" size={13} />
            </button>
          </div>
        ) : (
          <div style={{ padding: 20, borderRadius: 10, border: '1px dashed var(--border-strong)', textAlign: 'center', color: 'var(--muted)', fontSize: 13 }}>Image upload cancelled</div>
        )}
        <textarea ref={(el) => { ref.current = el; registerRef(el); autoGrow(el) }} rows={1} value={b.text}
          onChange={e => onInput(e.target.value)} onKeyDown={onKeyDown} placeholder="Add a caption…"
          style={{ width: '100%', border: 0, outline: 'none', background: 'transparent', resize: 'none', overflow: 'hidden', padding: '6px 0 0', fontSize: 13, color: 'var(--muted)', fontFamily: 'inherit' }} />
      </div>,
    )
  }

  // File attachment block.
  if (b.type === 'file') {
    return shell(
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, margin: '8px 0', padding: '11px 13px', borderRadius: 10, border: '1px solid var(--border)', background: 'var(--surface)' }}>
        <div style={{ width: 32, height: 32, borderRadius: 8, background: 'var(--surface-2)', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          {b.busy ? <span className="spinner" style={{ width: 13, height: 13 }} /> : <Icon name="paperclip" size={14} />}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 13.5, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {b.busy ? 'Uploading…' : b.name || 'Attachment'}
          </div>
          {!b.busy && <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>{fmtBytes(b.size)}</div>}
        </div>
        {b.url && !b.busy && (
          <a href={b.url} target="_blank" rel="noreferrer" download={b.name} className="btn btn-ghost btn-icon btn-sm" title="Download">
            <Icon name="download" size={12} />
          </a>
        )}
        <button onClick={onRemove} className="btn btn-ghost btn-icon btn-sm" title="Remove" style={{ color: 'var(--danger)' }}>
          <Icon name="trash" size={12} />
        </button>
      </div>,
    )
  }

  const value = slash ? '/' + (b.text.startsWith('/') ? b.text.slice(1) : b.text) : b.text
  const base: React.CSSProperties = {
    width: '100%', border: 0, outline: 'none', background: 'transparent', resize: 'none',
    color: 'var(--fg)', fontFamily: b.type === 'code' ? 'var(--font-mono)' : 'inherit',
    lineHeight: 1.6, overflow: 'hidden', padding: 0,
  }
  const style: React.CSSProperties =
    b.type === 'code'
      ? { ...base, fontSize: 12.5, background: '#0e1115', color: '#e4e4e7', borderRadius: 8, padding: '12px 14px', lineHeight: 1.55 }
      : b.type === 'quote'
        ? { ...base, fontSize: 15.5, fontStyle: 'italic', color: 'var(--fg-2)' }
        : { ...base, fontSize: b.type.startsWith('h') ? undefined : 15.5, ...(HEADING_STYLE[b.type] ?? {}) }

  const editor = (
    <div style={{ position: 'relative', flex: 1 }}>
      <textarea
        ref={(el) => { ref.current = el; registerRef(el); autoGrow(el) }}
        rows={1}
        value={value}
        onChange={e => onInput(e.target.value.startsWith('/') ? e.target.value : e.target.value)}
        onKeyDown={onKeyDown}
        placeholder={b.type === 'p' ? "Write, or press '/' for blocks…" : ''}
        style={style}
      />
      {slash && slash.items.length > 0 && (
        <div onMouseDown={e => e.preventDefault()} style={{ position: 'absolute', top: '100%', left: 0, marginTop: 4, width: 280, maxHeight: 300, overflowY: 'auto', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, boxShadow: 'var(--shadow-lg)', zIndex: 30, padding: 4 }}>
          <div style={{ padding: '5px 10px', fontSize: 10.5, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Insert block</div>
          {slash.items.map((s, i) => (
            <button key={s.type} onMouseDown={e => { e.preventDefault(); onPick(s.type) }}
              style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 10, padding: '6px 8px', borderRadius: 6, background: i === slash.index ? 'var(--surface-2)' : 'transparent', border: 0, cursor: 'pointer', textAlign: 'left' }}>
              <span style={{ width: 28, height: 28, borderRadius: 6, display: 'flex', alignItems: 'center', justifyContent: 'center', background: s.ai ? 'var(--ai-grad)' : 'var(--surface-2)', flexShrink: 0 }}><Icon name={s.ico} size={13} style={{ color: s.ai ? 'white' : 'var(--fg-2)' }} /></span>
              <div><div style={{ fontSize: 13, fontWeight: 500 }}>{s.label}</div><div style={{ fontSize: 11.5, color: 'var(--muted)' }}>{s.hint}</div></div>
            </button>
          ))}
        </div>
      )}
    </div>
  )

  if (b.type === 'ul') {
    return shell(<div style={{ display: 'flex', gap: 8, alignItems: 'flex-start', marginTop: 2 }}><span style={{ color: 'var(--muted)', fontSize: 18, lineHeight: 1.5 }}>•</span>{editor}</div>)
  }
  if (b.type === 'todo') {
    return shell(
      <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start', marginTop: 2 }}>
        <button onClick={onToggle} style={{ width: 16, height: 16, marginTop: 5, borderRadius: 4, border: `1.5px solid ${b.checked ? 'var(--primary)' : 'var(--border-strong)'}`, background: b.checked ? 'var(--primary)' : 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          {b.checked && <Icon name="check" size={9} style={{ color: 'white' }} stroke={3} />}
        </button>
        <div style={{ flex: 1, textDecoration: b.checked ? 'line-through' : 'none', color: b.checked ? 'var(--muted)' : 'var(--fg)' }}>{editor}</div>
      </div>,
    )
  }
  if (b.type === 'ol') {
    return shell(
      <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start', marginTop: 2 }}>
        <span style={{ color: 'var(--muted)', fontSize: 15, lineHeight: 1.6, minWidth: 18, textAlign: 'right', flexShrink: 0 }}>{ordinal ?? 1}.</span>
        {editor}
      </div>,
    )
  }
  if (b.type === 'quote') {
    return shell(<div style={{ borderLeft: '3px solid var(--primary)', paddingLeft: 14, margin: '6px 0', display: 'flex' }}>{editor}</div>)
  }
  if (b.type === 'callout') {
    return shell(
      <div style={{ display: 'flex', gap: 11, alignItems: 'flex-start', margin: '10px 0', padding: '13px 15px', borderRadius: 10, background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
        <Icon name="info" size={15} style={{ color: 'var(--primary)', marginTop: 3, flexShrink: 0 }} />
        {editor}
      </div>,
    )
  }
  if (b.type === 'code') {
    return shell(
      <div style={{ margin: '8px 0' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4, width: 132 }}>
          <Select value={b.lang || 'plain'} onChange={onSetLang} ariaLabel="Code language"
            options={CODE_LANGS.map(l => ({ value: l, label: l }))} />
        </div>
        {editor}
      </div>,
    )
  }
  return shell(<div style={{ marginTop: b.type.startsWith('h') ? 18 : 2, display: 'flex' }}>{editor}</div>)
}

// Inline "Ask AI to write" block: prompt → real streamed prose. When generation
// finishes the parent replaces it with editable paragraph blocks.
function DocAiBlock({ b, onGenerate, onRemove }: { b: Block; onGenerate: (p: string) => void; onRemove: () => void }) {
  const [prompt, setPrompt] = React.useState(b.prompt ?? '')
  const inputRef = React.useRef<HTMLInputElement | null>(null)
  React.useEffect(() => { if (!b.busy && !b.text) inputRef.current?.focus() }, [b.busy, b.text])

  return (
    <div style={{ margin: '10px 0', borderRadius: 14, background: 'var(--ai-grad-soft)', border: '1px solid color-mix(in oklch, var(--primary) 22%, transparent)', overflow: 'hidden' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px' }}>
        <div style={{ width: 26, height: 26, borderRadius: 7, background: 'var(--ai-grad)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          <Icon name="sparkles" size={13} style={{ color: 'white' }} />
        </div>
        <span style={{ fontWeight: 600, fontSize: 13, color: 'var(--primary)' }}>Ask AI to write</span>
        <span style={{ flex: 1 }} />
        {!b.busy && <Tip label="Remove"><button className="btn btn-ghost btn-icon btn-sm" aria-label="Remove" onClick={onRemove}><Icon name="x" size={12} /></button></Tip>}
      </div>

      {b.busy ? (
        <div style={{ padding: '0 14px 14px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, color: 'var(--primary)', marginBottom: b.text ? 10 : 0 }}>
            <span className="typing-dots" style={{ color: 'var(--primary)' }}><span /><span /><span /></span> FlowAI is writing…
          </div>
          {b.text && <div style={{ fontSize: 14, lineHeight: 1.65, color: 'var(--fg)', whiteSpace: 'pre-wrap' }}>{b.text}<span className="caret" style={{ color: 'var(--primary)' }}>▍</span></div>}
        </div>
      ) : (
        <div style={{ padding: '0 14px 14px', display: 'flex', gap: 8 }}>
          <input ref={inputRef} value={prompt} onChange={e => setPrompt(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && prompt.trim()) onGenerate(prompt) }}
            placeholder="What should AI write? e.g. a summary of the problem section…"
            style={{ flex: 1, border: '1px solid var(--border)', borderRadius: 8, padding: '8px 11px', fontSize: 13.5, outline: 'none', background: 'var(--surface)' }} />
          <button className="btn btn-ai btn-sm" disabled={!prompt.trim()} onClick={() => onGenerate(prompt)}><Icon name="sparkles" size={12} /> Generate</button>
        </div>
      )}
    </div>
  )
}
