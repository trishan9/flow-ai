import { Topbar } from '@/components/layout/Topbar'
import { RequirePermission } from '@/components/flowai/RequirePermission'
import { FlowAIScreen } from '@/components/flowai/Screen'
import { TimesheetScreen } from '@/components/flowai/screens/Timesheet'

export const metadata = { title: 'Timesheet' }

export default function TimesheetPage() {
  return (
    <>
      <Topbar title="Timesheet" />
      <RequirePermission permission="view_timesheet" label="Timesheet">
        <FlowAIScreen>
        <TimesheetScreen />
      </FlowAIScreen>
      </RequirePermission>
    </>
  )
}
