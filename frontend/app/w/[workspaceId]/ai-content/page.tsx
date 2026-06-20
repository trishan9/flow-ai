import { Topbar } from '@/components/layout/Topbar'
import { RequirePermission } from '@/components/flowai/RequirePermission'
import { FlowAIScreen } from '@/components/flowai/Screen'
import { AIContentScreen } from '@/components/flowai/screens/AIContent'

export const metadata = { title: 'AI Content' }

export default function AiContentPage() {
  return (
    <>
      <Topbar title="AI Content" />
      <RequirePermission permission="view_ai_content" label="AI Content">
        <FlowAIScreen>
        <AIContentScreen />
      </FlowAIScreen>
      </RequirePermission>
    </>
  )
}
