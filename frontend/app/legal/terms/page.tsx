export const metadata = { title: 'Terms of Service · FlowAI' }

const H = ({ children }: { children: React.ReactNode }) => (
  <h2 style={{ fontSize: 18, fontWeight: 700, margin: '28px 0 8px', letterSpacing: '-0.01em' }}>{children}</h2>
)
const P = ({ children }: { children: React.ReactNode }) => (
  <p style={{ margin: '0 0 12px', color: '#2f3a34' }}>{children}</p>
)

export default function TermsPage() {
  return (
    <>
      <h1 style={{ fontSize: 30, fontWeight: 800, margin: '0 0 6px', letterSpacing: '-0.02em' }}>Terms of Service</h1>
      <p style={{ color: '#6a7570', margin: '0 0 8px' }}>Last updated: July 16, 2026</p>

      <P>These Terms govern your access to and use of FlowAI, an AI-native workspace for chat, tasks, documents, meetings, code, and automation. By creating an account or using the service, you agree to these Terms.</P>

      <H>1. Your account</H>
      <P>You are responsible for the activity under your account and for keeping your credentials secure. You must provide accurate information and are responsible for any workspace you own or administer, including the members you invite and the roles you assign.</P>

      <H>2. Acceptable use</H>
      <P>You agree not to misuse the service: no unlawful content, no attempts to breach security or access data you are not authorized to see, and no use that infringes the rights of others. Workspace owners and admins control access to their workspace&apos;s data.</P>

      <H>3. Your content</H>
      <P>You retain ownership of the content you create in FlowAI - messages, tasks, documents, meeting transcripts, and files. You grant FlowAI the limited rights needed to store, process, and display that content to you and your workspace members, and to provide AI features you invoke.</P>

      <H>4. AI features</H>
      <P>FlowAI uses third-party AI models to generate summaries, drafts, and suggestions when you request them. AI output can be inaccurate; review it before relying on it. AI usage is metered against your workspace&apos;s plan credits.</P>

      <H>5. Third-party integrations</H>
      <P>When you connect an external service (GitHub, Google Drive, Slack, Linear, Jira, Figma, or a payment provider), you authorize FlowAI to access that service on your behalf using the credentials you provide. Your use of each service is also governed by that provider&apos;s terms. You can disconnect any integration at any time from Settings.</P>

      <H>6. Billing</H>
      <P>Paid plans are billed through the payment provider you choose. Credits and seat limits apply per your plan. You can change or cancel your plan from the billing settings; changes take effect according to your plan terms.</P>

      <H>7. Availability & changes</H>
      <P>We work to keep FlowAI reliable but do not guarantee uninterrupted availability. We may update the service and these Terms; material changes will be reflected by the &ldquo;last updated&rdquo; date above.</P>

      <H>8. Termination</H>
      <P>You may stop using FlowAI at any time. We may suspend accounts that violate these Terms. On termination, your right to use the service ends; data handling follows our Privacy Policy.</P>

      <H>9. Contact</H>
      <P>Questions about these Terms? Email <a href="mailto:support@flowai.dev" style={{ color: '#15803d' }}>support@flowai.dev</a>.</P>
    </>
  )
}
