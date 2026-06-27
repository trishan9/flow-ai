import { Topbar } from '@/components/layout/Topbar'
import { RequirePermission } from '@/components/flowai/RequirePermission'
import { FlowAIScreen } from '@/components/flowai/Screen'
import { InvoicingScreen } from '@/components/flowai/screens/Invoicing'

export const metadata = { title: 'Invoicing' }

export default function InvoicingPage() {
  return (
    <>
      <Topbar title="Invoicing" />
      <RequirePermission permission="view_invoicing" label="Invoicing">
        <FlowAIScreen>
        <InvoicingScreen />
      </FlowAIScreen>
      </RequirePermission>
    </>
  )
}
