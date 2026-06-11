import { RequirePermission } from '@/components/flowai/RequirePermission'
import { FlowAIScreen } from '@/components/flowai/Screen'
import { DecisionsScreen } from '@/components/flowai/screens/Decisions'

export const metadata = { title: 'Decisions' }

export default function DecisionsPage() {
  return (
    <RequirePermission permission="view_decisions" label="Decisions">
        <FlowAIScreen>
      <DecisionsScreen />
    </FlowAIScreen>
      </RequirePermission>
  )
}
