import type { Meta, StoryObj } from '@storybook/react-vite'
import { Icon } from '@/components/flowai/primitives'

// Progress, loading and status feedback surfaces.
const meta: Meta = { title: 'Design System/Feedback' }
export default meta
type Story = StoryObj

export const Progress: Story = {
  render: () => (
    <div style={{ width: 320, display: 'flex', flexDirection: 'column', gap: 16 }}>
      {[25, 60, 100].map(p => (
        <div key={p}>
          <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 6 }}>{p}%</div>
          <div className="progress"><div className="fill" style={{ width: `${p}%` }} /></div>
        </div>
      ))}
      <div>
        <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 6 }}>AI variant (.progress.ai)</div>
        <div className="progress ai"><div className="fill" style={{ width: '70%' }} /></div>
      </div>
    </div>
  ),
}

export const Spinner: Story = {
  render: () => (
    <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
      <span className="spinner" />
      <button className="btn btn-primary" disabled><span className="spinner" style={{ borderTopColor: 'white' }} /> Saving…</button>
    </div>
  ),
}

export const Skeleton: Story = {
  render: () => (
    <div className="card card-pad" style={{ width: 320, display: 'flex', gap: 12, alignItems: 'center' }}>
      <div className="skeleton" style={{ width: 40, height: 40, borderRadius: '50%' }} />
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div className="skeleton" style={{ height: 12, width: '70%' }} />
        <div className="skeleton" style={{ height: 12, width: '45%' }} />
      </div>
    </div>
  ),
}

export const EmptyState: Story = {
  render: () => (
    <div className="card" style={{ width: 360 }}>
      <div className="empty-state">
        <span className="icon-wrap"><Icon name="inbox" size={22} /></span>
        <div style={{ fontWeight: 600, color: 'var(--fg)', fontSize: 14 }}>Nothing scheduled</div>
        <div style={{ fontSize: 13, marginTop: 2 }}>Schedule a meeting or start one instantly.</div>
      </div>
    </div>
  ),
}
