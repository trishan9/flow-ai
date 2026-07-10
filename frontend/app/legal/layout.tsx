import Link from 'next/link'

export default function LegalLayout({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ minHeight: '100svh', background: '#f5f7f6', color: '#0b1410' }}>
      <header style={{ borderBottom: '1px solid #e1e8e4', background: '#fff' }}>
        <div style={{ maxWidth: 760, margin: '0 auto', padding: '16px 24px', display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ width: 26, height: 26, borderRadius: 7, background: 'linear-gradient(135deg,#16a34a,#14b8a6,#0ea5e9)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: 14, fontWeight: 800 }}>◈</div>
          <Link href="/" style={{ fontSize: 16, fontWeight: 700, color: '#0b1410', textDecoration: 'none' }}>FlowAI</Link>
          <span style={{ flex: 1 }} />
          <Link href="/legal/terms" style={{ fontSize: 13, color: '#6a7570', textDecoration: 'none' }}>Terms</Link>
          <Link href="/legal/privacy" style={{ fontSize: 13, color: '#6a7570', textDecoration: 'none' }}>Privacy</Link>
        </div>
      </header>
      <main style={{ maxWidth: 760, margin: '0 auto', padding: '40px 24px 80px', lineHeight: 1.7, fontSize: 15 }}>
        {children}
      </main>
    </div>
  )
}
