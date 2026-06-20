// Single source of truth for every third-party connection FlowAI supports.
// Both the Integrations page and Settings → Integrations render from this list,
// so the two surfaces can never drift apart on naming, logos or use-cases.

export type IntegrationId =
  | 'github' | 'gdrive' | 'gmail' | 'gcalendar' | 'sheets'
  | 'slack' | 'discord' | 'notion'
  | 'linear' | 'jira' | 'figma' | 'stripe' | 'esewa'
  | 'elevenlabs' | 'resend'

/** How the connection is established - drives which UI path "Connect" takes.
 *  `builtin` = configured server-side (env key), nothing for the user to connect. */
export type ConnectKind = 'oauth' | 'token' | 'billing' | 'builtin'

export type Category =
  | 'Code & design' | 'Communication' | 'Docs & files'
  | 'Project tracking' | 'Payments' | 'AI & voice'

export interface IntegrationDef {
  id: IntegrationId
  brand: string          // key into brand-logos
  name: string
  category: Category
  connect: ConnectKind
  /** One line: what it does for you once connected. */
  purpose: string
  /** Concrete places it shows up in the product - this is the "use case". */
  uses: string[]
  /** Where "Open" takes you. */
  space: string
  /** Shown before connecting, so users know what they need. */
  requires?: string
}

export const INTEGRATIONS: IntegrationDef[] = [
  {
    id: 'github', brand: 'github', name: 'GitHub', category: 'Code & design', connect: 'oauth',
    purpose: 'Review pull requests with AI, browse repos, issues and branches without leaving FlowAI.',
    uses: [
      'GitHub page - repo picker, per-repo AI summary, real diffs',
      'AI code review with inline comments + security scan',
      'Automation: create issues, react to PR/push events',
    ],
    space: 'GitHub page',
  },
  {
    id: 'gdrive', brand: 'drive', name: 'Google Drive', category: 'Docs & files', connect: 'oauth',
    purpose: 'Share Drive files with the team and import Google Docs straight into FlowAI Docs.',
    uses: [
      'Files space - team-shared Drive links',
      'Import a Google Doc as an editable FlowAI doc',
      'Automation: search Drive inside a workflow',
    ],
    space: 'Drive panel',
  },
  {
    id: 'gmail', brand: 'gmail', name: 'Gmail', category: 'Communication', connect: 'oauth',
    purpose: 'Send email from your own Gmail address instead of a shared sender.',
    uses: [
      'Email composer - deliver via Gmail rather than Resend',
      'AI-drafted emails sent from your address',
      'Bulk sends keep your domain reputation',
    ],
    space: 'Email page',
  },
  {
    id: 'gcalendar', brand: 'gcalendar', name: 'Google Calendar', category: 'Docs & files', connect: 'oauth',
    purpose: 'Two-way sync between FlowAI Calendar and your Google Calendar.',
    uses: [
      'FlowAI events appear in Google Calendar',
      'Google events show up on the FlowAI calendar',
      'Meetings scheduled here land on your real calendar',
    ],
    space: 'Calendar page',
  },
  {
    id: 'sheets', brand: 'sheets', name: 'Google Sheets', category: 'Docs & files', connect: 'token',
    purpose: 'Append rows to a spreadsheet from any workflow - logs, leads, reports.',
    uses: [
      'Automation "Google Sheets" node appends a row',
      'Log form submissions or AI output to a sheet',
    ],
    space: 'Automation',
    requires: 'A Google service-account JSON key, with the sheet shared to its client_email',
  },
  {
    id: 'slack', brand: 'slack', name: 'Slack', category: 'Communication', connect: 'token',
    purpose: 'Push summaries, decisions and automation alerts into your Slack channels.',
    uses: [
      'Automation "Slack" node posts to any channel',
      'Send meeting summaries and decisions to the team',
      'Live channel list once connected',
    ],
    space: 'Slack panel',
    requires: 'A Slack bot token (xoxb-…) or an incoming-webhook URL',
  },
  {
    id: 'discord', brand: 'discord', name: 'Discord', category: 'Communication', connect: 'token',
    purpose: 'Let workflows post updates straight into a Discord channel.',
    uses: [
      'Automation "Discord" node posts to a channel webhook',
      'Release / incident notifications from workflows',
    ],
    space: 'Automation',
    requires: 'A Discord channel webhook URL',
  },
  {
    id: 'notion', brand: 'notion', name: 'Notion', category: 'Docs & files', connect: 'token',
    purpose: 'Write automation output into Notion databases and pages your team already uses.',
    uses: [
      'Automation "Notion" node creates database pages or appends blocks',
      'Browse databases and pages shared with the integration',
      'Mirror AI-generated summaries into your Notion wiki',
    ],
    space: 'Notion panel',
    requires: 'An internal integration secret from notion.so/my-integrations, shared with your database',
  },
  {
    id: 'linear', brand: 'linear', name: 'Linear', category: 'Project tracking', connect: 'token',
    purpose: 'Browse Linear issues, import them as FlowAI tasks, and create new ones from workflows.',
    uses: [
      'Import a Linear issue as a FlowAI task',
      'Automation "Linear" node files issues automatically',
      'Live issue list in the Linear panel',
    ],
    space: 'Linear panel',
    requires: 'A Linear personal API key',
  },
  {
    id: 'jira', brand: 'jira', name: 'Jira', category: 'Project tracking', connect: 'token',
    purpose: 'Pull Jira issues into your FlowAI task board so planning lives in one place.',
    uses: [
      'Import Jira issues as FlowAI tasks',
      'Live issue list in the Jira panel',
    ],
    space: 'Jira panel',
    requires: 'Your Atlassian site URL, email and an API token',
  },
  {
    id: 'figma', brand: 'figma', name: 'Figma', category: 'Code & design', connect: 'token',
    purpose: 'Register design files so everyone can find them, and let workflows read or comment on them.',
    uses: [
      'Register team design files with live thumbnails',
      'Automation "Figma" node reads file info or posts a comment',
    ],
    space: 'Figma panel',
    requires: 'A Figma personal access token',
  },
  {
    id: 'stripe', brand: 'stripe', name: 'Stripe', category: 'Payments', connect: 'billing',
    purpose: 'Card payments for plan upgrades, credit packs and pay-as-you-go overages.',
    uses: [
      'Billing checkout for international cards',
      'Saved cards for pay-as-you-go',
      'Automation: trigger a workflow on a Stripe event',
    ],
    space: 'Billing page',
  },
  {
    id: 'esewa', brand: 'esewa', name: 'eSewa', category: 'Payments', connect: 'billing',
    purpose: 'NPR payments for teams in Nepal, wired into the same billing checkout.',
    uses: [
      'Billing checkout in Nepali rupees',
      'Automation: trigger a workflow on an eSewa transaction',
    ],
    space: 'Billing page',
  },
  {
    id: 'elevenlabs', brand: 'elevenlabs', name: 'ElevenLabs', category: 'AI & voice', connect: 'builtin',
    purpose: 'Turn text into natural speech for voiceovers and automated audio.',
    uses: [
      'AI Content → Voice studio with waveform playback',
      'Automation "Voice agent" node renders an MP3 into Files',
    ],
    space: 'AI Content',
  },
  {
    id: 'resend', brand: 'resend', name: 'Resend', category: 'Communication', connect: 'builtin',
    purpose: 'Transactional email delivery for invites, invoices and workflow alerts.',
    uses: [
      'Invites, password resets and verification emails',
      'Invoice and timesheet delivery to clients',
      'Automation "Email" node sends real mail',
    ],
    space: 'Email page',
  },
]

export const CATEGORY_ORDER: Category[] = [
  'Code & design', 'Communication', 'Docs & files', 'Project tracking', 'AI & voice', 'Payments',
]

export const byCategory = (list: IntegrationDef[] = INTEGRATIONS) =>
  CATEGORY_ORDER
    .map(c => ({ category: c, items: list.filter(i => i.category === c) }))
    .filter(g => g.items.length > 0)
