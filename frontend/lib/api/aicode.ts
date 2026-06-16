import { apiClient, refreshSession } from '@/lib/api/http'

// AI code-editor operations: inline completion (ghost text) and inline
// selection edit (Cmd+K). Both hit the workspace-metered AI endpoints.

export function codeComplete(
  workspaceId: string, language: string, prefix: string, suffix: string, signal?: AbortSignal,
): Promise<{ completion: string }> {
  return apiClient<{ completion: string }>('/ai/code/complete', {
    method: 'POST',
    body: JSON.stringify({ workspace_id: workspaceId, language, prefix, suffix }),
    signal,
  })
}

export function codeEditSelection(
  workspaceId: string, language: string, selection: string, instruction: string, fileContent: string,
): Promise<{ code: string }> {
  return apiClient<{ code: string }>('/ai/code/edit-selection', {
    method: 'POST',
    body: JSON.stringify({ workspace_id: workspaceId, language, selection, instruction, file_content: fileContent }),
  })
}

// ── App builder: live Next.js sandboxes (E2B) ────────────────────────────────
// The agent writes files into a running Next.js + shadcn sandbox; assistant
// messages carry a "fragment" (preview URL + the file map it wrote).

export type FileCollection = Record<string, string>

export interface CodeMessage {
  id: string
  role: 'USER' | 'ASSISTANT' | string
  content: string
  status: 'pending' | 'done' | 'error' | string
  fragment_title: string | null
  sandbox_url: string | null
  files: FileCollection
  created_at: string
}

export interface CodeProjectSummary {
  id: string
  name: string
  sandbox_id: string | null
  created_at: string
  updated_at: string | null
}

export interface CodeProjectDetail extends CodeProjectSummary {
  messages: CodeMessage[]
}

export interface SandboxStatus {
  enabled: boolean
  template: string
  model: string
  reason: string | null
}

export const sandboxStatus = () => apiClient<SandboxStatus>('/aicode/status')

export const listCodeProjects = (workspaceId: string) =>
  apiClient<CodeProjectSummary[]>(`/aicode/projects?workspace_id=${workspaceId}`)

export const getCodeProject = (id: string) => apiClient<CodeProjectDetail>(`/aicode/projects/${id}`)

export const createCodeProject = (workspaceId: string, prompt: string, name?: string) =>
  apiClient<CodeProjectDetail>(`/aicode/projects?workspace_id=${workspaceId}`, {
    method: 'POST',
    body: JSON.stringify({ prompt, name }),
  })

export const sendCodeMessage = (projectId: string, content: string) =>
  apiClient<CodeProjectDetail>(`/aicode/projects/${projectId}/messages`, {
    method: 'POST',
    body: JSON.stringify({ content }),
  })

export const deleteCodeProject = (id: string) =>
  apiClient<void>(`/aicode/projects/${id}`, { method: 'DELETE' })

/** Zip of the entire generated codebase (minus node_modules/.next), read live
 *  from the sandbox - not just the files the agent happened to write. */
export async function downloadCodebase(projectId: string): Promise<Blob> {
  const send = () => fetch(`/api/v1/aicode/projects/${projectId}/download`, { credentials: 'include' })
  let res = await send()
  if (res.status === 401) { const ok = await refreshSession(); if (ok) res = await send() }
  if (!res.ok) {
    let msg = 'Download failed'
    try { const j = await res.json(); msg = j?.detail ?? msg } catch { /* non-JSON */ }
    throw new Error(msg)
  }
  return res.blob()
}

export interface GithubExportResult { full_name: string; html_url: string; files: number; branch: string }

/** Create a brand-new GitHub repo from the generated codebase (one commit). */
export const exportToGithub = (projectId: string, repoName: string, isPrivate: boolean) =>
  apiClient<GithubExportResult>(`/aicode/projects/${projectId}/export/github`, {
    method: 'POST',
    body: JSON.stringify({ repo_name: repoName, private: isPrivate }),
  })

// Kodr's convertFilesToTreeItems - turns a flat path map into a nested tree.
export type TreeItem = string | [string, ...TreeItem[]]

export function convertFilesToTreeItems(files: FileCollection): TreeItem[] {
  type TreeNode = { [key: string]: TreeNode | null }
  const tree: TreeNode = {}
  for (const filePath of Object.keys(files).sort()) {
    const parts = filePath.split('/')
    let current = tree
    for (let i = 0; i < parts.length - 1; i++) {
      const part = parts[i]
      if (!current[part]) current[part] = {}
      current = current[part] as TreeNode
    }
    current[parts[parts.length - 1]] = null
  }
  const convertNode = (node: TreeNode): TreeItem[] => {
    const children: TreeItem[] = []
    for (const [key, value] of Object.entries(node)) {
      if (value === null) children.push(key)
      else children.push([key, ...convertNode(value)])
    }
    return children
  }
  return convertNode(tree)
}
