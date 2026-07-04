import type { Meta, StoryObj } from '@storybook/react-vite'

// Buttons in FlowAI are CSS classes (.btn + variants) from the design system,
// not a component - so these stories showcase the classes directly.
const meta: Meta = { title: 'Design System/Buttons' }
export default meta

type Story = StoryObj

export const Variants: Story = {
  render: () => (
    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
      <button className="btn">Default</button>
      <button className="btn btn-primary">Primary</button>
      <button className="btn btn-dark">Dark</button>
      <button className="btn btn-ghost">Ghost</button>
      <button className="btn btn-danger">Danger</button>
      <button className="btn btn-ai">AI action</button>
    </div>
  ),
}

export const Sizes: Story = {
  render: () => (
    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
      <button className="btn btn-primary btn-sm">Small</button>
      <button className="btn btn-primary">Default</button>
      <button className="btn btn-primary btn-lg">Large</button>
      <button className="btn btn-primary" disabled>Disabled</button>
    </div>
  ),
}

export const Cards: Story = {
  render: () => (
    <div style={{ display: 'flex', gap: 16 }}>
      <div className="card card-pad" style={{ width: 220 }}>
        <div className="card-title">Static card</div>
        <div className="card-sub">Uses .card + .card-pad</div>
      </div>
      <div className="card card-pad card-interactive" style={{ width: 220 }}>
        <div className="card-title">Interactive card</div>
        <div className="card-sub">Hover me - .card-interactive</div>
      </div>
    </div>
  ),
}
