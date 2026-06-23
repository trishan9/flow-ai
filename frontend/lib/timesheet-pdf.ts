// Timesheet report PDF. Driven by the same template spec the on-screen preview
// uses (lib/timesheet-templates.ts) - `grouping` decides what the table contains,
// `header` decides the masthead geometry.

import { jsPDF } from 'jspdf'

import { getTimesheetTemplate, type TimesheetTemplate } from '@/lib/timesheet-templates'

type RGB = [number, number, number]

const A4 = { w: 595.28, h: 841.89 }
const MARGIN = 56
const FOOTER_Y = A4.h - 40
const BODY_BOTTOM = A4.h - 100

const INK: RGB = [11, 20, 16]
const INK2: RGB = [47, 58, 52]
const MUTED: RGB = [106, 117, 112]
const LINE: RGB = [225, 232, 228]

const slug = (s: string) =>
  s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'timesheet'

function hexRgb(hex: string): RGB {
  const h = (hex || '').replace('#', '')
  const n = h.length === 3 ? h.split('').map(c => c + c).join('') : h
  const v = parseInt(n || '15803d', 16)
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255]
}

export const hoursOf = (minutes: number) => Math.round((minutes / 60) * 100) / 100
const hh = (minutes: number) => `${hoursOf(minutes).toFixed(2)} h`

export interface TimesheetRow {
  date: string
  description: string
  project: string
  member: string
  minutes: number
  billable: boolean
  rate: number
  amount: number
}

export interface TimesheetGroup {
  label: string
  minutes: number
  billableMinutes: number
  amount: number
  color?: string
}

export interface TimesheetReport {
  templateKey: string
  accent?: string
  workspace: string
  clientName?: string
  periodLabel: string
  currency: string
  rows: TimesheetRow[]
  byProject: TimesheetGroup[]
  byMember: TimesheetGroup[]
  byDay: { day: string; minutes: number }[]
  totalMinutes: number
  billableMinutes: number
  amount: number
  notes?: string | null
  fileName?: string
}

export function exportTimesheetPdf(input: TimesheetReport): void {
  const t: TimesheetTemplate = getTimesheetTemplate(input.templateKey)
  const A = hexRgb(input.accent || t.accent)
  const doc = new jsPDF({ unit: 'pt', format: 'a4', compress: true })
  const font = t.font

  const money = (n: number) =>
    input.currency === 'NPR'
      ? `Rs. ${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
      : `$${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

  const LEFT = t.header === 'sidebar' ? MARGIN + 26 : MARGIN
  const RIGHT = A4.w - MARGIN
  const WIDTH = RIGHT - LEFT
  let y = MARGIN

  // ── Header ──
  switch (t.header) {
    case 'banner': {
      doc.setFillColor(A[0], A[1], A[2]); doc.rect(0, 0, A4.w, 78, 'F')
      doc.setFont(font, 'bold'); doc.setFontSize(21); doc.setTextColor(255, 255, 255)
      doc.text('TIMESHEET', LEFT, 44)
      doc.setFont(font, 'normal'); doc.setFontSize(10)
      doc.text(input.periodLabel, RIGHT, 44, { align: 'right' })
      doc.setFontSize(9.5); doc.text(input.workspace, LEFT, 62)
      y = 106
      break
    }
    case 'dark': {
      doc.setFillColor(15, 23, 42); doc.rect(0, 0, A4.w, 88, 'F')
      doc.setFillColor(A[0], A[1], A[2]); doc.rect(0, 88, A4.w, 4, 'F')
      doc.setFont(font, 'bold'); doc.setFontSize(20); doc.setTextColor(255, 255, 255)
      doc.text('TIMESHEET', LEFT, 46)
      doc.setFont(font, 'normal'); doc.setFontSize(10); doc.setTextColor(190, 200, 210)
      doc.text(`${input.workspace}   ·   ${input.periodLabel}`, LEFT, 64)
      y = 120
      break
    }
    case 'sidebar': {
      doc.setFillColor(A[0], A[1], A[2]); doc.rect(0, 0, 14, A4.h, 'F')
      doc.setFont(font, 'bold'); doc.setFontSize(22); doc.setTextColor(INK[0], INK[1], INK[2])
      doc.text('Timesheet', LEFT, y + 16)
      doc.setFont(font, 'normal'); doc.setFontSize(10); doc.setTextColor(MUTED[0], MUTED[1], MUTED[2])
      doc.text(input.periodLabel, RIGHT, y + 16, { align: 'right' })
      y += 42
      break
    }
    case 'centered': {
      doc.setFont(font, 'bold'); doc.setFontSize(22); doc.setTextColor(INK[0], INK[1], INK[2])
      doc.text(input.workspace, A4.w / 2, y + 14, { align: 'center' })
      doc.setDrawColor(A[0], A[1], A[2]); doc.setLineWidth(1.4)
      doc.line(A4.w / 2 - 40, y + 24, A4.w / 2 + 40, y + 24)
      doc.setFont(font, 'normal'); doc.setFontSize(11); doc.setTextColor(MUTED[0], MUTED[1], MUTED[2])
      doc.text(`TIMESHEET  ·  ${input.periodLabel}`, A4.w / 2, y + 42, { align: 'center', charSpace: 1 })
      y += 68
      break
    }
    case 'grid': {
      doc.setDrawColor(A[0], A[1], A[2]); doc.setLineWidth(2)
      doc.rect(LEFT, y, WIDTH, 46, 'S')
      doc.setFont(font, 'bold'); doc.setFontSize(15); doc.setTextColor(INK[0], INK[1], INK[2])
      doc.text('TIMESHEET', LEFT + 12, y + 28, { charSpace: 1 })
      doc.setFont(font, 'normal'); doc.setFontSize(10)
      doc.text(input.periodLabel, RIGHT - 12, y + 28, { align: 'right' })
      y += 68
      break
    }
    default: {
      doc.setFont(font, 'bold'); doc.setFontSize(21); doc.setTextColor(INK[0], INK[1], INK[2])
      doc.text('Timesheet', LEFT, y + 12)
      doc.setFont(font, 'normal'); doc.setFontSize(10.5); doc.setTextColor(MUTED[0], MUTED[1], MUTED[2])
      doc.text(input.periodLabel, RIGHT, y + 12, { align: 'right' })
      y += 30
      doc.setDrawColor(LINE[0], LINE[1], LINE[2]); doc.setLineWidth(0.75)
      doc.line(LEFT, y, RIGHT, y)
      y += 20
    }
  }

  // ── Meta ──
  doc.setFont(font, 'bold'); doc.setFontSize(8.5); doc.setTextColor(MUTED[0], MUTED[1], MUTED[2])
  doc.text('PREPARED BY', LEFT, y, { charSpace: 0.4 })
  if (input.clientName) doc.text('FOR CLIENT', LEFT + 190, y, { charSpace: 0.4 })
  doc.text('TOTAL HOURS', RIGHT, y, { align: 'right', charSpace: 0.4 })
  y += 14
  doc.setFont(font, 'bold'); doc.setFontSize(11); doc.setTextColor(INK[0], INK[1], INK[2])
  doc.text(input.workspace, LEFT, y)
  if (input.clientName) doc.text(input.clientName, LEFT + 190, y)
  doc.setTextColor(A[0], A[1], A[2])
  doc.text(hh(input.totalMinutes), RIGHT, y, { align: 'right' })
  y += 26

  // ── Table ──
  const drawHead = (cols: [string, number, 'left' | 'right'][]) => {
    if (t.header === 'grid') {
      doc.setDrawColor(A[0], A[1], A[2]); doc.setLineWidth(1)
      doc.line(LEFT, y - 13, RIGHT, y - 13)
    } else if (['banner', 'dark'].includes(t.header)) {
      doc.setFillColor(A[0], A[1], A[2]); doc.rect(LEFT, y - 13, WIDTH, 23, 'F')
    } else {
      doc.setFillColor(244, 247, 245); doc.rect(LEFT, y - 13, WIDTH, 23, 'F')
    }
    const onAccent = ['banner', 'dark'].includes(t.header)
    doc.setFont(font, 'bold'); doc.setFontSize(8.5)
    if (onAccent) doc.setTextColor(255, 255, 255)
    else doc.setTextColor(MUTED[0], MUTED[1], MUTED[2])
    for (const [label, x, align] of cols) doc.text(label, x, y + 2, { align, charSpace: 0.4 })
    y += 23
  }

  const rowLine = () => {
    if (!t.zebra) {
      doc.setDrawColor(LINE[0], LINE[1], LINE[2]); doc.setLineWidth(0.5)
      doc.line(LEFT, y - 11, RIGHT, y - 11)
    }
  }
  const zebraFill = (i: number) => {
    if (t.zebra && i % 2 === 1) {
      doc.setFillColor(249, 250, 251)
      doc.rect(LEFT, y - 11, WIDTH, 18, 'F')
    }
  }
  const pageBreak = () => { if (y > BODY_BOTTOM) { doc.addPage(); y = MARGIN } }

  const xHours = t.showRates ? RIGHT - 150 : RIGHT
  const xRate = RIGHT - 80
  const xAmt = RIGHT

  if (t.grouping === 'detailed') {
    const cols: [string, number, 'left' | 'right'][] = [
      ['DATE', LEFT + 6, 'left'],
      ['DESCRIPTION', LEFT + 78, 'left'],
      ['HOURS', xHours, 'right'],
    ]
    if (t.showRates) { cols.push(['RATE', xRate, 'right'], ['AMOUNT', xAmt - 6, 'right']) }
    drawHead(cols)
    input.rows.forEach((r, i) => {
      pageBreak(); zebraFill(i)
      doc.setFont(font, 'normal'); doc.setFontSize(9.5); doc.setTextColor(INK[0], INK[1], INK[2])
      doc.text(r.date, LEFT + 6, y)
      const maxDesc = (t.showRates ? xHours - LEFT - 90 : xHours - LEFT - 90)
      const desc = doc.splitTextToSize(r.description || r.project || '-', Math.max(60, maxDesc))[0] ?? ''
      doc.text(desc, LEFT + 78, y)
      doc.setFont(font, 'bold')
      doc.text(hh(r.minutes), xHours, y, { align: 'right' })
      if (t.showRates) {
        doc.setFont(font, 'normal')
        doc.text(r.rate ? money(r.rate) : '-', xRate, y, { align: 'right' })
        doc.setFont(font, 'bold')
        doc.text(r.billable ? money(r.amount) : '-', xAmt - 6, y, { align: 'right' })
      }
      y += 18
      rowLine()
    })
  } else if (t.grouping === 'weekGrid') {
    drawHead([['DAY', LEFT + 6, 'left'], ['HOURS', RIGHT - 6, 'right']])
    input.byDay.forEach((d, i) => {
      pageBreak(); zebraFill(i)
      doc.setFont(font, 'normal'); doc.setFontSize(9.5); doc.setTextColor(INK[0], INK[1], INK[2])
      doc.text(new Date(d.day).toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' }), LEFT + 6, y)
      doc.setFont(font, 'bold')
      doc.text(hh(d.minutes), RIGHT - 6, y, { align: 'right' })
      y += 18
      rowLine()
    })
  } else {
    const groups = t.grouping === 'byProject' ? input.byProject : input.byMember
    const cols: [string, number, 'left' | 'right'][] = [
      [t.grouping === 'byProject' ? 'PROJECT' : 'MEMBER', LEFT + 6, 'left'],
      ['HOURS', xHours, 'right'],
    ]
    if (t.showRates) { cols.push(['BILLABLE', xRate, 'right'], ['AMOUNT', xAmt - 6, 'right']) }
    drawHead(cols)
    groups.forEach((g, i) => {
      pageBreak(); zebraFill(i)
      if (g.color) {
        doc.setFillColor(...hexRgb(g.color))
        doc.circle(LEFT + 10, y - 3, 3, 'F')
      }
      doc.setFont(font, 'normal'); doc.setFontSize(9.5); doc.setTextColor(INK[0], INK[1], INK[2])
      doc.text(g.label, LEFT + (g.color ? 20 : 6), y)
      doc.setFont(font, 'bold')
      doc.text(hh(g.minutes), xHours, y, { align: 'right' })
      if (t.showRates) {
        doc.setFont(font, 'normal')
        doc.text(hh(g.billableMinutes), xRate, y, { align: 'right' })
        doc.setFont(font, 'bold')
        doc.text(money(g.amount), xAmt - 6, y, { align: 'right' })
      }
      y += 18
      rowLine()
    })
  }

  // ── Totals ──
  y += 16
  pageBreak()
  const tx = RIGHT - 230
  const totalRow = (l: string, v: string, bold = false) => {
    doc.setFont(font, bold ? 'bold' : 'normal')
    doc.setFontSize(bold ? 12 : 9.5)
    doc.setTextColor(...(bold ? INK : INK2))
    doc.text(l, tx, y); doc.text(v, RIGHT - 6, y, { align: 'right' })
    y += bold ? 19 : 15
  }
  totalRow('Total hours', hh(input.totalMinutes))
  totalRow('Billable hours', hh(input.billableMinutes))
  if (t.showRates) {
    if (['banner', 'dark', 'sidebar'].includes(t.header)) {
      doc.setFillColor(A[0], A[1], A[2])
      doc.roundedRect(tx - 12, y - 12, RIGHT - tx + 6, 29, 5, 5, 'F')
      doc.setFont(font, 'bold'); doc.setFontSize(12); doc.setTextColor(255, 255, 255)
      doc.text('Total billable', tx, y + 6)
      doc.text(money(input.amount), RIGHT - 6, y + 6, { align: 'right' })
      y += 38
    } else {
      doc.setDrawColor(A[0], A[1], A[2]); doc.setLineWidth(1.2)
      doc.line(tx - 12, y - 8, RIGHT, y - 8)
      y += 6
      totalRow('Total billable', money(input.amount), true)
    }
  }

  // ── Notes ──
  if (input.notes) {
    y += 10; pageBreak()
    doc.setFont(font, 'bold'); doc.setFontSize(8.5); doc.setTextColor(MUTED[0], MUTED[1], MUTED[2])
    doc.text('NOTES', LEFT, y, { charSpace: 0.4 })
    y += 13
    doc.setFont(font, 'normal'); doc.setFontSize(9.5); doc.setTextColor(INK2[0], INK2[1], INK2[2])
    for (const ln of doc.splitTextToSize(input.notes, WIDTH)) { doc.text(ln, LEFT, y); y += 12 }
  }

  // ── Signature block ──
  if (t.signature) {
    y += 26
    if (y > BODY_BOTTOM - 40) { doc.addPage(); y = MARGIN + 20 }
    doc.setDrawColor(LINE[0], LINE[1], LINE[2]); doc.setLineWidth(0.75)
    const w = (WIDTH - 40) / 2
    doc.line(LEFT, y, LEFT + w, y)
    doc.line(LEFT + w + 40, y, RIGHT, y)
    y += 12
    doc.setFont(font, 'normal'); doc.setFontSize(8.5); doc.setTextColor(MUTED[0], MUTED[1], MUTED[2])
    doc.text('Prepared by / date', LEFT, y)
    doc.text('Approved by / date', LEFT + w + 40, y)
  }

  // ── Footer ──
  doc.setDrawColor(LINE[0], LINE[1], LINE[2]); doc.setLineWidth(0.5)
  doc.line(LEFT, FOOTER_Y - 10, RIGHT, FOOTER_Y - 10)
  doc.setFont(font, 'normal'); doc.setFontSize(8); doc.setTextColor(MUTED[0], MUTED[1], MUTED[2])
  doc.text(input.workspace, LEFT, FOOTER_Y)
  doc.text(input.periodLabel, RIGHT, FOOTER_Y, { align: 'right' })

  doc.save(`${slug(input.fileName ?? `timesheet-${input.periodLabel}`)}.pdf`)
}
