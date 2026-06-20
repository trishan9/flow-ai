import { Topbar } from '@/components/layout/Topbar'
import { RequirePermission } from '@/components/flowai/RequirePermission'
import { FlowAIScreen } from '@/components/flowai/Screen'
import { GithubScreen } from '@/components/flowai/screens/Github'

export const metadata = { title: 'GitHub' }

export default function GitHubPage() {
  return (
    <>
      <Topbar title="GitHub" />
      <RequirePermission permission="view_github" label="GitHub">
        <FlowAIScreen>
        <GithubScreen />
      </FlowAIScreen>
      </RequirePermission>
    </>
  )
}
