import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { getMe } from '@/lib/api/auth'
import { getWorkspacesServer } from '@/lib/api/workspaces'
import { OnboardingForm } from '@/components/onboarding/OnboardingForm'

export const metadata: Metadata = { title: 'Get started' }

export default async function OnboardingPage() {
  const user = await getMe()
  if (!user) redirect('/login')

  // Already has a workspace → straight to it.
  const workspaces = await getWorkspacesServer()
  if (workspaces.length > 0) redirect(`/w/${workspaces[0].id}/dashboard`)

  const firstName = user.name?.trim().split(/\s+/)[0]
  return <OnboardingForm firstName={firstName} />
}
