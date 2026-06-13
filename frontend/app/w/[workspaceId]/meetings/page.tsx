import { Topbar } from '@/components/layout/Topbar'
import { RequirePermission } from '@/components/flowai/RequirePermission'
import { FlowAIScreen } from '@/components/flowai/Screen'
import { MeetingsScreen } from '@/components/flowai/screens/Meetings'

export const metadata = { title: 'Meetings' }

export default function MeetingsPage() {
  return (
    <>
      <Topbar title="Meetings" />
      <RequirePermission permission="view_meetings" label="Meetings">
        <FlowAIScreen>
        <MeetingsScreen />
      </FlowAIScreen>
      </RequirePermission>
    </>
  )
}
