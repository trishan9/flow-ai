'use client'

import { useEffect, useRef, useState } from 'react'
import { Check, Layers, Link2, Plus, Settings } from 'lucide-react'
import { useWorkspace } from '@/contexts/workspace-context'
import { useModal } from '@/components/layout/modal-context'
import type { Workspace, Project } from '@/types/workspace'
import { CreateWorkspaceModal } from '@/components/modals/CreateWorkspaceModal'
import { CreateProjectModal } from '@/components/modals/CreateProjectModal'
import { JoinWorkspaceModal } from '@/components/modals/JoinWorkspaceModal'
import { WorkspaceAvatar } from '@/components/flowai/workspace-icon'

interface WorkspaceSwitcherPanelProps {
  onClose: () => void
}

function avColor(name: string): string {
  const palette = [
    '#6366f1', '#0ea5e9', '#10b981', '#f59e0b',
    '#ef4444', '#ec4899', '#8b5cf6', '#14b8a6', '#f97316',
  ]
  let hash = 0
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash)
  }
  return palette[Math.abs(hash) % palette.length]
}

function ActionItem({ icon, label, onClick }: { icon: React.ReactNode; label: string; onClick: () => void }) {
  const [hovered, setHovered] = useState(false)
  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        display: 'flex', alignItems: 'center', gap: 8, width: '100%',
        padding: '7px 10px', borderRadius: 7, fontSize: 12.5,
        color: 'var(--fg-2)', background: hovered ? 'var(--surface-2)' : 'transparent',
        border: 'none', cursor: 'pointer', textAlign: 'left', transition: 'background 120ms',
      }}
    >
      <span style={{ color: 'var(--muted)', display: 'flex', flexShrink: 0 }}>{icon}</span>
      {label}
    </button>
  )
}

function WorkspaceRow({
  workspace,
  isActive,
  onClick,
}: {
  workspace: Workspace
  isActive: boolean
  onClick: () => void
}) {
  const bg = avColor(workspace.name)

  return (
    <button
      onClick={onClick}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        width: '100%',
        padding: '7px 8px',
        borderRadius: 8,
        background: isActive ? 'var(--primary-soft)' : 'transparent',
        border: 'none',
        cursor: 'pointer',
        textAlign: 'left',
        transition: 'background 150ms',
      }}
      onMouseEnter={(e) => {
        if (!isActive) (e.currentTarget as HTMLButtonElement).style.background = 'var(--surface-2)'
      }}
      onMouseLeave={(e) => {
        (e.currentTarget as HTMLButtonElement).style.background = isActive ? 'var(--primary-soft)' : 'transparent'
      }}
    >
      {/* Avatar */}
      <WorkspaceAvatar ws={{ ...workspace, color: workspace.color || bg }} size={24} radius={6} />

      {/* Info */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div
          style={{
            fontSize: 12.5,
            fontWeight: 600,
            color: isActive ? 'var(--primary)' : 'var(--fg)',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {workspace.name}
        </div>
        <div style={{ fontSize: 11, color: 'var(--muted-2)' }}>
          {workspace.plan} &middot; {workspace.role}
        </div>
      </div>

      {/* Check */}
      {isActive && <Check size={14} color="var(--primary)" strokeWidth={2.5} />}
    </button>
  )
}

function ProjectRow({
  project,
  isActive,
  onClick,
}: {
  project: Project
  isActive: boolean
  onClick: () => void
}) {
  return (
    <button
      onClick={onClick}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        width: '100%',
        padding: '6px 8px',
        borderRadius: 8,
        background: isActive ? 'var(--primary-soft)' : 'transparent',
        border: 'none',
        cursor: 'pointer',
        textAlign: 'left',
        transition: 'background 150ms',
      }}
      onMouseEnter={(e) => {
        if (!isActive) (e.currentTarget as HTMLButtonElement).style.background = 'var(--surface-2)'
      }}
      onMouseLeave={(e) => {
        (e.currentTarget as HTMLButtonElement).style.background = isActive ? 'var(--primary-soft)' : 'transparent'
      }}
    >
      {/* Color dot */}
      <div
        style={{
          width: 10,
          height: 10,
          borderRadius: '50%',
          background: project.color || 'var(--primary)',
          flexShrink: 0,
        }}
      />

      {/* Name */}
      <span
        style={{
          flex: 1,
          fontSize: 12.5,
          fontWeight: isActive ? 600 : 400,
          color: isActive ? 'var(--primary)' : 'var(--fg)',
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
        }}
      >
        {project.name}
      </span>

      {isActive && <Check size={13} color="var(--primary)" strokeWidth={2.5} />}
    </button>
  )
}

export function WorkspaceSwitcherPanel({ onClose }: WorkspaceSwitcherPanelProps) {
  const { workspaces, activeWorkspace, setActiveWorkspace, projects, activeProject, setActiveProject } =
    useWorkspace()
  const { open } = useModal()
  const panelRef = useRef<HTMLDivElement>(null)

  // Close on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        onClose()
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [onClose])

  const handleCreateWorkspace = () => {
    onClose()
    open(<CreateWorkspaceModal />)
  }

  const handleJoinWorkspace = () => {
    onClose()
    open(<JoinWorkspaceModal />)
  }

  const handleCreateProject = () => {
    onClose()
    open(<CreateProjectModal />)
  }

  return (
    <div
      ref={panelRef}
      style={{
        position: 'absolute',
        left: 10,
        // Fixed width so it stays usable on the collapsed 68px rail.
        width: 240,
        top: '100%',
        marginTop: 6,
        background: 'var(--surface)',
        border: '1px solid var(--border)',
        borderRadius: 12,
        boxShadow: '0 12px 40px rgba(11,20,16,0.12), 0 4px 12px rgba(11,20,16,0.06)',
        zIndex: 100,
        overflow: 'hidden',
      }}
    >
      {/* Workspaces section */}
      <div style={{ padding: '8px 6px 4px' }}>
        <div
          style={{
            fontSize: 10,
            fontWeight: 600,
            textTransform: 'uppercase',
            letterSpacing: '0.07em',
            color: 'var(--muted-2)',
            padding: '0 8px 6px',
          }}
        >
          Workspaces
        </div>
        {workspaces.map((ws) => (
          <WorkspaceRow
            key={ws.id}
            workspace={ws}
            isActive={activeWorkspace?.id === ws.id}
            onClick={() => {
              setActiveWorkspace(ws)
              onClose()
            }}
          />
        ))}
        {workspaces.length === 0 && (
          <div style={{ padding: '6px 8px', fontSize: 12, color: 'var(--muted-2)' }}>
            No workspaces yet
          </div>
        )}
      </div>

      {/* Actions - full-width vertical menu items */}
      <div style={{ padding: '4px 6px', borderTop: '1px solid var(--border)', borderBottom: '1px solid var(--border)' }}>
        <ActionItem icon={<Plus size={13} strokeWidth={2} />} label="Create workspace" onClick={handleCreateWorkspace} />
        <ActionItem icon={<Link2 size={13} strokeWidth={2} />} label="Join with invite link" onClick={handleJoinWorkspace} />
        <ActionItem icon={<Settings size={13} strokeWidth={1.8} />} label="Workspace settings" onClick={onClose} />
      </div>

      {/* Projects section */}
      <div style={{ padding: '8px 6px 6px' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            padding: '0 8px 6px',
          }}
        >
          <span
            style={{
              fontSize: 10,
              fontWeight: 600,
              textTransform: 'uppercase',
              letterSpacing: '0.07em',
              color: 'var(--muted-2)',
              flex: 1,
            }}
          >
            Projects
          </span>
          <button
            onClick={handleCreateProject}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 3,
              fontSize: 11,
              fontWeight: 600,
              color: 'var(--primary)',
              background: 'var(--primary-soft)',
              border: 'none',
              borderRadius: 5,
              padding: '2px 6px',
              cursor: 'pointer',
              transition: 'background 150ms',
            }}
            onMouseEnter={(e) => {
              (e.currentTarget as HTMLButtonElement).style.background = '#d8f5e1'
            }}
            onMouseLeave={(e) => {
              (e.currentTarget as HTMLButtonElement).style.background = 'var(--primary-soft)'
            }}
          >
            <Plus size={11} strokeWidth={2.5} />
            New
          </button>
        </div>

        {/* All projects - the default, unscoped view */}
        <button
          onClick={() => {
            setActiveProject(null)
            onClose()
          }}
          style={{
            display: 'flex', alignItems: 'center', gap: 8, width: '100%',
            padding: '6px 8px', borderRadius: 8, border: 'none', cursor: 'pointer', textAlign: 'left',
            background: !activeProject ? 'var(--primary-soft)' : 'transparent', transition: 'background 150ms',
          }}
          onMouseEnter={(e) => { if (activeProject) (e.currentTarget as HTMLButtonElement).style.background = 'var(--surface-2)' }}
          onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.background = !activeProject ? 'var(--primary-soft)' : 'transparent' }}
        >
          <span style={{ width: 10, display: 'flex', justifyContent: 'center', flexShrink: 0 }}>
            <Layers size={12} strokeWidth={2} color={!activeProject ? 'var(--primary)' : 'var(--muted)'} />
          </span>
          <span style={{ flex: 1, fontSize: 12.5, fontWeight: !activeProject ? 600 : 400, color: !activeProject ? 'var(--primary)' : 'var(--fg)' }}>
            All projects
          </span>
          {!activeProject && <Check size={13} color="var(--primary)" strokeWidth={2.5} />}
        </button>

        {projects.map((proj) => (
          <ProjectRow
            key={proj.id}
            project={proj}
            isActive={activeProject?.id === proj.id}
            onClick={() => {
              setActiveProject(proj)
              onClose()
            }}
          />
        ))}
        {projects.length === 0 && (
          <div style={{ padding: '6px 8px', fontSize: 12, color: 'var(--muted-2)' }}>
            No projects yet - create one to group tasks.
          </div>
        )}
      </div>
    </div>
  )
}
