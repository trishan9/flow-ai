import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { Icon } from '@/components/flowai/primitives'

// Navigational surfaces: tabs, segmented controls and sidebar nav items.
const meta: Meta = { title: 'Design System/Navigation' }
export default meta
type Story = StoryObj

export const Tabs: Story = {
  render: () => {
    const Demo = () => {
      const [active, setActive] = useState('workspace')
      const tabs = [['workspace', 'Workspace'], ['members', 'Members', 6], ['security', 'Security']] as const
      return (
        <div style={{ width: 420 }}>
          <div className="tabs">
            {tabs.map(([id, label, count]) => (
              <button key={id} className={`tab ${active === id ? 'active' : ''}`} onClick={() => setActive(id)}>
                {label}{count != null && <span className="count">{count}</span>}
              </button>
            ))}
          </div>
        </div>
      )
    }
    return <Demo />
  },
}

export const Segment: Story = {
  render: () => {
    const Demo = () => {
      const [v, setV] = useState('list')
      return (
        <div className="segment">
          {['list', 'board', 'calendar'].map(o => (
            <button key={o} className={v === o ? 'active' : ''} onClick={() => setV(o)} style={{ textTransform: 'capitalize' }}>{o}</button>
          ))}
        </div>
      )
    }
    return <Demo />
  },
}

export const NavItems: Story = {
  render: () => {
    const Demo = () => {
      const [active, setActive] = useState('home')
      const items = [
        ['home', 'home', 'Home'], ['msg', 'chat', 'Chat'], ['inbox', 'inbox', 'Inbox', 1],
        ['video', 'meetings', 'Meetings'], ['checks', 'tasks', 'Tasks', 12],
      ] as const
      return (
        <div style={{ width: 220, background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, padding: 8 }}>
          {items.map(([ico, id, label, count]) => (
            <button key={id} className={`nav-item ${active === id ? 'active' : ''}`} onClick={() => setActive(id)}>
              <span className="ico"><Icon name={ico} size={16} /></span>
              {label}
              {count != null && <span className={`count ${id === 'inbox' ? 'alert-count' : ''}`}>{count}</span>}
            </button>
          ))}
        </div>
      )
    }
    return <Demo />
  },
}
