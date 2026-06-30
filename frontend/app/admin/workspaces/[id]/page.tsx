import { AdminWorkspaceDetailScreen } from '@/components/admin/screens/WorkspaceDetail'

export const metadata = { title: 'Admin · Workspace - FlowAI' }

export default async function AdminWorkspaceDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  return <AdminWorkspaceDetailScreen workspaceId={id} />
}
