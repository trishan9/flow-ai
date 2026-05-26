import { redirect } from 'next/navigation'
import { getMe } from '@/lib/api/auth'
import { getWorkspacesServer } from '@/lib/api/workspaces'
import { CurrentUserProvider } from '@/contexts/current-user'
import { WorkspaceProvider } from '@/contexts/workspace-context'
import { PermissionsProvider } from '@/contexts/permissions'
import { ModalProvider } from '@/components/layout/modal-context'
import { AppShell } from '@/components/layout/AppShell'

/**
 * Workspace shell layout. Runs on the server: it authenticates the request,
 * seeds the workspace list, and mounts the client provider tree the sidebar,
 * topbar and screens all read from.
 */
export default async function WorkspaceLayout({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ workspaceId: string }>
}) {
  const { workspaceId } = await params
  const [user, workspaces] = await Promise.all([getMe(), getWorkspacesServer()])

  if (!user) redirect('/login')
  if (workspaces.length === 0) redirect('/onboarding')
  // The URL must address a workspace this user actually belongs to; otherwise
  // fall back to their first workspace's dashboard.
  if (!workspaces.some((w) => w.id === workspaceId)) {
    redirect(`/w/${workspaces[0].id}/dashboard`)
  }

  return (
    <CurrentUserProvider initialUser={user}>
      <WorkspaceProvider initialWorkspaces={workspaces} activeWorkspaceId={workspaceId}>
        <PermissionsProvider>
          <ModalProvider>
            <AppShell>{children}</AppShell>
          </ModalProvider>
        </PermissionsProvider>
      </WorkspaceProvider>
    </CurrentUserProvider>
  )
}
