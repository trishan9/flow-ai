// Timesheet report templates. Like the invoice templates, each entry is a style
// spec consumed by BOTH the on-screen preview and the PDF renderer, so the
// template you pick is exactly what the client receives.
//
// `grouping` is the real differentiator here - a weekly grid reads very
// differently from a per-project rollup, even before styling.

export type TimesheetGrouping = 'detailed' | 'byProject' | 'byMember' | 'byDay' | 'weekGrid'
export type TimesheetHeader = 'banner' | 'minimal' | 'sidebar' | 'dark' | 'centered' | 'grid'

export interface TimesheetTemplate {
  key: string
  name: string
  description: string
  grouping: TimesheetGrouping
  header: TimesheetHeader
  accent: string
  font: 'helvetica' | 'times' | 'courier'
  zebra: boolean
  /** Show the rate + amount columns (hide for internal, non-billing reports). */
  showRates: boolean
  /** Show a signature block for client/manager approval. */
  signature: boolean
}

export const TIMESHEET_TEMPLATES: TimesheetTemplate[] = [
  {
    key: 'client-billing', name: 'Client billing',
    description: 'Itemised, rates and totals - the one you invoice against.',
    grouping: 'detailed', header: 'banner', accent: '#15803d', font: 'helvetica',
    zebra: true, showRates: true, signature: false,
  },
  {
    key: 'weekly-grid', name: 'Weekly grid',
    description: 'Classic Mon-Sun grid. Familiar to any payroll team.',
    grouping: 'weekGrid', header: 'minimal', accent: '#2563eb', font: 'helvetica',
    zebra: false, showRates: false, signature: true,
  },
  {
    key: 'project-rollup', name: 'Project rollup',
    description: 'Hours and cost grouped by project. Great for status calls.',
    grouping: 'byProject', header: 'sidebar', accent: '#7c3aed', font: 'helvetica',
    zebra: true, showRates: true, signature: false,
  },
  {
    key: 'team-summary', name: 'Team summary',
    description: 'Per-member totals for capacity and utilisation reviews.',
    grouping: 'byMember', header: 'dark', accent: '#0891b2', font: 'helvetica',
    zebra: true, showRates: true, signature: false,
  },
  {
    key: 'daily-log', name: 'Daily log',
    description: 'Day-by-day totals with a running trend.',
    grouping: 'byDay', header: 'minimal', accent: '#b45309', font: 'helvetica',
    zebra: false, showRates: false, signature: false,
  },
  {
    key: 'consulting', name: 'Consulting',
    description: 'Formal serif report with a client sign-off block.',
    grouping: 'detailed', header: 'centered', accent: '#334155', font: 'times',
    zebra: false, showRates: true, signature: true,
  },
  {
    key: 'agency', name: 'Agency',
    description: 'Bold accent stripe, project rollup, retainer-friendly.',
    grouping: 'byProject', header: 'banner', accent: '#db2777', font: 'helvetica',
    zebra: true, showRates: true, signature: false,
  },
  {
    key: 'payroll', name: 'Payroll',
    description: 'Hours only, no rates. Clean hand-off to payroll.',
    grouping: 'byMember', header: 'grid', accent: '#0f766e', font: 'helvetica',
    zebra: false, showRates: false, signature: true,
  },
  {
    key: 'technical', name: 'Technical',
    description: 'Monospaced figures and firm rules. Engineering reports.',
    grouping: 'detailed', header: 'grid', accent: '#1e3a8a', font: 'courier',
    zebra: false, showRates: true, signature: false,
  },
  {
    key: 'minimal', name: 'Minimal',
    description: 'Hairlines and whitespace. Nothing but the numbers.',
    grouping: 'detailed', header: 'minimal', accent: '#0b1410', font: 'helvetica',
    zebra: false, showRates: true, signature: false,
  },
]

export const getTimesheetTemplate = (key: string): TimesheetTemplate =>
  TIMESHEET_TEMPLATES.find(t => t.key === key) ?? TIMESHEET_TEMPLATES[0]
