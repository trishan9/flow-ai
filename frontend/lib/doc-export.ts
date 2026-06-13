// Document block model + exports. Both exports render EXACTLY what is in the doc
// - no FlowAI branding, no template chrome, no cover pages.

import { jsPDF } from 'jspdf'

export type BlockType =
  | 'p' | 'h1' | 'h2' | 'h3' | 'ul' | 'ol' | 'todo' | 'quote'
  | 'code' | 'hr' | 'callout' | 'img' | 'file' | 'ai'

export interface Block {
  id: string
  type: BlockType
  text: string
  checked?: boolean
  prompt?: string
  busy?: boolean
  url?: string     // img / file
  name?: string    // file attachment name
  size?: number    // file attachment bytes
  lang?: string    // code language
}

export const fmtBytes = (b?: number) => {
  if (!b && b !== 0) return ''
  if (b < 1024) return `${b} B`
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(0)} KB`
  return `${(b / 1024 / 1024).toFixed(1)} MB`
}

/** Ordinal of an `ol` block within its own consecutive run. */
export function olIndex(blocks: Block[], i: number): number {
  let n = 1
  for (let j = i - 1; j >= 0 && blocks[j].type === 'ol'; j--) n++
  return n
}

// ── Markdown ─────────────────────────────────────────────────────────────────
export function blocksToMarkdown(title: string, blocks: Block[]): string {
  const body = blocks
    .filter(b => b.type !== 'ai')
    .map((b, i) => {
      const t = b.text ?? ''
      switch (b.type) {
        case 'h1': return `# ${t}`
        case 'h2': return `## ${t}`
        case 'h3': return `### ${t}`
        case 'ul': return `- ${t}`
        case 'ol': return `${olIndex(blocks, i)}. ${t}`
        case 'todo': return `- [${b.checked ? 'x' : ' '}] ${t}`
        case 'quote': return `> ${t}`
        case 'callout': return `> **Note:** ${t}`
        case 'code': return '```' + (b.lang || '') + '\n' + t + '\n```'
        case 'hr': return '---'
        case 'img': return `![${t || ''}](${b.url || ''})`
        case 'file': return `[${b.name || 'Attachment'}](${b.url || ''})`
        default: return t
      }
    })
    .join('\n\n')
  return `# ${title}\n\n${body}\n`
}

// ── PDF ──────────────────────────────────────────────────────────────────────
const A4_W = 595.28
const A4_H = 841.89
const M = 56

async function toDataUrl(url: string): Promise<{ data: string; w: number; h: number } | null> {
  try {
    const res = await fetch(url, { mode: 'cors' })
    if (!res.ok) return null
    const blob = await res.blob()
    const data: string = await new Promise((resolve, reject) => {
      const fr = new FileReader()
      fr.onload = () => resolve(String(fr.result))
      fr.onerror = reject
      fr.readAsDataURL(blob)
    })
    const dims = await new Promise<{ w: number; h: number }>(resolve => {
      const img = new Image()
      img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight })
      img.onerror = () => resolve({ w: 0, h: 0 })
      img.src = data
    })
    if (!dims.w) return null
    return { data, w: dims.w, h: dims.h }
  } catch { return null }
}

const imgFmt = (d: string): 'PNG' | 'JPEG' | 'WEBP' => {
  const m = /^data:image\/(png|jpe?g|webp)/i.exec(d)
  const t = (m?.[1] || 'png').toLowerCase()
  return t === 'webp' ? 'WEBP' : t.startsWith('jp') ? 'JPEG' : 'PNG'
}

/** Renders the document exactly as authored: title + blocks. Nothing else. */
export async function exportDocPdf(title: string, blocks: Block[], filename: string): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: [A4_W, A4_H] })
  const W = A4_W - M * 2
  let y = M

  const ink = () => doc.setTextColor(24, 24, 27)
  const grey = () => doc.setTextColor(113, 113, 122)

  const page = (need: number) => {
    if (y + need > A4_H - M) { doc.addPage([A4_W, A4_H], 'portrait'); y = M }
  }
  const para = (text: string, size: number, style: 'normal' | 'bold' | 'italic', lead: number, indent = 0) => {
    doc.setFont('helvetica', style); doc.setFontSize(size)
    const lines = doc.splitTextToSize(text || ' ', W - indent) as string[]
    for (const ln of lines) { page(lead); doc.text(ln, M + indent, y); y += lead }
  }

  // Preload images so layout can account for their height.
  const images = new Map<string, { data: string; w: number; h: number }>()
  for (const b of blocks) {
    if (b.type === 'img' && b.url && !images.has(b.url)) {
      const got = await toDataUrl(b.url)
      if (got) images.set(b.url, got)
    }
  }

  // Title
  ink(); para(title || 'Untitled', 26, 'bold', 32); y += 10

  blocks.forEach((b, i) => {
    const t = b.text ?? ''
    switch (b.type) {
      case 'ai': return
      case 'h1': y += 10; ink(); para(t, 20, 'bold', 26); y += 4; break
      case 'h2': y += 8; ink(); para(t, 16, 'bold', 22); y += 3; break
      case 'h3': y += 6; ink(); para(t, 13.5, 'bold', 19); y += 2; break
      case 'ul': ink(); page(18); doc.setFont('helvetica', 'normal'); doc.setFontSize(11)
        doc.text('•', M + 4, y); para(t, 11, 'normal', 17, 20); y += 3; break
      case 'ol': ink(); page(18); doc.setFont('helvetica', 'normal'); doc.setFontSize(11)
        doc.text(`${olIndex(blocks, i)}.`, M + 2, y); para(t, 11, 'normal', 17, 22); y += 3; break
      case 'todo': ink(); page(18)
        doc.setDrawColor(161, 161, 170); doc.roundedRect(M + 2, y - 8, 10, 10, 2, 2, 'S')
        if (b.checked) { doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.text('x', M + 5, y - 0.5) }
        para(t, 11, 'normal', 17, 20); y += 3; break
      case 'quote': {
        const start = y - 10
        grey(); para(t, 11.5, 'italic', 18, 16)
        doc.setDrawColor(212, 212, 216); doc.setLineWidth(2)
        doc.line(M + 3, start, M + 3, y - 12); doc.setLineWidth(1); y += 4; break
      }
      case 'callout': {
        doc.setFont('helvetica', 'normal'); doc.setFontSize(11)
        const lines = doc.splitTextToSize(t || ' ', W - 34) as string[]
        const h = lines.length * 16 + 18
        page(h)
        doc.setFillColor(244, 244, 245); doc.roundedRect(M, y - 12, W, h, 6, 6, 'F')
        ink(); let yy = y + 2
        for (const ln of lines) { doc.text(ln, M + 16, yy); yy += 16 }
        y = yy + 8; break
      }
      case 'code': {
        doc.setFont('courier', 'normal'); doc.setFontSize(9.5)
        const lines = doc.splitTextToSize(t || ' ', W - 24) as string[]
        const h = lines.length * 13 + 18
        page(h)
        doc.setFillColor(245, 245, 245); doc.roundedRect(M, y - 12, W, h, 5, 5, 'F')
        doc.setTextColor(39, 39, 42); let yy = y + 1
        for (const ln of lines) { doc.text(ln, M + 12, yy); yy += 13 }
        y = yy + 8; doc.setFont('helvetica', 'normal'); break
      }
      case 'hr': page(18); doc.setDrawColor(228, 228, 231); doc.line(M, y, A4_W - M, y); y += 16; break
      case 'img': {
        const got = b.url ? images.get(b.url) : undefined
        if (!got) { grey(); para(b.text || '[image]', 10, 'italic', 15); break }
        const w = Math.min(W, got.w)
        const h = (got.h / got.w) * w
        page(h + 10)
        try { doc.addImage(got.data, imgFmt(got.data), M, y, w, h) } catch { /* skip */ }
        y += h + 8
        if (t) { grey(); para(t, 9.5, 'italic', 14) }
        y += 6; break
      }
      case 'file': {
        page(30)
        doc.setFillColor(250, 250, 250); doc.roundedRect(M, y - 11, W, 26, 5, 5, 'F')
        ink(); doc.setFont('helvetica', 'normal'); doc.setFontSize(10.5)
        doc.text(b.name || 'Attachment', M + 12, y + 5)
        if (b.url) doc.link(M, y - 11, W, 26, { url: b.url })
        grey(); doc.setFontSize(9); doc.text(fmtBytes(b.size), A4_W - M - 60, y + 5)
        y += 30; break
      }
      default: ink(); para(t, 11, 'normal', 17); y += 6
    }
  })

  doc.save(filename.endsWith('.pdf') ? filename : `${filename}.pdf`)
}
