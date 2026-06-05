'use client'

// "Link a GitHub pull request" - lists REAL open/closed PRs from the repos the
// user picked on the GitHub page and attaches the chosen one to the task.

import React from 'react'
import { Icon, Avatar } from '@/components/flowai/primitives'
import { useModal, useToast } from '@/components/flowai/overlays'
import { Select } from '@/components/ui/Select'
import { githubPulls, githubRepos, githubStatus, githubConnectUrl, type PullRequest } from '@/lib/api/github'
import { addTaskLink, type Task } from '@/lib/api/tasks'

const selKey = (login?: string) => `flowai:gh-repos:${login ?? 'me'}`
function loadSelected(login?: string): string[] {
  try { return JSON.parse(localStorage.getItem(selKey(login)) || '[]') } catch { return [] }
}

const prState = (pr: PullRequest) =>
  pr.draft ? { label: 'Draft', color: '#64748b', bg: '#f4f6f8' }
    : pr.state === 'open' ? { label: 'Open', color: '#16a34a', bg: '#f0fdf4' }
      : { label: 'Merged', color: '#8b5cf6', bg: 'var(--violet-soft)' }

export function LinkPrModal({ task, onLinked }: { task: Task; onLinked: (t: Task) => void }) {
  const { close } = useModal()
  const { push } = useToast()
  const [repos, setRepos] = React.useState<string[]>([])
  const [repo, setRepo] = React.useState('')
  const [pulls, setPulls] = React.useState<PullRequest[] | null>(null)
  const [connected, setConnected] = React.useState<boolean | null>(null)
  const [q, setQ] = React.useState('')
  const [busy, setBusy] = React.useState<number | null>(null)

  React.useEffect(() => {
    let alive = true
    githubStatus().then(async s => {
      if (!alive) return
      setConnected(s.connected)
      if (!s.connected) return
      // Prefer the repos the user already picked; fall back to their full list.
      let list = loadSelected(s.login ?? undefined)
      if (list.length === 0) {
        try { list = (await githubRepos()).slice(0, 30).map(r => r.full_name) } catch { list = [] }
      }
      if (!alive) return
      setRepos(list)
      setRepo(prev => prev || list[0] || '')
    }).catch(() => setConnected(false))
    return () => { alive = false }
  }, [])

  React.useEffect(() => {
    if (!repo) return
    setPulls(null)
    let alive = true
    githubPulls(repo).then(p => { if (alive) setPulls(p) }).catch(() => { if (alive) setPulls([]) })
    return () => { alive = false }
  }, [repo])

  const link = async (pr: PullRequest) => {
    setBusy(pr.number)
    try {
      const updated = await addTaskLink(task.id, {
        kind: 'github_pr', url: pr.html_url, title: pr.title, number: pr.number,
        repo, state: pr.draft ? 'draft' : pr.state, author: pr.author,
      })
      onLinked(updated)
      push({ kind: 'success', title: `Linked #${pr.number}`, msg: pr.title })
      close()
    } catch (e) {
      push({ kind: 'danger', title: 'Could not link PR', msg: e instanceof Error ? e.message : undefined })
    } finally { setBusy(null) }
  }

  const filtered = (pulls ?? []).filter(p =>
    !q.trim() || p.title.toLowerCase().includes(q.toLowerCase()) || String(p.number).includes(q.trim()))

  return (
    <div className="modal" style={{ width: 620 }}>
      <div className="modal-header">
        <div style={{ width: 36, height: 36, borderRadius: 999, background: 'var(--surface-2)', color: 'var(--fg)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="pr" size={16} /></div>
        <div>
          <h3 className="modal-title">Link a pull request</h3>
          <div className="modal-sub">Attach real GitHub work to “{task.name}”.</div>
        </div>
      </div>

      <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12, minHeight: 260 }}>
        {connected === false && (
          <div style={{ textAlign: 'center', padding: '32px 16px' }}>
            <Icon name="github" size={26} style={{ color: 'var(--muted-2)', marginBottom: 10 }} />
            <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 6 }}>GitHub isn’t connected</div>
            <div style={{ fontSize: 13, color: 'var(--muted)', marginBottom: 16 }}>Connect GitHub to browse and link pull requests.</div>
            <a className="btn btn-primary btn-sm" style={{ textDecoration: 'none' }} href={githubConnectUrl(window.location.pathname)}>
              <Icon name="github" size={13} /> Connect GitHub
            </a>
          </div>
        )}

        {connected && repos.length === 0 && (
          <div style={{ textAlign: 'center', padding: '32px 16px', color: 'var(--muted)', fontSize: 13 }}>
            No repositories available on your GitHub account.
          </div>
        )}

        {connected && repos.length > 0 && (
          <>
            <div style={{ display: 'flex', gap: 8 }}>
              <div style={{ width: 260 }}>
                <Select value={repo} onChange={setRepo} ariaLabel="Repository" searchable={repos.length > 8}
                  options={repos.map(r => ({ value: r, label: r }))} />
              </div>
              <div className="input" style={{ flex: 1, height: 36, padding: '0 10px' }}>
                <Icon name="search" size={13} style={{ color: 'var(--muted-2)', marginRight: 7 }} />
                <input value={q} onChange={e => setQ(e.target.value)} placeholder="Filter by title or #number…" style={{ fontSize: 13 }} />
              </div>
            </div>

            <div style={{ border: '1px solid var(--border)', borderRadius: 10, maxHeight: 320, overflowY: 'auto' }}>
              {pulls === null && (
                <div style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {[0, 1, 2].map(i => <div key={i} className="skeleton" style={{ height: 34, borderRadius: 8 }} />)}
                </div>
              )}
              {pulls?.length === 0 && (
                <div style={{ padding: '28px 16px', textAlign: 'center', color: 'var(--muted)', fontSize: 13 }}>No pull requests in {repo}.</div>
              )}
              {filtered.map((pr, i) => {
                const st = prState(pr)
                return (
                  <button key={pr.number} onClick={() => link(pr)} disabled={busy !== null}
                    style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', textAlign: 'left', padding: '10px 12px', background: 'transparent', border: 0, borderTop: i ? '1px solid var(--border)' : undefined, cursor: 'pointer' }}
                    onMouseEnter={e => { (e.currentTarget as HTMLButtonElement).style.background = 'var(--surface-2)' }}
                    onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.background = 'transparent' }}>
                    <span className="mono" style={{ fontSize: 11.5, color: 'var(--muted-2)', flexShrink: 0 }}>#{pr.number}</span>
                    <span style={{ flex: 1, minWidth: 0, fontSize: 13, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{pr.title}</span>
                    {pr.author && <Avatar name={pr.author} size="sm" style={{ width: 20, height: 20, fontSize: 9 }} />}
                    <span style={{ fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 999, background: st.bg, color: st.color, flexShrink: 0 }}>{st.label}</span>
                    {busy === pr.number && <span className="spinner" />}
                  </button>
                )
              })}
            </div>
          </>
        )}
      </div>

      <div className="modal-footer">
        <button className="btn btn-sm" onClick={close}>Close</button>
      </div>
    </div>
  )
}
