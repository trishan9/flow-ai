'use client'

// GitHub - real repos, PRs, issues and branches, with:
//  • a repo-selection step (you pick which repos to work with, not all at once)
//  • per-repo AI summaries
//  • a real GitHub-style line-by-line diff viewer that loads WITHOUT AI
//  • an on-demand AI review that anchors line comments INTO the diff
//  • a dedicated security scan and PR insight charts.

import React from 'react'
import { usePathname } from 'next/navigation'
import { Icon, Avatar, Badge } from '@/components/flowai/primitives'
import { Brand } from '@/components/flowai/brand-logos'
import { useToast, useModal } from '@/components/flowai/overlays'
import { ConfirmDialog } from '@/components/flowai/modals'
import { Select } from '@/components/ui/Select'
import { BarList, RatioDonut } from '@/components/flowai/charts'
import { useWorkspace } from '@/contexts/workspace-context'
import {
  githubStatus, githubRepos, githubPulls, githubIssues, githubBranches,
  githubReviewPr, githubPrFiles, githubRepoSummary, githubDisconnect, githubConnectUrl,
  type GithubStatus, type Repo, type PullRequest, type Issue, type Branch,
  type PrReview, type ReviewIssue, type SecurityFinding, type PrFile, type RepoSummary,
} from '@/lib/api/github'

type TabId = 'reviews' | 'insights' | 'repos' | 'issues' | 'branches'

const STATUS_COLORS: Record<string, string> = { open: '#16a34a', closed: '#ef4444', merged: '#7c3aed' }
const STATUS_BADGE: Record<string, string> = { open: 'success', closed: 'danger', merged: 'violet' }
const RISK_KIND: Record<string, string> = { low: 'success', medium: 'warning', high: 'danger' }
const REC_KIND: Record<string, string> = {
  approve: 'success', 'approve with nits': 'info', 'request changes': 'danger', 'needs discussion': 'warning',
}
const SEVERITY_CONFIG: Record<string, { color: string; bg: string; label: string; icon: string }> = {
  critical: { color: 'var(--danger)', bg: 'rgba(185,28,28,0.1)', label: 'Critical', icon: 'alert' },
  warning: { color: 'var(--warning)', bg: 'rgba(180,83,9,0.1)', label: 'Warning', icon: 'alert' },
  suggestion: { color: '#2563eb', bg: 'rgba(37,99,235,0.1)', label: 'Suggestion', icon: 'info' },
  praise: { color: 'var(--primary)', bg: 'rgba(21,128,61,0.1)', label: 'Praise', icon: 'check' },
}
const SEC_SEV: Record<string, { color: string; bg: string; label: string }> = {
  critical: { color: 'var(--danger)', bg: 'rgba(185,28,28,0.1)', label: 'Critical' },
  high: { color: '#dc2626', bg: 'rgba(220,38,38,0.1)', label: 'High' },
  medium: { color: 'var(--warning)', bg: 'rgba(180,83,9,0.1)', label: 'Medium' },
  low: { color: '#2563eb', bg: 'rgba(37,99,235,0.1)', label: 'Low' },
  info: { color: 'var(--muted)', bg: 'rgba(106,117,112,0.1)', label: 'Info' },
}
const FILE_STATUS: Record<string, { color: string; letter: string }> = {
  added: { color: '#16a34a', letter: 'A' }, modified: { color: 'var(--warning)', letter: 'M' },
  removed: { color: '#ef4444', letter: 'D' }, renamed: { color: '#2563eb', letter: 'R' },
}
const LANG_COLORS: Record<string, string> = {
  TypeScript: '#3178c6', JavaScript: '#f1e05a', Python: '#3572A5', Go: '#00ADD8', Rust: '#dea584',
  Java: '#b07219', 'C++': '#f34b7d', C: '#555555', Ruby: '#701516', PHP: '#4F5D95', HTML: '#e34c26',
  CSS: '#563d7c', Shell: '#89e051', Vue: '#41b883', Swift: '#F05138', Kotlin: '#A97BFF', Dart: '#00B4AB',
}
const langColor = (l: string) => LANG_COLORS[l] ?? '#94a3b8'

const timeAgo = (iso: string): string => {
  const diff = Date.now() - new Date(iso).getTime()
  const m = Math.floor(diff / 60000)
  if (m < 60) return `${Math.max(m, 1)}m`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}h`
  return `${Math.floor(h / 24)}d`
}

// ── Selected-repos persistence (per GitHub login) ────────────────────────────
const selKey = (login?: string) => `flowai:gh-repos:${login ?? 'me'}`
function loadSelected(login?: string): string[] {
  try { return JSON.parse(localStorage.getItem(selKey(login)) || '[]') } catch { return [] }
}
function saveSelected(login: string | undefined, repos: string[]) {
  try { localStorage.setItem(selKey(login), JSON.stringify(repos)) } catch { /* private mode */ }
}

// ── Diff parsing ─────────────────────────────────────────────────────────────
type DiffLine = { type: 'ctx' | 'add' | 'del' | 'hunk'; text: string; oldNo: number | null; newNo: number | null }

function parsePatch(patch: string): DiffLine[] {
  const out: DiffLine[] = []
  let oldNo = 0, newNo = 0
  for (const raw of patch.split('\n')) {
    if (raw.startsWith('@@')) {
      const m = /@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(raw)
      if (m) { oldNo = parseInt(m[1], 10); newNo = parseInt(m[2], 10) }
      out.push({ type: 'hunk', text: raw, oldNo: null, newNo: null })
      continue
    }
    if (raw.startsWith('+')) { out.push({ type: 'add', text: raw.slice(1), oldNo: null, newNo: newNo++ }) }
    else if (raw.startsWith('-')) { out.push({ type: 'del', text: raw.slice(1), oldNo: oldNo++, newNo: null }) }
    else if (raw.startsWith('\\')) { /* "no newline at end of file" */ }
    else { out.push({ type: 'ctx', text: raw.slice(1), oldNo: oldNo++, newNo: newNo++ }) }
  }
  return out
}

// ── Score gauge ──────────────────────────────────────────────────────────────
function ScoreMeter({ score, label = 'review' }: { score: number; label?: string }) {
  const r = 30, c = 2 * Math.PI * r
  const color = score >= 85 ? 'var(--primary)' : score >= 65 ? 'var(--warning)' : 'var(--danger)'
  return (
    <div style={{ position: 'relative', width: 76, height: 76, flexShrink: 0 }}>
      <svg width={76} height={76} style={{ transform: 'rotate(-90deg)' }}>
        <circle cx={38} cy={38} r={r} fill="none" stroke="var(--surface-2)" strokeWidth={7} />
        <circle cx={38} cy={38} r={r} fill="none" stroke={color} strokeWidth={7} strokeLinecap="round"
          strokeDasharray={`${(score / 100) * c} ${c}`} style={{ transition: 'stroke-dasharray 400ms' }} />
      </svg>
      <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
        <div className="mono" style={{ fontSize: 19, fontWeight: 700, color }}>{score}</div>
        <div style={{ fontSize: 9, color: 'var(--muted)' }}>{label}</div>
      </div>
    </div>
  )
}

// ── Diff file (line-by-line, with optional inline AI comments) ───────────────
function DiffFile({ file, comments }: { file: PrFile; comments: ReviewIssue[] }) {
  const [open, setOpen] = React.useState(true)
  const st = FILE_STATUS[file.status] ?? FILE_STATUS.modified
  const lines = React.useMemo(() => (file.patch ? parsePatch(file.patch) : []), [file.patch])
  // AI comments keyed by the NEW-file line they reference.
  const byLine = React.useMemo(() => {
    const m = new Map<number, ReviewIssue[]>()
    for (const c of comments) if (c.line != null) { const a = m.get(c.line) ?? []; a.push(c); m.set(c.line, a) }
    return m
  }, [comments])

  return (
    <div style={{ border: '1px solid var(--border)', borderRadius: 10, overflow: 'hidden', background: 'var(--surface)' }}>
      <button onClick={() => setOpen(o => !o)}
        style={{ display: 'flex', alignItems: 'center', gap: 9, width: '100%', padding: '9px 12px', background: 'var(--surface-2)', borderBottom: open ? '1px solid var(--border)' : 'none', textAlign: 'left', cursor: 'pointer' }}>
        <Icon name={open ? 'chevron_d' : 'chevron_r'} size={12} style={{ color: 'var(--muted)' }} />
        <span style={{ width: 16, height: 16, borderRadius: 4, background: st.color, color: '#fff', fontSize: 10, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>{st.letter}</span>
        <span className="mono" style={{ fontSize: 12.5, fontWeight: 500, flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{file.filename}</span>
        {comments.length > 0 && <Badge kind="ai">{comments.length} AI</Badge>}
        <span className="mono" style={{ fontSize: 11, color: '#16a34a' }}>+{file.additions}</span>
        <span className="mono" style={{ fontSize: 11, color: '#ef4444' }}>-{file.deletions}</span>
      </button>

      {open && (
        file.patch ? (
          <div style={{ overflowX: 'auto', fontFamily: 'var(--font-mono)', fontSize: 12, lineHeight: '19px' }}>
            {lines.map((ln, i) => {
              if (ln.type === 'hunk') {
                return <div key={i} style={{ padding: '2px 10px', background: 'color-mix(in oklch, #2563eb 8%, var(--surface))', color: '#2563eb', fontSize: 11, whiteSpace: 'pre' }}>{ln.text}</div>
              }
              const bg = ln.type === 'add' ? 'color-mix(in oklch, #16a34a 10%, var(--surface))'
                : ln.type === 'del' ? 'color-mix(in oklch, #ef4444 10%, var(--surface))' : 'var(--surface)'
              const marker = ln.type === 'add' ? '+' : ln.type === 'del' ? '-' : ' '
              const markerColor = ln.type === 'add' ? '#16a34a' : ln.type === 'del' ? '#ef4444' : 'transparent'
              const lineComments = ln.type !== 'del' && ln.newNo != null ? byLine.get(ln.newNo) : undefined
              return (
                <React.Fragment key={i}>
                  <div style={{ display: 'flex', background: bg, minWidth: 'max-content' }}>
                    <span style={{ width: 40, textAlign: 'right', padding: '0 6px', color: 'var(--muted-2)', userSelect: 'none', flexShrink: 0 }}>{ln.oldNo ?? ''}</span>
                    <span style={{ width: 40, textAlign: 'right', padding: '0 6px', color: 'var(--muted-2)', userSelect: 'none', flexShrink: 0, borderRight: '1px solid var(--border)' }}>{ln.newNo ?? ''}</span>
                    <span style={{ width: 16, textAlign: 'center', color: markerColor, flexShrink: 0 }}>{marker}</span>
                    <span style={{ padding: '0 8px 0 2px', whiteSpace: 'pre', color: 'var(--fg)' }}>{ln.text || ' '}</span>
                  </div>
                  {lineComments?.map((c, ci) => <InlineComment key={ci} c={c} />)}
                </React.Fragment>
              )
            })}
          </div>
        ) : (
          <div style={{ padding: '14px 16px', fontSize: 12.5, color: 'var(--muted)' }}>
            Binary file or diff too large to display.
          </div>
        )
      )}
    </div>
  )
}

function InlineComment({ c }: { c: ReviewIssue }) {
  const cfg = SEVERITY_CONFIG[c.severity] ?? SEVERITY_CONFIG.suggestion
  return (
    <div style={{ margin: '4px 8px 4px 96px', border: `1px solid ${cfg.color}`, borderRadius: 8, overflow: 'hidden', fontFamily: 'inherit' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '7px 10px', background: cfg.bg }}>
        <div style={{ width: 18, height: 18, borderRadius: 5, background: 'var(--ai-grad)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}><Icon name="sparkles" size={9} /></div>
        <span style={{ fontSize: 11, fontWeight: 700, color: cfg.color }}>{cfg.label}</span>
        <span style={{ fontSize: 12.5, fontWeight: 600 }}>{c.title}</span>
      </div>
      <div style={{ padding: '8px 12px', fontSize: 12.5, lineHeight: 1.55, color: 'var(--fg-2)' }}>
        {c.detail}
        {c.suggestion && (
          <pre style={{ margin: '8px 0 0', padding: 10, borderRadius: 6, background: '#0e1116', color: '#e6edf3', fontSize: 11.5, overflowX: 'auto' }}>{c.suggestion}</pre>
        )}
      </div>
    </div>
  )
}

// ── Repo summary card ────────────────────────────────────────────────────────
function RepoSummaryCard({ repo, wsId }: { repo: Repo; wsId: string | undefined }) {
  const { push } = useToast()
  const cacheRef = React.useRef<Record<string, RepoSummary>>({})
  const [summary, setSummary] = React.useState<RepoSummary | null>(null)
  const [busy, setBusy] = React.useState(false)

  React.useEffect(() => { setSummary(cacheRef.current[repo.full_name] ?? null) }, [repo.full_name])

  const run = async () => {
    if (!wsId || busy) return
    setBusy(true)
    try {
      const s = await githubRepoSummary(repo.full_name, wsId)
      cacheRef.current[repo.full_name] = s
      setSummary(s)
    } catch (e) { push({ kind: 'danger', title: 'Could not summarize repo', msg: e instanceof Error ? e.message : undefined }) }
    finally { setBusy(false) }
  }

  return (
    <div className="card" style={{ padding: 18 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12, flexWrap: 'wrap' }}>
        <Icon name="folder" size={16} style={{ color: 'var(--muted)' }} />
        <span style={{ fontSize: 15, fontWeight: 600 }}>{repo.full_name}</span>
        {repo.private ? <Badge kind="soft"><Icon name="lock" size={9} /> Private</Badge> : <Badge kind="success">Public</Badge>}
        <span className="spacer" />
        <div style={{ display: 'flex', gap: 14, fontSize: 12, color: 'var(--muted)' }}>
          {repo.language && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}><span style={{ width: 8, height: 8, borderRadius: 999, background: langColor(repo.language) }} /> {repo.language}</span>}
          <span className="mono"><Icon name="star" size={10} /> {repo.stars}</span>
          <span className="mono"><Icon name="branch" size={10} /> {repo.forks}</span>
          <span className="mono"><Icon name="alert" size={10} /> {repo.open_issues}</span>
        </div>
      </div>

      {!summary ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 14, borderRadius: 10, background: 'var(--ai-grad-soft)', border: '1px solid color-mix(in oklch, var(--primary) 18%, transparent)' }}>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 13, fontWeight: 600 }}>AI repo summary</div>
            <div style={{ fontSize: 12, color: 'var(--muted)' }}>{repo.description || 'Summarize what this project does, its stack and how healthy it looks.'}</div>
          </div>
          <button className="btn btn-ai btn-sm" disabled={!wsId || busy} onClick={run}>
            {busy ? <span className="spinner" style={{ borderTopColor: 'white' }} /> : <Icon name="sparkles" size={12} />} Summarize
          </button>
        </div>
      ) : (
        <div>
          <p style={{ margin: '0 0 10px', fontSize: 13.5, lineHeight: 1.65, color: 'var(--fg-2)' }}>{summary.summary}</p>
          {summary.stack.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
              {summary.stack.map(s => <Badge key={s} kind="soft">{s}</Badge>)}
            </div>
          )}
          {summary.highlights.length > 0 && (
            <ul style={{ margin: '0 0 10px', padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 6 }}>
              {summary.highlights.map((h, i) => (
                <li key={i} style={{ display: 'flex', gap: 8, fontSize: 12.5, color: 'var(--fg-2)' }}><Icon name="check" size={12} style={{ color: 'var(--primary)', marginTop: 2, flexShrink: 0 }} />{h}</li>
              ))}
            </ul>
          )}
          {summary.health && <div style={{ fontSize: 12, color: 'var(--muted)', display: 'flex', gap: 6, alignItems: 'center' }}><Icon name="bolt" size={11} /> {summary.health}</div>}
          <button className="btn btn-ghost btn-sm" style={{ marginTop: 8 }} onClick={run} disabled={busy}><Icon name="refresh" size={11} /> Regenerate</button>
        </div>
      )}
    </div>
  )
}

// ── PR detail: Files (immediate) / AI Review / Security / Overview ───────────
function PrDetail({ repo, pr, wsId }: { repo: string; pr: PullRequest; wsId: string | undefined }) {
  const { push } = useToast()
  const [tab, setTab] = React.useState<'files' | 'review' | 'security' | 'overview'>('files')
  const [files, setFiles] = React.useState<PrFile[] | null>(null)
  const [stat, setStat] = React.useState({ add: 0, del: 0 })
  const [filesBusy, setFilesBusy] = React.useState(false)
  const [review, setReview] = React.useState<PrReview | null>(null)
  const [reviewBusy, setReviewBusy] = React.useState(false)

  // Files load immediately, no AI required.
  React.useEffect(() => {
    let alive = true
    setFiles(null); setReview(null); setTab('files'); setFilesBusy(true)
    githubPrFiles(repo, pr.number).then(r => {
      if (!alive) return
      setFiles(r.files); setStat({ add: r.additions, del: r.deletions })
    }).catch(() => alive && setFiles([])).finally(() => alive && setFilesBusy(false))
    return () => { alive = false }
  }, [repo, pr.number])

  const runReview = async () => {
    if (!wsId || reviewBusy) return
    setReviewBusy(true)
    try {
      const r = await githubReviewPr(repo, pr.number, wsId)
      setReview(r)
    } catch (e) { push({ kind: 'danger', title: 'Could not run AI review', msg: e instanceof Error ? e.message : undefined }) }
    finally { setReviewBusy(false) }
  }

  // Group AI line comments by file so the diff can render them inline.
  const commentsByFile = React.useMemo(() => {
    const m = new Map<string, ReviewIssue[]>()
    for (const it of review?.issues ?? []) if (it.file) { const a = m.get(it.file) ?? []; a.push(it); m.set(it.file, a) }
    return m
  }, [review])
  const unanchored = (review?.issues ?? []).filter(i => !i.file || i.line == null)

  const sevCounts = review?.issues.reduce((a, c) => { a[c.severity] = (a[c.severity] || 0) + 1; return a }, {} as Record<string, number>) ?? {}

  const TABS = [
    ['files', 'folder', `Files${files ? ` (${files.length})` : ''}`],
    ['review', 'sparkles', 'AI Review'],
    ['security', 'shield', `Security${review ? ` (${review.security.length})` : ''}`],
    ['overview', 'doc', 'Overview'],
  ] as const

  return (
    <div style={{ marginTop: 14, borderRadius: 12, border: '1px solid var(--border)', overflow: 'hidden' }}>
      <div style={{ display: 'flex', borderBottom: '1px solid var(--border)', padding: '0 14px', background: 'var(--surface-2)', flexWrap: 'wrap' }}>
        {TABS.map(([id, ico, label]) => (
          <button key={id} onClick={() => setTab(id)}
            style={{ padding: '11px 13px', fontSize: 13, fontWeight: tab === id ? 600 : 400, color: tab === id ? 'var(--primary)' : 'var(--muted)', borderBottom: tab === id ? '2px solid var(--primary)' : '2px solid transparent', background: 'transparent', display: 'flex', alignItems: 'center', gap: 6 }}>
            <Icon name={ico} size={12} /> {label}
            {id === 'review' && review && review.issues.length > 0 && <span style={{ background: 'var(--primary)', color: '#fff', borderRadius: 10, padding: '0 6px', fontSize: 10, fontWeight: 700 }}>{review.issues.length}</span>}
          </button>
        ))}
        <span className="spacer" />
        {tab !== 'overview' && (
          <button className="btn btn-ai btn-sm" style={{ alignSelf: 'center', margin: '6px 0' }} disabled={!wsId || reviewBusy} onClick={runReview}>
            {reviewBusy ? <span className="spinner" style={{ borderTopColor: 'white' }} /> : <Icon name="sparkles" size={12} />}
            {review ? 'Re-run AI review' : 'Run AI review'}
          </button>
        )}
      </div>

      <div style={{ padding: 16 }}>
        {/* FILES - real diff, immediate */}
        {tab === 'files' && (
          filesBusy ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>{[0, 1, 2].map(i => <div key={i} className="skeleton" style={{ height: 60, borderRadius: 10 }} />)}</div>
          ) : !files || files.length === 0 ? (
            <div style={{ textAlign: 'center', color: 'var(--muted)', fontSize: 13, padding: 20 }}>No file changes found.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 12.5, color: 'var(--muted)' }}>
                <span>{files.length} file{files.length === 1 ? '' : 's'} changed</span>
                <span className="mono" style={{ color: '#16a34a', fontWeight: 600 }}>+{stat.add}</span>
                <span className="mono" style={{ color: '#ef4444', fontWeight: 600 }}>-{stat.del}</span>
                {!review && <span style={{ marginLeft: 'auto', fontSize: 12 }}>Run the AI review to see inline comments →</span>}
              </div>
              {files.map(f => <DiffFile key={f.filename} file={f} comments={commentsByFile.get(f.filename) ?? []} />)}
            </div>
          )
        )}

        {/* AI REVIEW */}
        {tab === 'review' && (
          !review && !reviewBusy ? (
            <div style={{ padding: '20px 16px', borderRadius: 12, background: 'var(--ai-grad-soft)', border: '1px solid color-mix(in oklch, var(--primary) 20%, transparent)', display: 'flex', alignItems: 'center', gap: 14 }}>
              <div style={{ width: 40, height: 40, borderRadius: 10, background: 'var(--ai-grad)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}><Icon name="sparkles" size={18} style={{ color: 'white' }} /></div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 14, fontWeight: 600 }}>AI code review</div>
                <div style={{ fontSize: 12.5, color: 'var(--muted)' }}>Line-by-line review, a score, security findings and a recommendation.</div>
              </div>
              <button className="btn btn-ai" disabled={!wsId} onClick={runReview}><Icon name="sparkles" size={13} /> Run AI review</button>
            </div>
          ) : reviewBusy ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 18, borderRadius: 12, background: 'var(--ai-grad-soft)', border: '1px solid color-mix(in oklch, var(--primary) 20%, transparent)' }}>
                <span className="spinner" style={{ borderTopColor: 'var(--primary)', width: 18, height: 18 }} />
                <div>
                  <div style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--primary)' }}>FlowAI is reviewing this pull request…</div>
                  <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>Analyzing correctness, security, edge cases & performance.</div>
                </div>
              </div>
              {[0, 1, 2].map(i => <div key={i} className="skeleton" style={{ height: 42, borderRadius: 10 }} />)}
            </div>
          ) : review && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div className="card" style={{ padding: 16 }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 18, flexWrap: 'wrap' }}>
                  <ScoreMeter score={review.score} />
                  <div style={{ flex: 1, minWidth: 220 }}>
                    <div style={{ display: 'flex', gap: 6, marginBottom: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                      {(['critical', 'warning', 'suggestion', 'praise'] as const).map(sev => sevCounts[sev] ? (
                        <span key={sev} style={{ fontSize: 11, padding: '2px 8px', borderRadius: 6, background: SEVERITY_CONFIG[sev].bg, color: SEVERITY_CONFIG[sev].color, fontWeight: 600 }}>{sevCounts[sev]} {SEVERITY_CONFIG[sev].label}</span>
                      ) : null)}
                      <span style={{ flex: 1 }} />
                      <Badge kind={RISK_KIND[review.risk] ?? 'soft'}>Risk: {review.risk}</Badge>
                      <Badge kind={REC_KIND[review.recommendation.toLowerCase()] ?? 'soft'}>{review.recommendation}</Badge>
                    </div>
                    <p style={{ margin: 0, fontSize: 13, lineHeight: 1.65, color: 'var(--fg-2)' }}>{review.summary}</p>
                    {!review.ai && <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 6 }}>{review.risk_reason}</div>}
                  </div>
                </div>
              </div>

              {review.issues.length > 0 && (
                <div>
                  <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--muted)', marginBottom: 10 }}>Line comments - see them in context on the Files tab</div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {review.issues.map((c, i) => <ReviewCommentCard key={i} c={c} />)}
                  </div>
                </div>
              )}
              {unanchored.length > 0 && review.issues.length === 0 && (
                <div style={{ fontSize: 12.5, color: 'var(--muted)' }}>No line-anchored comments.</div>
              )}

              {review.improvements.length > 0 && (
                <div className="card" style={{ padding: 16 }}>
                  <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--muted)', marginBottom: 10 }}>Suggested improvements</div>
                  <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 7 }}>
                    {review.improvements.map((s, i) => (
                      <li key={i} style={{ display: 'flex', gap: 9, fontSize: 13, color: 'var(--fg-2)', lineHeight: 1.5 }}><Icon name="arrow_r" size={13} style={{ color: 'var(--primary)', marginTop: 3, flexShrink: 0 }} />{s}</li>
                    ))}
                  </ul>
                </div>
              )}
              {review.ai && review.tokens > 0 && <div className="mono" style={{ fontSize: 11, color: 'var(--muted-2)', textAlign: 'right' }}>{review.tokens.toLocaleString()} tokens</div>}
            </div>
          )
        )}

        {/* SECURITY */}
        {tab === 'security' && (
          !review ? (
            <div style={{ textAlign: 'center', padding: 24 }}>
              <div style={{ width: 44, height: 44, borderRadius: 12, background: 'var(--surface-2)', color: 'var(--muted)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', marginBottom: 10 }}><Icon name="shield" size={22} /></div>
              <div style={{ fontSize: 14, fontWeight: 600 }}>Security scan</div>
              <div style={{ fontSize: 12.5, color: 'var(--muted)', margin: '4px 0 14px' }}>Scans the diff for injection, secrets, auth gaps, weak crypto and data exposure.</div>
              <button className="btn btn-ai btn-sm" disabled={!wsId} onClick={runReview}><Icon name="shield" size={12} /> Run security scan</button>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="card" style={{ padding: 16, display: 'flex', alignItems: 'center', gap: 18, flexWrap: 'wrap' }}>
                <RatioDonut used={100 - review.security_score} total={100} size={92} label="risk" />
                <div style={{ flex: 1, minWidth: 200 }}>
                  <div style={{ fontSize: 15, fontWeight: 600 }}>Security score: {review.security_score}/100</div>
                  <div style={{ fontSize: 12.5, color: 'var(--muted)', marginTop: 3 }}>
                    {review.security.length === 0 ? 'No security concerns detected in this diff. ✅' : `${review.security.length} finding${review.security.length === 1 ? '' : 's'} to review.`}
                  </div>
                  {review.security.length > 0 && (
                    <div style={{ display: 'flex', gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
                      {Object.entries(review.security.reduce((a, f) => { a[f.severity] = (a[f.severity] || 0) + 1; return a }, {} as Record<string, number>)).map(([sev, n]) => (
                        <span key={sev} style={{ fontSize: 11, padding: '2px 8px', borderRadius: 6, background: (SEC_SEV[sev] ?? SEC_SEV.info).bg, color: (SEC_SEV[sev] ?? SEC_SEV.info).color, fontWeight: 600 }}>{n} {(SEC_SEV[sev] ?? SEC_SEV.info).label}</span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
              {review.security.map((f, i) => <SecurityCard key={i} f={f} />)}
            </div>
          )
        )}

        {/* OVERVIEW */}
        {tab === 'overview' && (
          <div>
            <div style={{ display: 'flex', gap: 16, marginBottom: 14, flexWrap: 'wrap' }}>
              {[['Commits', pr.body ? '-' : '-'], ['Files', String(files?.length ?? '-')], ['Additions', `+${stat.add}`], ['Deletions', `-${stat.del}`]].map(([l, v]) => (
                <div key={l} style={{ minWidth: 90 }}>
                  <div style={{ fontSize: 11, color: 'var(--muted)' }}>{l}</div>
                  <div className="mono" style={{ fontSize: 16, fontWeight: 600 }}>{v}</div>
                </div>
              ))}
            </div>
            <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--muted)', marginBottom: 8 }}>Description</div>
            <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.7, color: 'var(--fg-2)', whiteSpace: 'pre-wrap' }}>{pr.body?.trim() || 'No description provided.'}</p>
          </div>
        )}
      </div>
    </div>
  )
}

function ReviewCommentCard({ c }: { c: ReviewIssue }) {
  const cfg = SEVERITY_CONFIG[c.severity] ?? SEVERITY_CONFIG.suggestion
  return (
    <div style={{ border: '1px solid var(--border)', borderRadius: 10, overflow: 'hidden' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '9px 12px', background: cfg.bg }}>
        <span style={{ fontSize: 10.5, fontWeight: 700, color: cfg.color, textTransform: 'uppercase', letterSpacing: '0.04em' }}>{cfg.label}</span>
        <span style={{ fontSize: 13, fontWeight: 600 }}>{c.title}</span>
        <span className="spacer" />
        {c.file && <span className="mono" style={{ fontSize: 11, color: 'var(--muted)' }}>{c.file.split('/').pop()}{c.line != null ? `:${c.line}` : ''}</span>}
      </div>
      <div style={{ padding: '10px 12px', fontSize: 12.5, lineHeight: 1.55, color: 'var(--fg-2)' }}>
        {c.detail}
        {c.suggestion && <pre style={{ margin: '8px 0 0', padding: 10, borderRadius: 6, background: '#0e1116', color: '#e6edf3', fontSize: 11.5, overflowX: 'auto' }}>{c.suggestion}</pre>}
      </div>
    </div>
  )
}

function SecurityCard({ f }: { f: SecurityFinding }) {
  const cfg = SEC_SEV[f.severity] ?? SEC_SEV.info
  return (
    <div style={{ border: `1px solid ${cfg.color}`, borderRadius: 10, overflow: 'hidden' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '9px 12px', background: cfg.bg, flexWrap: 'wrap' }}>
        <Icon name="shield" size={13} style={{ color: cfg.color }} />
        <span style={{ fontSize: 10.5, fontWeight: 700, color: cfg.color, textTransform: 'uppercase' }}>{cfg.label}</span>
        <Badge kind="soft">{f.category}</Badge>
        <span style={{ fontSize: 13, fontWeight: 600 }}>{f.title}</span>
        <span className="spacer" />
        {f.file && <span className="mono" style={{ fontSize: 11, color: 'var(--muted)' }}>{f.file.split('/').pop()}{f.line != null ? `:${f.line}` : ''}</span>}
      </div>
      <div style={{ padding: '10px 12px', fontSize: 12.5, lineHeight: 1.55, color: 'var(--fg-2)' }}>{f.detail}</div>
    </div>
  )
}

// ── PR insights (charts) ─────────────────────────────────────────────────────
function PrInsights({ prs }: { prs: PullRequest[] }) {
  const byState = React.useMemo(() => {
    const m: Record<string, number> = {}
    for (const p of prs) { const k = p.draft ? 'draft' : p.state; m[k] = (m[k] || 0) + 1 }
    return m
  }, [prs])
  const byAuthor = React.useMemo(() => {
    const m: Record<string, number> = {}
    for (const p of prs) if (p.author) m[p.author] = (m[p.author] || 0) + 1
    return Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 8)
  }, [prs])
  const total = prs.length

  const STATE_COLOR: Record<string, string> = { open: '#16a34a', merged: '#7c3aed', closed: '#ef4444', draft: 'var(--muted)' }

  if (prs.length === 0) return <Center>No pull requests to chart.</Center>

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 16 }}>
      <div className="card">
        <div className="card-header"><div><div className="card-title">By state</div><div className="card-sub">{total} pull requests</div></div></div>
        <div style={{ padding: 20 }}>
          <BarList
            rows={Object.entries(byState).map(([s, n]) => ({ id: s, label: s[0].toUpperCase() + s.slice(1), value: n, color: STATE_COLOR[s] }))}
            total={total} unit="" emptyText="No PRs." />
        </div>
      </div>
      <div className="card">
        <div className="card-header"><div><div className="card-title">Top contributors</div><div className="card-sub">Open PRs by author</div></div></div>
        <div style={{ padding: 20 }}>
          <BarList rows={byAuthor.map(([a, n]) => ({ id: a, label: a, value: n }))} total={total} unit="" emptyText="No authors." />
        </div>
      </div>
      <div className="card">
        <div className="card-header"><div><div className="card-title">Recently updated</div><div className="card-sub">Latest activity</div></div></div>
        <div style={{ padding: '8px 0' }}>
          {[...prs].sort((a, b) => +new Date(b.updated_at) - +new Date(a.updated_at)).slice(0, 6).map((p, i) => (
            <div key={p.number} style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '9px 18px', borderTop: i ? '1px solid var(--border)' : 'none' }}>
              <span style={{ color: STATUS_COLORS[p.state] ?? '#16a34a' }}><Icon name="pr" size={13} /></span>
              <span className="mono" style={{ fontSize: 11, color: 'var(--muted)' }}>#{p.number}</span>
              <span style={{ fontSize: 12.5, flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.title}</span>
              <span className="mono" style={{ fontSize: 11, color: 'var(--muted)' }}>{timeAgo(p.updated_at)}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

// ── Repo picker ──────────────────────────────────────────────────────────────
function RepoPickerModal({ allRepos, selected, onSave }: { allRepos: Repo[]; selected: string[]; onSave: (v: string[]) => void }) {
  const { close } = useModal()
  const [chosen, setChosen] = React.useState<Set<string>>(new Set(selected))
  const [q, setQ] = React.useState('')
  const shown = allRepos.filter(r => !q || r.full_name.toLowerCase().includes(q.toLowerCase()))
  const toggle = (n: string) => setChosen(s => { const x = new Set(s); x.has(n) ? x.delete(n) : x.add(n); return x })

  return (
    <div className="modal" style={{ width: 560, maxWidth: '94vw' }}>
      <div className="modal-header">
        <div>
          <h3 className="modal-title">Choose repositories</h3>
          <div className="modal-sub">Pick the repos to work with - only these load into FlowAI.</div>
        </div>
      </div>
      <div style={{ padding: '12px 20px 0' }}>
        <div className="input" style={{ height: 34 }}>
          <Icon name="search" size={13} style={{ color: 'var(--muted)', marginRight: 6 }} />
          <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search your repositories…" autoFocus style={{ fontSize: 13 }} />
        </div>
      </div>
      <div style={{ maxHeight: '52vh', overflowY: 'auto', padding: '12px 20px' }}>
        {shown.length === 0 && <div style={{ padding: 20, textAlign: 'center', color: 'var(--muted)', fontSize: 13 }}>No repositories match.</div>}
        {shown.map(r => {
          const on = chosen.has(r.full_name)
          return (
            <button key={r.id} onClick={() => toggle(r.full_name)}
              style={{ display: 'flex', alignItems: 'center', gap: 11, width: '100%', padding: '9px 10px', borderRadius: 8, textAlign: 'left', cursor: 'pointer', background: on ? 'var(--primary-soft)' : 'transparent', marginBottom: 2 }}>
              <span style={{ width: 18, height: 18, borderRadius: 5, border: `1.5px solid ${on ? 'var(--primary)' : 'var(--border-strong)'}`, background: on ? 'var(--primary)' : 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                {on && <Icon name="check" size={11} style={{ color: '#fff' }} stroke={3} />}
              </span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 500, display: 'flex', alignItems: 'center', gap: 7 }}>
                  {r.full_name}
                  {r.private && <Icon name="lock" size={10} style={{ color: 'var(--muted)' }} />}
                </div>
                {r.description && <div style={{ fontSize: 11.5, color: 'var(--muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.description}</div>}
              </div>
              {r.language && <span style={{ fontSize: 11, color: 'var(--muted)', display: 'inline-flex', alignItems: 'center', gap: 4 }}><span style={{ width: 8, height: 8, borderRadius: 999, background: langColor(r.language) }} /> {r.language}</span>}
            </button>
          )
        })}
      </div>
      <div className="modal-footer">
        <span style={{ fontSize: 12.5, color: 'var(--muted)', marginRight: 'auto' }}>{chosen.size} selected</span>
        <button className="btn btn-sm" onClick={close}>Cancel</button>
        <button className="btn btn-primary btn-sm" onClick={() => { onSave([...chosen]); close() }}>Save selection</button>
      </div>
    </div>
  )
}

// ── Screen ───────────────────────────────────────────────────────────────────
export const GithubScreen = () => {
  const { push } = useToast()
  const { open: openModal } = useModal()
  const { activeWorkspace } = useWorkspace()
  const wsId = activeWorkspace?.id
  const pathname = usePathname()

  const [status, setStatus] = React.useState<GithubStatus | null>(null)
  const [statusLoading, setStatusLoading] = React.useState(true)
  const [allRepos, setAllRepos] = React.useState<Repo[]>([])
  const [selectedRepos, setSelectedRepos] = React.useState<string[]>([])
  const [selected, setSelected] = React.useState<string | null>(null)
  const [tab, setTab] = React.useState<TabId>('reviews')
  const [prs, setPrs] = React.useState<PullRequest[]>([])
  const [issues, setIssues] = React.useState<Issue[]>([])
  const [branches, setBranches] = React.useState<Branch[]>([])
  const [activePr, setActivePr] = React.useState<number | null>(null)
  const [tabLoading, setTabLoading] = React.useState(false)

  React.useEffect(() => {
    const r = new URLSearchParams(window.location.search).get('github')
    if (!r) return
    if (r === 'connected') push({ kind: 'success', title: 'GitHub connected' })
    else if (r === 'conflict') push({ kind: 'danger', title: 'That GitHub account is linked to another user' })
    else if (r === 'error') push({ kind: 'danger', title: 'GitHub connection failed' })
    window.history.replaceState({}, '', window.location.pathname)
  }, [push])

  React.useEffect(() => {
    githubStatus().then(setStatus).catch(() => setStatus({ connected: false })).finally(() => setStatusLoading(false))
  }, [])

  React.useEffect(() => {
    if (!status?.connected) return
    githubRepos().then(rs => {
      setAllRepos(rs)
      const stored = loadSelected(status.login)
      const valid = stored.filter(n => rs.some(r => r.full_name === n))
      setSelectedRepos(valid)
      setSelected(s => (s && valid.includes(s)) ? s : valid[0] ?? null)
    }).catch(() => {})
  }, [status?.connected, status?.login])

  React.useEffect(() => {
    if (!selected || (tab !== 'reviews' && tab !== 'insights' && tab !== 'issues' && tab !== 'branches')) return
    let alive = true
    setTabLoading(true)
    const run = (tab === 'reviews' || tab === 'insights') ? githubPulls(selected)
      : tab === 'issues' ? githubIssues(selected) : tab === 'branches' ? githubBranches(selected) : Promise.resolve([])
    run.then((d: PullRequest[] | Issue[] | Branch[]) => {
      if (!alive) return
      if (tab === 'reviews' || tab === 'insights') { setPrs(d as PullRequest[]); setActivePr((d as PullRequest[])[0]?.number ?? null) }
      else if (tab === 'issues') setIssues(d as Issue[])
      else if (tab === 'branches') setBranches(d as Branch[])
    }).catch(() => {}).finally(() => { if (alive) setTabLoading(false) })
    return () => { alive = false }
  }, [selected, tab])

  const connect = () => { window.location.href = githubConnectUrl(pathname) }

  const openPicker = () => openModal(
    <RepoPickerModal allRepos={allRepos} selected={selectedRepos} onSave={(v) => {
      setSelectedRepos(v); saveSelected(status?.login, v)
      setSelected(s => (s && v.includes(s)) ? s : v[0] ?? null)
    }} />,
  )

  // Connect gate
  if (!statusLoading && !status?.connected) {
    return (
      <div className="content content-pad">
        <div style={{ maxWidth: 720, margin: '0 auto' }}>
          <div className="card" style={{ padding: 36, textAlign: 'center' }}>
            <div style={{ width: 72, height: 72, borderRadius: 18, background: 'var(--fg)', color: 'white', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
              <Icon name="github" size={36} />
            </div>
            <h2 style={{ fontSize: 22, fontWeight: 600, margin: 0, letterSpacing: '-0.015em' }}>Connect GitHub</h2>
            <p style={{ fontSize: 14, color: 'var(--muted)', margin: '8px auto 22px', maxWidth: 440, lineHeight: 1.55 }}>
              Bring your repositories, pull requests and issues into FlowAI. Pick which repos to work with, then get AI reviews, security scans and insights.
            </p>
            {status?.error && <div style={{ marginBottom: 14, fontSize: 12.5, color: 'var(--danger)' }}>{status.error}</div>}
            <button className="btn btn-lg" style={{ background: 'var(--fg)', color: 'white', borderColor: 'var(--fg)' }} onClick={connect}>
              <Icon name="github" size={14} /> Authorize on GitHub
            </button>
          </div>
        </div>
      </div>
    )
  }

  if (statusLoading) {
    return <div className="content content-pad"><div style={{ padding: 40, textAlign: 'center', color: 'var(--muted)' }}><span className="spinner" /> Checking GitHub…</div></div>
  }

  // No repos chosen yet → selection prompt.
  if (selectedRepos.length === 0) {
    return (
      <div className="content content-pad">
        <div style={{ maxWidth: 560, margin: '48px auto 0' }}>
          <div className="card" style={{ padding: 36, textAlign: 'center' }}>
            <div style={{ width: 60, height: 60, borderRadius: 15, background: 'var(--surface-2)', color: 'var(--muted)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', marginBottom: 14 }}><Icon name="folder" size={28} /></div>
            <h2 style={{ fontSize: 19, fontWeight: 600, margin: 0 }}>Choose repositories to work with</h2>
            <p style={{ fontSize: 13.5, color: 'var(--muted)', margin: '8px auto 20px', maxWidth: 400, lineHeight: 1.55 }}>
              You have <b>{allRepos.length}</b> {allRepos.length === 1 ? 'repository' : 'repositories'}. Rather than loading them all, pick just the ones you want - FlowAI only fetches PRs, issues and diffs for those.
            </p>
            <button className="btn btn-primary" onClick={openPicker}><Icon name="plus" size={13} /> Select repositories</button>
          </div>
        </div>
      </div>
    )
  }

  const selRepoObjs = allRepos.filter(r => selectedRepos.includes(r.full_name))
  const selectedRepo = allRepos.find(r => r.full_name === selected)
  const active = prs.find(p => p.number === activePr) ?? prs[0] ?? null
  const tabs: { id: TabId; label: string; icon: string; count: number | null }[] = [
    { id: 'reviews', label: 'Pull Requests', icon: 'pr', count: tab === 'reviews' ? prs.length : null },
    { id: 'insights', label: 'Insights', icon: 'layers', count: null },
    { id: 'repos', label: 'Repositories', icon: 'folder', count: selectedRepos.length },
    { id: 'issues', label: 'Issues', icon: 'alert', count: selectedRepo?.open_issues ?? null },
    { id: 'branches', label: 'Branches', icon: 'branch', count: null },
  ]

  return (
    <div className="content" style={{ overflow: 'auto', padding: 0 }}>
      <div style={{ padding: '16px 24px 0', background: 'var(--surface)', borderBottom: '1px solid var(--border)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14, flexWrap: 'wrap' }}>
          <Brand name="github" size={20} />
          <h1 style={{ fontSize: 18, fontWeight: 600, margin: 0, letterSpacing: '-0.015em' }}>GitHub</h1>
          <Badge kind="success">{selectedRepos.length} repo{selectedRepos.length === 1 ? '' : 's'}</Badge>
          <span className="spacer" />
          <div style={{ width: 260 }}>
            <Select value={selected ?? ''} onChange={setSelected} searchable ariaLabel="Repository"
              options={selRepoObjs.map(r => ({ value: r.full_name, label: r.full_name }))} placeholder="Pick a repository…" />
          </div>
          <button className="btn btn-sm" onClick={openPicker}><Icon name="settings" size={11} /> Manage repos</button>
          {selectedRepo && <a className="btn btn-sm" href={selectedRepo.html_url} target="_blank" rel="noreferrer"><Icon name="external" size={11} /> Open</a>}
          <button className="btn btn-ghost btn-sm" style={{ color: 'var(--danger)' }} onClick={() => openModal(
            <ConfirmDialog title="Disconnect GitHub" message="FlowAI's stored token is deleted immediately. Your repo selection is kept for next time." confirmText="Disconnect" danger icon="x"
              onConfirm={async () => {
                try {
                  await githubDisconnect(); push({ kind: 'success', title: 'GitHub disconnected' })
                  setStatus({ connected: false }); setAllRepos([]); setSelected(null); setPrs([]); setIssues([]); setBranches([])
                } catch (e) { push({ kind: 'danger', title: 'Could not disconnect', msg: e instanceof Error ? e.message : undefined }) }
              }} />,
          )}>Disconnect</button>
        </div>
        <div className="tabs">
          {tabs.map(({ id, label, icon, count }) => (
            <button key={id} className={`tab ${tab === id ? 'active' : ''}`} onClick={() => setTab(id)}>
              <Icon name={icon} size={12} /> {label}
              {count != null && <span className="count">{count}</span>}
            </button>
          ))}
        </div>
      </div>

      <div style={{ padding: 24 }}>
        {/* Repo summary card shows above content for the active repo. */}
        {selectedRepo && (tab === 'reviews' || tab === 'insights') && (
          <div style={{ marginBottom: 16 }}><RepoSummaryCard repo={selectedRepo} wsId={wsId} /></div>
        )}

        {tab === 'reviews' && (
          tabLoading ? <Center>Loading pull requests…</Center> :
          prs.length === 0 ? <Center>No pull requests in this repository.</Center> : (
            <div style={{ display: 'grid', gridTemplateColumns: '340px 1fr', gap: 16, alignItems: 'flex-start' }}>
              <div className="card" style={{ overflow: 'hidden', alignSelf: 'flex-start', position: 'sticky', top: 16 }}>
                {prs.map(p => (
                  <button key={p.number} onClick={() => setActivePr(p.number)}
                    style={{ display: 'block', width: '100%', textAlign: 'left', padding: '12px 16px', borderBottom: '1px solid var(--border)', background: p.number === active?.number ? 'var(--primary-soft)' : 'transparent', borderLeft: p.number === active?.number ? '3px solid var(--primary)' : '3px solid transparent' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span style={{ color: STATUS_COLORS[p.state] ?? '#16a34a' }}><Icon name="pr" size={13} /></span>
                      <span className="mono" style={{ fontSize: 11, color: 'var(--muted)' }}>#{p.number}</span>
                      <Badge kind={STATUS_BADGE[p.state] ?? 'soft'}>{p.draft ? 'draft' : p.state}</Badge>
                    </div>
                    <div style={{ fontSize: 13, fontWeight: 500, marginTop: 6, lineHeight: 1.35 }}>{p.title}</div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 5, fontSize: 11, color: 'var(--muted)' }} className="mono">
                      {p.author && <Avatar name={p.author} size="sm" style={{ width: 14, height: 14, fontSize: 7 }} />}
                      <span>{p.author}</span><span style={{ flex: 1 }} /><span>{timeAgo(p.updated_at)}</span>
                    </div>
                  </button>
                ))}
              </div>

              {active && (
                <div className="card" style={{ padding: 20 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                    <span className="mono" style={{ fontSize: 12, color: 'var(--muted)' }}>#{active.number}</span>
                    <Badge kind={STATUS_BADGE[active.state] ?? 'soft'}>{active.state}</Badge>
                    <span style={{ flex: 1 }} />
                    <a className="btn btn-sm" href={active.html_url} target="_blank" rel="noreferrer"><Icon name="external" size={11} /> Open on GitHub</a>
                  </div>
                  <h2 style={{ fontSize: 19, fontWeight: 600, margin: '0 0 8px', letterSpacing: '-0.01em' }}>{active.title}</h2>
                  <div style={{ fontSize: 12.5, color: 'var(--muted)', display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                    {active.author && <Avatar name={active.author} size="sm" />}
                    <b style={{ color: 'var(--fg)' }}>{active.author}</b>
                    <span className="mono">{active.branch}</span><span>→</span><span className="mono">{active.base}</span>
                  </div>
                  {selected && <PrDetail repo={selected} pr={active} wsId={wsId} />}
                </div>
              )}
            </div>
          )
        )}

        {tab === 'insights' && (tabLoading ? <Center>Loading…</Center> : <PrInsights prs={prs} />)}

        {tab === 'repos' && (
          <div className="card" style={{ overflow: 'hidden' }}>
            <div style={{ display: 'flex', alignItems: 'center', padding: '12px 20px', borderBottom: '1px solid var(--border)' }}>
              <span style={{ fontSize: 14, fontWeight: 600 }}>Your selected repositories</span>
              <span className="spacer" />
              <button className="btn btn-sm" onClick={openPicker}><Icon name="settings" size={11} /> Manage</button>
            </div>
            {selRepoObjs.map((r, i) => (
              <button key={r.id} onClick={() => { setSelected(r.full_name); setTab('reviews') }}
                style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 14, padding: '12px 20px', borderTop: i ? '1px solid var(--border)' : undefined, textAlign: 'left', background: r.full_name === selected ? 'var(--primary-soft)' : 'transparent' }}>
                <Icon name="folder" size={16} style={{ color: 'var(--muted)' }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontSize: 13.5, fontWeight: 500 }}>{r.full_name}</span>
                    {r.private ? <Badge kind="soft"><Icon name="lock" size={9} /> Private</Badge> : <Badge kind="success">Public</Badge>}
                  </div>
                  {r.description && <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 3, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.description}</div>}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: 11.5, color: 'var(--muted)' }}>
                  {r.language && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}><span style={{ width: 8, height: 8, borderRadius: 999, background: langColor(r.language) }} /> {r.language}</span>}
                  <span className="mono"><Icon name="star" size={10} /> {r.stars}</span>
                </div>
              </button>
            ))}
          </div>
        )}

        {tab === 'issues' && (
          tabLoading ? <Center>Loading issues…</Center> :
          issues.length === 0 ? <Center>No open issues in this repository.</Center> : (
            <div className="card" style={{ overflow: 'hidden' }}>
              {issues.map((it, i) => (
                <a key={it.number} href={it.html_url} target="_blank" rel="noreferrer"
                  style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 16px', borderTop: i ? '1px solid var(--border)' : undefined, textDecoration: 'none', color: 'inherit' }}>
                  <Icon name="alert" size={14} style={{ color: '#16a34a' }} />
                  <span className="mono" style={{ fontSize: 11, color: 'var(--muted)' }}>#{it.number}</span>
                  <span style={{ fontSize: 13, fontWeight: 500, flex: 1 }}>{it.title}</span>
                  {it.labels.slice(0, 3).map(l => <Badge key={l} kind="soft">{l}</Badge>)}
                  <span style={{ fontSize: 11.5, color: 'var(--muted)' }}>{timeAgo(it.updated_at)}</span>
                </a>
              ))}
            </div>
          )
        )}

        {tab === 'branches' && (
          tabLoading ? <Center>Loading branches…</Center> :
          branches.length === 0 ? <Center>No branches found.</Center> : (
            <div className="card" style={{ overflow: 'hidden' }}>
              {branches.map((b, i) => (
                <div key={b.name} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 16px', borderTop: i ? '1px solid var(--border)' : undefined }}>
                  <Icon name="branch" size={14} style={{ color: 'var(--muted)' }} />
                  <span className="mono" style={{ fontSize: 13, fontWeight: 500, flex: 1 }}>{b.name}</span>
                  {b.protected && <Badge kind="warning">protected</Badge>}
                  {selectedRepo?.default_branch === b.name && <Badge kind="info">default</Badge>}
                  <span className="mono" style={{ fontSize: 11, color: 'var(--muted)' }}>{b.sha?.slice(0, 7)}</span>
                </div>
              ))}
            </div>
          )
        )}
      </div>
    </div>
  )
}

const Center = ({ children }: { children: React.ReactNode }) => (
  <div className="card" style={{ padding: 40, textAlign: 'center', color: 'var(--muted)', fontSize: 13 }}>{children}</div>
)
