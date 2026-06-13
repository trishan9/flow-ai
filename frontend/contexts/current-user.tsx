'use client'

// The signed-in user, shared client-side.
//
// The workspace layout fetches the user on the SERVER and passes it down, so
// anything editing the profile (avatar, name, cover) used to leave the sidebar
// showing a stale copy until a full reload. Every consumer now reads from here
// and `setUser` after a save updates them all at once.

import React from 'react'
import type { User } from '@/types/auth'
import { getMeClient } from '@/lib/api/profile'

type Ctx = {
  user: User
  /** Replace the cached user - call with whatever the API returned from a save. */
  setUser: (u: User) => void
  /** Re-read from the server (e.g. after an action elsewhere changed it). */
  refresh: () => Promise<void>
}

const CurrentUserContext = React.createContext<Ctx | null>(null)

export function CurrentUserProvider({ initialUser, children }: { initialUser: User; children: React.ReactNode }) {
  const [user, setUser] = React.useState<User>(initialUser)

  // The server-rendered user wins on navigation between workspaces.
  React.useEffect(() => { setUser(initialUser) }, [initialUser])

  const refresh = React.useCallback(async () => {
    try { setUser(await getMeClient()) } catch { /* keep the cached copy */ }
  }, [])

  const value = React.useMemo(() => ({ user, setUser, refresh }), [user, refresh])
  return <CurrentUserContext.Provider value={value}>{children}</CurrentUserContext.Provider>
}

export function useCurrentUser(): Ctx {
  const ctx = React.useContext(CurrentUserContext)
  if (!ctx) throw new Error('useCurrentUser must be used inside <CurrentUserProvider>')
  return ctx
}
