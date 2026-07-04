import type { Meta, StoryObj } from '@storybook/react-vite'
import { Icon } from '@/components/flowai/primitives'

// The full self-contained FlowAI icon set (components/flowai/primitives.tsx).
const meta: Meta = { title: 'Foundations/Icons' }
export default meta
type Story = StoryObj

const NAMES = [
  'home','hash','msg','video','check','eye','checks','list','columns','arrow_d','equal','doc','code','flow',
  'github','design','sparkles','bell','plus','clock','filter','search','chevron_d','chevron_r','chevron_l',
  'arrow_r','arrow_u','more','more_v','send','paperclip','smile','bold','italic','link','hashtag','lock','globe',
  'zap','cpu','folder','text','h1','h2','h3','todo','quote','image','table','trash','play','pause','shield','card',
  'download','copy','brain','drag','calendar','mic','mic_off','cam_off','phone','share','star','bolt','loader',
  'settings','users','user','inbox','alert','layers','refresh','external','thread','history','panel','chart',
  'archive','music','terminal','branch','pr','pin','smart','mail','desktop','at_sign','info','pencil','thumbs_up',
  'thumbs_down','strikethrough','list_ol','slash','bookmark','hand','minus',
]

export const Gallery: Story = {
  render: () => (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(92px, 1fr))', gap: 10, width: 760, maxWidth: '100%' }}>
      {NAMES.map(name => (
        <div key={name} className="card" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, padding: '14px 6px' }}>
          <Icon name={name} size={20} />
          <span style={{ fontSize: 10.5, color: 'var(--muted)', fontFamily: 'var(--font-mono)', textAlign: 'center', wordBreak: 'break-all' }}>{name}</span>
        </div>
      ))}
    </div>
  ),
}

export const Sizes: Story = {
  render: () => (
    <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
      {[14, 16, 20, 24, 32].map(s => (
        <div key={s} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
          <Icon name="sparkles" size={s} />
          <span style={{ fontSize: 11, color: 'var(--muted)', fontFamily: 'var(--font-mono)' }}>{s}px</span>
        </div>
      ))}
    </div>
  ),
}
