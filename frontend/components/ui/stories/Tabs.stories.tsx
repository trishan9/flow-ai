import type { Meta, StoryObj } from '@storybook/react-vite'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'

const meta: Meta = { title: 'shadcn UI/Tabs' }
export default meta
type Story = StoryObj

export const Basic: Story = {
  render: () => (
    <Tabs defaultValue="overview" className="w-96">
      <TabsList>
        <TabsTrigger value="overview">Overview</TabsTrigger>
        <TabsTrigger value="members">Members</TabsTrigger>
        <TabsTrigger value="billing">Billing</TabsTrigger>
      </TabsList>
      <TabsContent value="overview" className="pt-3 text-sm text-muted-foreground">Workspace overview and activity.</TabsContent>
      <TabsContent value="members" className="pt-3 text-sm text-muted-foreground">Manage members and their roles.</TabsContent>
      <TabsContent value="billing" className="pt-3 text-sm text-muted-foreground">Plan, usage and invoices.</TabsContent>
    </Tabs>
  ),
}
