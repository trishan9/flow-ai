import type { Meta, StoryObj } from '@storybook/react-vite'
import { Icon, Avatar } from '@/components/flowai/primitives'

// Overlay surfaces rendered inline (no portal) so they show in isolation.
const meta: Meta = { title: 'Design System/Menus & Modals' }
export default meta
type Story = StoryObj

export const Menu: Story = {
  render: () => (
    <div className="menu" style={{ width: 220 }}>
      <div className="menu-label">Account</div>
      <button className="menu-item"><span className="ico"><Icon name="user" size={14} /></span> Profile</button>
      <button className="menu-item"><span className="ico"><Icon name="settings" size={14} /></span> Settings</button>
      <button className="menu-item"><span className="ico"><Icon name="bell" size={14} /></span> Notifications</button>
      <div className="menu-divider" />
      <button className="menu-item danger"><span className="ico"><Icon name="external" size={14} /></span> Sign out</button>
    </div>
  ),
}

export const Toasts: Story = {
  render: () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, width: 360 }}>
      <div className="toast toast-success">
        <Icon name="check" size={16} style={{ color: 'var(--success)', marginTop: 1 }} />
        <div><div className="toast-title">Saved</div><div className="toast-msg">Your workspace settings were updated.</div></div>
      </div>
      <div className="toast toast-danger">
        <Icon name="alert" size={16} style={{ color: 'var(--danger)', marginTop: 1 }} />
        <div><div className="toast-title">Could not save</div><div className="toast-msg">Check your connection and try again.</div></div>
      </div>
      <div className="toast toast-ai">
        <Icon name="sparkles" size={16} style={{ marginTop: 1 }} />
        <div><div className="toast-title">Briefing ready</div><div className="toast-msg">Your morning summary is generated.</div></div>
      </div>
    </div>
  ),
}

export const Modal: Story = {
  render: () => (
    <div className="modal" style={{ width: 440 }}>
      <div className="modal-header">
        <div style={{ width: 36, height: 36, borderRadius: 999, background: 'var(--primary-soft)', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          <Icon name="users" size={16} />
        </div>
        <div>
          <h3 className="modal-title">Transfer ownership</h3>
          <div className="modal-sub">Choose a member to become the new owner.</div>
        </div>
      </div>
      <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {['Trishan Wagle', 'Sandis Prajapati'].map(n => (
          <button key={n} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', borderRadius: 9, border: '1px solid var(--border)', background: 'var(--surface)', textAlign: 'left' }}>
            <Avatar name={n} size="sm" />
            <div style={{ fontSize: 13, fontWeight: 500 }}>{n}</div>
          </button>
        ))}
      </div>
      <div className="modal-footer">
        <button className="btn btn-sm">Cancel</button>
        <button className="btn btn-primary btn-sm">Transfer ownership</button>
      </div>
    </div>
  ),
}
