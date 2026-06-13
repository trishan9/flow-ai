import { apiClient } from '@/lib/api/http'

export interface BriefingItem { icon: string; color: string; text: string; actions: string[] }
export interface Briefing {
  headline: string
  subtitle: string
  items: BriefingItem[]
  events_scanned: number
  model: string
  tokens: number
  processing_ms: number
  ai: boolean
}

export function getBriefing(workspaceId: string): Promise<Briefing> {
  return apiClient<Briefing>(`/ai/briefing?workspace_id=${workspaceId}`)
}

export interface AskResult { answer: string; ai: boolean }
export function askAI(workspaceId: string, question: string): Promise<AskResult> {
  return apiClient<AskResult>('/ai/ask', {
    method: 'POST',
    body: JSON.stringify({ workspace_id: workspaceId, question }),
  })
}

export interface AppBuildResult { files: Record<string, string>; note: string }
export function appBuild(workspaceId: string, prompt: string, files?: Record<string, string>): Promise<AppBuildResult> {
  return apiClient<AppBuildResult>('/ai/app-build', {
    method: 'POST',
    body: JSON.stringify({ workspace_id: workspaceId, prompt, files: files ?? null }),
  })
}

export interface MeetingSummary {
  summary: string
  action_items: { task?: string; assignee?: string; priority?: string }[]
  decisions: { title?: string; category?: string; rationale?: string }[]
}

export function summarizeMeeting(transcript: string, workspaceId?: string): Promise<MeetingSummary> {
  return apiClient<MeetingSummary>('/ai/meetings/summarize', {
    method: 'POST',
    body: JSON.stringify({ transcript, workspace_id: workspaceId }),
  })
}

export type DesignNodeType =
  | 'frame' | 'rect' | 'card' | 'text' | 'heading' | 'button' | 'input'
  | 'image' | 'badge' | 'avatar' | 'chart' | 'divider'

export interface DesignNode {
  id: string
  type: DesignNodeType
  name?: string | null
  group?: string | null
  x: number
  y: number
  w: number
  h: number
  text?: string | null
  bg?: string | null
  color?: string | null
  radius?: number
  fontSize?: number | null
  fontWeight?: number | null
}

export interface DesignSpec {
  title: string
  style: string
  width: number
  height: number
  nodes: DesignNode[]
  placeholder: boolean
}

/** Returns an editable design spec (movable layers), not a flat image. */
export function generateDesign(prompt: string, style: string, colors: string[] = [], workspaceId?: string): Promise<DesignSpec> {
  return apiClient<DesignSpec>('/ai/design/generate', {
    method: 'POST',
    body: JSON.stringify({ prompt, style, colors, workspace_id: workspaceId }),
  })
}

export type DeckLayout =
  | 'hero' | 'split' | 'stats' | 'team' | 'quote' | 'timeline' | 'comparison' | 'agenda' | 'closing'

export interface DeckLink { label: string; url: string }

export interface DeckSlide {
  t: string
  sub: string
  layout: DeckLayout | string
  stats?: { value: string; label: string }[]
  bullets?: string[]
  links?: DeckLink[]
  note?: string
  image?: string | null // data URL, shown in the split layout's panel
}

export interface Deck {
  title: string
  slides: DeckSlide[]
  placeholder: boolean
}

/** Generate a slide-deck outline; slides=null lets the model pick 8-12. */
export function generateDeck(
  prompt: string, theme: string, slides: number | null, workspaceId: string,
  opts: { audience?: string; tone?: string } = {},
): Promise<Deck> {
  return apiClient<Deck>('/ai/design/deck', {
    method: 'POST',
    body: JSON.stringify({ prompt, theme, slides, workspace_id: workspaceId, audience: opts.audience, tone: opts.tone }),
  })
}

/** Conversationally edit an existing design spec; returns the full updated spec. */
export function editDesign(spec: DesignSpec, instruction: string, workspaceId: string): Promise<DesignSpec> {
  return apiClient<DesignSpec>('/ai/design/edit', {
    method: 'POST',
    body: JSON.stringify({ spec, instruction, workspace_id: workspaceId }),
  })
}

/** Conversationally edit an existing deck; returns the full updated deck. */
export function editDeck(deck: Deck, instruction: string, workspaceId: string): Promise<Deck> {
  return apiClient<Deck>('/ai/design/deck/edit', {
    method: 'POST',
    body: JSON.stringify({ deck, instruction, workspace_id: workspaceId }),
  })
}

// Streaming endpoints (use streamSSE from lib/api/stream):
//   POST /ai/code/chat      { messages, file_content, file_name }
//   POST /ai/content/generate { type, topic, tone, length, keywords, audience }
//   POST /ai/docs/edit      { text, instruction }
