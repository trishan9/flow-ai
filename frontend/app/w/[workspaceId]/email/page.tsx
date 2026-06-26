import { Topbar } from '@/components/layout/Topbar'
import { RequirePermission } from '@/components/flowai/RequirePermission'
import { FlowAIScreen } from '@/components/flowai/Screen'
import { EmailScreen } from '@/components/flowai/screens/Email'

export const metadata = { title: 'Email' }

export default function EmailPage() {
  return (
    <>
      <Topbar title="Email" />
      <RequirePermission permission="view_email" label="Email">
        <FlowAIScreen>
        <EmailScreen />
      </FlowAIScreen>
      </RequirePermission>
    </>
  )
}
