import { RequirePermission } from '@/components/flowai/RequirePermission'
import { FlowAIScreen } from '@/components/flowai/Screen'
import { AIDesignScreen } from '@/components/flowai/screens/AIDesign'

export const metadata = { title: 'AI Design' }

export default function AiDesignPage() {
  return (
    <RequirePermission permission="view_ai_design" label="AI Design">
        <FlowAIScreen>
      <AIDesignScreen />
    </FlowAIScreen>
      </RequirePermission>
  )
}
