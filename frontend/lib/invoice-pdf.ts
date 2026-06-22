// Templated invoice PDF renderer.
//
// Self-contained (its own page constants) so it can evolve independently of
// lib/pdf.ts, which renders the *billing* receipts for FlowAI's own plans.
// This one renders invoices your users send to THEIR clients, in one of the
// INVOICE_TEMPLATES styles - `layout` drives header geometry, and accent/font/
// rules do the rest, so the ten templates look genuinely different rather than
// recoloured.

import { jsPDF } from 'jspdf'

import { getTemplate, type InvoiceTemplate } from '@/lib/invoice-templates'

const A4 = { w: 595.28, h: 841.89 }
const MARGIN = 56
const FOOTER_Y = A4.h - 40
const BODY_BOTTOM = A4.h - 90

const INK: RGB = [11, 20, 16]
const INK2: RGB = [47, 58, 52]
const MUTED: RGB = [106, 117, 112]
const LINE: RGB = [225, 232, 228]

type RGB = [number, number, number]

const STATUS_RGB: Record<string, RGB> = {
  paid: [21, 128, 61],
  sent: [37, 99, 235],
  draft: [106, 117, 112],
  overdue: [185, 28, 28],
  void: [148, 163, 184],
}

const slug = (s: string) =>
  s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'invoice'

function hexRgb(hex: string): RGB {
  const h = (hex || '').replace('#', '')
  const n = h.length === 3 ? h.split('').map(c => c + c).join('') : h
  const v = parseInt(n || '15803d', 16)
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255]
}

export interface InvoiceLine {
  description: string
  quantity: number
  unitPrice: number
  amount: number
}

export interface TemplatedInvoice {
  templateKey: string
  accent?: string
  invoiceNumber: string
  status: string
  currency: string
  issueDate?: string | null
  dueDate?: string | null
  billedTo: { name: string; lines?: string[] }
  from?: { name: string; lines?: string[] }
  lines: InvoiceLine[]
  taxRate?: number
  discount?: number
  notes?: string | null
  terms?: string | null
  fileName?: string
}

export function exportTemplatedInvoicePdf(input: TemplatedInvoice): void {
  const t: InvoiceTemplate = getTemplate(input.templateKey)
  const A = hexRgb(input.accent || t.accent)
  const doc = new jsPDF({ unit: 'pt', format: 'a4', compress: true })
  const font = t.font
  const compact = t.layout === 'compact'
  const bodySize = compact ? 9 : 10.5
  const rowH = compact ? 16 : 20

  const money = (n: number) =>
    input.currency === 'NPR'
      ? `Rs. ${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
      : `$${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  const fmtDate = (d?: string | null) =>
    d ? new Date(d).toLocaleDateString([], { year: 'numeric', month: 'long', day: 'numeric' }) : '-'
  const label = (s: string) => (t.uppercaseLabels ? s.toUpperCase() : s)

  // The sidebar layout shifts the body right to clear its stripe.
  const LEFT = t.layout === 'sidebar' ? MARGIN + 26 : MARGIN
  const RIGHT = A4.w - MARGIN
  const WIDTH = RIGHT - LEFT
  const fromName = input.from?.name || 'FlowAI'
  let y = MARGIN

  // ── Header (the main visual differentiator) ──
  switch (t.layout) {
    case 'banner': {
      doc.setFillColor(A[0], A[1], A[2])
      doc.rect(0, 0, A4.w, 80, 'F')
      doc.setFont(font, 'bold'); doc.setFontSize(24); doc.setTextColor(255, 255, 255)
      doc.text('INVOICE', LEFT, 46)
      doc.setFont(font, 'normal'); doc.setFontSize(11)
      doc.text(input.invoiceNumber, RIGHT, 46, { align: 'right' })
      doc.setFontSize(10)
      doc.text(fromName, LEFT, 64)
      y = 110
      break
    }
    case 'dark': {
      doc.setFillColor(15, 23, 42)
      doc.rect(0, 0, A4.w, 92, 'F')
      doc.setFillColor(A[0], A[1], A[2])
      doc.rect(0, 92, A4.w, 4, 'F')
      doc.setFont(font, 'bold'); doc.setFontSize(22); doc.setTextColor(255, 255, 255)
      doc.text('INVOICE', LEFT, 48)
      doc.setFont(font, 'normal'); doc.setFontSize(10); doc.setTextColor(190, 200, 210)
      doc.text(input.invoiceNumber, LEFT, 66)
      doc.setTextColor(255, 255, 255); doc.setFontSize(11)
      doc.text(fromName, RIGHT, 48, { align: 'right' })
      y = 126
      break
    }
    case 'sidebar': {
      doc.setFillColor(A[0], A[1], A[2])
      doc.rect(0, 0, 14, A4.h, 'F')
      doc.setFont(font, 'bold'); doc.setFontSize(24); doc.setTextColor(INK[0], INK[1], INK[2])
      doc.text('Invoice', LEFT, y + 16)
      doc.setFont(font, 'normal'); doc.setFontSize(10.5); doc.setTextColor(MUTED[0], MUTED[1], MUTED[2])
      doc.text(input.invoiceNumber, RIGHT, y + 16, { align: 'right' })
      y += 44
      break
    }
    case 'centered': {
      doc.setFont(font, 'bold'); doc.setFontSize(24); doc.setTextColor(INK[0], INK[1], INK[2])
      doc.text(fromName, A4.w / 2, y + 14, { align: 'center' })
      doc.setDrawColor(A[0], A[1], A[2]); doc.setLineWidth(1.4)
      doc.line(A4.w / 2 - 40, y + 24, A4.w / 2 + 40, y + 24)
      doc.setFont(font, 'normal'); doc.setFontSize(11); doc.setTextColor(MUTED[0], MUTED[1], MUTED[2])
      doc.text(`INVOICE ${input.invoiceNumber}`, A4.w / 2, y + 42, { align: 'center', charSpace: 1.5 })
      y += 68
      break
    }
    case 'split': {
      doc.setFillColor(A[0], A[1], A[2]); doc.rect(0, 0, A4.w / 2, 78, 'F')
      doc.setFillColor(241, 245, 249); doc.rect(A4.w / 2, 0, A4.w / 2, 78, 'F')
      doc.setFont(font, 'bold'); doc.setFontSize(22); doc.setTextColor(255, 255, 255)
      doc.text('INVOICE', LEFT, 46)
      doc.setFont(font, 'bold'); doc.setFontSize(12); doc.setTextColor(INK[0], INK[1], INK[2])
      doc.text(fromName, RIGHT, 40, { align: 'right' })
      doc.setFont(font, 'normal'); doc.setFontSize(10); doc.setTextColor(MUTED[0], MUTED[1], MUTED[2])
      doc.text(input.invoiceNumber, RIGHT, 56, { align: 'right' })
      y = 108
      break
    }
    case 'stamp': {
      doc.setFont(font, 'bold'); doc.setFontSize(21); doc.setTextColor(INK[0], INK[1], INK[2])
      doc.text(fromName, LEFT, y + 14)
      doc.setDrawColor(A[0], A[1], A[2]); doc.setLineWidth(2)
      doc.roundedRect(RIGHT - 132, y - 8, 132, 42, 6, 6, 'S')
      doc.setFont(font, 'bold'); doc.setFontSize(15); doc.setTextColor(A[0], A[1], A[2])
      doc.text('INVOICE', RIGHT - 66, y + 10, { align: 'center', charSpace: 1.2 })
      doc.setFont(font, 'normal'); doc.setFontSize(9); doc.setTextColor(MUTED[0], MUTED[1], MUTED[2])
      doc.text(input.invoiceNumber, RIGHT - 66, y + 24, { align: 'center' })
      y += 62
      break
    }
    case 'ribbon': {
      doc.setFillColor(A[0], A[1], A[2]); doc.rect(LEFT, y, 64, 5, 'F')
      y += 26
      doc.setFont(font, 'bold'); doc.setFontSize(26); doc.setTextColor(INK[0], INK[1], INK[2])
      doc.text('Invoice', LEFT, y)
      doc.setFont(font, 'normal'); doc.setFontSize(11); doc.setTextColor(MUTED[0], MUTED[1], MUTED[2])
      doc.text(input.invoiceNumber, RIGHT, y, { align: 'right' })
      y += 24
      break
    }
    case 'grid': {
      doc.setDrawColor(A[0], A[1], A[2]); doc.setLineWidth(2)
      doc.rect(LEFT, y, WIDTH, 46, 'S')
      doc.setFont(font, 'bold'); doc.setFontSize(16); doc.setTextColor(INK[0], INK[1], INK[2])
      doc.text('INVOICE', LEFT + 12, y + 28, { charSpace: 1 })
      doc.setFont(font, 'normal'); doc.setFontSize(10)
      doc.text(input.invoiceNumber, RIGHT - 12, y + 28, { align: 'right' })
      y += 70
      break
    }
    default: {
      // minimal + compact
      doc.setFont(font, 'bold'); doc.setFontSize(compact ? 18 : 22); doc.setTextColor(INK[0], INK[1], INK[2])
      doc.text('Invoice', LEFT, y + 12)
      doc.setFont(font, 'normal'); doc.setFontSize(10.5); doc.setTextColor(MUTED[0], MUTED[1], MUTED[2])
      doc.text(input.invoiceNumber, RIGHT, y + 12, { align: 'right' })
      y += compact ? 26 : 32
      doc.setDrawColor(LINE[0], LINE[1], LINE[2]); doc.setLineWidth(0.75)
      doc.line(LEFT, y, RIGHT, y)
      y += compact ? 16 : 22
    }
  }

  // ── Meta row: issued / due / status ──
  doc.setFont(font, 'bold'); doc.setFontSize(8.5); doc.setTextColor(MUTED[0], MUTED[1], MUTED[2])
  doc.text(label('Issued'), LEFT, y, { charSpace: 0.4 })
  doc.text(label('Due'), LEFT + 160, y, { charSpace: 0.4 })
  doc.text(label('Status'), RIGHT, y, { align: 'right', charSpace: 0.4 })
  y += 14
  doc.setFont(font, 'bold'); doc.setFontSize(10.5); doc.setTextColor(INK[0], INK[1], INK[2])
  doc.text(fmtDate(input.issueDate), LEFT, y)
  doc.text(fmtDate(input.dueDate), LEFT + 160, y)
  {
    const s = (input.status || 'draft').toLowerCase()
    const rgb = STATUS_RGB[s] ?? STATUS_RGB.draft
    const txt = s.toUpperCase()
    doc.setFontSize(8.5)
    const tw = doc.getTextWidth(txt) + 16
    doc.setFillColor(rgb[0], rgb[1], rgb[2])
    doc.roundedRect(RIGHT - tw, y - 9, tw, 15, 7, 7, 'F')
    doc.setTextColor(255, 255, 255)
    doc.text(txt, RIGHT - tw / 2, y + 1, { align: 'center', charSpace: 0.5 })
  }
  y += compact ? 22 : 28

  // ── Parties ──
  const half = WIDTH / 2
  const party = (x: number, heading: string, name: string, lines: string[]) => {
    let ly = y
    doc.setFont(font, 'bold'); doc.setFontSize(8.5); doc.setTextColor(MUTED[0], MUTED[1], MUTED[2])
    doc.text(label(heading), x, ly, { charSpace: 0.5 })
    ly += 14
    doc.setFont(font, 'bold'); doc.setFontSize(11.5); doc.setTextColor(INK[0], INK[1], INK[2])
    doc.text(name || '-', x, ly)
    ly += 13
    doc.setFont(font, 'normal'); doc.setFontSize(9.5); doc.setTextColor(INK2[0], INK2[1], INK2[2])
    for (const l of lines) {
      if (!l) continue
      for (const seg of doc.splitTextToSize(l, half - 12)) { doc.text(seg, x, ly); ly += 12 }
    }
    return ly
  }
  const le = party(LEFT, 'Billed to', input.billedTo.name, input.billedTo.lines ?? [])
  const re = party(LEFT + half, 'From', fromName, input.from?.lines ?? [])
  y = Math.max(le, re) + (compact ? 14 : 20)

  // ── Line-item table ──
  const xQty = LEFT + WIDTH - 210
  const xUnit = LEFT + WIDTH - 120
  const xAmt = RIGHT
  const headOnAccent = ['dark', 'banner', 'split'].includes(t.layout)

  if (t.layout === 'grid') {
    doc.setDrawColor(A[0], A[1], A[2]); doc.setLineWidth(1)
    doc.line(LEFT, y - 14, RIGHT, y - 14)
  } else if (headOnAccent) {
    doc.setFillColor(A[0], A[1], A[2])
    doc.rect(LEFT, y - 14, WIDTH, 24, 'F')
  } else {
    doc.setFillColor(244, 247, 245)
    doc.rect(LEFT, y - 14, WIDTH, 24, 'F')
  }
  doc.setFont(font, 'bold'); doc.setFontSize(8.5)
  if (headOnAccent) doc.setTextColor(255, 255, 255)
  else doc.setTextColor(MUTED[0], MUTED[1], MUTED[2])
  doc.text(label('Description'), LEFT + 8, y + 2, { charSpace: 0.4 })
  doc.text(label('Qty'), xQty, y + 2, { align: 'right', charSpace: 0.4 })
  doc.text(label('Unit'), xUnit, y + 2, { align: 'right', charSpace: 0.4 })
  doc.text(label('Amount'), xAmt - 8, y + 2, { align: 'right', charSpace: 0.4 })
  y += 24

  input.lines.forEach((li, idx) => {
    if (y > BODY_BOTTOM) { doc.addPage(); y = MARGIN }
    if (t.zebra && idx % 2 === 1) {
      doc.setFillColor(249, 250, 251)
      doc.rect(LEFT, y - 11, WIDTH, rowH, 'F')
    }
    doc.setFont(font, 'normal'); doc.setFontSize(bodySize); doc.setTextColor(INK[0], INK[1], INK[2])
    const desc = doc.splitTextToSize(li.description || '-', WIDTH - 230)[0] ?? li.description
    doc.text(desc, LEFT + 8, y)
    doc.text(String(li.quantity), xQty, y, { align: 'right' })
    doc.text(money(li.unitPrice), xUnit, y, { align: 'right' })
    doc.setFont(font, 'bold')
    doc.text(money(li.amount), xAmt - 8, y, { align: 'right' })
    y += rowH
    if (!t.zebra) {
      doc.setDrawColor(LINE[0], LINE[1], LINE[2]); doc.setLineWidth(0.5)
      doc.line(LEFT, y - 11, RIGHT, y - 11)
    }
  })

  // ── Totals ──
  y += 14
  if (y > BODY_BOTTOM - 60) { doc.addPage(); y = MARGIN }
  const subtotal = input.lines.reduce((a, l) => a + l.amount, 0)
  const discount = input.discount ?? 0
  const taxRate = input.taxRate ?? 0
  const taxAmount = (subtotal - discount) * (taxRate / 100)
  const total = Math.max(0, subtotal - discount + taxAmount)
  const tx = LEFT + WIDTH - 210

  const row = (l: string, v: string, bold = false) => {
    doc.setFont(font, bold ? 'bold' : 'normal')
    doc.setFontSize(bold ? 12.5 : bodySize)
    if (bold) doc.setTextColor(INK[0], INK[1], INK[2])
    else doc.setTextColor(INK2[0], INK2[1], INK2[2])
    doc.text(l, tx, y)
    doc.text(v, xAmt - 8, y, { align: 'right' })
    y += bold ? 20 : 15
  }
  row('Subtotal', money(subtotal))
  if (discount) row('Discount', `- ${money(discount)}`)
  if (taxRate) row(`Tax (${taxRate}%)`, money(taxAmount))

  const paid = (input.status || '').toLowerCase() === 'paid'
  if (['banner', 'dark', 'split', 'sidebar'].includes(t.layout)) {
    doc.setFillColor(A[0], A[1], A[2])
    doc.roundedRect(tx - 12, y - 12, RIGHT - tx + 12, 30, 5, 5, 'F')
    doc.setFont(font, 'bold'); doc.setFontSize(12.5); doc.setTextColor(255, 255, 255)
    doc.text(paid ? 'Total paid' : 'Total due', tx, y + 6)
    doc.text(money(total), xAmt - 8, y + 6, { align: 'right' })
    y += 40
  } else {
    doc.setDrawColor(A[0], A[1], A[2]); doc.setLineWidth(1.2)
    doc.line(tx - 12, y - 8, RIGHT, y - 8)
    y += 6
    row(paid ? 'Total paid' : 'Total due', money(total), true)
  }

  // ── Notes / terms ──
  for (const [heading, text] of [['Notes', input.notes], ['Terms', input.terms]] as const) {
    if (!text) continue
    if (y > BODY_BOTTOM - 50) { doc.addPage(); y = MARGIN }
    y += 8
    doc.setFont(font, 'bold'); doc.setFontSize(8.5); doc.setTextColor(MUTED[0], MUTED[1], MUTED[2])
    doc.text(label(heading), LEFT, y, { charSpace: 0.4 })
    y += 13
    doc.setFont(font, 'normal'); doc.setFontSize(9.5); doc.setTextColor(INK2[0], INK2[1], INK2[2])
    for (const ln of doc.splitTextToSize(text, WIDTH)) { doc.text(ln, LEFT, y); y += 12 }
  }

  // ── Footer ──
  doc.setDrawColor(LINE[0], LINE[1], LINE[2]); doc.setLineWidth(0.5)
  doc.line(LEFT, FOOTER_Y - 10, RIGHT, FOOTER_Y - 10)
  doc.setFont(font, 'normal'); doc.setFontSize(8); doc.setTextColor(MUTED[0], MUTED[1], MUTED[2])
  doc.text(fromName, LEFT, FOOTER_Y)
  doc.text(`Invoice ${input.invoiceNumber}`, RIGHT, FOOTER_Y, { align: 'right' })

  doc.save(`${slug(input.fileName ?? input.invoiceNumber)}.pdf`)
}
