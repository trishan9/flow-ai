import { RequirePermission } from '@/components/flowai/RequirePermission'
import { FlowAIScreen } from '@/components/flowai/Screen'
import { AutomationScreen } from '@/components/flowai/screens/Automation'

export const metadata = { title: 'Automation' }

export default function AutomationPage() {
  return (
    <RequirePermission permission="view_automation" label="Automation">
        <FlowAIScreen>
      <AutomationScreen />
    </FlowAIScreen>
      </RequirePermission>
  )
}
