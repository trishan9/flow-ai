export const metadata = { title: 'Privacy Policy · FlowAI' }

const H = ({ children }: { children: React.ReactNode }) => (
  <h2 style={{ fontSize: 18, fontWeight: 700, margin: '28px 0 8px', letterSpacing: '-0.01em' }}>{children}</h2>
)
const P = ({ children }: { children: React.ReactNode }) => (
  <p style={{ margin: '0 0 12px', color: '#2f3a34' }}>{children}</p>
)

export default function PrivacyPage() {
  return (
    <>
      <h1 style={{ fontSize: 30, fontWeight: 800, margin: '0 0 6px', letterSpacing: '-0.02em' }}>Privacy Policy</h1>
      <p style={{ color: '#6a7570', margin: '0 0 8px' }}>Last updated: July 16, 2026</p>

      <P>This policy explains what FlowAI collects, how it is used, and the choices you have.</P>

      <H>What we collect</H>
      <P>Account information (name, email, and any avatar you upload or that your sign-in provider supplies); the content you create in your workspaces (messages, tasks, documents, meeting transcripts, uploaded files); usage and device information needed to run the product, including active session records shown to you in Settings → Security; and access tokens for integrations you explicitly connect.</P>

      <H>How we use it</H>
      <P>To provide the workspace and its features; to deliver AI results you request; to enforce plan limits and process payments through your chosen provider; to send you the notifications you have enabled; and to keep the service secure. We do not sell your personal data.</P>

      <H>AI processing</H>
      <P>When you invoke an AI feature, the relevant content (for example a meeting transcript you ask to summarize) is sent to a third-party AI model to produce the result. You control when this happens by choosing whether to use AI features, and the &ldquo;Use for model training&rdquo; option in Settings → AI is off by default.</P>

      <H>Integrations</H>
      <P>Tokens for connected services (GitHub, Google Drive, Slack, Linear, Jira, Figma) are stored securely server-side and are never returned to your browser. They are used only to perform the actions you request and can be revoked at any time by disconnecting the integration in Settings.</P>

      <H>Notifications</H>
      <P>You choose which notifications you receive in Settings → Notifications. Turning a category off stops those notifications from being generated for you.</P>

      <H>Data retention & deletion</H>
      <P>Your content is retained while your account and workspace are active. Deleting a task, document, meeting, or workspace removes it. Disconnecting an integration deletes its stored token. To delete your account entirely, contact support.</P>

      <H>Your choices</H>
      <P>You can edit your profile and preferences, review and revoke active sessions, manage integrations, and control notifications - all from Settings. Workspace owners and admins control member access and roles.</P>

      <H>Contact</H>
      <P>Privacy questions? Email <a href="mailto:support@flowai.dev" style={{ color: '#15803d' }}>support@flowai.dev</a>.</P>
    </>
  )
}
