// Deck PDF export. Produces a REAL download: landscape 16:9, drawn
// programmatically with jsPDF (no print dialog), also available as a Blob so a
// deck can be saved into FlowAI Files. (PPTX export is server-side - see
// lib/api/design.ts deckPptxBlob - to keep the client bundle Turbopack-friendly.)

import { jsPDF } from 'jspdf'
import type { DeckSlide } from '@/lib/api/ai'
import { deckTheme } from '@/lib/deck-theme'

const hexToRgb = (hex: string): [number, number, number] => {
  const h = hex.replace('#', '')
  const n = parseInt(h.length === 3 ? h.split('').map(c => c + c).join('') : h, 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

const slug = (t: string) => (t.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'deck')

const pdfImgFormat = (d: string): 'PNG' | 'JPEG' | 'WEBP' => {
  const m = /^data:image\/(png|jpe?g|webp)/i.exec(d)
  const t = (m?.[1] || 'png').toLowerCase()
  return t === 'webp' ? 'WEBP' : t.startsWith('jp') ? 'JPEG' : 'PNG'
}

// ── PDF (landscape 16:9) ─────────────────────────────────────────────────────
function buildPdf(title: string, slides: DeckSlide[], themeId: string): jsPDF {
  const th = deckTheme(themeId)
  const W = 1280, H = 720
  const doc = new jsPDF({ orientation: 'landscape', unit: 'px', format: [W, H], compress: true })
  const set = (hex: string, kind: 'text' | 'fill') => {
    const [r, g, b] = hexToRgb(hex)
    if (kind === 'text') doc.setTextColor(r, g, b); else doc.setFillColor(r, g, b)
  }
  slides.forEach((s, i) => {
    if (i > 0) doc.addPage([W, H], 'landscape')
    set(th.bg, 'fill'); doc.rect(0, 0, W, H, 'F')
    // accent bar
    set(th.accent, 'fill'); doc.rect(0, 0, 10, H, 'F')
    const M = 90
    let y = 150
    if (s.layout === 'hero' || s.layout === 'closing') {
      set(th.accent, 'text'); doc.setFontSize(15); doc.setFont('helvetica', 'bold')
      doc.text((s.layout === 'closing' ? 'THANK YOU' : 'FLOWAI · DECK'), M, 120)
      set(th.fg, 'text'); doc.setFontSize(52); doc.setFont('helvetica', 'bold')
      doc.text(doc.splitTextToSize(s.t, W - M * 2), M, 300)
      set(th.muted, 'text'); doc.setFontSize(22); doc.setFont('helvetica', 'normal')
      doc.text(doc.splitTextToSize(s.sub || '', W - M * 2), M, 380)
    } else {
      const hasImg = typeof s.image === 'string' && s.image.startsWith('data:')
      const tw = hasImg ? Math.round(W * 0.52) : W - M * 2
      set(th.fg, 'text'); doc.setFontSize(38); doc.setFont('helvetica', 'bold')
      const tl = doc.splitTextToSize(s.t, tw)
      doc.text(tl, M, y); y += tl.length * 44 + 6
      if (s.sub) { set(th.muted, 'text'); doc.setFontSize(18); doc.setFont('helvetica', 'normal'); const sl = doc.splitTextToSize(s.sub, tw); doc.text(sl, M, y); y += sl.length * 26 + 20 }
      if (s.stats?.length) {
        const cw = tw / s.stats.length
        s.stats.forEach((st, j) => {
          set(th.accent, 'text'); doc.setFontSize(46); doc.setFont('helvetica', 'bold')
          doc.text(st.value, M + j * cw, y + 60)
          set(th.muted, 'text'); doc.setFontSize(15); doc.setFont('helvetica', 'normal')
          doc.text(doc.splitTextToSize(st.label, cw - 20), M + j * cw, y + 92)
        })
        y += 150
      }
      if (s.bullets?.length) {
        doc.setFontSize(19)
        s.bullets.forEach(b => {
          set(th.accent, 'fill'); doc.circle(M + 6, y - 6, 4, 'F')
          set(th.fg, 'text'); doc.setFont('helvetica', 'normal')
          const bl = doc.splitTextToSize(b, tw - 30)
          doc.text(bl, M + 24, y); y += bl.length * 28 + 8
        })
      }
      if (hasImg) {
        try {
          const size = Math.min(W - 2 * M - tw - 24, 380)
          doc.addImage(s.image as string, pdfImgFormat(s.image as string), W - M - size, 150, size, size)
        } catch { /* skip unreadable image */ }
      }
    }
    if (s.links?.length) {
      set(th.accent2, 'text'); doc.setFontSize(12); doc.setFont('helvetica', 'normal')
      let ly = H - 60
      s.links.slice(0, 3).forEach(l => { doc.textWithLink(`↗ ${l.label || l.url}`, M, ly, { url: l.url }); ly += 18 })
    }
    set(th.muted, 'text'); doc.setFontSize(12); doc.setFont('helvetica', 'normal')
    doc.text(`${i + 1} / ${slides.length}`, W - M, H - 40)
    doc.text(title, M, H - 40)
  })
  return doc
}

export function exportDeckPdf(title: string, slides: DeckSlide[], themeId: string): void {
  buildPdf(title, slides, themeId).save(`${slug(title)}.pdf`)
}
export function deckPdfBlob(title: string, slides: DeckSlide[], themeId: string): Blob {
  return buildPdf(title, slides, themeId).output('blob')
}

// PPTX export lives on the backend (POST /design/deck/pptx via lib/api/design) so
// the client bundle stays free of node-only deps and Turbopack-friendly.
