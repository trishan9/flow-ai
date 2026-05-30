'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { Sparkles, Loader2, X, Check } from 'lucide-react'
import { useModal } from '@/components/layout/modal-context'
import { useWorkspace } from '@/contexts/workspace-context'
import { createTask } from '@/lib/api/tasks'
import { askAI } from '@/lib/api/ai'
import { Select } from '@/components/ui/Select'

const PRIORITIES = ['Low', 'Medium', 'High', 'Urgent'].map(v => ({ value: v, label: v }))
const STATUSES = [
  { value: 'todo', label: 'Todo' }, { value: 'in_progress', label: 'In Progress' },
  { value: 'in_review', label: 'In Review' }, { value: 'done', label: 'Done' },
]

export function NewTaskModal({ defaultTitle = '' }: { defaultTitle?: string }) {
  const { close } = useModal()
  const { activeWorkspace, projects, refreshProjects } = useWorkspace()
  const wsId = activeWorkspace?.id

  const [title, setTitle] = useState(defaultTitle)
  const [desc, setDesc] = useState('')
  const [priority, setPriority] = useState('Medium')
  const [status, setStatus] = useState('todo')
  const [projectId, setProjectId] = useState<string>(projects[0]?.id ?? '')
  const [saving, setSaving] = useState(false)
  const [aiBusy, setAiBusy] = useState(false)

  const projectOptions = [{ value: '', label: 'No project' }, ...projects.map(p => ({ value: p.id, label: p.name }))]

  const aiFill = async () => {
    if (!wsId || !title.trim()) return
    setAiBusy(true)
    try {
      const res = await askAI(wsId, `Write a concise task description with 3-4 acceptance criteria as bullet points for this task: "${title}". Return only the description.`)
      setDesc(res.answer)
    } catch (e) {
      toast.error('AI fill failed', { description: e instanceof Error ? e.message : undefined })
    } finally {
      setAiBusy(false)
    }
  }

  const create = async () => {
    if (!wsId || !title.trim()) return
    setSaving(true)
    try {
      await createTask(wsId, {
        name: title.trim(), description: desc || null, priority, status,
        project_id: projectId || null,
      })
      await refreshProjects()
      toast.success('Task created', { description: title.trim() })
      close()
    } catch (e) {
      toast.error('Could not create task', { description: e instanceof Error ? e.message : undefined })
      setSaving(false)
    }
  }

  return (
    <div style={{ width: 560, display: 'flex', flexDirection: 'column' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '18px 22px 12px' }}>
        <div style={{ width: 30, height: 30, borderRadius: 7, background: 'linear-gradient(135deg,#16a34a,#14b8a6,#0ea5e9)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Check size={15} color="#fff" strokeWidth={2.5} />
        </div>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--fg)' }}>Create task</div>
          <div style={{ fontSize: 12, color: 'var(--muted)' }}>in {activeWorkspace?.name ?? 'workspace'}</div>
        </div>
        <button onClick={close} style={iconBtn}><X size={14} /></button>
      </div>

      <div style={{ padding: '8px 22px 16px', display: 'grid', gap: 14 }}>
        <input autoFocus value={title} onChange={e => setTitle(e.target.value)} placeholder="Task title…"
          onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) create() }}
          style={{ fontSize: 16, fontWeight: 500, border: 'none', outline: 'none', padding: '4px 0', color: 'var(--fg)' }} />
        <textarea value={desc} onChange={e => setDesc(e.target.value)} rows={4} placeholder="Add a description…"
          style={{ width: '100%', padding: '9px 12px', borderRadius: 8, border: '1px solid var(--border)', fontSize: 13.5, color: 'var(--fg)', outline: 'none', resize: 'vertical', fontFamily: 'inherit', boxSizing: 'border-box' }} />
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
          <Field label="Project"><Select value={projectId} options={projectOptions} onChange={setProjectId} /></Field>
          <Field label="Priority"><Select value={priority} options={PRIORITIES} onChange={setPriority} /></Field>
          <Field label="Status"><Select value={status} options={STATUSES} onChange={setStatus} /></Field>
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '14px 22px', borderTop: '1px solid var(--border)' }}>
        <button onClick={aiFill} disabled={aiBusy || !title.trim()} style={{ ...ghostBtn, color: 'var(--primary)', background: 'var(--primary-soft)', borderColor: 'transparent' }}>
          {aiBusy ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />} AI fill
        </button>
        <div style={{ flex: 1 }} />
        <button onClick={close} style={ghostBtn}>Cancel</button>
        <button onClick={create} disabled={saving || !title.trim()} style={{ ...primaryBtn, opacity: saving || !title.trim() ? 0.6 : 1 }}>
          {saving ? <Loader2 size={13} className="animate-spin" /> : null} Create task
        </button>
      </div>
    </div>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label style={{ display: 'block', fontSize: 11.5, fontWeight: 600, color: 'var(--muted)', marginBottom: 5 }}>{label}</label>
      {children}
    </div>
  )
}

const iconBtn: React.CSSProperties = { width: 28, height: 28, borderRadius: 6, border: 'none', background: 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: 'var(--muted-2)' }
const ghostBtn: React.CSSProperties = { display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 14px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--surface)', fontSize: 13, fontWeight: 500, color: 'var(--muted)', cursor: 'pointer' }
const primaryBtn: React.CSSProperties = { display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 18px', borderRadius: 8, border: 'none', background: 'var(--primary)', color: '#fff', fontSize: 13, fontWeight: 600, cursor: 'pointer' }
