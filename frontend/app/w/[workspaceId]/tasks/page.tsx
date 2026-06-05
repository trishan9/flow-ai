import { Topbar } from '@/components/layout/Topbar'
import { RequirePermission } from '@/components/flowai/RequirePermission'
import { FlowAIScreen } from '@/components/flowai/Screen'
import { TasksScreen } from '@/components/flowai/screens/Tasks'

export const metadata = { title: 'Tasks' }

export default function TasksPage() {
  return (
    <>
      <Topbar title="Tasks" />
      <RequirePermission permission="view_tasks" label="Tasks">
        <FlowAIScreen>
        <TasksScreen />
      </FlowAIScreen>
      </RequirePermission>
    </>
  )
}
