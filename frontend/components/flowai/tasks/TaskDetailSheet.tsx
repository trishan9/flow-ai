'use client'

// Task detail slide-over - the Jira/ClickUp-style work surface for one task.
// A proper field grid (real select controls + a date picker), then tabbed
// Details / Comments / Activity. Everything writes straight through to the API:
// attachments upload to the workspace file store, links point at real GitHub
// PRs, and the AI can draft the description or split the task into subtasks.

import React from 'react'
import { Icon, Avatar } from '@/components/flowai/primitives'
import { Dropdown, MenuItem, useModal, useToast } from '@/components/flowai/overlays'
import { DropdownMenuItem, DropdownMenuSeparator } from '@/components/ui/dropdown-menu'
import { DatePicker } from '@/components/ui/DatePicker'
import { memberLabel, type Member } from '@/lib/api/members'
import { askAI } from '@/lib/api/ai'
import { uploadWorkspaceFile } from '@/lib/api/files'
import {
  addTaskAttachment, addTaskComment, listTaskActivity, removeTaskAttachment, removeTaskLink,
  type Subtask, type Task, type TaskActivity,
} from '@/lib/api/tasks'
import {
  BRAND_GREEN, FieldButton, Maps, PRIORITIES, PriorityTag, ProjectDot, StatusPicker,
  fmtBytes, isOverdue, relTime, statusOf,
} from './shared'
import { LinkPrModal } from './LinkPrModal'

const SECTION: React.CSSProperties = { fontSize: 11, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }

const FieldRow = ({ icon, label, children }: { icon: string; label: string; children: React.ReactNode }) => (
  <>
    <span style={{ color: 'var(--muted)', fontSize: 12.5, display: 'flex', alignItems: 'center', gap: 8, minHeight: 32 }}>
      <Icon name={icon} size={14} style={{ color: 'var(--muted-2)', flexShrink: 0 }} />{label}
    </span>
    <span style={{ display: 'flex', alignItems: 'center', minHeight: 32 }}>{children}</span>
  </>
)

const isImage = (mime: string | null) => !!mime && mime.startsWith('image/')

/** Plain-text/Markdown rendering of a task - used by copy and export. */
function taskToMarkdown(t: Task, ctx: { status: string; assignee?: string; project?: string }): string {
  const subs = (t.subtasks ?? []).map(s => `- [${s.done ? 'x' : ' '}] ${s.text}`).join('\n')
  const links = (t.links ?? []).map(l => `- ${l.kind === 'github_pr' ? `PR #${l.number}` : l.kind}: [${l.title}](${l.url})`).join('\n')
  const files = (t.attachments ?? []).map(a => `- [${a.name}](${a.url})`).join('\n')
  const comments = (t.comments ?? []).map(c => `**${c.author_name}** - ${c.text}`).join('\n\n')
  return [
    `# ${t.name}`,
    ``,
    `| Field | Value |`,
    `| --- | --- |`,
    `| ID | ${t.id.slice(0, 6).toUpperCase()} |`,
    `| Status | ${ctx.status} |`,
    `| Priority | ${t.priority} |`,
    `| Assignee | ${ctx.assignee ?? 'Unassigned'} |`,
    `| Project | ${ctx.project ?? '-'} |`,
    `| Sprint | ${t.sprint ?? '-'} |`,
    `| Story points | ${t.story_points ?? '-'} |`,
    `| Due | ${t.due_date ?? '-'} |`,
    ``,
    t.description ? `## Description\n\n${t.description}\n` : '',
    subs ? `## Subtasks\n\n${subs}\n` : '',
    links ? `## Links\n\n${links}\n` : '',
    files ? `## Attachments\n\n${files}\n` : '',
    comments ? `## Comments\n\n${comments}\n` : '',
  ].filter(Boolean).join('\n')
}

function download(name: string, text: string, mime = 'text/markdown') {
  const url = URL.createObjectURL(new Blob([text], { type: mime }))
  const a = document.createElement('a')
  a.href = url; a.download = name; a.click()
  URL.revokeObjectURL(url)
}

type Tab = 'details' | 'comments' | 'activity'

export function TaskDetailSheet({ task, wsId, maps, members, projects, onClose, onPatch, onReplace, onDelete }: {
  task: Task; wsId: string; maps: Maps; members: Member[]; projects: { id: string; name: string; color: string }[]
  onClose: () => void
  onPatch: (id: string, data: Partial<Task> & { subtasks?: Subtask[] }) => void
  onReplace: (t: Task) => void
  onDelete: (id: string) => void
}) {
  const { push } = useToast()
  const { open: openModal } = useModal()
  const [tab, setTab] = React.useState<Tab>('details')
  const [name, setName] = React.useState(task.name)
  const [desc, setDesc] = React.useState(task.description ?? '')
  const [comment, setComment] = React.useState('')
  const [sending, setSending] = React.useState(false)
  const [activity, setActivity] = React.useState<TaskActivity[] | null>(null)
  const [aiBusy, setAiBusy] = React.useState<'describe' | 'split' | 'summary' | null>(null)
  const [newSubtask, setNewSubtask] = React.useState<string | null>(null)
  const [uploading, setUploading] = React.useState(false)
  const fileRef = React.useRef<HTMLInputElement>(null)

  React.useEffect(() => { setName(task.name); setDesc(task.description ?? '') }, [task.id, task.name, task.description])
  React.useEffect(() => {
    setActivity(null)
    listTaskActivity(wsId, task.id).then(setActivity).catch(() => setActivity([]))
  }, [wsId, task.id])
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow; document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev }
  }, [onClose])

  const s = statusOf(task.status)
  const proj = task.project_id ? maps.projectMap[task.project_id] : undefined
  const assignee = task.assignee_id ? maps.memberMap[task.assignee_id] : undefined
  const subtasks = task.subtasks ?? []
  const attachments = task.attachments ?? []
  const links = task.links ?? []
  const comments = task.comments ?? []
  const doneCount = subtasks.filter(st => st.done).length
  const pct = subtasks.length ? Math.round((doneCount / subtasks.length) * 100) : 0

  const ctx = () => ({ status: s.label, assignee: assignee ? memberLabel(assignee) : undefined, project: proj?.name })
  const taskContext = () =>
    `Task: "${task.name}"\nStatus: ${s.label} · Priority: ${task.priority}${proj ? ` · Project: ${proj.name}` : ''}${task.description ? `\nCurrent description: ${task.description}` : ''}`

  // ── AI ─────────────────────────────────────────────────────────────────────
  const aiDescribe = async () => {
    setAiBusy('describe')
    try {
      const r = await askAI(wsId, `Write a clear task description for a teammate who will pick this up cold. Cover: what needs doing, acceptance criteria as a short bullet list, and anything to watch out for. Use plain Markdown, no headings above ###, no preamble.\n\n${taskContext()}`)
      const text = r.answer.trim()
      setDesc(text); onPatch(task.id, { description: text })
      push({ kind: 'success', title: 'Description drafted' })
    } catch (e) { push({ kind: 'danger', title: 'Could not draft description', msg: e instanceof Error ? e.message : undefined }) }
    finally { setAiBusy(null) }
  }
  /** Roll the whole task thread up into a short brief and persist it. */
  const aiSummarize = async () => {
    setAiBusy('summary')
    try {
      const parts = [taskContext()]
      if (subtasks.length) parts.push(`Subtasks (${doneCount}/${subtasks.length} done):\n${subtasks.map(s => `- [${s.done ? 'x' : ' '}] ${s.text}`).join('\n')}`)
      if (links.length) parts.push(`Linked work:\n${links.map(l => `- ${l.kind === 'github_pr' ? `PR #${l.number}` : l.kind}: ${l.title}${l.state ? ` (${l.state})` : ''}`).join('\n')}`)
      if (attachments.length) parts.push(`Attachments: ${attachments.map(a => a.name).join(', ')}`)
      if (comments.length) parts.push(`Comments:\n${comments.map(c => `${c.author_name}: ${c.text}`).join('\n')}`)
      const r = await askAI(wsId, `Summarise this task for a teammate catching up. 3-5 sentences of plain prose: where it stands, what's been decided or discussed, and what's next. No headings, no bullet list, no preamble.\n\n${parts.join('\n\n')}`)
      const text = r.answer.trim()
      onPatch(task.id, { ai_summary: text } as Partial<Task>)
      push({ kind: 'success', title: 'Summary ready' })
    } catch (e) { push({ kind: 'danger', title: 'Could not summarize', msg: e instanceof Error ? e.message : undefined }) }
    finally { setAiBusy(null) }
  }

  const aiSplit = async () => {
    setAiBusy('split')
    try {
      const r = await askAI(wsId, `Break this task into 3-5 concrete subtasks. Return ONLY the subtask titles, one per line, no numbering:\n${taskContext()}`)
      const lines = r.answer.split('\n').map(l => l.replace(/^[-•*\d.\s]+/, '').trim()).filter(Boolean).slice(0, 5)
      if (!lines.length) throw new Error('AI returned no subtasks')
      onPatch(task.id, { subtasks: [...subtasks, ...lines.map(text => ({ id: Math.random().toString(36).slice(2, 10), text, done: false }))] })
      push({ kind: 'success', title: `Added ${lines.length} subtasks` })
    } catch (e) { push({ kind: 'danger', title: 'Auto-split failed', msg: e instanceof Error ? e.message : undefined }) }
    finally { setAiBusy(null) }
  }

  // ── Attachments ────────────────────────────────────────────────────────────
  const onFiles = async (files: FileList | null) => {
    if (!files?.length) return
    setUploading(true)
    try {
      let latest = task
      for (const f of Array.from(files)) {
        const wf = await uploadWorkspaceFile(wsId, f)
        latest = await addTaskAttachment(task.id, { name: wf.name, url: wf.url, mime: wf.content_type, size: wf.size })
      }
      onReplace(latest)
      push({ kind: 'success', title: `Attached ${files.length} file${files.length > 1 ? 's' : ''}` })
    } catch (e) { push({ kind: 'danger', title: 'Upload failed', msg: e instanceof Error ? e.message : undefined }) }
    finally { setUploading(false); if (fileRef.current) fileRef.current.value = '' }
  }
  const dropAttachment = async (id: string) => {
    try { onReplace(await removeTaskAttachment(task.id, id)) }
    catch { push({ kind: 'danger', title: 'Could not remove attachment' }) }
  }
  const dropLink = async (id: string) => {
    try { onReplace(await removeTaskLink(task.id, id)) }
    catch { push({ kind: 'danger', title: 'Could not remove link' }) }
  }

  // ── Subtasks / comments ────────────────────────────────────────────────────
  const setSubtasks = (next: Subtask[]) => onPatch(task.id, { subtasks: next })
  const addSubtask = () => {
    const text = (newSubtask ?? '').trim()
    if (!text) { setNewSubtask(null); return }
    setSubtasks([...subtasks, { id: Math.random().toString(36).slice(2, 10), text, done: false }])
    setNewSubtask('')
  }
  const sendComment = async () => {
    const text = comment.trim()
    if (!text || sending) return
    setSending(true)
    try {
      const updated = await addTaskComment(task.id, text)
      onReplace(updated); setComment('')
      listTaskActivity(wsId, task.id).then(setActivity).catch(() => {})
    } catch (e) { push({ kind: 'danger', title: 'Could not comment', msg: e instanceof Error ? e.message : undefined }) }
    finally { setSending(false) }
  }

  // ── Share / export ─────────────────────────────────────────────────────────
  const copyLink = () => {
    navigator.clipboard.writeText(`${window.location.origin}/w/${wsId}/tasks?task=${task.id}`).then(
      () => push({ kind: 'success', title: 'Task link copied' }),
      () => push({ kind: 'danger', title: 'Could not copy link' }))
  }
  const copyMarkdown = () => {
    navigator.clipboard.writeText(taskToMarkdown(task, ctx())).then(
      () => push({ kind: 'success', title: 'Task copied as Markdown' }),
      () => push({ kind: 'danger', title: 'Could not copy' }))
  }
  const slug = task.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48) || 'task'
  const exportMd = () => { download(`${slug}.md`, taskToMarkdown(task, ctx())); push({ kind: 'success', title: 'Exported Markdown' }) }
  const exportJson = () => { download(`${slug}.json`, JSON.stringify(task, null, 2), 'application/json'); push({ kind: 'success', title: 'Exported JSON' }) }

  const actorName = (a: TaskActivity) =>
    (a.actor_id && maps.memberMap[a.actor_id] && memberLabel(maps.memberMap[a.actor_id])) ||
    (typeof a.meta?.actor_name === 'string' && a.meta.actor_name) || 'Someone'

  const TABS: { id: Tab; label: string; count?: number }[] = [
    { id: 'details', label: 'Details' },
    { id: 'comments', label: 'Comments', count: comments.length },
    { id: 'activity', label: 'Activity' },
  ]

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(9,9,11,0.4)', zIndex: 50, display: 'flex', justifyContent: 'flex-end', animation: 'fadeIn 140ms ease-out' }} onClick={onClose}>
      <div onClick={e => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={task.name}
        style={{ width: 660, maxWidth: '100vw', height: '100%', background: 'var(--surface)', boxShadow: '-8px 0 40px rgba(9,9,11,0.14)', display: 'flex', flexDirection: 'column', animation: 'slideIn 220ms cubic-bezier(0.16,1,0.3,1)' }}>

        {/* Header */}
        <div style={{ height: 54, padding: '0 14px 0 20px', display: 'flex', alignItems: 'center', gap: 9, borderBottom: '1px solid var(--border)', flexShrink: 0 }}>
          <span className="mono" style={{ padding: '2px 8px', borderRadius: 6, background: 'var(--surface-2)', border: '1px solid var(--border)', fontSize: 11.5, fontWeight: 600, color: 'var(--muted)' }}>{task.id.slice(0, 6).toUpperCase()}</span>
          {proj && (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, color: 'var(--muted)', minWidth: 0 }}>
              <ProjectDot color={proj.color} />
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{proj.name}</span>
            </span>
          )}
          <span style={{ flex: 1 }} />
          <button className="btn btn-ghost btn-icon btn-sm" title="Copy link" onClick={copyLink}><Icon name="link" size={14} /></button>
          <Dropdown width={210} trigger={({ toggle }) => (
            <button onClick={toggle} className="btn btn-sm" style={{ height: 30 }}><Icon name="download" size={12} /> Export</button>
          )}>
            <MenuItem icon="copy" label="Copy as Markdown" onClick={copyMarkdown} />
            <MenuItem icon="doc" label="Download .md" onClick={exportMd} />
            <MenuItem icon="code" label="Download .json" onClick={exportJson} />
          </Dropdown>
          <Dropdown trigger={({ toggle }) => (
            <button onClick={toggle} className="btn btn-ghost btn-icon btn-sm" aria-label="Task actions"><Icon name="more" size={14} /></button>
          )}>
            <MenuItem icon="pr" label="Link a pull request" onClick={() => openModal(<LinkPrModal task={task} onLinked={onReplace} />)} />
            <MenuItem icon="paperclip" label="Attach a file" onClick={() => fileRef.current?.click()} />
            <DropdownMenuSeparator />
            <MenuItem icon="trash" label="Delete task" danger onClick={() => onDelete(task.id)} />
          </Dropdown>
          <span style={{ width: 1, height: 22, background: 'var(--border)', margin: '0 2px' }} />
          <button onClick={onClose} className="btn btn-ghost btn-icon btn-sm" aria-label="Close"><Icon name="x" size={15} /></button>
        </div>

        <input ref={fileRef} type="file" multiple hidden onChange={e => onFiles(e.target.files)} />

        {/* Title + fields */}
        <div style={{ padding: '20px 24px 0', flexShrink: 0 }}>
          <textarea value={name} onChange={e => setName(e.target.value)} rows={1} aria-label="Task name"
            onBlur={() => { const v = name.trim(); if (v && v !== task.name) onPatch(task.id, { name: v }) }}
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); (e.target as HTMLTextAreaElement).blur() } }}
            style={{ width: '100%', fontSize: 21, fontWeight: 650, letterSpacing: '-0.02em', border: 0, outline: 'none', background: 'transparent', lineHeight: 1.3, color: 'var(--fg)', resize: 'none', fontFamily: 'inherit', padding: 0 }} />

          <div style={{ display: 'grid', gridTemplateColumns: '104px minmax(0,1fr) 104px minmax(0,1fr)', gap: '8px 10px', marginTop: 16, alignItems: 'center' }}>
            <FieldRow icon="check" label="Status"><StatusPicker status={task.status} onPick={id => onPatch(task.id, { status: id })} big /></FieldRow>
            <FieldRow icon="user" label="Assignee">
              <Dropdown width={250} trigger={({ toggle }) => (
                <FieldButton onClick={toggle} placeholder={!assignee} ariaLabel="Assignee">
                  {assignee
                    ? <><Avatar name={memberLabel(assignee)} url={assignee?.avatar_url} size="sm" style={{ width: 20, height: 20, fontSize: 9 }} /><span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{memberLabel(assignee)}</span></>
                    : <><Icon name="user" size={13} style={{ color: 'var(--muted-2)' }} />Unassigned</>}
                </FieldButton>
              )}>
                <DropdownMenuItem onClick={() => onPatch(task.id, { assignee_id: null })} className="gap-2.5 px-2.5 py-1.5 text-[13px]">
                  <Icon name="user" size={13} className="opacity-60" /><span className="flex-1">Unassigned</span>
                  {!task.assignee_id && <Icon name="check" size={12} style={{ color: BRAND_GREEN }} stroke={3} />}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                {members.map(m => (
                  <DropdownMenuItem key={m.user_id} onClick={() => onPatch(task.id, { assignee_id: m.user_id })} className="gap-2.5 px-2.5 py-1.5 text-[13px]">
                    <Avatar name={memberLabel(m)} url={m?.avatar_url} size="sm" style={{ width: 20, height: 20, fontSize: 9 }} />
                    <span className="flex-1">{memberLabel(m)}</span>
                    {task.assignee_id === m.user_id && <Icon name="check" size={12} style={{ color: BRAND_GREEN }} stroke={3} />}
                  </DropdownMenuItem>
                ))}
              </Dropdown>
            </FieldRow>

            <FieldRow icon="alert" label="Priority">
              <Dropdown width={180} trigger={({ toggle }) => (
                <FieldButton onClick={toggle} ariaLabel="Priority"><PriorityTag priority={task.priority} /></FieldButton>
              )}>
                {PRIORITIES.map(p => (
                  <DropdownMenuItem key={p} onClick={() => onPatch(task.id, { priority: p })} className="gap-2.5 px-2.5 py-1.5 text-[13px]">
                    <PriorityTag priority={p} /><span className="flex-1" />
                    {task.priority === p && <Icon name="check" size={12} style={{ color: BRAND_GREEN }} stroke={3} />}
                  </DropdownMenuItem>
                ))}
              </Dropdown>
            </FieldRow>
            <FieldRow icon="calendar" label="Due date">
              <DatePicker value={task.due_date} onChange={v => onPatch(task.id, { due_date: v })} ariaLabel="Due date" />
            </FieldRow>

            <FieldRow icon="folder" label="Project">
              <Dropdown width={250} trigger={({ toggle }) => (
                <FieldButton onClick={toggle} placeholder={!proj} ariaLabel="Project">
                  {proj ? <><ProjectDot color={proj.color} /><span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{proj.name}</span></> : 'No project'}
                </FieldButton>
              )}>
                <DropdownMenuItem onClick={() => onPatch(task.id, { project_id: null })} className="gap-2.5 px-2.5 py-1.5 text-[13px]">
                  <span className="flex-1">No project</span>{!task.project_id && <Icon name="check" size={12} style={{ color: BRAND_GREEN }} stroke={3} />}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                {projects.map(p => (
                  <DropdownMenuItem key={p.id} onClick={() => onPatch(task.id, { project_id: p.id })} className="gap-2.5 px-2.5 py-1.5 text-[13px]">
                    <ProjectDot color={p.color} /><span className="flex-1">{p.name}</span>
                    {task.project_id === p.id && <Icon name="check" size={12} style={{ color: BRAND_GREEN }} stroke={3} />}
                  </DropdownMenuItem>
                ))}
              </Dropdown>
            </FieldRow>
            <FieldRow icon="refresh" label="Sprint">
              <input defaultValue={task.sprint ?? ''} placeholder="e.g. Sprint 9" aria-label="Sprint"
                onBlur={e => { const v = e.target.value.trim(); if (v !== (task.sprint ?? '')) onPatch(task.id, { sprint: v || null }) }}
                style={{ width: '100%', height: 32, border: '1px solid var(--border)', borderRadius: 8, padding: '0 10px', fontSize: 13, background: 'var(--surface)' }} />
            </FieldRow>

            <FieldRow icon="layers" label="Points">
              <input type="number" min={0} defaultValue={task.story_points ?? ''} placeholder="-" aria-label="Story points"
                onBlur={e => { const v = e.target.value ? Number(e.target.value) : null; if (v !== task.story_points) onPatch(task.id, { story_points: v }) }}
                style={{ width: 84, height: 32, border: '1px solid var(--border)', borderRadius: 8, padding: '0 10px', fontSize: 13, background: 'var(--surface)' }} />
            </FieldRow>
            <FieldRow icon="clock" label="Created">
              <span style={{ fontSize: 12.5, color: 'var(--muted)' }}>{relTime(task.created_at)}</span>
            </FieldRow>
          </div>

          {/* Tabs */}
          <div style={{ display: 'flex', gap: 2, marginTop: 18, borderBottom: '1px solid var(--border)', margin: '18px -24px 0', padding: '0 24px' }}>
            {TABS.map(t => {
              const on = tab === t.id
              return (
                <button key={t.id} onClick={() => setTab(t.id)} aria-pressed={on}
                  style={{ position: 'relative', padding: '10px 3px', marginRight: 18, background: 'none', border: 0, cursor: 'pointer', fontSize: 13, fontWeight: on ? 600 : 500, color: on ? 'var(--fg)' : 'var(--muted)', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  {t.label}
                  {t.count !== undefined && t.count > 0 && (
                    <span style={{ fontSize: 11, fontWeight: 600, padding: '1px 6px', borderRadius: 999, background: on ? 'var(--primary-soft)' : 'var(--surface-2)', color: on ? 'var(--primary)' : 'var(--muted-2)' }}>{t.count}</span>
                  )}
                  <span style={{ position: 'absolute', left: 0, right: 0, bottom: -1, height: 2, borderRadius: 2, background: on ? 'var(--primary)' : 'transparent' }} />
                </button>
              )
            })}
          </div>
        </div>

        {/* Tab body */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '18px 24px 24px' }}>
          {tab === 'details' && (
            <>
              {/* AI summary - a brief of the whole thread, persisted on the task */}
              <div className={task.ai_summary ? 'ai-border' : undefined}
                style={{ marginBottom: 22, ...(task.ai_summary ? {} : { border: '1px solid var(--border)', borderRadius: 14 }) }}>
                <div className={task.ai_summary ? 'inner' : undefined}
                  style={{ background: task.ai_summary ? 'var(--ai-grad-soft)' : 'var(--surface-2)', borderRadius: task.ai_summary ? 13 : 14, padding: 14 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                    <span style={{ width: 26, height: 26, borderRadius: 8, background: 'var(--ai-grad)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                      <Icon name="sparkles" size={12} style={{ color: 'white' }} />
                    </span>
                    <span style={{ fontWeight: 600, fontSize: 13 }}>AI summary</span>
                    <span style={{ flex: 1 }} />
                    <button className="btn btn-ai btn-sm" style={{ height: 27 }} disabled={aiBusy !== null} onClick={aiSummarize}>
                      {aiBusy === 'summary'
                        ? <><span className="spinner" style={{ borderTopColor: 'white' }} /> Summarizing…</>
                        : <><Icon name={task.ai_summary ? 'refresh' : 'sparkles'} size={11} /> {task.ai_summary ? 'Regenerate' : 'Summarize'}</>}
                    </button>
                  </div>
                  {task.ai_summary
                    ? <div style={{ fontSize: 13.5, lineHeight: 1.65, color: 'var(--fg-2)', marginTop: 11, whiteSpace: 'pre-wrap' }}>{task.ai_summary}</div>
                    : <div style={{ fontSize: 12.5, color: 'var(--muted)', marginTop: 8 }}>
                        Roll up the description, subtasks, comments and linked PRs into a short brief anyone can catch up on.
                      </div>}
                </div>
              </div>

              {/* Description */}
              <div style={{ marginBottom: 24 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 9 }}>
                  <span style={SECTION}>Description</span>
                  <span style={{ flex: 1 }} />
                  <button className="btn btn-ai btn-sm" style={{ height: 26 }} disabled={aiBusy !== null} onClick={aiDescribe}>
                    {aiBusy === 'describe' ? <><span className="spinner" style={{ borderTopColor: 'white' }} /> Writing…</> : <><Icon name="sparkles" size={11} /> {desc.trim() ? 'Rewrite with AI' : 'Draft with AI'}</>}
                  </button>
                </div>
                <textarea value={desc} onChange={e => setDesc(e.target.value)} rows={4} placeholder="Add detail so anyone can pick this up…"
                  onBlur={() => { if (desc !== (task.description ?? '')) onPatch(task.id, { description: desc }) }}
                  style={{ width: '100%', border: '1px solid var(--border)', borderRadius: 10, padding: 12, fontSize: 13.5, lineHeight: 1.65, color: 'var(--fg-2)', resize: 'vertical', outline: 'none', fontFamily: 'inherit', background: 'var(--surface)' }} />
              </div>

              {/* Attachments */}
              <div style={{ marginBottom: 24 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
                  <span style={SECTION}>Attachments</span>
                  {attachments.length > 0 && <span style={{ fontSize: 11.5, color: 'var(--muted)' }}>{attachments.length}</span>}
                  <span style={{ flex: 1 }} />
                  <button className="btn btn-sm" style={{ height: 26 }} disabled={uploading} onClick={() => fileRef.current?.click()}>
                    {uploading ? <><span className="spinner" /> Uploading…</> : <><Icon name="paperclip" size={11} /> Add file</>}
                  </button>
                </div>
                {attachments.length === 0 && !uploading && (
                  <div
                    onDragOver={e => { e.preventDefault() }}
                    onDrop={e => { e.preventDefault(); onFiles(e.dataTransfer.files) }}
                    style={{ border: '1px dashed var(--border-strong)', borderRadius: 10, padding: '18px 12px', textAlign: 'center', color: 'var(--muted-2)', fontSize: 12.5 }}>
                    Drop images or files here - they’re shared with the workspace.
                  </div>
                )}
                {attachments.length > 0 && (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 9 }}>
                    {attachments.map(a => (
                      <div key={a.id} className="attach-card" style={{ border: '1px solid var(--border)', borderRadius: 10, overflow: 'hidden', position: 'relative', background: 'var(--surface)' }}>
                        <a href={a.url} target="_blank" rel="noreferrer" style={{ display: 'block', textDecoration: 'none', color: 'inherit' }}>
                          {isImage(a.mime)
                            ? <img src={a.url} alt={a.name} style={{ width: '100%', height: 84, objectFit: 'cover', display: 'block' }} />
                            : <div style={{ height: 84, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--surface-2)' }}><Icon name="doc" size={22} style={{ color: 'var(--muted-2)' }} /></div>}
                          <div style={{ padding: '7px 9px' }}>
                            <div style={{ fontSize: 12, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.name}</div>
                            <div style={{ fontSize: 10.5, color: 'var(--muted-2)' }}>{fmtBytes(a.size)}</div>
                          </div>
                        </a>
                        <button className="attach-del btn btn-ghost btn-icon btn-sm" onClick={() => dropAttachment(a.id)} aria-label={`Remove ${a.name}`}
                          style={{ position: 'absolute', top: 5, right: 5, width: 22, height: 22, background: 'rgba(255,255,255,0.92)', border: '1px solid var(--border)' }}>
                          <Icon name="x" size={11} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Linked work */}
              <div style={{ marginBottom: 24 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
                  <span style={SECTION}>Linked work</span>
                  {links.length > 0 && <span style={{ fontSize: 11.5, color: 'var(--muted)' }}>{links.length}</span>}
                  <span style={{ flex: 1 }} />
                  <button className="btn btn-sm" style={{ height: 26 }} onClick={() => openModal(<LinkPrModal task={task} onLinked={onReplace} />)}>
                    <Icon name="pr" size={11} /> Link PR
                  </button>
                </div>
                {links.length === 0 && <div style={{ fontSize: 12.5, color: 'var(--muted-2)' }}>No pull requests or issues linked yet.</div>}
                {links.map(l => (
                  <div key={l.id} className="link-row" style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '9px 10px', border: '1px solid var(--border)', borderRadius: 10, marginBottom: 7, background: 'var(--surface)' }}>
                    <Icon name={l.kind === 'github_pr' ? 'pr' : 'external'} size={14} style={{ color: 'var(--muted)', flexShrink: 0 }} />
                    {l.number != null && <span className="mono" style={{ fontSize: 11.5, color: 'var(--muted-2)' }}>#{l.number}</span>}
                    <a href={l.url} target="_blank" rel="noreferrer" style={{ flex: 1, minWidth: 0, fontSize: 13, fontWeight: 500, color: 'var(--fg)', textDecoration: 'none', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{l.title}</a>
                    {l.state && (
                      <span style={{ fontSize: 10.5, fontWeight: 600, padding: '2px 8px', borderRadius: 999, textTransform: 'capitalize',
                        background: l.state === 'open' ? '#f0fdf4' : l.state === 'draft' ? '#f4f6f8' : 'var(--violet-soft)',
                        color: l.state === 'open' ? '#16a34a' : l.state === 'draft' ? '#64748b' : '#8b5cf6' }}>{l.state}</span>
                    )}
                    <button className="btn btn-ghost btn-icon btn-sm link-del" style={{ width: 22, height: 22 }} onClick={() => dropLink(l.id)} aria-label="Unlink"><Icon name="x" size={11} /></button>
                  </div>
                ))}
              </div>

              {/* Subtasks */}
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
                  <span style={SECTION}>Subtasks</span>
                  {subtasks.length > 0 && <span style={{ fontSize: 11.5, color: 'var(--muted)' }}>{doneCount}/{subtasks.length}</span>}
                  <span style={{ flex: 1 }} />
                  <button className="btn btn-ai btn-sm" style={{ height: 26 }} disabled={aiBusy !== null} onClick={aiSplit}>
                    {aiBusy === 'split' ? <><span className="spinner" style={{ borderTopColor: 'white' }} /> Splitting…</> : <><Icon name="sparkles" size={11} /> Auto-split</>}
                  </button>
                  <button className="btn btn-sm" style={{ height: 26 }} onClick={() => setNewSubtask('')}><Icon name="plus" size={11} /> Add</button>
                </div>
                {subtasks.length > 0 && (
                  <div style={{ height: 5, borderRadius: 999, background: 'var(--surface-3)', marginBottom: 10, overflow: 'hidden' }}>
                    <div style={{ height: '100%', width: `${pct}%`, borderRadius: 999, background: pct === 100 ? 'var(--success)' : 'var(--primary)', transition: 'width 350ms ease' }} />
                  </div>
                )}
                {subtasks.length === 0 && newSubtask === null && (
                  <div style={{ fontSize: 12.5, color: 'var(--muted-2)' }}>No subtasks yet - add one or let AI split this task.</div>
                )}
                {subtasks.map(st => (
                  <div key={st.id} className="subtask-row" style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 6px', borderRadius: 8 }}>
                    <button onClick={() => setSubtasks(subtasks.map(x => x.id === st.id ? { ...x, done: !x.done } : x))} aria-label={st.done ? 'Mark not done' : 'Mark done'}
                      style={{ width: 17, height: 17, borderRadius: 5, border: `1.5px solid ${st.done ? 'var(--primary)' : 'var(--border-strong)'}`, background: st.done ? 'var(--primary)' : 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, cursor: 'pointer' }}>
                      {st.done && <Icon name="check" size={10} style={{ color: 'white' }} stroke={3} />}
                    </button>
                    <span style={{ flex: 1, fontSize: 13, color: st.done ? 'var(--muted)' : 'var(--fg)', textDecoration: st.done ? 'line-through' : 'none' }}>{st.text}</span>
                    <button className="btn btn-ghost btn-icon btn-sm subtask-del" style={{ width: 24, height: 24, color: 'var(--muted)' }} title="Remove" onClick={() => setSubtasks(subtasks.filter(x => x.id !== st.id))}><Icon name="x" size={11} /></button>
                  </div>
                ))}
                {newSubtask !== null && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 6px' }}>
                    <span style={{ width: 17, height: 17, borderRadius: 5, border: '1.5px solid var(--border-strong)', flexShrink: 0 }} />
                    <input autoFocus value={newSubtask} onChange={e => setNewSubtask(e.target.value)}
                      onKeyDown={e => { if (e.key === 'Enter') addSubtask(); if (e.key === 'Escape') setNewSubtask(null) }}
                      onBlur={() => { if ((newSubtask ?? '').trim()) addSubtask(); else setNewSubtask(null) }}
                      placeholder="Subtask title…" style={{ flex: 1, border: 0, outline: 'none', fontSize: 13, background: 'transparent' }} />
                  </div>
                )}
              </div>
            </>
          )}

          {tab === 'comments' && (
            <>
              {comments.length === 0 && <div style={{ fontSize: 13, color: 'var(--muted-2)', padding: '8px 0 16px' }}>No comments yet - start the conversation below.</div>}
              {comments.map((c, i) => (
                <div key={c.id} style={{ display: 'flex', gap: 11, padding: '11px 0', borderTop: i ? '1px solid var(--border)' : undefined }}>
                  <Avatar name={c.author_name} url={maps.memberMap[c.author_id]?.avatar_url} size="md" style={{ flexShrink: 0 }} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                      <b style={{ fontSize: 13, fontWeight: 600 }}>{c.author_name}</b>
                      <span style={{ fontSize: 11.5, color: 'var(--muted-2)' }}>{relTime(c.created_at)}</span>
                    </div>
                    <div style={{ fontSize: 13.5, color: 'var(--fg-2)', marginTop: 4, lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>{c.text}</div>
                  </div>
                </div>
              ))}
            </>
          )}

          {tab === 'activity' && (
            <>
              {activity === null && <div style={{ fontSize: 12.5, color: 'var(--muted)' }}><span className="spinner" /> Loading…</div>}
              {activity?.length === 0 && <div style={{ fontSize: 12.5, color: 'var(--muted-2)' }}>No activity yet.</div>}
              {(activity ?? []).map((a, i) => (
                <div key={a.id} style={{ display: 'flex', gap: 11, padding: '9px 0', borderTop: i ? '1px solid var(--border)' : undefined }}>
                  <Avatar name={actorName(a)} url={a.actor_id ? maps.memberMap[a.actor_id]?.avatar_url : null} size="md" style={{ flexShrink: 0 }} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 13, lineHeight: 1.5 }}><b style={{ fontWeight: 600 }}>{actorName(a)}</b> <span style={{ color: 'var(--muted)' }}>{a.summary}</span></div>
                    {a.verb === 'commented' && typeof a.meta?.text === 'string' && (
                      <div style={{ fontSize: 13, color: 'var(--fg-2)', marginTop: 5, padding: '9px 11px', background: 'var(--surface-2)', borderRadius: 9, lineHeight: 1.55 }}>{a.meta.text}</div>
                    )}
                    <div style={{ fontSize: 11, color: 'var(--muted-2)', marginTop: 3 }}>{relTime(a.created_at)}</div>
                  </div>
                </div>
              ))}
            </>
          )}
        </div>

        {/* Composer - only where it belongs */}
        {tab === 'comments' && (
          <div style={{ padding: '12px 20px', borderTop: '1px solid var(--border)', flexShrink: 0 }}>
            <div style={{ border: '1px solid var(--border-strong)', borderRadius: 12, background: 'var(--surface)' }}>
              <textarea value={comment} onChange={e => setComment(e.target.value)} rows={2} placeholder="Leave a comment…  (⌘↵ to send)"
                onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); sendComment() } }}
                style={{ width: '100%', padding: '10px 13px', fontSize: 13, background: 'transparent', resize: 'none', border: 0, outline: 'none', lineHeight: 1.5, fontFamily: 'inherit' }} />
              <div style={{ display: 'flex', justifyContent: 'flex-end', padding: '6px 8px' }}>
                <button className="btn btn-primary btn-sm" disabled={!comment.trim() || sending} onClick={sendComment} style={{ height: 28, gap: 5 }}>
                  {sending ? <span className="spinner" style={{ borderTopColor: 'white' }} /> : <Icon name="send" size={11} />} Comment
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
