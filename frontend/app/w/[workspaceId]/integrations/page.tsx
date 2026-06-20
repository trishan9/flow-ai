import { Topbar } from '@/components/layout/Topbar'
import { RequirePermission } from '@/components/flowai/RequirePermission'
import { FlowAIScreen } from '@/components/flowai/Screen'
import { IntegrationsScreen } from '@/components/flowai/screens/Integrations'

export const metadata = { title: 'Integrations' }

export default function IntegrationsPage() {
  return (
    <>
      <Topbar title="Integrations" />
      <RequirePermission permission="view_integrations" label="Integrations">
        <FlowAIScreen>
        <IntegrationsScreen />
      </FlowAIScreen>
      </RequirePermission>
    </>
  )
}
