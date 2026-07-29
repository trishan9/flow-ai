import { apiClient } from '@/lib/api/http'

export interface Channel {
  id: string
  name: string
  description: string | null
  is_private: boolean
  kind: string
  workspace_id: string
  created_at: string
  dm_user_id?: string | null
  dm_name?: string | null
}

export interface Attachment { url: string; name?: string | null; type?: string }

export interface ChatMessage {
  id: string
  content: string
  channel_id: string
  sender_id: string | null
  thread_parent_id: string | null
  reactions: Record<string, string[]>
  attachments: Attachment[]
  reply_count: number
  is_ai?: boolean
  created_at: string
}

export function listChannels(workspaceId: string): Promise<Channel[]> {
  return apiClient<Channel[]>(`/chat/channels?workspace_id=${workspaceId}`)
}

export function createChannel(workspaceId: string, data: { name: string; description?: string; is_private?: boolean }): Promise<Channel> {
  return apiClient<Channel>(`/chat/channels?workspace_id=${workspaceId}`, {
    method: 'POST',
    body: JSON.stringify(data),
  })
}

export function listMessages(channelId: string, opts: { before?: string; limit?: number } = {}): Promise<ChatMessage[]> {
  const usp = new URLSearchParams()
  if (opts.before) usp.set('before', opts.before)
  if (opts.limit) usp.set('limit', String(opts.limit))
  const q = usp.toString()
  return apiClient<ChatMessage[]>(`/chat/channels/${channelId}/messages${q ? `?${q}` : ''}`)
}

export function sendMessage(channelId: string, content: string, attachments: Attachment[] = [], threadParentId?: string): Promise<ChatMessage> {
  return apiClient<ChatMessage>(`/chat/channels/${channelId}/messages`, {
    method: 'POST',
    body: JSON.stringify({ content, attachments, thread_parent_id: threadParentId ?? null }),
  })
}

export function listDMs(workspaceId: string): Promise<Channel[]> {
  return apiClient<Channel[]>(`/chat/dms?workspace_id=${workspaceId}`)
}

export function openDM(workspaceId: string, userId: string): Promise<Channel> {
  return apiClient<Channel>(`/chat/dm?workspace_id=${workspaceId}`, {
    method: 'POST',
    body: JSON.stringify({ user_id: userId }),
  })
}

export function listReplies(channelId: string, messageId: string): Promise<ChatMessage[]> {
  return apiClient<ChatMessage[]>(`/chat/channels/${channelId}/messages/${messageId}/replies`)
}

export function toggleReaction(channelId: string, messageId: string, emoji: string): Promise<ChatMessage> {
  return apiClient<ChatMessage>(`/chat/channels/${channelId}/messages/${messageId}/reactions`, {
    method: 'POST',
    body: JSON.stringify({ emoji }),
  })
}

export function getWsToken(): Promise<{ token: string }> {
  return apiClient<{ token: string }>('/auth/ws-token')
}

export function wsUrl(channelId: string, token: string): string {
  // The chat WebSocket connects directly to the backend (the `/ws` path is not
  // proxied by Next's rewrites). Prefer NEXT_PUBLIC_WS_URL; the fallback matches
  // the backend's port (8002) so chat/typing/presence still work if it's unset.
  const base = process.env.NEXT_PUBLIC_WS_URL ?? `ws://${typeof window !== 'undefined' ? window.location.hostname : 'localhost'}:8002/ws`
  return `${base}/chat/${channelId}?token=${encodeURIComponent(token)}`
}

/** Ask FlowAI to answer in-channel (triggered by an @FlowAI mention). */
export function aiReply(channelId: string, prompt: string, threadParentId?: string): Promise<ChatMessage> {
  return apiClient<ChatMessage>(`/chat/channels/${channelId}/ai-reply`, {
    method: 'POST',
    body: JSON.stringify({ prompt, thread_parent_id: threadParentId ?? null }),
  })
}
