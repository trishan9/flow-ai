'use client'

import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Check, LayoutGrid, Sparkles, Zap } from 'lucide-react'
import { useModal } from '@/components/layout/modal-context'
import { useWorkspace } from '@/contexts/workspace-context'
import { createProject } from '@/lib/api/workspaces'

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const COLOR_OPTIONS = ['var(--primary)', '#0ea5e9', '#a855f7', '#f59e0b', '#ef4444', '#ec4899']

type TemplateKey = 'sprint' | 'blank' | 'template'

const TEMPLATES: { key: TemplateKey; label: string; desc: string; icon: React.ReactNode }[] = [
  {
    key: 'sprint',
    label: 'Sprint',
    desc: 'Agile sprint board',
    icon: <Zap size={18} strokeWidth={1.8} />,
  },
  {
    key: 'blank',
    label: 'Blank',
    desc: 'Start from scratch',
    icon: <LayoutGrid size={18} strokeWidth={1.8} />,
  },
  {
    key: 'template',
    label: 'Template',
    desc: 'Browse templates',
    icon: <Sparkles size={18} strokeWidth={1.8} />,
  },
]

// ---------------------------------------------------------------------------
// Modal
// ---------------------------------------------------------------------------

export function CreateProjectModal() {
  const { close } = useModal()
  const { activeWorkspace, refreshProjects, setActiveProject } = useWorkspace()

  const [name, setName] = useState('')
  const [color, setColor] = useState(COLOR_OPTIONS[0])
  const [template, setTemplate] = useState<TemplateKey>('blank')
  const [loading, setLoading] = useState(false)

  const canCreate = name.trim().length > 0 && !!activeWorkspace

  const handleCreate = async () => {
    if (!canCreate) return
    setLoading(true)
    try {
      const project = await createProject(activeWorkspace!.id, {
        name: name.trim(),
        color,
      })
      await refreshProjects()
      setActiveProject(project)
      toast.success('Project created!', {
        description: `"${project.name}" is ready.`,
      })
      close()
    } catch (err) {
      toast.error('Failed to create project', {
        description: err instanceof Error ? err.message : 'Please try again.',
      })
    } finally {
      setLoading(false)
    }
  }

  // Auto-focus handled via autoFocus prop
  useEffect(() => {
    if (!activeWorkspace) {
      toast.error('No active workspace', { description: 'Please select a workspace first.' })
      close()
    }
  }, [activeWorkspace, close])

  return (
    <div style={{ display: 'flex', flexDirection: 'column', width: 460 }}>
      {/* Header */}
      <div style={{ padding: '20px 24px 0' }}>
        <div style={{ fontSize: 17, fontWeight: 700, color: 'var(--fg)', letterSpacing: '-0.02em' }}>
          New Project
        </div>
        <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 3 }}>
          Create a project in{' '}
          <span style={{ fontWeight: 600, color: 'var(--fg-2)' }}>
            {activeWorkspace?.name ?? 'your workspace'}
          </span>
        </div>
      </div>

      {/* Body */}
      <div style={{ padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: 18 }}>
        {/* Name */}
        <div>
          <label
            style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: 'var(--fg-2)', marginBottom: 6 }}
          >
            Project name
          </label>
          <input
            autoFocus
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Website Redesign"
            onKeyDown={(e) => { if (e.key === 'Enter' && canCreate) handleCreate() }}
            style={{
              width: '100%',
              padding: '9px 12px',
              borderRadius: 8,
              border: '1px solid var(--border)',
              fontSize: 13.5,
              color: 'var(--fg)',
              outline: 'none',
              background: 'var(--surface)',
              boxSizing: 'border-box',
              transition: 'border-color 150ms',
            }}
            onFocus={(e) => { e.target.style.borderColor = 'var(--primary)' }}
            onBlur={(e) => { e.target.style.borderColor = 'var(--border)' }}
          />
        </div>

        {/* Color */}
        <div>
          <label
            style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: 'var(--fg-2)', marginBottom: 8 }}
          >
            Color
          </label>
          <div style={{ display: 'flex', gap: 8 }}>
            {COLOR_OPTIONS.map((c) => (
              <button
                key={c}
                onClick={() => setColor(c)}
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: '50%',
                  background: c,
                  border: color === c ? '2.5px solid var(--fg)' : '2.5px solid transparent',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  transition: 'transform 150ms',
                  outline: color === c ? '2px solid #fff' : 'none',
                  outlineOffset: -4,
                }}
                onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.transform = 'scale(1.15)' }}
                onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.transform = 'scale(1)' }}
              >
                {color === c && <Check size={12} color="#fff" strokeWidth={3} />}
              </button>
            ))}
          </div>
        </div>

        {/* Template */}
        <div>
          <label
            style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: 'var(--fg-2)', marginBottom: 8 }}
          >
            Start with
          </label>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
            {TEMPLATES.map((t) => {
              const isActive = template === t.key
              return (
                <button
                  key={t.key}
                  onClick={() => setTemplate(t.key)}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    padding: '14px 10px',
                    borderRadius: 10,
                    border: isActive ? '1.5px solid var(--primary)' : '1.5px solid var(--border)',
                    background: isActive ? 'var(--primary-soft)' : 'var(--surface)',
                    cursor: 'pointer',
                    transition: 'all 150ms',
                    color: isActive ? 'var(--primary)' : 'var(--muted)',
                  }}
                  onMouseEnter={(e) => {
                    if (!isActive) (e.currentTarget as HTMLButtonElement).style.background = 'var(--surface-2)'
                  }}
                  onMouseLeave={(e) => {
                    if (!isActive) (e.currentTarget as HTMLButtonElement).style.background = '#fff'
                  }}
                >
                  {t.icon}
                  <div style={{ textAlign: 'center' }}>
                    <div style={{ fontSize: 12.5, fontWeight: 600 }}>{t.label}</div>
                    <div style={{ fontSize: 11, color: isActive ? '#6a9c72' : 'var(--muted-2)', marginTop: 1 }}>
                      {t.desc}
                    </div>
                  </div>
                </button>
              )
            })}
          </div>
        </div>
      </div>

      {/* Footer */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'flex-end',
          gap: 8,
          padding: '14px 24px',
          borderTop: '1px solid var(--border)',
          background: 'var(--surface)',
        }}
      >
        <button
          onClick={close}
          style={{
            padding: '8px 16px',
            borderRadius: 8,
            border: '1px solid var(--border)',
            background: 'var(--surface)',
            fontSize: 13.5,
            fontWeight: 500,
            color: 'var(--muted)',
            cursor: 'pointer',
            transition: 'background 150ms, color 150ms',
          }}
          onMouseEnter={(e) => {
            const btn = e.currentTarget as HTMLButtonElement
            btn.style.background = 'var(--surface-2)'
            btn.style.color = 'var(--fg)'
          }}
          onMouseLeave={(e) => {
            const btn = e.currentTarget as HTMLButtonElement
            btn.style.background = '#fff'
            btn.style.color = 'var(--muted)'
          }}
        >
          Cancel
        </button>

        <button
          onClick={handleCreate}
          disabled={!canCreate || loading}
          style={{
            padding: '8px 20px',
            borderRadius: 8,
            background: canCreate && !loading ? 'var(--primary)' : 'var(--surface-3)',
            color: canCreate && !loading ? '#fff' : 'var(--muted-2)',
            border: 'none',
            fontSize: 13.5,
            fontWeight: 600,
            cursor: canCreate && !loading ? 'pointer' : 'not-allowed',
            transition: 'background 150ms',
          }}
          onMouseEnter={(e) => {
            if (canCreate && !loading) (e.currentTarget as HTMLButtonElement).style.background = '#126e34'
          }}
          onMouseLeave={(e) => {
            if (canCreate && !loading) (e.currentTarget as HTMLButtonElement).style.background = 'var(--primary)'
          }}
        >
          {loading ? 'Creating...' : 'Create project'}
        </button>
      </div>
    </div>
  )
}
