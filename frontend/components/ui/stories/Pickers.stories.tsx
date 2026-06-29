import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { Select } from '@/components/ui/Select'
import { DatePicker } from '@/components/ui/DatePicker'
import { DateTimePicker } from '@/components/ui/DateTimePicker'
import { LANGUAGES } from '@/lib/data/locale'

// These three are custom, FlowAI-token-based controls (var(--surface)/--muted/…),
// so they are titled under Design System to render inside `.flowai-scope`.
const meta: Meta = { title: 'Design System/Select & Date Pickers' }
export default meta
type Story = StoryObj

export const SelectStory: Story = {
  name: 'Select',
  render: () => {
    const Demo = () => {
      const [v, setV] = useState('en-US')
      return (
        <div style={{ width: 280 }}>
          <Select value={v} onChange={setV} options={LANGUAGES} searchable ariaLabel="Language" />
          <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 8, fontFamily: 'var(--font-mono)' }}>value: {v}</div>
        </div>
      )
    }
    return <Demo />
  },
}

export const DatePickerStory: Story = {
  name: 'Date Picker',
  render: () => {
    const Demo = () => {
      const [v, setV] = useState<string | null>(null)
      return <div style={{ width: 260 }}><DatePicker value={v} onChange={setV} ariaLabel="Due date" /></div>
    }
    return <Demo />
  },
}

export const DateTimePickerStory: Story = {
  name: 'Date & Time Picker',
  render: () => {
    const Demo = () => {
      const [v, setV] = useState('')
      return <div style={{ width: 300 }}><DateTimePicker value={v} onChange={setV} /></div>
    }
    return <Demo />
  },
}
