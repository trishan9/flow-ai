import { apiClient } from '@/lib/api/http'

export interface GithubStatus {
  connected: boolean
  login?: string
  name?: string
  avatar_url?: string
  html_url?: string
  error?: string
  account_label?: string | null
}

export function githubDisconnect(): Promise<void> {
  return apiClient<void>('/github/connection', { method: 'DELETE' })
}

export interface Repo {
  id: number
  name: string
  full_name: string
  description: string | null
  private: boolean
  language: string | null
  stars: number
  forks: number
  open_issues: number
  default_branch: string
  html_url: string
  updated_at: string
}

export interface PullRequest {
  number: number
  title: string
  author: string | null
  author_avatar: string | null
  branch: string | null
  base: string | null
  state: string
  draft: boolean
  body: string | null
  html_url: string
  created_at: string
  updated_at: string
}

export interface Issue {
  number: number
  title: string
  author: string | null
  state: string
  comments: number
  labels: string[]
  html_url: string
  updated_at: string
}

export interface Branch {
  name: string
  protected: boolean
  sha: string | null
}

export interface ReviewIssue {
  severity: 'critical' | 'warning' | 'suggestion' | 'praise' | string
  file: string | null
  line: number | null
  title: string
  detail: string
  suggestion: string | null
}
export interface ReviewFile {
  path: string
  status: 'added' | 'modified' | 'removed' | 'renamed' | string
  additions: number
  deletions: number
  patch: string | null
}
export interface SecurityFinding {
  severity: 'critical' | 'high' | 'medium' | 'low' | 'info' | string
  category: string
  title: string
  detail: string
  file: string | null
  line: number | null
}
export interface PrReview {
  summary: string
  risk: 'low' | 'medium' | 'high' | string
  risk_reason: string
  score: number
  issues: ReviewIssue[]
  improvements: string[]
  recommendation: string
  security: SecurityFinding[]
  security_score: number
  files: ReviewFile[]
  files_reviewed: number
  additions: number
  deletions: number
  ai: boolean
  tokens: number
}

export interface PrFile {
  filename: string
  status: string
  additions: number
  deletions: number
  patch: string | null
}
export interface PrFilesResponse {
  files: PrFile[]
  additions: number
  deletions: number
  changed_files: number
}

export interface RepoSummary {
  summary: string
  stack: string[]
  highlights: string[]
  health: string
  stars: number
  forks: number
  open_issues: number
  language: string | null
  languages: Record<string, number>
  license: string | null
  topics: string[]
  ai: boolean
  tokens: number
}

/** Fetch the PR diff and generate a structured AI code review. Metered against
 *  the workspace's AI credits. */
export const githubReviewPr = (repo: string, number: number, workspaceId: string) =>
  apiClient<PrReview>(
    `/github/pulls/${number}/review?repo=${encodeURIComponent(repo)}&workspace_id=${workspaceId}`,
  )

/** The PR's changed files + unified diffs, no AI - for the immediate diff view. */
export const githubPrFiles = (repo: string, number: number) =>
  apiClient<PrFilesResponse>(`/github/pulls/${number}/files?repo=${encodeURIComponent(repo)}`)

/** An AI overview of a repository (metered). */
export const githubRepoSummary = (repo: string, workspaceId: string) =>
  apiClient<RepoSummary>(`/github/repo-summary?repo=${encodeURIComponent(repo)}&workspace_id=${workspaceId}`)

export const githubStatus = () => apiClient<GithubStatus>('/github/status')
export const githubRepos = () => apiClient<Repo[]>('/github/repos')
export const githubPulls = (repo: string) => apiClient<PullRequest[]>(`/github/pulls?repo=${encodeURIComponent(repo)}`)
export const githubIssues = (repo: string) => apiClient<Issue[]>(`/github/issues?repo=${encodeURIComponent(repo)}`)
export const githubBranches = (repo: string) => apiClient<Branch[]>(`/github/branches?repo=${encodeURIComponent(repo)}`)

// Full-page navigation target that starts the GitHub "connect" OAuth flow and
// returns to `next` afterwards (proxied to the backend via the /api rewrite).
export const githubConnectUrl = (next: string) => `/api/v1/oauth/github/connect?next=${encodeURIComponent(next)}`
