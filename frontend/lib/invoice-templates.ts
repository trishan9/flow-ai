// Invoice templates. Each entry is a *style spec* consumed by both the on-screen
// preview and the jsPDF renderer, so what you pick is what the client receives.
//
// `layout` drives the header geometry (the biggest visual differentiator);
// accent/typography/rules do the rest. Adding a template = add an entry here -
// the renderer branches on `layout`, so no new drawing code is needed unless you
// want a genuinely new geometry.

export type InvoiceLayout =
  | 'banner'     // full-width coloured header block
  | 'minimal'    // hairlines, no fill, generous whitespace
  | 'sidebar'    // coloured vertical stripe down the left edge
  | 'centered'   // centred masthead, symmetric
  | 'dark'       // dark header panel, light body
  | 'split'      // two-tone header split down the middle
  | 'stamp'      // boxed "INVOICE" stamp top-right
  | 'ribbon'     // thin accent ribbon above a serif masthead
  | 'grid'       // strong table rules, engineering feel
  | 'compact'    // dense, small type, fits many line items

export interface InvoiceTemplate {
  key: string
  name: string
  description: string
  layout: InvoiceLayout
  accent: string
  /** helvetica = clean sans; times = classic serif; courier = mono/technical */
  font: 'helvetica' | 'times' | 'courier'
  /** Zebra-stripe the line-item rows. */
  zebra: boolean
  /** Uppercase + letterspace section labels. */
  uppercaseLabels: boolean
}

export const INVOICE_TEMPLATES: InvoiceTemplate[] = [
  {
    key: 'modern', name: 'Modern', description: 'Gradient banner, bold totals - the FlowAI default.',
    layout: 'banner', accent: '#15803d', font: 'helvetica', zebra: true, uppercaseLabels: true,
  },
  {
    key: 'minimal', name: 'Minimal', description: 'Hairline rules and whitespace. Nothing shouts.',
    layout: 'minimal', accent: '#0b1410', font: 'helvetica', zebra: false, uppercaseLabels: true,
  },
  {
    key: 'classic', name: 'Classic', description: 'Serif masthead with a ribbon. Timeless and formal.',
    layout: 'ribbon', accent: '#7c3aed', font: 'times', zebra: false, uppercaseLabels: false,
  },
  {
    key: 'corporate', name: 'Corporate', description: 'Navy header panel, boxed totals. Enterprise-ready.',
    layout: 'dark', accent: '#1e3a8a', font: 'helvetica', zebra: true, uppercaseLabels: true,
  },
  {
    key: 'studio', name: 'Studio', description: 'Accent stripe down the edge. Agency and design work.',
    layout: 'sidebar', accent: '#db2777', font: 'helvetica', zebra: false, uppercaseLabels: true,
  },
  {
    key: 'boutique', name: 'Boutique', description: 'Centred masthead, symmetric and calm.',
    layout: 'centered', accent: '#b45309', font: 'times', zebra: false, uppercaseLabels: false,
  },
  {
    key: 'technical', name: 'Technical', description: 'Monospaced figures and firm grid rules.',
    layout: 'grid', accent: '#0891b2', font: 'courier', zebra: false, uppercaseLabels: true,
  },
  {
    key: 'consultant', name: 'Consultant', description: 'Two-tone split header. Professional services.',
    layout: 'split', accent: '#2563eb', font: 'helvetica', zebra: true, uppercaseLabels: true,
  },
  {
    key: 'stamped', name: 'Stamped', description: 'Boxed INVOICE stamp with a status mark.',
    layout: 'stamp', accent: '#b91c1c', font: 'helvetica', zebra: false, uppercaseLabels: true,
  },
  {
    key: 'compact', name: 'Compact', description: 'Dense layout that fits long itemised bills on one page.',
    layout: 'compact', accent: '#334155', font: 'helvetica', zebra: true, uppercaseLabels: false,
  },
]

export const getTemplate = (key: string): InvoiceTemplate =>
  INVOICE_TEMPLATES.find(t => t.key === key) ?? INVOICE_TEMPLATES[0]
