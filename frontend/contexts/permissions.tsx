'use client'

// Workspace permission gating. The current user's effective permissions come
// from the backend (owner → all, admins → all, otherwise the union of their
// roles), so the UI never invents access it can't back up server-side.

import React from 'react'
import { useWorkspace } from '@/contexts/workspace-context'
import { getMyPermissions, type MyPermissions } from '@/lib/api/roles'

interface PermState {
  loading: boolean
  isOwner: boolean
  perms: Set<string>
}

const EMPTY: PermState = { loading: true, isOwner: false, perms: new Set() }

const PermContext = React.createContext<{
  state: PermState
  has: (key: string) => boolean
  refresh: () => void
}>({ state: EMPTY, has: () => true, refresh: () => {} })

export function PermissionsProvider({ children }: { children: React.ReactNode }) {
  const wsId = useWorkspace().activeWorkspace?.id
  const [state, setState] = React.useState<PermState>(EMPTY)

  const load = React.useCallback(() => {
    if (!wsId) return
    setState(s => ({ ...s, loading: true }))
    getMyPermissions(wsId)
      .then((r: MyPermissions) => setState({ loading: false, isOwner: r.is_owner, perms: new Set(r.permissions) }))
      // On failure, fail OPEN (don't lock a member out over a transient error) -
      // the backend still enforces every action, so this is display-only.
      .catch(() => setState({ loading: false, isOwner: true, perms: new Set() }))
  }, [wsId])

  React.useEffect(() => { load() }, [load])

  const has = React.useCallback(
    (key: string) => state.loading || state.isOwner || state.perms.has(key),
    [state],
  )

  return (
    <PermContext.Provider value={{ state, has, refresh: load }}>
      {children}
    </PermContext.Provider>
  )
}

export function usePermissions() {
  return React.useContext(PermContext)
}

/** Convenience: does the current user have this permission? */
export function useCan(key: string): boolean {
  return usePermissions().has(key)
}
