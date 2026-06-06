import { Topbar } from '@/components/layout/Topbar'
import { FlowAIScreen } from '@/components/flowai/Screen'
import { ChatScreen } from '@/components/flowai/screens/Chat'

export const metadata = { title: 'Chat' }

export default function ChatPage() {
  return (
    <>
      <Topbar title="Chat" />
      <FlowAIScreen>
        <ChatScreen />
      </FlowAIScreen>
    </>
  )
}
