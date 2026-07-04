import React from 'react'

const BrandLogos: Record<string, (s: number) => React.ReactNode> = {
  anthropic: (s) => (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="#D97757">
      <path d="M6.5 17.5h-3l4.7-12h3l-4.7 12zm6.6-12h-2.8l5.2 12h3l-5.4-12zm-0.7 6.2h3.6l-1.8-4.6-1.8 4.6z" />
    </svg>
  ),
  openai: (s) => (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="#0D0D0D">
      <path d="M22.28 9.82a5.79 5.79 0 0 0-.5-4.75 5.86 5.86 0 0 0-6.31-2.81A5.84 5.84 0 0 0 4.74 4.49 5.79 5.79 0 0 0 .91 7.27a5.84 5.84 0 0 0 .72 6.84 5.79 5.79 0 0 0 .5 4.75 5.86 5.86 0 0 0 6.31 2.81 5.84 5.84 0 0 0 10.73-2.23 5.79 5.79 0 0 0 3.83-2.78 5.84 5.84 0 0 0-.72-6.84zm-8.69 11.96a4.34 4.34 0 0 1-2.79-1.01l.14-.08 4.71-2.72a.77.77 0 0 0 .38-.67v-6.66l1.99 1.15a.07.07 0 0 1 .04.05v5.5a4.36 4.36 0 0 1-4.47 4.44zm-9.6-4.1a4.36 4.36 0 0 1-.52-2.94l.14.08 4.71 2.72c.24.13.52.13.76 0l5.76-3.33v2.3a.07.07 0 0 1-.03.06l-4.76 2.75a4.37 4.37 0 0 1-5.98-1.6zm-1.24-10.3a4.34 4.34 0 0 1 2.28-1.92v5.6c0 .28.15.53.39.67l5.74 3.31-2 1.15a.07.07 0 0 1-.06 0L4.32 13.5a4.37 4.37 0 0 1-1.57-5.95zm16.23 3.77-5.76-3.34 1.99-1.15a.07.07 0 0 1 .06 0l4.77 2.75A4.37 4.37 0 0 1 19.94 15a4.34 4.34 0 0 1-2.28 1.92v-5.6a.79.79 0 0 0-.4-.66zm1.98-2.99-.14-.08-4.7-2.74a.78.78 0 0 0-.77 0l-5.76 3.33V6.05a.07.07 0 0 1 .03-.06l4.77-2.75a4.37 4.37 0 0 1 6.5 4.51zm-12.48 4.1L6.49 11.1V5.6a4.37 4.37 0 0 1 7.16-3.36l-.14.08-4.71 2.72a.77.77 0 0 0-.38.67l-.02 6.65zm1.08-2.33L12.13 8.4l2.56 1.48v2.96l-2.56 1.48-2.57-1.48z" />
    </svg>
  ),
  google: (s) => (
    <svg width={s} height={s} viewBox="0 0 24 24">
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z" />
      <path fill="#FBBC05" d="M5.84 14.1A6.6 6.6 0 0 1 5.5 12c0-.73.12-1.44.34-2.1V7.06H2.18A11 11 0 0 0 1 12c0 1.78.43 3.46 1.18 4.94l3.66-2.84z" />
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.07.56 4.21 1.65l3.16-3.16C17.45 2.09 14.97 1 12 1A11 11 0 0 0 2.18 7.06l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38z" />
    </svg>
  ),
  slack: (s) => (
    <svg width={s} height={s} viewBox="0 0 24 24">
      <path fill="#E01E5A" d="M6 15a2 2 0 1 1-2-2h2v2zm1 0a2 2 0 0 1 4 0v5a2 2 0 0 1-4 0v-5z" />
      <path fill="#36C5F0" d="M9 6a2 2 0 1 1 2-2v2H9zm0 1a2 2 0 0 1 0 4H4a2 2 0 0 1 0-4h5z" />
      <path fill="#2EB67D" d="M18 9a2 2 0 1 1 2 2h-2V9zm-1 0a2 2 0 0 1-4 0V4a2 2 0 1 1 4 0v5z" />
      <path fill="#ECB22E" d="M15 18a2 2 0 1 1-2 2v-2h2zm0-1a2 2 0 0 1 0-4h5a2 2 0 0 1 0 4h-5z" />
    </svg>
  ),
  stripe: (s) => (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="#635BFF">
      <path d="M13.94 10.18c0-.78.65-1.08 1.7-1.08 1.5 0 3.4.45 4.9 1.27V5.6c-1.64-.65-3.26-.91-4.9-.91-4 0-6.67 2.1-6.67 5.6 0 5.45 7.5 4.58 7.5 6.92 0 .92-.8 1.22-1.92 1.22-1.66 0-3.78-.68-5.45-1.6v4.85c1.85.8 3.73 1.13 5.45 1.13 4.1 0 6.93-2.03 6.93-5.58-.01-5.9-7.54-4.84-7.54-7.05z" />
    </svg>
  ),
  esewa: (s) => (
    <svg width={s} height={s} viewBox="0 0 24 24">
      <rect width="24" height="24" rx="5" fill="#60BB46" />
      <path d="M7 7h10v2.5h-7v1.6h6v2.4h-6v1.6h7V17H7V7z" fill="white" />
    </svg>
  ),
  gmail: (s) => (
    <svg width={s} height={s} viewBox="0 0 24 24">
      <path d="M2 6.5A1.5 1.5 0 0 1 3.5 5h.7L12 11.2 19.8 5h.7A1.5 1.5 0 0 1 22 6.5v11a1.5 1.5 0 0 1-1.5 1.5H19V9.1l-7 5.5-7-5.5V19H3.5A1.5 1.5 0 0 1 2 17.5v-11z" fill="#EA4335" />
      <path d="M2 6.5A1.5 1.5 0 0 1 3.5 5h.7L12 11.2V14.6l-7-5.5V19H3.5A1.5 1.5 0 0 1 2 17.5v-11z" fill="#C5221F" />
      <path d="M22 6.5A1.5 1.5 0 0 0 20.5 5h-.7L12 11.2v3.4l7-5.5V19h1.5a1.5 1.5 0 0 0 1.5-1.5v-11z" fill="#FBBC04" />
    </svg>
  ),
  gcalendar: (s) => (
    <svg width={s} height={s} viewBox="0 0 24 24">
      <rect x="2.5" y="4" width="19" height="17" rx="2.5" fill="#fff" stroke="#DADCE0" />
      <path d="M2.5 6.5A2.5 2.5 0 0 1 5 4h14a2.5 2.5 0 0 1 2.5 2.5V8h-19V6.5z" fill="#4285F4" />
      <rect x="6" y="2.5" width="2" height="4" rx="1" fill="#4285F4" />
      <rect x="16" y="2.5" width="2" height="4" rx="1" fill="#4285F4" />
      <text x="12" y="17.5" textAnchor="middle" fontSize="8" fontWeight="700" fill="#4285F4" fontFamily="Arial, sans-serif">31</text>
    </svg>
  ),
  sheets: (s) => (
    <svg width={s} height={s} viewBox="0 0 24 24">
      <path d="M6 2h7.5L20 8.5V20a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z" fill="#0F9D58" />
      <path d="M13.5 2 20 8.5h-6.5V2z" fill="#0B8043" />
      <path d="M8 11h8v7H8v-7zm1.2 1.2v1.4h2.2v-1.4H9.2zm3.4 0v1.4h2.2v-1.4h-2.2zm-3.4 2.6v1.4h2.2v-1.4H9.2zm3.4 0v1.4h2.2v-1.4h-2.2z" fill="#fff" />
    </svg>
  ),
  elevenlabs: (s) => (
    <svg width={s} height={s} viewBox="0 0 24 24">
      <rect width="24" height="24" rx="5" fill="#000" />
      <rect x="8" y="6" width="2.4" height="12" rx="1.2" fill="#fff" />
      <rect x="13.6" y="6" width="2.4" height="12" rx="1.2" fill="#fff" />
    </svg>
  ),
  resend: (s) => (
    <svg width={s} height={s} viewBox="0 0 24 24">
      <rect width="24" height="24" rx="5" fill="#000" />
      <path d="M7.5 6.5h5.2c2.3 0 3.8 1.3 3.8 3.3 0 1.5-.8 2.6-2.2 3.1l2.5 4.6h-2.9l-2.2-4.2h-1.6v4.2H7.5V6.5zm2.6 2.2v2.5h2.3c1 0 1.6-.5 1.6-1.3s-.6-1.2-1.6-1.2h-2.3z" fill="#fff" />
    </svg>
  ),
  khalti: (s) => (
    <svg width={s} height={s} viewBox="0 0 24 24">
      <rect width="24" height="24" rx="5" fill="#5C2D91" />
      <path d="M7 6h2.4v4.3L13.4 6h2.9l-4.2 4.8L16.6 18h-2.9l-3.3-5.1-1 .1V18H7V6z" fill="white" />
    </svg>
  ),
  lemonsqueezy: (s) => (
    <svg width={s} height={s} viewBox="0 0 24 24">
      <rect width="24" height="24" rx="5" fill="#FFC233" />
      <path d="M12 5c3.2 0 5.5 2.6 5.5 5.8 0 .9-.2 1.7-.5 2.4l-2-1.1c.1-.4.2-.8.2-1.3 0-1.9-1.4-3.4-3.2-3.4S8.8 8.9 8.8 10.8c0 .5.1.9.2 1.3l-2 1.1c-.3-.7-.5-1.5-.5-2.4C6.5 7.6 8.8 5 12 5z" fill="#0B1410" />
    </svg>
  ),
  webhook: (s) => (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="#0EA5E9" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="m18 16.98 1.04-2.27a4.97 4.97 0 0 0-8.6-5.06l-.83 1.6" />
      <path d="M14.5 11.5 9.2 20.85a3 3 0 1 1-5.2-3" />
      <path d="M7.5 13.5 12 5.05a3 3 0 1 1 5.2 3" />
    </svg>
  ),
  github: (s) => (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="#0D0D0D">
      <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.1.79-.25.79-.56v-2c-3.2.69-3.87-1.36-3.87-1.36-.52-1.33-1.27-1.69-1.27-1.69-1.04-.71.08-.7.08-.7 1.15.08 1.75 1.18 1.75 1.18 1.02 1.75 2.68 1.24 3.34.95.1-.74.4-1.24.72-1.53-2.55-.29-5.23-1.28-5.23-5.69 0-1.26.45-2.29 1.18-3.1-.12-.29-.51-1.46.11-3.05 0 0 .97-.31 3.18 1.19.92-.26 1.91-.39 2.9-.39s1.98.13 2.9.39c2.21-1.5 3.18-1.19 3.18-1.19.63 1.59.23 2.76.11 3.05.74.81 1.18 1.84 1.18 3.1 0 4.42-2.69 5.4-5.25 5.69.41.35.78 1.04.78 2.1v3.11c0 .31.21.66.79.55C20.21 21.39 23.5 17.08 23.5 12 23.5 5.65 18.35.5 12 .5z" />
    </svg>
  ),
  figma: (s) => (
    <svg width={s} height={s} viewBox="0 0 24 24">
      <path fill="#F24E1E" d="M8 2h4v6H8a3 3 0 1 1 0-6z" />
      <path fill="#A259FF" d="M12 8h4a3 3 0 1 1 0 6h-4V8z" />
      <path fill="#0ACF83" d="M8 14h4v3a3 3 0 1 1-3-3z" />
      <path fill="#FF7262" d="M12 2h4a3 3 0 1 1 0 6h-4V2z" />
      <circle cx="13" cy="11" r="3" fill="#1ABCFE" />
    </svg>
  ),
  notion: (s) => (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="#000">
      <path d="M4 4.5 18 3l2.5 2v15.5L17 22 4 21V4.5zm2 1V20l11 .7V5.2l-11 .3zM9 8h6v1.2H9V8zm0 3h6v1.2H9V11zm0 3h4v1.2H9V14z" />
    </svg>
  ),
  linear: (s) => (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="#5E6AD2">
      <path d="M3 13.6L10.4 21A9.5 9.5 0 0 1 3 13.6zm0-3.4l10.8 10.8a9.5 9.5 0 0 0 2.8-.8L3.8 7.4a9.5 9.5 0 0 0-.8 2.8zm1.9-5L19 19.1a9.5 9.5 0 0 0 1.9-1.7L6.6 3.1a9.5 9.5 0 0 0-1.7 1.9zM12.5 3a9.5 9.5 0 0 1 8.5 8.5L12.5 3z" />
    </svg>
  ),
  drive: (s) => (
    <svg width={s} height={s} viewBox="0 0 24 24">
      <path fill="#3777E3" d="M2 18.4 4.6 23l5.2-9H4.6L2 18.4z" />
      <path fill="#FFCF63" d="M9.8 14h10.4L14.7 5H10L9.8 14z" />
      <path fill="#11A861" d="M9.8 14h10.4L17.6 18H14.4L9.8 14z" />
    </svg>
  ),
  discord: (s) => (
    <svg width={s} height={s} viewBox="0 0 24 24">
      <path fill="#5865F2" d="M20.3 4.4A19.8 19.8 0 0 0 15.4 3l-.23.46a13.3 13.3 0 0 1 3.26 1.62 15.1 15.1 0 0 0-13 0A13.3 13.3 0 0 1 8.7 3.47L8.47 3a19.8 19.8 0 0 0-4.88 1.4A20.3 20.3 0 0 0 .1 18.06a19.9 19.9 0 0 0 6 3l.47-.65a13 13 0 0 1-2.06-1l.5-.37a14.2 14.2 0 0 0 12.1 0l.5.37c-.65.39-1.34.72-2.06 1l.47.65a19.9 19.9 0 0 0 6-3A20.3 20.3 0 0 0 20.3 4.4ZM8.02 15.33c-1.18 0-2.15-1.08-2.15-2.42s.95-2.42 2.15-2.42 2.17 1.09 2.15 2.42c0 1.34-.95 2.42-2.15 2.42Zm7.96 0c-1.18 0-2.15-1.08-2.15-2.42s.95-2.42 2.15-2.42 2.17 1.09 2.15 2.42c0 1.34-.95 2.42-2.15 2.42Z" transform="scale(0.98) translate(0.6 0.4)" />
    </svg>
  ),
  jira: (s) => (
    <svg width={s} height={s} viewBox="0 0 24 24">
      <path fill="#2684FF" d="M21.7 11.3 12.7 2.3 12 1.6l-6.8 6.8-3.1 3.1a1 1 0 0 0 0 1.4l6.2 6.2 3.7 3.7 6.8-6.8.1-.1 2.8-2.8a1 1 0 0 0 0-1.8z" opacity=".9" />
      <path fill="#0052CC" d="M12 8.2A5.2 5.2 0 0 1 12 1.6l-6.9 6.9 3.7 3.7L12 8.2z" />
    </svg>
  ),
}

export const Brand = ({ name, size = 16, className = '', style = {} }: {
  name: string; size?: number; className?: string; style?: React.CSSProperties
}) => {
  const fn = BrandLogos[name]
  // Unknown brand → a neutral initial tile rather than an empty hole.
  if (!fn) {
    return (
      <span className={className} style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: size, height: size, borderRadius: size * 0.22, background: '#e4e4e7', color: '#52525b', fontSize: size * 0.5, fontWeight: 700, ...style }}>
        {(name || '?').charAt(0).toUpperCase()}
      </span>
    )
  }
  return <span className={className} style={{ display: 'inline-flex', alignItems: 'center', ...style }}>{fn(size)}</span>
}
