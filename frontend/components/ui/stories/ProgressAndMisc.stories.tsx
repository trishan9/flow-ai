import type { Meta, StoryObj } from '@storybook/react-vite'
import { Progress } from '@/components/ui/progress'
import { Separator } from '@/components/ui/separator'
import { Skeleton } from '@/components/ui/skeleton'

const meta: Meta = { title: 'shadcn UI/Progress, Separator & Skeleton' }
export default meta
type Story = StoryObj

export const ProgressBars: Story = {
  render: () => (
    <div className="w-72 flex flex-col gap-4">
      {[20, 55, 90].map(v => (
        <div key={v}>
          <div className="text-xs text-muted-foreground mb-1">{v}%</div>
          <Progress value={v} />
        </div>
      ))}
    </div>
  ),
}

export const SeparatorStory: Story = {
  name: 'Separator',
  render: () => (
    <div className="w-72">
      <div className="text-sm">Profile</div>
      <Separator className="my-3" />
      <div className="text-sm">Preferences</div>
      <Separator className="my-3" />
      <div className="text-sm">Billing</div>
    </div>
  ),
}

export const SkeletonStory: Story = {
  name: 'Skeleton',
  render: () => (
    <div className="flex items-center gap-3 w-72">
      <Skeleton className="h-10 w-10 rounded-full" />
      <div className="flex-1 flex flex-col gap-2">
        <Skeleton className="h-3 w-3/4" />
        <Skeleton className="h-3 w-1/2" />
      </div>
    </div>
  ),
}
