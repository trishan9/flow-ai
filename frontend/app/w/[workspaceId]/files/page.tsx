import { Topbar } from '@/components/layout/Topbar'
import { RequirePermission } from '@/components/flowai/RequirePermission'
import { FlowAIScreen } from '@/components/flowai/Screen'
import { FilesScreen } from '@/components/flowai/screens/Files'

export const metadata = { title: 'Files' }

export default function FilesPage() {
  return (
    <>
      <Topbar title="Files" />
      <RequirePermission permission="view_files" label="Files">
        <FlowAIScreen>
        <FilesScreen />
      </FlowAIScreen>
      </RequirePermission>
    </>
  )
}
