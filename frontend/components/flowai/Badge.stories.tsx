import type { Meta, StoryObj } from '@storybook/react-vite'
import { Badge } from '@/components/flowai/primitives'

const KINDS = ['soft', 'success', 'warning', 'danger', 'info', 'violet', 'ai']

const meta: Meta<typeof Badge> = {
  title: 'Design System/Badge',
  component: Badge,
  args: { children: 'Badge', kind: '' },
  argTypes: {
    kind: { control: 'select', options: ['', ...KINDS] },
    children: { control: 'text' },
  },
}
export default meta

type Story = StoryObj<typeof Badge>

export const Default: Story = {}
export const Success: Story = { args: { kind: 'success', children: 'Active' } }
export const AI: Story = { args: { kind: 'ai', children: 'AI' } }

export const AllKinds: Story = {
  render: () => (
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
      {KINDS.map((k) => (
        <Badge key={k} kind={k}>{k}</Badge>
      ))}
    </div>
  ),
}
