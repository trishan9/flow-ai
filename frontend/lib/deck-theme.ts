// Deck theme tokens - kept dependency-free so the public present page and slide
// renderer can use them without pulling in the export libraries (jsPDF/pptxgenjs).

export interface DeckTheme {
  id: string
  name: string
  bg: string      // slide background
  panel: string   // secondary surface / accent panels
  fg: string      // primary text
  muted: string   // secondary text
  accent: string  // primary accent
  accent2: string // secondary accent
}

export const DECK_THEMES: Record<string, DeckTheme> = {
  clean: { id: 'clean', name: 'Clean', bg: '#ffffff', panel: '#f4f7f5', fg: '#0b1410', muted: '#6a7570', accent: '#15803d', accent2: '#0ea5e9' },
  dark: { id: 'dark', name: 'Midnight', bg: '#0e1613', panel: '#18241f', fg: '#f2f6f4', muted: '#9fb0a8', accent: '#34d399', accent2: '#38bdf8' },
  corporate: { id: 'corporate', name: 'Corporate', bg: '#ffffff', panel: '#eef2f7', fg: '#0f172a', muted: '#64748b', accent: '#1d4ed8', accent2: '#0ea5e9' },
  playful: { id: 'playful', name: 'Playful', bg: '#fffaf3', panel: '#fdeef5', fg: '#2a1145', muted: '#6d6a86', accent: '#db2777', accent2: '#7c3aed' },
}

export const deckTheme = (id: string | undefined): DeckTheme => DECK_THEMES[id || 'clean'] || DECK_THEMES.clean
