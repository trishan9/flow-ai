import { Topbar } from '@/components/layout/Topbar'
import { RequirePermission } from '@/components/flowai/RequirePermission'
import { FlowAIScreen } from '@/components/flowai/Screen'
import { CalendarScreen } from '@/components/flowai/screens/Calendar'

export const metadata = { title: 'Calendar' }

export default function CalendarPage() {
  return (
    <>
      <Topbar title="Calendar" />
      <RequirePermission permission="view_calendar" label="Calendar">
        <FlowAIScreen>
        <CalendarScreen />
      </FlowAIScreen>
      </RequirePermission>
    </>
  )
}
