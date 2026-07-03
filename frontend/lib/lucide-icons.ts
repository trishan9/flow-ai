import { iconNames, type IconName } from 'lucide-react/dynamic'

/** All Lucide icon names in PascalCase (stored in the DB as `icon_name`). */
export const ALL_LUCIDE_ICON_NAMES: string[] = iconNames.map(kebabToPascal)

/**
 * Curated defaults shown before the user searches - enough to fill the picker
 * grid instead of leaving it sparse. Every name here is verified to exist in the
 * installed lucide-react build (numbered variants like `Building2`/`BarChart3`
 * do NOT round-trip through pascalToKebab and would render blank, so they're
 * deliberately excluded). Re-validate against `iconNames` if you add more.
 */
export const QUICK_LUCIDE_ICONS = [
  // Brand / identity
  'Rocket', 'Sparkles', 'Star', 'Heart', 'Crown', 'Gem', 'Diamond', 'Trophy',
  'Award', 'Flag', 'Target', 'Zap', 'Flame', 'Lightbulb', 'Puzzle', 'Swords',
  // Work / org
  'Briefcase', 'Building', 'Home', 'Users', 'Handshake', 'GraduationCap',
  'Book', 'Clipboard', 'Folder', 'File', 'FileText', 'Bookmark', 'Tag', 'Paperclip',
  // Product / dev
  'Code', 'Terminal', 'GitBranch', 'Database', 'Server', 'Cpu', 'HardDrive',
  'Settings', 'Cog', 'Wrench', 'Hammer', 'Ruler', 'Layers', 'Box', 'Boxes', 'Package',
  // Design / media
  'Palette', 'Brush', 'PenTool', 'Image', 'Camera', 'Film', 'Video', 'Music',
  'Headphones', 'Mic',
  // Data / business
  'TrendingUp', 'PieChart', 'Activity', 'Gauge', 'DollarSign', 'Wallet',
  'CreditCard', 'ShoppingCart', 'ShoppingBag',
  // Comms / time
  'Mail', 'MessageCircle', 'Send', 'Bell', 'Phone', 'Calendar', 'Clock', 'Timer',
  // Science / health
  'Beaker', 'FlaskConical', 'Atom', 'Dna', 'Microscope', 'Stethoscope', 'Pill',
  // Nature / travel
  'Globe', 'Compass', 'Map', 'Leaf', 'TreePine', 'Mountain', 'Waves', 'Sun',
  'Moon', 'Cloud', 'Anchor', 'Plane', 'Car', 'Bike', 'Ship', 'Train',
  // Security / system
  'Shield', 'Key', 'Lock', 'Unlock', 'Eye', 'Search', 'Filter', 'Wifi',
  'Bluetooth', 'Battery', 'Plug',
  // Fun
  'Coffee', 'Apple', 'Pizza', 'Utensils', 'Gift', 'PartyPopper', 'Smile', 'ThumbsUp',
] as const

export function kebabToPascal(kebab: string): string {
  return kebab.split('-').map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join('')
}

export function pascalToKebab(name: string): IconName | null {
  const kebab = name.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase()
  return (iconNames as readonly string[]).includes(kebab) ? (kebab as IconName) : null
}

export function filterLucideIcons(query: string, limit = 120): string[] {
  const q = query.trim().toLowerCase()
  if (!q) return [...QUICK_LUCIDE_ICONS]
  const out: string[] = []
  for (const kebab of iconNames) {
    const pascal = kebabToPascal(kebab)
    if (kebab.includes(q) || pascal.toLowerCase().includes(q)) {
      out.push(pascal)
      if (out.length >= limit) break
    }
  }
  return out
}
