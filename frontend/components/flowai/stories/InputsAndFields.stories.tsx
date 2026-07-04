import type { Meta, StoryObj } from '@storybook/react-vite'
import { Icon } from '@/components/flowai/primitives'

// Form inputs, fields and keyboard hints - all from flowai-scope.css classes.
const meta: Meta = { title: 'Design System/Inputs & Fields' }
export default meta
type Story = StoryObj

export const Inputs: Story = {
  render: () => (
    <div style={{ width: 340, display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="input"><input placeholder="Default input" /></div>
      <div className="input">
        <Icon name="search" size={14} style={{ color: 'var(--muted)', marginRight: 6 }} />
        <input placeholder="With leading icon" />
      </div>
      <div className="input input-lg"><input placeholder="Large input (.input-lg)" /></div>
      <div className="input" aria-disabled style={{ opacity: 0.55 }}><input placeholder="Disabled" disabled /></div>
      <textarea className="input" placeholder="Multiline textarea.input" rows={3} />
    </div>
  ),
}

export const Field: Story = {
  render: () => (
    <div style={{ width: 340, display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="field" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <label className="field-label">Workspace name</label>
        <div className="input"><input defaultValue="MedKodr" /></div>
        <span className="field-hint">This is shown to everyone in the workspace.</span>
      </div>
      <div className="field" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <label className="field-label">Slug</label>
        <div className="input" style={{ borderColor: 'var(--danger)' }}><input defaultValue="med kodr" /></div>
        <span className="field-error">Only lowercase letters, numbers and dashes.</span>
      </div>
    </div>
  ),
}

export const KeyboardHints: Story = {
  render: () => (
    <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 13 }}>Search <span className="kbd">⌘</span><span className="kbd">K</span></span>
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 13 }}>Toggle sidebar <span className="kbd">⌘</span><span className="kbd">B</span></span>
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 13 }}>Submit <span className="kbd">↵</span></span>
    </div>
  ),
}
