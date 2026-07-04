import type { Meta, StoryObj } from '@storybook/react-vite'

// Design-token colour reference. Every swatch reads a live `var(--token)` from
// flowai-scope.css, so it also doubles as a dark-mode check (flip the Theme
// toolbar - the same tokens re-resolve).
const meta: Meta = { title: 'Foundations/Colors' }
export default meta
type Story = StoryObj

const Swatch = ({ token, label }: { token: string; label?: string }) => (
  <div style={{ width: 130 }}>
    <div style={{ height: 56, borderRadius: 10, background: `var(${token})`, border: '1px solid var(--border)' }} />
    <div style={{ fontSize: 12, fontWeight: 600, marginTop: 6 }}>{label ?? token.replace('--', '')}</div>
    <div style={{ fontSize: 11, color: 'var(--muted)', fontFamily: 'var(--font-mono)' }}>{token}</div>
  </div>
)

const Group = ({ title, tokens }: { title: string; tokens: [string, string?][] }) => (
  <div style={{ marginBottom: 24 }}>
    <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 10 }}>{title}</div>
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16 }}>
      {tokens.map(([t, l]) => <Swatch key={t} token={t} label={l} />)}
    </div>
  </div>
)

export const Tokens: Story = {
  render: () => (
    <div style={{ width: 720, maxWidth: '100%' }}>
      <Group title="Surfaces" tokens={[['--bg'], ['--surface'], ['--surface-2'], ['--surface-3']]} />
      <Group title="Borders & text" tokens={[['--border'], ['--border-strong'], ['--fg'], ['--fg-2'], ['--muted'], ['--muted-2']]} />
      <Group title="Brand & semantic" tokens={[['--primary'], ['--success'], ['--warning'], ['--danger'], ['--info'], ['--violet']]} />
      <Group title="Soft fills" tokens={[['--primary-soft'], ['--warning-soft'], ['--danger-soft'], ['--info-soft'], ['--violet-soft']]} />
    </div>
  ),
}

export const AIGradient: Story = {
  render: () => (
    <div style={{ width: 360 }}>
      <div style={{ height: 90, borderRadius: 12, background: 'var(--ai-grad)' }} />
      <div style={{ fontSize: 12, color: 'var(--muted)', fontFamily: 'var(--font-mono)', marginTop: 8 }}>--ai-grad · used for AI actions & briefings</div>
    </div>
  ),
}
