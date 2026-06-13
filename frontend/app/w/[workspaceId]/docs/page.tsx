import { RequirePermission } from '@/components/flowai/RequirePermission'
import { FlowAIScreen } from '@/components/flowai/Screen'
import { DocsScreen } from '@/components/flowai/screens/Docs'

export const metadata = { title: 'Docs' }

export default function DocsPage() {
  return (
    <RequirePermission permission="view_docs" label="Docs">
        <FlowAIScreen>
      <DocsScreen />
    </FlowAIScreen>
      </RequirePermission>
  )
}
