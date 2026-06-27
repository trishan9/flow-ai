import { Topbar } from '@/components/layout/Topbar'
import { RequirePermission } from '@/components/flowai/RequirePermission'
import { FlowAIScreen } from '@/components/flowai/Screen'
import { CRMScreen } from '@/components/flowai/screens/CRM'

export const metadata = { title: 'CRM' }

export default function CrmPage() {
  return (
    <>
      <Topbar title="CRM" />
      <RequirePermission permission="view_crm" label="CRM">
        <FlowAIScreen>
        <CRMScreen />
      </FlowAIScreen>
      </RequirePermission>
    </>
  )
}
