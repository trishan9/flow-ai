import { Suspense } from 'react'
import { Topbar } from '@/components/layout/Topbar'
import { FlowAIScreen } from '@/components/flowai/Screen'
import { SettingsScreen } from '@/components/flowai/screens/Settings'

export const metadata = { title: 'Settings' }

export default function SettingsPage() {
  return (
    <>
      <Topbar title="Settings" />
      <FlowAIScreen>
        <Suspense fallback={null}>
          <SettingsScreen />
        </Suspense>
      </FlowAIScreen>
    </>
  )
}
