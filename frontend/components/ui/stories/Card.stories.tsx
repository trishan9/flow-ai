import type { Meta, StoryObj } from '@storybook/react-vite'
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter, CardAction } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'

const meta: Meta = { title: 'shadcn UI/Card' }
export default meta
type Story = StoryObj

export const Basic: Story = {
  render: () => (
    <Card className="w-80">
      <CardHeader>
        <CardTitle>Upgrade to Pro</CardTitle>
        <CardDescription>Unlock unlimited AI credits and advanced automation.</CardDescription>
        <CardAction><Badge>Popular</Badge></CardAction>
      </CardHeader>
      <CardContent>
        <p className="text-sm text-muted-foreground">Billed monthly. Cancel anytime from workspace settings.</p>
      </CardContent>
      <CardFooter className="gap-2">
        <Button className="flex-1">Upgrade</Button>
        <Button variant="outline">Learn more</Button>
      </CardFooter>
    </Card>
  ),
}
