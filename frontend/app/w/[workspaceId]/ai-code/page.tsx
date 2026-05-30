import { RequirePermission } from '@/components/flowai/RequirePermission'
import { FlowAIScreen } from '@/components/flowai/Screen'
import { SandboxBuilderScreen } from '@/components/flowai/screens/SandboxBuilder'

// AI Code - prompt → a GPT-4.1 agent builds a real Next.js app inside a live
// E2B sandbox (mirrors github.com/trishan9/Kodr). Preview is the running app.
export const metadata = { title: 'AI Code' }

export default function AiCodePage() {
  return (
    <RequirePermission permission="view_ai_code" label="AI Code">
      <FlowAIScreen>
        <SandboxBuilderScreen />
      </FlowAIScreen>
    </RequirePermission>
  )
}
