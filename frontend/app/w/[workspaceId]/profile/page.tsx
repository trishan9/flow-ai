import { FlowAIScreen } from '@/components/flowai/Screen'
import { ProfileScreen } from '@/components/flowai/screens/Profile'

// No Topbar - the reference hides the header on the profile screen.
export const metadata = { title: 'Profile' }

export default function ProfilePage() {
  return (
    <FlowAIScreen>
      <ProfileScreen />
    </FlowAIScreen>
  )
}
