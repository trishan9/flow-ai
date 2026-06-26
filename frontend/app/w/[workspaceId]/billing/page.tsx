import { Topbar } from '@/components/layout/Topbar'
import { FlowAIScreen } from '@/components/flowai/Screen'
import { BillingScreen } from '@/components/flowai/screens/Billing'

export const metadata = { title: 'Billing' }

export default function BillingPage() {
  return (
    <>
      <Topbar title="Billing" />
      <FlowAIScreen>
        <BillingScreen />
      </FlowAIScreen>
    </>
  )
}
