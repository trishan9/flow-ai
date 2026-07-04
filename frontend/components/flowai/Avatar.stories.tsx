import type { Meta, StoryObj } from '@storybook/react-vite'
import { Avatar } from '@/components/flowai/primitives'

const meta: Meta<typeof Avatar> = {
  title: 'Design System/Avatar',
  component: Avatar,
  args: { name: 'Nischay Maharjan', size: 'md' },
  argTypes: {
    size: { control: 'inline-radio', options: ['sm', 'md', 'lg', 'xl'] },
    url: { control: 'text' },
  },
}
export default meta

type Story = StoryObj<typeof Avatar>

export const Initials: Story = {}

export const Photo: Story = {
  args: { url: 'https://i.pravatar.cc/120?img=12' },
}

export const Sizes: Story = {
  render: () => (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
      {(['sm', 'md', 'lg', 'xl'] as const).map((s) => (
        <Avatar key={s} name="Sandis Prajapati" size={s} />
      ))}
    </div>
  ),
}
