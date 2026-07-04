import type { Meta, StoryObj } from '@storybook/react-vite'
import { Avatar, Badge, Dot } from '@/components/flowai/primitives'

// The shared React primitives (Avatar, Badge, Dot) from primitives.tsx, wrapping
// the design-system CSS classes.
const meta: Meta = { title: 'Primitives/Avatar, Badge, Dot' }
export default meta
type Story = StoryObj

const PHOTO = 'https://i.pravatar.cc/120?img=12'

export const Avatars: Story = {
  render: () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div>
        <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 10 }}>Initials fallback</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <Avatar name="Nischay Maharjan" size="sm" />
          <Avatar name="Trishan Wagle" size="md" />
          <Avatar name="Sandis Prajapati" size="lg" />
          <Avatar name="Rabin Tamang" size="xl" />
        </div>
      </div>
      <div>
        <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 10 }}>With photo</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          {(['sm','md','lg','xl'] as const).map(s => <Avatar key={s} name="Photo User" url={PHOTO} size={s} />)}
        </div>
      </div>
      <div style={{ fontSize: 12, color: 'var(--muted)' }}>Colour is derived deterministically from the name; a dead photo URL falls back to initials automatically.</div>
    </div>
  ),
}

export const Badges: Story = {
  render: () => (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, maxWidth: 420 }}>
      <Badge>Default</Badge>
      <Badge kind="soft">Soft</Badge>
      <Badge kind="success">Active</Badge>
      <Badge kind="warning">Pending</Badge>
      <Badge kind="danger">Blocked</Badge>
      <Badge kind="info">Info</Badge>
      <Badge kind="violet">Beta</Badge>
      <Badge kind="ai">AI</Badge>
    </div>
  ),
}

export const Dots: Story = {
  render: () => (
    <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13 }}><Dot color="var(--success)" /> Online</span>
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13 }}><Dot color="var(--warning)" /> Away</span>
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13 }}><Dot color="var(--muted-2)" /> Offline</span>
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13 }}><Dot color="var(--danger)" size={10} /> Busy</span>
    </div>
  ),
}
