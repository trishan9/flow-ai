import { Topbar } from '@/components/layout/Topbar'
import { FlowAIScreen } from '@/components/flowai/Screen'
import { MembersScreen } from '@/components/flowai/screens/Members'

export const metadata = { title: 'Members' }

export default function MembersPage() {
  return (
    <>
      <Topbar title="Members" />
      <FlowAIScreen>
        <MembersScreen />
      </FlowAIScreen>
    </>
  )
}
