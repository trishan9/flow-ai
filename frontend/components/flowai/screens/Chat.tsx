'use client'

// Chat - wired to the backend. Real channels + messages + send + emoji reactions,
// with a live WebSocket (message.new + typing) for the active channel.

import React from 'react'
import { Icon, Avatar, Badge } from '@/components/flowai/primitives'
import { useToast, Dropdown, MenuItem } from '@/components/flowai/overlays'
import { MemberProfileModal } from '@/components/flowai/MemberProfileModal'
import { useWorkspace } from '@/contexts/workspace-context'
import { apiClient } from '@/lib/api/http'
import { listMembers, memberLabel, type Member } from '@/lib/api/members'
import { getRoles, type Role } from '@/lib/api/roles'
import {
  aiReply, createChannel, getWsToken, listChannels, listMessages, sendMessage, toggleReaction, wsUrl,
  listDMs, openDM, listReplies,
  type Channel, type ChatMessage, type Attachment,
} from '@/lib/api/chat'
import { uploadImage } from '@/lib/api/uploads'
import { askAI } from '@/lib/api/ai'
import { ChatComposer } from '@/components/flowai/chat/ChatComposer'
import { MessageContent } from '@/components/flowai/chat/MessageContent'
import { ChatChannelSkeleton, ChatMessagesSkeleton } from '@/components/flowai/Skeletons'
import type { MentionItem } from '@/lib/tiptap/mentionSuggestion'

const EMOJIS = ['👍', '🎉', '🔥', '😄', '👀']

function timeOf(iso: string): string {
  const d = new Date(iso)
  return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
}

export function ChatScreen() {
  const { activeWorkspace } = useWorkspace()
  const wsId = activeWorkspace?.id
  const { push } = useToast()

  const [channels, setChannels] = React.useState<Channel[]>([])
  const [dms, setDms] = React.useState<Channel[]>([])
  const [activeId, setActiveId] = React.useState<string | null>(null)
  const [messages, setMessages] = React.useState<ChatMessage[]>([])
  const [members, setMembers] = React.useState<Member[]>([])
  const [roles, setRoles] = React.useState<Role[]>([])
  const [meId, setMeId] = React.useState<string | null>(null)
  const [draftText, setDraftText] = React.useState('')
  const [aiInject, setAiInject] = React.useState<{ id: number; text: string } | null>(null)
  const [connected, setConnected] = React.useState(false)
  const [typing, setTyping] = React.useState<string | null>(null)
  const [hoverId, setHoverId] = React.useState<string | null>(null)
  const [pending, setPending] = React.useState<Attachment[]>([])
  const [uploading, setUploading] = React.useState(false)
  const [aiBusy, setAiBusy] = React.useState(false)
  const [dmPicker, setDmPicker] = React.useState(false)
  const [threadParent, setThreadParent] = React.useState<ChatMessage | null>(null)
  const [threadReplies, setThreadReplies] = React.useState<ChatMessage[]>([])
  const [threadInput, setThreadInput] = React.useState('')
  const [chatSearch, setChatSearch] = React.useState('')
  const [showMembers, setShowMembers] = React.useState(false)
  const [channelSummary, setChannelSummary] = React.useState<string[] | null>(null)
  const [summarizing, setSummarizing] = React.useState(false)
  const [newChannelName, setNewChannelName] = React.useState<string | null>(null)
  const [creatingChannel, setCreatingChannel] = React.useState(false)
  const [loading, setLoading] = React.useState(true)   // first load: channels/dms/members
  const [msgLoading, setMsgLoading] = React.useState(false)
  const [profileUserId, setProfileUserId] = React.useState<string | null>(null)  // view-profile modal

  const wsRef = React.useRef<WebSocket | null>(null)
  const scrollRef = React.useRef<HTMLDivElement>(null)
  const fileRef = React.useRef<HTMLInputElement>(null)
  const typingClear = React.useRef<ReturnType<typeof setTimeout> | null>(null)
  const typingStopT = React.useRef<ReturnType<typeof setTimeout> | null>(null)
  const reactionPending = React.useRef<Set<string>>(new Set())
  const aiInjectSeq = React.useRef(0)

  const memberMap = React.useMemo(() => Object.fromEntries(members.map(m => [m.user_id, m])), [members])
  const senderName = (id: string | null) => id ? memberLabel(memberMap[id], 'Member') : 'Unknown'

  const mentionItems = React.useMemo<MentionItem[]>(() => [
    { id: 'flowai', label: 'FlowAI', sub: 'Ask the AI to reply in this channel', ai: true },
    { id: 'everyone', label: 'everyone', sub: 'Notify the whole channel', everyone: true },
    ...roles.map(r => ({ id: `role:${r.id}`, label: r.name, sub: `Role · ${r.member_count} member${r.member_count === 1 ? '' : 's'}`, role: true, roleColor: r.color })),
    ...members.map(m => ({ id: m.user_id, label: memberLabel(m), sub: m.email ?? undefined })),
  ], [members, roles])

  // Load channels + DMs + members + me
  React.useEffect(() => {
    if (!wsId) return
    setLoading(true)
    getRoles(wsId).then(setRoles).catch(() => {})
    Promise.all([listChannels(wsId), listDMs(wsId), listMembers(wsId), apiClient<{ id: string }>('/auth/me')]).then(([ch, dm, m, me]) => {
      setChannels(ch); setDms(dm); setMembers(m); setMeId(me.id)
      // Deep link (?channel=<id>) - e.g. "open source" from a logged decision.
      const want = new URLSearchParams(window.location.search).get('channel')
      const linked = want && [...ch, ...dm].some(c => c.id === want) ? want : null
      setActiveId(prev => linked ?? ((prev && [...ch, ...dm].some(c => c.id === prev)) ? prev : ch[0]?.id ?? dm[0]?.id ?? null))
    }).catch(() => { /* ignore */ }).finally(() => setLoading(false))
  }, [wsId])

  // Load messages for active channel
  React.useEffect(() => {
    setThreadParent(null); setThreadReplies([])
    if (!activeId) { setMessages([]); return }
    setMsgLoading(true)
    listMessages(activeId, { limit: 50 }).then(setMessages).catch(() => setMessages([])).finally(() => setMsgLoading(false))
  }, [activeId])

  // WebSocket for the active channel
  React.useEffect(() => {
    if (!activeId) return
    let closed = false
    let ws: WebSocket | null = null
    getWsToken().then(({ token }) => {
      if (closed) return
      ws = new WebSocket(wsUrl(activeId, token))
      wsRef.current = ws
      ws.onopen = () => setConnected(true)
      ws.onclose = () => setConnected(false)
      ws.onmessage = (ev) => {
        try {
          const data = JSON.parse(ev.data)
          if (data.type === 'message.new' && data.message) {
            // Our own messages are already shown optimistically + via the REST reply.
            if (data.message.sender_id === meId) return
            setMessages(prev => prev.some(m => m.id === data.message.id) ? prev : [...prev, data.message])
          } else if (data.type === 'message.update' && data.message) {
            setMessages(prev => prev.map(m => m.id === data.message.id ? data.message : m))
          } else if (data.type === 'thread.reply' && data.message) {
            setMessages(prev => prev.map(m => m.id === data.parent_id ? { ...m, reply_count: (m.reply_count || 0) + 1 } : m))
            setThreadParent(tp => {
              if (tp && tp.id === data.parent_id) setThreadReplies(r => r.some(x => x.id === data.message.id) ? r : [...r, data.message])
              return tp
            })
          } else if (data.type === 'typing.start' && data.user_id !== meId) {
            setTyping(data.user_id)
            if (typingClear.current) clearTimeout(typingClear.current)
            typingClear.current = setTimeout(() => setTyping(null), 3000)
          } else if (data.type === 'typing.stop') {
            setTyping(null)
          }
        } catch { /* ignore */ }
      }
    }).catch(() => setConnected(false))
    return () => { closed = true; setConnected(false); ws?.close(); wsRef.current = null }
  }, [activeId, meId])

  React.useEffect(() => { if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight }, [messages, typing, channelSummary, summarizing])

  const send = async (html: string) => {
    const text = html.replace(/<[^>]+>/g, '').trim()
    if ((!text && pending.length === 0) || !activeId) return
    const atts = pending
    setPending([])
    if (wsRef.current?.readyState === WebSocket.OPEN) wsRef.current.send(JSON.stringify({ type: 'typing.stop' }))
    const tempId = 'tmp-' + Math.random().toString(36).slice(2)
    const optimistic: ChatMessage = {
      id: tempId, content: html, channel_id: activeId, sender_id: meId,
      thread_parent_id: null, reactions: {}, attachments: atts, reply_count: 0,
      created_at: new Date().toISOString(),
    }
    setMessages(prev => [...prev, optimistic])
    const channelAtSend = activeId
    try {
      const real = await sendMessage(activeId, html, atts)
      setMessages(prev => {
        const without = prev.filter(m => m.id !== tempId)
        return without.some(m => m.id === real.id) ? without : [...without, real]
      })
    } catch {
      setMessages(prev => prev.filter(m => m.id !== tempId))
      push({ kind: 'danger', title: 'Could not send message' })
      return
    }

    // @FlowAI → the assistant answers in-channel as a real, persisted message.
    if (/@FlowAI\b/i.test(text)) {
      const question = text.replace(/@FlowAI\b/gi, '').trim()
      if (!question) return
      setAiBusy(true)
      try {
        const reply = await aiReply(channelAtSend, question)
        // The socket also broadcasts this; de-dupe on id.
        setMessages(prev => prev.some(m => m.id === reply.id) ? prev : [...prev, reply])
      } catch (e) {
        push({ kind: 'danger', title: 'FlowAI could not reply', msg: e instanceof Error ? e.message : undefined })
      } finally {
        setAiBusy(false)
      }
    }
  }

  const onTyping = () => {
    const ws = wsRef.current
    if (ws?.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'typing.start' }))
      if (typingStopT.current) clearTimeout(typingStopT.current)
      typingStopT.current = setTimeout(() => ws.send(JSON.stringify({ type: 'typing.stop' })), 2500)
    }
  }

  const onTypingStop = () => {
    if (wsRef.current?.readyState === WebSocket.OPEN) wsRef.current.send(JSON.stringify({ type: 'typing.stop' }))
  }

  const onAttach = async (file: File) => {
    if (!file.type.startsWith('image/')) { push({ kind: 'danger', title: 'Only images are supported' }); return }
    if (file.size > 5 * 1024 * 1024) { push({ kind: 'danger', title: 'Image must be under 5MB' }); return }
    setUploading(true)
    try {
      const url = await uploadImage(file, 'flowai')
      setPending(p => [...p, { url, name: file.name, type: 'image' }])
    } catch (e) { push({ kind: 'danger', title: 'Upload failed', msg: e instanceof Error ? e.message : undefined }) }
    finally { setUploading(false) }
  }

  const aiCompose = async () => {
    if (!wsId) return
    setAiBusy(true)
    try {
      const prompt = draftText.trim()
        ? `Polish this chat message to be clear and friendly. Return only the message: "${draftText.trim()}"`
        : `Suggest a short, friendly message to start a conversation in the #${active?.name ?? 'general'} channel. Return only the message.`
      const r = await askAI(wsId, prompt)
      aiInjectSeq.current += 1
      setAiInject({ id: aiInjectSeq.current, text: r.answer.trim() })
    } catch (e) { push({ kind: 'danger', title: 'AI compose failed', msg: e instanceof Error ? e.message : undefined }) }
    finally { setAiBusy(false) }
  }

  const react = (m: ChatMessage, emoji: string) => {
    if (!activeId || !meId || m.id.startsWith('tmp-')) return
    const key = `${m.id}:${emoji}`
    if (reactionPending.current.has(key)) return

    const snapshot = m
    setMessages(prev => prev.map(x => {
      if (x.id !== m.id) return x
      const reactions = { ...(x.reactions || {}) }
      const users = [...(reactions[emoji] || [])]
      const idx = users.indexOf(meId)
      if (idx >= 0) users.splice(idx, 1)
      else users.push(meId)
      if (users.length) reactions[emoji] = users
      else delete reactions[emoji]
      return { ...x, reactions }
    }))

    reactionPending.current.add(key)
    toggleReaction(activeId, m.id, emoji)
      .then(updated => setMessages(prev => prev.map(x => x.id === m.id ? updated : x)))
      .catch(() => setMessages(prev => prev.map(x => x.id === m.id ? snapshot : x)))
      .finally(() => reactionPending.current.delete(key))
  }

  const submitNewChannel = async () => {
    const name = (newChannelName ?? '').trim().replace(/^#/, '').replace(/\s+/g, '-').toLowerCase()
    if (!wsId || !name) return
    setCreatingChannel(true)
    try {
      const ch = await createChannel(wsId, { name })
      setChannels(cs => [...cs, ch]); setActiveId(ch.id)
      setNewChannelName(null)
    } catch { push({ kind: 'danger', title: 'Could not create channel' }) }
    finally { setCreatingChannel(false) }
  }

  const openDMByUserId = async (userId: string) => {
    if (!wsId) return
    try {
      const ch = await openDM(wsId, userId)
      setDms(prev => prev.some(d => d.id === ch.id) ? prev : [ch, ...prev])
      setActiveId(ch.id)
    } catch { push({ kind: 'danger', title: 'Could not open DM' }) }
  }
  const startDM = async (m: Member) => {
    setDmPicker(false)
    await openDMByUserId(m.user_id)
  }

  const openThread = async (m: ChatMessage) => {
    setThreadParent(m); setThreadReplies([])
    try { setThreadReplies(await listReplies(m.channel_id, m.id)) } catch { /* ignore */ }
  }

  const sendReply = async () => {
    const text = threadInput.trim()
    if (!text || !activeId || !threadParent) return
    setThreadInput('')
    try {
      const msg = await sendMessage(activeId, text, [], threadParent.id)
      setThreadReplies(prev => prev.some(x => x.id === msg.id) ? prev : [...prev, msg])
      setMessages(prev => prev.map(x => x.id === threadParent.id ? { ...x, reply_count: (x.reply_count || 0) + 1 } : x))
    } catch { push({ kind: 'danger', title: 'Could not reply' }) }
  }

  const summarizeChannel = async () => {
    if (!wsId || messages.length === 0) return
    setSummarizing(true); setChannelSummary(null)
    try {
      const convo = messages.slice(-30).map(m => `${senderName(m.sender_id)}: ${m.content.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()}`).join('\n')
      const r = await askAI(wsId, `Summarize this channel conversation as 3-5 short bullet points (one line each, no preamble):\n${convo}`)
      const bullets = r.answer.split('\n').map(l => l.replace(/^[-•*\d.\s]+/, '').trim()).filter(Boolean).slice(0, 5)
      setChannelSummary(bullets.length ? bullets : [r.answer])
    } catch (e) { push({ kind: 'danger', title: 'Could not summarize', msg: e instanceof Error ? e.message : undefined }) }
    finally { setSummarizing(false) }
  }
  React.useEffect(() => { setChannelSummary(null) }, [activeId])

  const q = chatSearch.trim().toLowerCase()
  const shownChannels = q ? channels.filter(c => c.name.toLowerCase().includes(q)) : channels
  const shownDms = q ? dms.filter(c => (c.dm_name ?? '').toLowerCase().includes(q)) : dms

  const active = activeId ? [...channels, ...dms].find(c => c.id === activeId) ?? null : null
  const activeLabel = active ? (active.kind === 'dm' ? (active.dm_name ?? 'Direct message') : active.name) : ''

  return (
    <div style={{ display: 'flex', flex: 1, minHeight: 0 }}>
      {/* Channel list */}
      <div style={{ width: 240, background: 'var(--surface)', borderRight: '1px solid var(--border)', display: 'flex', flexDirection: 'column', minHeight: 0, flexShrink: 0 }}>
        <div style={{ padding: '0 12px', height: 52, display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid var(--border)' }}>
          <span style={{ fontWeight: 600, fontSize: 14 }}>Chat</span>
          <button className="btn btn-ghost btn-icon btn-sm" title="New channel" disabled={!wsId} onClick={() => setNewChannelName('')}><Icon name="plus" size={13} /></button>
        </div>
        <div style={{ padding: '8px 10px' }}>
          <div className="input" style={{ height: 30, display: 'flex', alignItems: 'center' }}>
            <Icon name="search" size={12} style={{ color: 'var(--muted)', marginRight: 6 }} />
            <input value={chatSearch} onChange={e => setChatSearch(e.target.value)} placeholder="Search chat…" style={{ fontSize: 12.5, border: 0, outline: 'none', background: 'transparent', flex: 1 }} />
          </div>
        </div>
        <div style={{ flex: 1, overflowY: 'auto', padding: '0 6px 12px' }}>
          {loading ? <ChatChannelSkeleton /> : (<>
          <div style={{ padding: '6px 8px 4px', fontSize: 10.5, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Channels</div>
          {shownChannels.length === 0 && <div style={{ padding: '8px', fontSize: 12.5, color: 'var(--muted)' }}>{q ? 'No matches' : 'No channels yet'}</div>}
          {shownChannels.map(c => (
            <button key={c.id} onClick={() => setActiveId(c.id)} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 6, padding: '0 8px', height: 32, borderRadius: 8, background: c.id === activeId ? 'var(--surface-2)' : 'transparent', border: c.id === activeId ? '1px solid var(--border)' : '1px solid transparent', boxShadow: c.id === activeId ? 'var(--shadow-sm)' : 'none', fontSize: 12.5, textAlign: 'left' }}>
              <span style={{ color: 'var(--muted-2)', width: 14, textAlign: 'center', flexShrink: 0 }}>{c.is_private ? '🔒' : '#'}</span>
              <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.name}</span>
            </button>
          ))}

          {/* Direct messages */}
          <div style={{ padding: '12px 8px 4px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: 10.5, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Direct messages</span>
            <button className="btn btn-ghost btn-icon btn-sm" title="New message" style={{ width: 22, height: 22 }} onClick={() => setDmPicker(v => !v)}><Icon name="plus" size={11} /></button>
          </div>
          {dmPicker && (
            <div style={{ margin: '0 4px 6px', border: '1px solid var(--border)', borderRadius: 8, background: 'var(--surface)', maxHeight: 200, overflowY: 'auto' }}>
              {members.filter(m => m.user_id !== meId).length === 0 && <div style={{ padding: 10, fontSize: 12, color: 'var(--muted)' }}>No other members yet.</div>}
              {members.filter(m => m.user_id !== meId).map(m => (
                <button key={m.user_id} onClick={() => startDM(m)} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 8, padding: '7px 9px', border: 'none', background: 'transparent', cursor: 'pointer', textAlign: 'left' }}>
                  <Avatar name={memberLabel(m)} url={m?.avatar_url} size="sm" /><span style={{ fontSize: 12.5 }}>{memberLabel(m)}</span>
                </button>
              ))}
            </div>
          )}
          {shownDms.length === 0 && !dmPicker && <div style={{ padding: '4px 8px', fontSize: 12, color: 'var(--muted-2)' }}>{q ? 'No matches' : 'No direct messages'}</div>}
          {shownDms.map(c => {
            const isActive = c.id === activeId
            return (
              <div key={c.id} className="dm-row" style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 2, borderRadius: 8, background: isActive ? 'var(--surface-2)' : 'transparent', border: isActive ? '1px solid var(--border)' : '1px solid transparent', boxShadow: isActive ? 'var(--shadow-sm)' : 'none' }}>
                <button onClick={() => setActiveId(c.id)} style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 7, padding: '0 8px', height: 32, background: 'transparent', border: 'none', fontSize: 12.5, textAlign: 'left', cursor: 'pointer' }}>
                  <Avatar name={c.dm_name ?? 'DM'} url={c.dm_user_id ? memberMap[c.dm_user_id]?.avatar_url : null} size="sm" style={{ flexShrink: 0 }} />
                  <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.dm_name ?? 'Direct message'}</span>
                </button>
                {c.dm_user_id && (
                  <Dropdown width={180} trigger={({ toggle }: { toggle: () => void }) => (
                    <button onClick={toggle} title="More" className="dm-kebab" style={{ width: 24, height: 24, marginRight: 4, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', border: 'none', background: 'transparent', borderRadius: 6, cursor: 'pointer', color: 'var(--muted-2)' }}>
                      <Icon name="more_v" size={13} />
                    </button>
                  )}>
                    <MenuItem icon="user" label="View profile" onClick={() => setProfileUserId(c.dm_user_id!)} />
                    <MenuItem icon="msg" label="Open conversation" onClick={() => setActiveId(c.id)} />
                  </Dropdown>
                )}
              </div>
            )
          })}
          </>)}
        </div>
      </div>

      {/* Messages */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0, background: 'var(--surface)' }}>
        <div style={{ height: 52, padding: '0 16px 0 20px', display: 'flex', alignItems: 'center', gap: 10, borderBottom: '1px solid var(--border)', flexShrink: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flex: 1, minWidth: 0 }}>
            {active?.kind === 'dm' && active.dm_user_id ? (
              // Click the DM partner (avatar or name) to open their profile - like Slack/Discord.
              <button onClick={() => setProfileUserId(active.dm_user_id!)} title={`View ${activeLabel}'s profile`}
                style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0, border: 'none', background: 'transparent', padding: 0, cursor: 'pointer', textAlign: 'left' }}>
                <Avatar name={activeLabel || 'DM'} url={memberMap[active.dm_user_id]?.avatar_url} size="sm" style={{ width: 20, height: 20, fontSize: 9 }} />
                <span style={{ fontWeight: 600, fontSize: 15, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{activeLabel}</span>
              </button>
            ) : (<>
              {active?.kind === 'dm'
                ? <Avatar name={activeLabel || 'DM'} size="sm" style={{ width: 20, height: 20, fontSize: 9 }} />
                : <span style={{ color: 'var(--muted)', fontSize: 17, fontWeight: 500 }}>#</span>}
              <span style={{ fontWeight: 600, fontSize: 15 }}>{active ? activeLabel : 'Select a channel'}</span>
            </>)}
            {active && active.kind !== 'dm' && (
              <>
                <span style={{ color: 'var(--muted-2)' }}>·</span>
                <button onClick={() => setShowMembers(true)} className="btn btn-ghost btn-sm" style={{ height: 24, padding: '0 6px', gap: 4, fontSize: 12, color: 'var(--muted)' }}>
                  <Icon name="users" size={11} /> {members.length}
                </button>
                {active.description && <><span style={{ color: 'var(--muted-2)' }}>·</span><span style={{ fontSize: 12, color: 'var(--muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{active.description}</span></>}
              </>
            )}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 2, flexShrink: 0 }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11.5, color: connected ? 'var(--success)' : 'var(--muted)', marginRight: 4 }}>
              <span style={{ width: 7, height: 7, borderRadius: 999, background: connected ? 'var(--success)' : 'var(--muted-2)' }} /> {connected ? 'Live' : '…'}
            </span>
            <button className="btn btn-ai btn-sm" disabled={summarizing || messages.length === 0} onClick={summarizeChannel} style={{ height: 28, gap: 5, fontSize: 12 }}>
              {summarizing ? <span className="spinner" style={{ borderTopColor: 'white' }} /> : <Icon name="sparkles" size={11} />} Summarize
            </button>
          </div>
        </div>

        <div ref={scrollRef} style={{ flex: 1, overflowY: 'auto', padding: '8px 0 16px' }}>
          {(loading || msgLoading) && messages.length === 0 && <ChatMessagesSkeleton />}
          {!loading && !msgLoading && active && messages.length === 0 && (
            <div style={{ textAlign: 'center', color: 'var(--muted)', fontSize: 13, padding: '48px 24px' }}>No messages yet. Say hello to your team!</div>
          )}
          {messages.length > 0 && (
            <div style={{ margin: '12px 20px', textAlign: 'center', position: 'relative' }}>
              <span style={{ position: 'relative', zIndex: 1, background: 'var(--surface)', padding: '2px 12px', fontSize: 11, fontWeight: 500, color: 'var(--muted)', borderRadius: 999, border: '1px solid var(--border)' }}>Today</span>
              <div style={{ position: 'absolute', top: '50%', left: 0, right: 0, height: 1, background: 'var(--border)', zIndex: 0 }} />
            </div>
          )}
          {messages.map(m => {
            const isAi = !!m.is_ai
            const mine = !isAi && m.sender_id === meId
            const name = isAi ? 'FlowAI' : senderName(m.sender_id)
            const reactionEntries = Object.entries(m.reactions || {}).filter(([, u]) => (u as string[]).length > 0)
            return (
              <div key={m.id} onMouseEnter={() => setHoverId(m.id)} onMouseLeave={() => setHoverId(null)} style={{ display: 'flex', gap: 10, padding: '5px 20px', background: hoverId === m.id ? 'var(--surface-2)' : 'transparent', position: 'relative' }}>
                {isAi ? (
                  <div style={{ width: 32, height: 32, borderRadius: 999, background: 'var(--ai-grad)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, marginTop: 2 }}>
                    <Icon name="sparkles" size={15} />
                  </div>
                ) : m.sender_id ? (
                  <button onClick={() => setProfileUserId(m.sender_id!)} title={`View ${name}'s profile`}
                    style={{ border: 'none', background: 'transparent', padding: 0, cursor: 'pointer', flexShrink: 0, marginTop: 2 }}>
                    <Avatar name={name} url={memberMap[m.sender_id]?.avatar_url} size="md" />
                  </button>
                ) : (
                  <Avatar name={name} url={null} size="md" style={{ flexShrink: 0, marginTop: 2 }} />
                )}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                    <span style={{ fontWeight: 600, fontSize: 13.5 }}>{mine ? 'You' : name}</span>
                    {isAi && <Badge kind="ai">AI</Badge>}
                    <span style={{ fontSize: 11.5, color: 'var(--muted)' }}>{timeOf(m.created_at)}</span>
                  </div>
                  {m.content && <MessageContent content={m.content} />}
                  {(m.attachments || []).length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 6 }}>
                      {(m.attachments || []).map((a, ai) => a.type === 'image' ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <a key={ai} href={a.url} target="_blank" rel="noreferrer"><img src={a.url} alt={a.name ?? 'image'} style={{ maxWidth: 280, maxHeight: 220, borderRadius: 10, border: '1px solid var(--border)', display: 'block' }} /></a>
                      ) : (
                        <a key={ai} href={a.url} target="_blank" rel="noreferrer" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 10px', borderRadius: 8, border: '1px solid var(--border)', fontSize: 12.5, color: 'var(--fg-2)' }}>
                          <Icon name="paperclip" size={12} /> {a.name ?? 'attachment'}
                        </a>
                      ))}
                    </div>
                  )}
                  {reactionEntries.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 6 }}>
                      {reactionEntries.map(([e, u]) => (
                        <button key={e} onClick={() => react(m, e)} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '2px 8px', borderRadius: 999, background: (u as string[]).includes(meId ?? '') ? 'var(--primary-soft)' : 'var(--surface)', border: '1px solid var(--border)', fontSize: 12, fontWeight: 500 }}>
                          {e}<span style={{ color: 'var(--muted)' }}>{(u as string[]).length}</span>
                        </button>
                      ))}
                    </div>
                  )}
                  {m.reply_count > 0 && (
                    <button onClick={() => openThread(m)} style={{ marginTop: 6, display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11.5, color: 'var(--info)', background: 'none', border: 'none', cursor: 'pointer', padding: 0, fontWeight: 500 }}>
                      <Icon name="msg" size={11} /> {m.reply_count} {m.reply_count === 1 ? 'reply' : 'replies'}
                    </button>
                  )}
                </div>
                {hoverId === m.id && (
                  <div style={{ position: 'absolute', top: -10, right: 24, display: 'flex', gap: 1, background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8, boxShadow: 'var(--shadow-md)', padding: 2 }}>
                    {EMOJIS.map(e => <button key={e} onClick={() => react(m, e)} style={{ width: 26, height: 26, borderRadius: 6, fontSize: 14 }}>{e}</button>)}
                    <button title="Reply in thread" onClick={() => openThread(m)} style={{ width: 26, height: 26, borderRadius: 6, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="msg" size={13} /></button>
                  </div>
                )}
              </div>
            )
          })}
          {/* AI summary appears as the newest item at the bottom of the thread. */}
          {channelSummary && (
            <div style={{ margin: '10px 20px 4px', padding: '14px 16px', borderRadius: 14, background: 'var(--ai-grad-soft)', border: '1px solid color-mix(in oklch, var(--primary) 20%, transparent)', position: 'relative', animation: 'slideInUp 200ms cubic-bezier(0.16,1,0.3,1)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                <div style={{ width: 28, height: 28, borderRadius: 8, background: 'var(--ai-grad)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="sparkles" size={13} style={{ color: 'white' }} /></div>
                <span style={{ fontWeight: 600, fontSize: 13, color: 'var(--primary)' }}>FlowAI Summary</span>
                <span style={{ fontSize: 11, color: 'var(--muted)' }}>· just now</span>
                <span style={{ marginLeft: 'auto', cursor: 'pointer', color: 'var(--muted)' }} onClick={() => setChannelSummary(null)}><Icon name="x" size={13} /></span>
              </div>
              <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 4 }}>
                {channelSummary.map((b, i) => (
                  <li key={i} style={{ display: 'flex', gap: 8, fontSize: 12.5, color: 'var(--fg-2)' }}><span style={{ color: 'var(--primary)', marginTop: 3 }}>•</span><span>{b}</span></li>
                ))}
              </ul>
            </div>
          )}
          {(summarizing || aiBusy) ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 20px', fontSize: 12, color: 'var(--primary)' }}>
              <span style={{ width: 20, height: 20, borderRadius: 6, background: 'var(--ai-grad)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <Icon name="sparkles" size={11} style={{ color: 'white' }} />
              </span>
              <span className="typing-dots" style={{ color: 'var(--primary)' }}><span /><span /><span /></span>
              <span><b>FlowAI</b> is {summarizing ? 'summarizing the channel' : 'thinking'}…</span>
            </div>
          ) : typing && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '4px 20px', fontSize: 12, color: 'var(--muted)' }}>
              <span className="typing-dots" style={{ color: 'var(--muted)' }}><span /><span /><span /></span>
              <span><b>{senderName(typing).split(' ')[0]}</b> is typing…</span>
            </div>
          )}
        </div>

        {active && (
          <div style={{ padding: '0 16px 16px', flexShrink: 0 }}>
            <input ref={fileRef} type="file" accept="image/*" style={{ display: 'none' }}
              onChange={e => { const f = e.target.files?.[0]; if (f) onAttach(f); e.currentTarget.value = '' }} />
            <ChatComposer
              key={active.id}
              placeholder={active.kind === 'dm' ? `Message ${activeLabel}` : `Message #${active.name}`}
              pending={pending}
              uploading={uploading}
              aiBusy={aiBusy}
              mentionItems={mentionItems}
              injectedContent={aiInject}
              onDraftChange={setDraftText}
              onSend={send}
              onTyping={onTyping}
              onTypingStop={onTypingStop}
              onAttach={() => fileRef.current?.click()}
              onRemovePending={i => setPending(p => p.filter((_, j) => j !== i))}
              onAiCompose={aiCompose}
            />
          </div>
        )}
      </div>

      {/* Thread panel */}
      {threadParent && (
        <div style={{ width: 340, borderLeft: '1px solid var(--border)', background: 'var(--surface)', display: 'flex', flexDirection: 'column', minHeight: 0, flexShrink: 0 }}>
          <div style={{ height: 52, padding: '0 16px', display: 'flex', alignItems: 'center', gap: 8, borderBottom: '1px solid var(--border)', flexShrink: 0 }}>
            <Icon name="msg" size={14} /><span style={{ fontWeight: 600, fontSize: 14 }}>Thread</span>
            <span style={{ flex: 1 }} />
            <button className="btn btn-ghost btn-icon btn-sm" onClick={() => setThreadParent(null)}><Icon name="x" size={13} /></button>
          </div>
          <div style={{ flex: 1, overflowY: 'auto', padding: '12px 14px' }}>
            {/* Parent */}
            <div style={{ display: 'flex', gap: 9, paddingBottom: 12, borderBottom: '1px solid var(--border)', marginBottom: 12 }}>
              <Avatar name={senderName(threadParent.sender_id)} url={threadParent.sender_id ? memberMap[threadParent.sender_id]?.avatar_url : null} size="md" style={{ flexShrink: 0 }} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 600 }}>{threadParent.sender_id === meId ? 'You' : senderName(threadParent.sender_id)}</div>
                <div style={{ fontSize: 13, lineHeight: 1.5, marginTop: 2 }}><MessageContent content={threadParent.content} /></div>
              </div>
            </div>
            {threadReplies.map(r => (
              <div key={r.id} style={{ display: 'flex', gap: 9, marginBottom: 12 }}>
                <Avatar name={senderName(r.sender_id)} url={r.sender_id ? memberMap[r.sender_id]?.avatar_url : null} size="md" style={{ flexShrink: 0 }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
                    <span style={{ fontSize: 12.5, fontWeight: 600 }}>{r.sender_id === meId ? 'You' : senderName(r.sender_id)}</span>
                    <span style={{ fontSize: 11, color: 'var(--muted)' }}>{timeOf(r.created_at)}</span>
                  </div>
                  <div style={{ fontSize: 13, lineHeight: 1.5, marginTop: 1 }}><MessageContent content={r.content} /></div>
                </div>
              </div>
            ))}
            {threadReplies.length === 0 && <div style={{ fontSize: 12.5, color: 'var(--muted)', textAlign: 'center', padding: 12 }}>No replies yet.</div>}
          </div>
          <div style={{ padding: '0 12px 12px', flexShrink: 0 }}>
            <div style={{ border: '1px solid var(--border-strong)', borderRadius: 10, background: 'var(--surface)', display: 'flex', alignItems: 'flex-end' }}>
              <textarea value={threadInput} onChange={e => setThreadInput(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendReply() } }}
                rows={1} placeholder="Reply…" style={{ flex: 1, padding: '9px 12px', fontSize: 13, background: 'transparent', resize: 'none', border: 0, outline: 'none' }} />
              <button className="btn btn-primary btn-sm" onClick={sendReply} disabled={!threadInput.trim()} style={{ margin: 6, height: 28 }}><Icon name="send" size={12} /></button>
            </div>
          </div>
        </div>
      )}

      {/* New channel modal */}
      {newChannelName !== null && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(9,9,11,0.4)', zIndex: 50, display: 'flex', alignItems: 'center', justifyContent: 'center' }} onClick={() => !creatingChannel && setNewChannelName(null)}>
          <div onClick={e => e.stopPropagation()} style={{ background: 'var(--surface)', borderRadius: 16, width: 420, boxShadow: 'var(--shadow-lg)', border: '1px solid var(--border)' }}>
            <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontWeight: 600, fontSize: 15 }}>Create a channel</span>
              <button className="btn btn-ghost btn-icon btn-sm" onClick={() => setNewChannelName(null)}><Icon name="x" size={14} /></button>
            </div>
            <div style={{ padding: '18px 20px' }}>
              <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--muted)', display: 'block', marginBottom: 6 }}>Channel name</label>
              <div className="input" style={{ height: 40, display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{ color: 'var(--muted-2)', fontSize: 15 }}>#</span>
                <input autoFocus value={newChannelName} onChange={e => setNewChannelName(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); submitNewChannel() } if (e.key === 'Escape') setNewChannelName(null) }}
                  placeholder="e.g. marketing" style={{ flex: 1, border: 0, outline: 'none', background: 'transparent', fontSize: 14 }} />
              </div>
              <p style={{ fontSize: 11.5, color: 'var(--muted-2)', marginTop: 8 }}>Names are lowercased and spaces become dashes.</p>
            </div>
            <div style={{ padding: '0 20px 18px', display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button className="btn btn-ghost btn-sm" onClick={() => setNewChannelName(null)} disabled={creatingChannel}>Cancel</button>
              <button className="btn btn-primary btn-sm" onClick={submitNewChannel} disabled={creatingChannel || !newChannelName.trim()} style={{ gap: 6 }}>
                {creatingChannel ? <span className="spinner" /> : <Icon name="plus" size={13} />} Create channel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Members modal */}
      {showMembers && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(9,9,11,0.4)', zIndex: 50, display: 'flex', alignItems: 'center', justifyContent: 'center' }} onClick={() => setShowMembers(false)}>
          <div onClick={e => e.stopPropagation()} style={{ background: 'var(--surface)', borderRadius: 16, width: 440, maxHeight: '80vh', display: 'flex', flexDirection: 'column', boxShadow: 'var(--shadow-lg)', border: '1px solid var(--border)' }}>
            <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontWeight: 600, fontSize: 15 }}>{activeLabel ? `#${activeLabel} members` : 'Members'}</span>
              <button className="btn btn-ghost btn-icon btn-sm" onClick={() => setShowMembers(false)}><Icon name="x" size={14} /></button>
            </div>
            <div style={{ overflowY: 'auto', padding: 8 }}>
              {members.map(m => {
                const isSelf = m.user_id === meId
                return (
                  <Dropdown key={m.user_id} width={190} trigger={({ toggle }) => (
                    <button onClick={toggle} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 10px', borderRadius: 8, width: '100%', border: 'none', background: 'transparent', cursor: 'pointer', textAlign: 'left' }}
                      onMouseEnter={e => ((e.currentTarget as HTMLElement).style.background = 'var(--surface-2)')}
                      onMouseLeave={e => ((e.currentTarget as HTMLElement).style.background = 'transparent')}>
                      <Avatar name={memberLabel(m)} url={m?.avatar_url} size="md" />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 13, fontWeight: 500 }}>{memberLabel(m)}{isSelf ? ' (you)' : ''}</div>
                        <div style={{ fontSize: 11.5, color: 'var(--muted)', textTransform: 'capitalize' }}>{m.role}</div>
                      </div>
                      <Icon name="chevron_d" size={13} style={{ color: 'var(--muted-2)' }} />
                    </button>
                  )}>
                    <MenuItem icon="user" label="View profile" onClick={() => { setShowMembers(false); setProfileUserId(m.user_id) }} />
                    {!isSelf && <MenuItem icon="msg" label="Message" onClick={() => { setShowMembers(false); startDM(m) }} />}
                  </Dropdown>
                )
              })}
            </div>
          </div>
        </div>
      )}

      {/* View-profile modal - opened from member rows and message avatars */}
      {profileUserId && wsId && (
        <MemberProfileModal userId={profileUserId} workspaceId={wsId} onClose={() => setProfileUserId(null)} onMessage={openDMByUserId} />
      )}
    </div>
  )
}
