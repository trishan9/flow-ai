import type { Meta, StoryObj } from '@storybook/react-vite'
import { Avatar, AvatarImage, AvatarFallback, AvatarBadge, AvatarGroup, AvatarGroupCount } from '@/components/ui/avatar'

const meta: Meta = { title: 'shadcn UI/Avatar' }
export default meta
type Story = StoryObj

const PHOTO = 'https://i.pravatar.cc/120?img=5'

export const Basic: Story = {
  render: () => (
    <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
      <Avatar>
        <AvatarImage src={PHOTO} alt="User" />
        <AvatarFallback>NM</AvatarFallback>
      </Avatar>
      <Avatar>
        <AvatarFallback>TW</AvatarFallback>
      </Avatar>
      <Avatar className="relative">
        <AvatarFallback>SP</AvatarFallback>
        <AvatarBadge className="bg-green-500" />
      </Avatar>
    </div>
  ),
}

export const Group: Story = {
  render: () => (
    <AvatarGroup>
      <Avatar><AvatarFallback>NM</AvatarFallback></Avatar>
      <Avatar><AvatarFallback>TW</AvatarFallback></Avatar>
      <Avatar><AvatarFallback>SP</AvatarFallback></Avatar>
      <AvatarGroupCount>+4</AvatarGroupCount>
    </AvatarGroup>
  ),
}
