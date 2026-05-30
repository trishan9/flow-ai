'use client'

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react'
import { usePathname, useRouter } from 'next/navigation'
import type { Workspace, Project } from '@/types/workspace'
import { getWorkspaces, getProjects } from '@/lib/api/workspaces'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface WorkspaceContextValue {
  workspaces: Workspace[]
  activeWorkspace: Workspace | null
  setActiveWorkspace: (workspace: Workspace) => void
  projects: Project[]
  activeProject: Project | null
  /** Pass a project to scope work to it, or null for "All projects". */
  setActiveProject: (project: Project | null) => void
  refreshWorkspaces: () => Promise<void>
  refreshProjects: () => Promise<void>
  isLoading: boolean
  switching: boolean
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null)

// The active project is a per-workspace preference (null = "All projects"), so a
// member returns to the same project scope they were last working in.
const projectKey = (wsId: string) => `flowai:active-project:${wsId}`
function readSavedProjectId(wsId: string): string | null {
  if (typeof window === 'undefined') return null
  try { return window.localStorage.getItem(projectKey(wsId)) } catch { return null }
}
function writeSavedProjectId(wsId: string, projectId: string | null) {
  if (typeof window === 'undefined') return
  try {
    if (projectId) window.localStorage.setItem(projectKey(wsId), projectId)
    else window.localStorage.removeItem(projectKey(wsId))
  } catch { /* ignore */ }
}

export function useWorkspace(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext)
  if (!ctx) throw new Error('useWorkspace must be used inside WorkspaceProvider')
  return ctx
}

// ---------------------------------------------------------------------------
// Provider - seeded from the server, active workspace driven by the URL param.
// ---------------------------------------------------------------------------

export function WorkspaceProvider({
  children,
  initialWorkspaces = [],
  activeWorkspaceId,
}: {
  children: ReactNode
  initialWorkspaces?: Workspace[]
  activeWorkspaceId?: string
}) {
  const router = useRouter()
  const pathname = usePathname()
  const [workspaces, setWorkspaces] = useState<Workspace[]>(initialWorkspaces)
  const [activeWorkspace, setActiveWorkspaceState] = useState<Workspace | null>(
    () => initialWorkspaces.find((w) => w.id === activeWorkspaceId) ?? initialWorkspaces[0] ?? null,
  )
  const [projects, setProjects] = useState<Project[]>([])
  const [activeProject, setActiveProjectState] = useState<Project | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [switching, setSwitching] = useState(false)

  // Keep the active workspace in sync with the URL param (e.g. on navigation).
  // Reaching the new workspace id means a switch has finished.
  useEffect(() => {
    const match = workspaces.find((w) => w.id === activeWorkspaceId)
    if (match) setActiveWorkspaceState(match)
    setSwitching(false)
  }, [activeWorkspaceId, workspaces])

  const refreshWorkspaces = useCallback(async () => {
    try {
      const data = await getWorkspaces()
      setWorkspaces(data)
    } catch {
      // silently ignore - keep the server-seeded list
    }
  }, [])

  const refreshProjects = useCallback(async () => {
    if (!activeWorkspace) return
    try {
      const data = await getProjects(activeWorkspace.id)
      setProjects(data)
      setActiveProjectState((prev) => {
        // Keep the current selection if it still exists…
        const stillExists = prev ? data.find((p) => p.id === prev.id) : null
        if (stillExists) return stillExists
        // …otherwise restore the last project chosen for this workspace. Default
        // is "All projects" (null) rather than auto-picking the first project, so
        // nothing is silently scoped away.
        const savedId = readSavedProjectId(activeWorkspace.id)
        return (savedId ? data.find((p) => p.id === savedId) : null) ?? null
      })
    } catch {
      setProjects([])
      setActiveProjectState(null)
    }
  }, [activeWorkspace])

  // Load projects whenever the active workspace changes.
  useEffect(() => {
    if (activeWorkspace) refreshProjects()
  }, [activeWorkspace, refreshProjects])

  // Sub-routes that are meaningless in another workspace (they address a
  // specific record), so switching from them falls back to the dashboard.
  const ENTITY_ROUTES = ['profile']

  // Switching a workspace keeps you on the same section - if you're in Chat and
  // switch, you land in the new workspace's Chat, not its dashboard.
  const setActiveWorkspace = useCallback(
    (workspace: Workspace) => {
      if (workspace.id !== activeWorkspaceId) setSwitching(true)
      setActiveWorkspaceState(workspace)
      setActiveProjectState(null)
      setProjects([])

      // pathname looks like /w/<id>/<section>[/...]; carry <section> across.
      const m = /^\/w\/[^/]+\/([^/?#]+)/.exec(pathname ?? '')
      const section = m?.[1]
      const keep = section && !ENTITY_ROUTES.includes(section) ? section : 'dashboard'
      router.push(`/w/${workspace.id}/${keep}`)
    },
    [router, activeWorkspaceId, pathname],
  )

  const setActiveProject = useCallback((project: Project | null) => {
    setActiveProjectState(project)
    if (activeWorkspace) writeSavedProjectId(activeWorkspace.id, project?.id ?? null)
  }, [activeWorkspace])

  return (
    <WorkspaceContext.Provider
      value={{
        workspaces,
        activeWorkspace,
        setActiveWorkspace,
        projects,
        activeProject,
        setActiveProject,
        refreshWorkspaces,
        refreshProjects,
        isLoading,
        switching,
      }}
    >
      {switching && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, height: 3, zIndex: 9999, overflow: 'hidden', background: 'transparent' }}>
          <div
            style={{
              height: '100%', width: '40%', borderRadius: 999,
              background: 'linear-gradient(90deg,#16a34a,#14b8a6,#0ea5e9)',
              animation: 'flowai-switch-bar 1s ease-in-out infinite',
            }}
          />
          <style>{`@keyframes flowai-switch-bar{0%{margin-left:-40%}100%{margin-left:100%}}`}</style>
        </div>
      )}
      {children}
    </WorkspaceContext.Provider>
  )
}
