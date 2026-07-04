import type { Meta, StoryObj } from '@storybook/react-vite'
import { BrandMark } from '@/components/layout/BrandMark'
import { Brand } from '@/components/flowai/brand-logos'

// NB: WorkspaceAvatar is intentionally NOT storied here. It lives in
// workspace-icon.tsx, which eagerly maps the entire `lucide-react/dynamic` icon
// registry at module load - fine under Next's bundler, but it breaks Storybook's
// (rolldown-vite) module evaluation. Its letter/image variants are trivial; the
// icon variant is exercised in the app, not in isolation here.
const meta: Meta = { title: 'Brand/Logos & Marks' }
export default meta
type Story = StoryObj

export const AppLogo: Story = {
  render: () => (
    <div style={{ display: 'flex', gap: 40, alignItems: 'center' }}>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, padding: 20, borderRadius: 12, background: 'var(--surface)', border: '1px solid var(--border)' }}>
        <BrandMark size={40} />
        <span style={{ fontSize: 11, color: 'var(--muted)', fontFamily: 'var(--font-mono)' }}>tone=&quot;dark&quot; (default)</span>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, padding: 20, borderRadius: 12, background: '#0b100e', border: '1px solid var(--border)' }}>
        <BrandMark size={40} tone="light" />
        <span style={{ fontSize: 11, color: '#8b968f', fontFamily: 'var(--font-mono)' }}>tone=&quot;light&quot; (on dark)</span>
      </div>
    </div>
  ),
}

const BRANDS = [
  'anthropic','openai','google','slack','stripe','esewa','gmail','gcalendar','sheets','elevenlabs',
  'resend','khalti','lemonsqueezy','webhook','github','figma','notion','linear','drive','discord','jira',
]

export const IntegrationLogos: Story = {
  render: () => (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(96px, 1fr))', gap: 10, width: 640, maxWidth: '100%' }}>
      {BRANDS.map(name => (
        <div key={name} className="card" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, padding: '16px 6px' }}>
          <Brand name={name} size={24} />
          <span style={{ fontSize: 10.5, color: 'var(--muted)', fontFamily: 'var(--font-mono)' }}>{name}</span>
        </div>
      ))}
    </div>
  ),
}

// Lightweight, dependency-free reproduction of the workspace letter-avatar (the
// most common variant) so the visual is still catalogued without importing the
// heavy workspace-icon module (see note above).
const LetterTile = ({ name, color, size = 44 }: { name: string; color: string; size?: number }) => (
  <div style={{ width: size, height: size, borderRadius: 10, background: color, color: '#fff', fontWeight: 700, fontSize: Math.round(size * 0.42), display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
    {name.trim()[0]?.toUpperCase()}
  </div>
)

export const WorkspaceAvatars: Story = {
  render: () => (
    <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
      <LetterTile name="MedKodr" color="#16a34a" />
      <LetterTile name="FlowAI Web" color="#0ea5e9" />
      <LetterTile name="Design" color="#8b5cf6" />
      <LetterTile name="Mobile App" color="#f59e0b" />
    </div>
  ),
}
