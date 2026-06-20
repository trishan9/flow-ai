// Email designs + an email-safe HTML renderer.
//
// The SAME renderer produces the on-screen preview and the HTML that actually
// gets sent, so preview fidelity is guaranteed by construction rather than by
// keeping two code paths in sync.
//
// Everything is table-based with inline styles and a 600px shell - that's what
// survives Outlook/Gmail. No flexbox, no <style> blocks, no external CSS.

export interface EmailField {
  key: string
  label: string
  type: 'text' | 'textarea' | 'url' | 'list'
  placeholder?: string
}

export type EmailLayout =
  | 'hero'        // big coloured hero panel + CTA
  | 'letter'      // plain, personal, signature
  | 'newsletter'  // stacked sections with rules
  | 'features'    // icon-less feature list
  | 'panel'       // full-bleed accent welcome panel
  | 'amount'      // figure box (invoice/payment)
  | 'formal'      // serif, proposal / sign-off
  | 'event'       // date card + RSVP
  | 'single'      // one bold CTA, minimal copy
  | 'thanks'      // centred, warm, short

export interface EmailDesign {
  key: string
  name: string
  description: string
  category: string
  layout: EmailLayout
  accent: string
  subject: string
  fields: EmailField[]
  defaults: Record<string, string>
}

const F = {
  heading: { key: 'heading', label: 'Heading', type: 'text' } as EmailField,
  preheader: { key: 'preheader', label: 'Preview text', type: 'text', placeholder: 'Shown in the inbox preview' } as EmailField,
  body: { key: 'body', label: 'Body', type: 'textarea' } as EmailField,
  cta: { key: 'ctaLabel', label: 'Button label', type: 'text' } as EmailField,
  ctaUrl: { key: 'ctaUrl', label: 'Button link', type: 'url', placeholder: 'https://' } as EmailField,
  signoff: { key: 'signoff', label: 'Sign-off', type: 'text' } as EmailField,
  items: { key: 'items', label: 'Items (one per line)', type: 'list' } as EmailField,
}

export const EMAIL_DESIGNS: EmailDesign[] = [
  {
    key: 'announcement', name: 'Announcement', description: 'Hero heading with a single clear call to action.',
    category: 'General', layout: 'hero', accent: '#15803d', subject: 'A quick update from {{workspace}}',
    fields: [F.preheader, F.heading, F.body, F.cta, F.ctaUrl],
    defaults: {
      preheader: 'Something new from our team',
      heading: 'We shipped something new',
      body: "Hi {{name}},\n\nWe've just rolled out an update we think you'll like. Here's the short version - hit the button below for the details.",
      ctaLabel: 'See what changed', ctaUrl: 'https://',
    },
  },
  {
    key: 'personal', name: 'Personal note', description: 'Plain letter style. Reads like a human wrote it.',
    category: 'Sales', layout: 'letter', accent: '#334155', subject: 'Quick question, {{name}}',
    fields: [F.preheader, F.body, F.signoff],
    defaults: {
      preheader: 'A quick note',
      body: "Hi {{name}},\n\nI wanted to reach out personally. We work with teams like yours on exactly this problem, and I'd love to hear how you're handling it today.\n\nWould a short call next week make sense?",
      signoff: 'Best,\nThe team',
    },
  },
  {
    key: 'newsletter', name: 'Newsletter', description: 'Stacked sections with rules. Good for regular digests.',
    category: 'Marketing', layout: 'newsletter', accent: '#2563eb', subject: '{{workspace}} - this month',
    fields: [F.preheader, F.heading, F.body, F.items, F.cta, F.ctaUrl],
    defaults: {
      preheader: 'Your monthly roundup',
      heading: 'This month at {{workspace}}',
      body: 'Here is everything worth knowing from the last few weeks.',
      items: 'New dashboard is live\nFaster search across all docs\nTwo new integrations',
      ctaLabel: 'Read the full update', ctaUrl: 'https://',
    },
  },
  {
    key: 'product-update', name: 'Product update', description: 'Feature list with short descriptions.',
    category: 'Product', layout: 'features', accent: '#7c3aed', subject: "What's new in {{workspace}}",
    fields: [F.preheader, F.heading, F.body, F.items, F.cta, F.ctaUrl],
    defaults: {
      preheader: 'New features are live',
      heading: "What's new",
      body: 'A few improvements just landed:',
      items: 'Faster loading - pages open in half the time\nBulk actions - update many records at once\nDark mode - easier on the eyes',
      ctaLabel: 'Try it now', ctaUrl: 'https://',
    },
  },
  {
    key: 'welcome', name: 'Welcome', description: 'Bold accent panel for onboarding new people.',
    category: 'Onboarding', layout: 'panel', accent: '#0891b2', subject: 'Welcome to {{workspace}}',
    fields: [F.preheader, F.heading, F.body, F.cta, F.ctaUrl],
    defaults: {
      preheader: "You're in - here's how to start",
      heading: 'Welcome aboard',
      body: "Hi {{name}},\n\nThanks for joining. You're all set up - the fastest way to get value is to start with your first project.",
      ctaLabel: 'Get started', ctaUrl: 'https://',
    },
  },
  {
    key: 'payment-reminder', name: 'Payment reminder', description: 'Amount box with due date. Firm but polite.',
    category: 'Finance', layout: 'amount', accent: '#b45309', subject: 'Invoice reminder from {{workspace}}',
    fields: [F.preheader, F.heading,
      { key: 'amount', label: 'Amount', type: 'text', placeholder: '$1,200.00' },
      { key: 'due', label: 'Due date', type: 'text', placeholder: 'March 14' },
      F.body, F.cta, F.ctaUrl],
    defaults: {
      preheader: 'A gentle reminder about your invoice',
      heading: 'Invoice reminder', amount: '$1,200.00', due: 'in 7 days',
      body: "Hi {{name}},\n\nJust a friendly nudge that the invoice below is coming due. If you've already paid, please ignore this.",
      ctaLabel: 'View invoice', ctaUrl: 'https://',
    },
  },
  {
    key: 'proposal', name: 'Proposal', description: 'Formal serif layout with a sign-off block.',
    category: 'Sales', layout: 'formal', accent: '#1e3a8a', subject: 'Proposal for {{name}}',
    fields: [F.preheader, F.heading, F.body, F.items, F.signoff, F.cta, F.ctaUrl],
    defaults: {
      preheader: 'Our proposal, as discussed',
      heading: 'Proposal',
      body: 'Dear {{name}},\n\nThank you for your time this week. Following our conversation, here is what we propose:',
      items: 'Discovery and audit - 1 week\nImplementation - 4 weeks\nHandover and training - 1 week',
      signoff: 'Sincerely,\nThe team',
      ctaLabel: 'Review full proposal', ctaUrl: 'https://',
    },
  },
  {
    key: 'event-invite', name: 'Event invite', description: 'Date card with RSVP button.',
    category: 'Events', layout: 'event', accent: '#db2777', subject: "You're invited - {{workspace}}",
    fields: [F.preheader, F.heading,
      { key: 'date', label: 'Date', type: 'text', placeholder: 'Thursday, 14 March' },
      { key: 'time', label: 'Time', type: 'text', placeholder: '2:00 PM GMT' },
      { key: 'location', label: 'Location', type: 'text', placeholder: 'Online - link on RSVP' },
      F.body, F.cta, F.ctaUrl],
    defaults: {
      preheader: 'Save your spot',
      heading: "You're invited",
      date: 'Thursday, 14 March', time: '2:00 PM', location: 'Online',
      body: "Hi {{name}},\n\nWe're hosting a short session and would love for you to join.",
      ctaLabel: 'RSVP', ctaUrl: 'https://',
    },
  },
  {
    key: 'nudge', name: 'Re-engagement', description: 'One bold CTA, almost no copy. High signal.',
    category: 'Marketing', layout: 'single', accent: '#dc2626', subject: 'Still interested, {{name}}?',
    fields: [F.preheader, F.heading, F.body, F.cta, F.ctaUrl],
    defaults: {
      preheader: 'One click to pick up where you left off',
      heading: 'Pick up where you left off',
      body: "It's been a little while. Your workspace is exactly as you left it.",
      ctaLabel: 'Jump back in', ctaUrl: 'https://',
    },
  },
  {
    key: 'thank-you', name: 'Thank you', description: 'Short, warm, centred. After a call or purchase.',
    category: 'General', layout: 'thanks', accent: '#0f766e', subject: 'Thank you, {{name}}',
    fields: [F.preheader, F.heading, F.body, F.signoff],
    defaults: {
      preheader: 'A quick thank you',
      heading: 'Thank you',
      body: 'Hi {{name}},\n\nJust a quick note to say thanks - we really appreciate you working with us.',
      signoff: 'Warmly,\nThe team',
    },
  },
]

export const getEmailDesign = (key: string): EmailDesign =>
  EMAIL_DESIGNS.find(d => d.key === key) ?? EMAIL_DESIGNS[0]

// ── Rendering ───────────────────────────────────────────────────────────────

const esc = (s: string) =>
  String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** Replace {{name}} / {{workspace}} / {{email}} merge tags. */
export function applyMergeTags(text: string, vars: Record<string, string>): string {
  return String(text ?? '').replace(/\{\{\s*(\w+)\s*\}\}/g, (_, k) => vars[k] ?? '')
}

/** Escape, then turn blank lines into paragraphs and single newlines into <br>. */
const paras = (text: string, color = '#2f3a34', size = 15) =>
  esc(text).split(/\n{2,}/).filter(Boolean).map(p =>
    `<p style="margin:0 0 14px;color:${color};font-size:${size}px;line-height:1.6">${p.replace(/\n/g, '<br>')}</p>`,
  ).join('')

const button = (label: string, url: string, accent: string) =>
  !label ? '' : `
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:18px 0 4px">
    <tr><td style="border-radius:8px;background:${accent}">
      <a href="${esc(url || '#')}" style="display:inline-block;padding:12px 24px;font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:8px">${esc(label)}</a>
    </td></tr>
  </table>`

const bullets = (raw: string, accent: string) => {
  const lines = String(raw ?? '').split('\n').map(l => l.trim()).filter(Boolean)
  if (!lines.length) return ''
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:6px 0 14px">${
    lines.map(l => {
      const [head, ...rest] = l.split(' - ')
      const detail = rest.join(' - ')
      return `<tr>
        <td width="18" valign="top" style="padding:6px 0"><span style="display:inline-block;width:6px;height:6px;border-radius:50%;background:${accent}"></span></td>
        <td style="padding:4px 0;color:#2f3a34;font-size:15px;line-height:1.55">
          <b style="color:#0b1410">${esc(head)}</b>${detail ? ` - ${esc(detail)}` : ''}
        </td></tr>`
    }).join('')
  }</table>`
}

export interface RenderOpts {
  workspaceName?: string
  recipientName?: string
  recipientEmail?: string
  footerNote?: string
}

/** Render a design + field values into email-safe HTML. */
export function renderEmailHtml(
  designKey: string,
  values: Record<string, string>,
  accent?: string,
  opts: RenderOpts = {},
): string {
  const d = getEmailDesign(designKey)
  const A = accent || d.accent
  const vars = {
    name: opts.recipientName || 'there',
    workspace: opts.workspaceName || 'FlowAI',
    email: opts.recipientEmail || '',
  }
  const v = (k: string) => applyMergeTags(values[k] ?? d.defaults[k] ?? '', vars)
  const serif = d.layout === 'formal'
  const family = serif
    ? "Georgia, 'Times New Roman', serif"
    : "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"

  let inner = ''
  switch (d.layout) {
    case 'hero':
      inner = `
        <tr><td style="background:${A};padding:34px 32px">
          <h1 style="margin:0;color:#ffffff;font-size:26px;line-height:1.25;font-weight:700">${esc(v('heading'))}</h1>
        </td></tr>
        <tr><td style="padding:28px 32px 32px">
          ${paras(v('body'))}
          ${button(v('ctaLabel'), v('ctaUrl'), A)}
        </td></tr>`
      break
    case 'letter':
      inner = `
        <tr><td style="padding:34px 32px">
          ${paras(v('body'))}
          <div style="margin-top:22px;padding-top:18px;border-top:1px solid #e1e8e4">
            ${paras(v('signoff'), '#6a7570', 14)}
          </div>
        </td></tr>`
      break
    case 'newsletter':
      inner = `
        <tr><td style="padding:30px 32px 8px">
          <div style="width:44px;height:4px;background:${A};border-radius:2px;margin-bottom:16px"></div>
          <h1 style="margin:0 0 12px;color:#0b1410;font-size:24px;line-height:1.3;font-weight:700">${esc(v('heading'))}</h1>
          ${paras(v('body'))}
        </td></tr>
        <tr><td style="padding:0 32px">
          <div style="border-top:1px solid #e1e8e4;padding-top:16px">${bullets(v('items'), A)}</div>
          ${button(v('ctaLabel'), v('ctaUrl'), A)}
        </td></tr>
        <tr><td style="height:22px"></td></tr>`
      break
    case 'features':
      inner = `
        <tr><td style="padding:32px 32px 6px">
          <h1 style="margin:0 0 10px;color:#0b1410;font-size:24px;font-weight:700">${esc(v('heading'))}</h1>
          ${paras(v('body'))}
        </td></tr>
        <tr><td style="padding:0 32px 26px">
          ${bullets(v('items'), A)}
          ${button(v('ctaLabel'), v('ctaUrl'), A)}
        </td></tr>`
      break
    case 'panel':
      inner = `
        <tr><td style="background:${A};padding:44px 32px;text-align:center">
          <h1 style="margin:0;color:#ffffff;font-size:30px;font-weight:700;line-height:1.2">${esc(v('heading'))}</h1>
        </td></tr>
        <tr><td style="padding:30px 32px 34px">
          ${paras(v('body'))}
          <div style="text-align:center">${button(v('ctaLabel'), v('ctaUrl'), A)}</div>
        </td></tr>`
      break
    case 'amount':
      inner = `
        <tr><td style="padding:32px 32px 10px">
          <h1 style="margin:0 0 14px;color:#0b1410;font-size:23px;font-weight:700">${esc(v('heading'))}</h1>
          ${paras(v('body'))}
        </td></tr>
        <tr><td style="padding:0 32px">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:1px solid #e1e8e4;border-radius:12px">
            <tr><td style="padding:20px">
              <div style="color:#6a7570;font-size:12px;letter-spacing:.06em;text-transform:uppercase">Amount due</div>
              <div style="color:#0b1410;font-size:30px;font-weight:700;margin-top:4px">${esc(v('amount'))}</div>
              <div style="color:#6a7570;font-size:13px;margin-top:6px">Due ${esc(v('due'))}</div>
            </td></tr>
          </table>
          ${button(v('ctaLabel'), v('ctaUrl'), A)}
        </td></tr>
        <tr><td style="height:26px"></td></tr>`
      break
    case 'formal':
      inner = `
        <tr><td style="padding:36px 34px 8px">
          <h1 style="margin:0 0 16px;color:#0b1410;font-size:25px;font-weight:700;letter-spacing:-0.01em">${esc(v('heading'))}</h1>
          ${paras(v('body'))}
          ${bullets(v('items'), A)}
          ${button(v('ctaLabel'), v('ctaUrl'), A)}
          <div style="margin-top:24px;padding-top:18px;border-top:1px solid #e1e8e4">
            ${paras(v('signoff'), '#6a7570', 14)}
          </div>
        </td></tr>`
      break
    case 'event':
      inner = `
        <tr><td style="padding:32px 32px 8px;text-align:center">
          <h1 style="margin:0 0 6px;color:#0b1410;font-size:26px;font-weight:700">${esc(v('heading'))}</h1>
        </td></tr>
        <tr><td style="padding:8px 32px">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:2px solid ${A};border-radius:12px">
            <tr><td style="padding:18px;text-align:center">
              <div style="color:${A};font-size:17px;font-weight:700">${esc(v('date'))}</div>
              <div style="color:#0b1410;font-size:14px;margin-top:4px">${esc(v('time'))}</div>
              <div style="color:#6a7570;font-size:13px;margin-top:2px">${esc(v('location'))}</div>
            </td></tr>
          </table>
        </td></tr>
        <tr><td style="padding:18px 32px 30px">
          ${paras(v('body'))}
          <div style="text-align:center">${button(v('ctaLabel'), v('ctaUrl'), A)}</div>
        </td></tr>`
      break
    case 'single':
      inner = `
        <tr><td style="padding:44px 32px;text-align:center">
          <h1 style="margin:0 0 12px;color:#0b1410;font-size:28px;font-weight:700;line-height:1.25">${esc(v('heading'))}</h1>
          ${paras(v('body'), '#6a7570', 16)}
          <div style="text-align:center">${button(v('ctaLabel'), v('ctaUrl'), A)}</div>
        </td></tr>`
      break
    default: // thanks
      inner = `
        <tr><td style="padding:44px 32px 34px;text-align:center">
          <div style="width:46px;height:46px;border-radius:50%;background:${A};margin:0 auto 18px"></div>
          <h1 style="margin:0 0 12px;color:#0b1410;font-size:26px;font-weight:700">${esc(v('heading'))}</h1>
          ${paras(v('body'))}
          ${paras(v('signoff'), '#6a7570', 14)}
        </td></tr>`
  }

  const preheader = v('preheader')
  const ws = opts.workspaceName || 'FlowAI'

  return `<!DOCTYPE html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(v('heading') || ws)}</title></head>
<body style="margin:0;padding:0;background:#f5f7f6;font-family:${family}">
${preheader ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(preheader)}</div>` : ''}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f5f7f6;padding:28px 12px">
  <tr><td align="center">
    <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:600px;max-width:100%;background:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #e1e8e4">
      <tr><td style="height:4px;background:${A}"></td></tr>
      ${inner}
    </table>
    <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:600px;max-width:100%">
      <tr><td style="padding:16px 8px;text-align:center;color:#99a39d;font-size:12px;line-height:1.5">
        ${esc(opts.footerNote || `Sent by ${ws}`)}
      </td></tr>
    </table>
  </td></tr>
</table>
</body></html>`
}
