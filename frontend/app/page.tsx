import { redirect } from 'next/navigation'
import { getMe } from '@/lib/api/auth'
import { getWorkspacesServer } from '@/lib/api/workspaces'
import { LandingPage } from '@/components/landing/LandingPage'

// Root route: signed-in visitors are sent straight to their workspace (or
// onboarding); everyone else sees the marketing landing page. `proxy.ts`
// allow-lists "/" so logged-out users reach this instead of /login.
export default async function Home() {
  const user = await getMe().catch(() => null)
  if (user) {
    const workspaces = await getWorkspacesServer().catch(() => [])
    if (workspaces.length === 0) redirect('/onboarding')
    redirect(`/w/${workspaces[0].id}/dashboard`)
  }
  return <LandingPage />
}
