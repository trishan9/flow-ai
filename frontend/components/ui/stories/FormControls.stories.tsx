import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'

const meta: Meta = { title: 'shadcn UI/Form Controls' }
export default meta
type Story = StoryObj

export const Inputs: Story = {
  render: () => (
    <div className="flex flex-col gap-4 w-72">
      <div className="grid gap-2">
        <Label htmlFor="ws">Workspace name</Label>
        <Input id="ws" defaultValue="MedKodr" />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="em">Email</Label>
        <Input id="em" type="email" placeholder="you@company.com" />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="dis">Disabled</Label>
        <Input id="dis" placeholder="Read only" disabled />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="inv">Invalid</Label>
        <Input id="inv" aria-invalid defaultValue="bad value" />
      </div>
    </div>
  ),
}

export const Switches: Story = {
  render: () => {
    const Demo = () => {
      const [on, setOn] = useState(true)
      return (
        <div className="flex flex-col gap-4">
          <label className="flex items-center gap-3 text-sm">
            <Switch checked={on} onCheckedChange={setOn} /> Email notifications
          </label>
          <label className="flex items-center gap-3 text-sm">
            <Switch size="sm" defaultChecked /> Compact (size=sm)
          </label>
          <label className="flex items-center gap-3 text-sm text-muted-foreground">
            <Switch disabled /> Disabled
          </label>
        </div>
      )
    }
    return <Demo />
  },
}
