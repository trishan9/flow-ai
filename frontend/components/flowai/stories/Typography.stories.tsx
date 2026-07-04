import type { Meta, StoryObj } from '@storybook/react-vite'

// Typography showcase - the product actually ships Inter (UI) + Space Mono
// (numeric/code), loaded here via @fontsource in .storybook/preview.tsx so these
// samples render in the real type, not a system fallback.
const meta: Meta = { title: 'Foundations/Typography' }
export default meta
type Story = StoryObj

const Row = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div style={{ display: 'grid', gridTemplateColumns: '160px 1fr', gap: 20, alignItems: 'baseline', padding: '10px 0', borderBottom: '1px solid var(--border)' }}>
    <span style={{ fontSize: 12, color: 'var(--muted)', fontFamily: 'var(--font-mono)' }}>{label}</span>
    <div>{children}</div>
  </div>
)

export const Scale: Story = {
  render: () => (
    <div style={{ width: 640, maxWidth: '100%' }}>
      <Row label="Display / 700"><div style={{ fontSize: 32, fontWeight: 700, letterSpacing: '-0.02em' }}>Good morning, Nischay</div></Row>
      <Row label="Title / 600"><div style={{ fontSize: 22, fontWeight: 600, letterSpacing: '-0.01em' }}>Your Morning Briefing</div></Row>
      <Row label="Heading / 600"><div style={{ fontSize: 16, fontWeight: 600 }}>Team workload</div></Row>
      <Row label="Body / 400"><div style={{ fontSize: 14 }}>FlowAI keeps your team aligned with AI briefings, chat, docs and decisions in one workspace.</div></Row>
      <Row label="Small / 400"><div style={{ fontSize: 12.5, color: 'var(--fg-2)' }}>Jump straight in with a quick action.</div></Row>
      <Row label="Caption / 500"><div style={{ fontSize: 11, fontWeight: 500, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Workspace</div></Row>
    </div>
  ),
}

export const InterWeights: Story = {
  name: 'Inter - weights',
  render: () => (
    <div style={{ width: 560, display: 'flex', flexDirection: 'column', gap: 4 }}>
      {[
        [300, 'Light'], [400, 'Regular'], [500, 'Medium'], [600, 'Semibold'], [700, 'Bold'],
      ].map(([w, name]) => (
        <div key={w as number} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
          <span style={{ fontSize: 20, fontWeight: w as number }}>The quick brown fox jumps</span>
          <span style={{ fontSize: 12, color: 'var(--muted)', fontFamily: 'var(--font-mono)' }}>{name} {w}</span>
        </div>
      ))}
    </div>
  ),
}

export const SpaceMono: Story = {
  name: 'Space Mono - numeric & code',
  render: () => (
    <div style={{ width: 560, display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div>
        <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 6 }}>Metrics (tabular)</div>
        <div style={{ display: 'flex', gap: 24 }}>
          <span className="tnum" style={{ fontFamily: 'var(--font-mono)', fontSize: 28, fontWeight: 700 }}>1,627</span>
          <span className="tnum" style={{ fontFamily: 'var(--font-mono)', fontSize: 28, fontWeight: 700 }}>12:44 AM</span>
          <span className="tnum" style={{ fontFamily: 'var(--font-mono)', fontSize: 28, fontWeight: 700 }}>19%</span>
        </div>
      </div>
      <div>
        <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 6 }}>Code</div>
        <pre className="mono" style={{ fontFamily: 'var(--font-mono)', fontSize: 13, background: 'var(--surface-2)', border: '1px solid var(--border)', borderRadius: 8, padding: 14, margin: 0 }}>{`const { theme } = useTheme()
setLang('ne-NP') // switch to Nepali`}</pre>
      </div>
    </div>
  ),
}
