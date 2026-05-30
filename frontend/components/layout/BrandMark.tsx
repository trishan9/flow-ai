import React from 'react'

type Tone = 'dark' | 'light'

/**
 * FlowAI brand mark - the app logo (public/logo.png).
 *
 * The source art is a black mark on a transparent background, which reads
 * well on light surfaces. On dark surfaces pass `tone="light"` to recolor it
 * to white via a filter (the art is monochrome, so this is lossless).
 */
export function BrandMark({
  size = 28,
  tone = 'dark',
  className,
  style,
}: {
  size?: number
  tone?: Tone
  className?: string
  style?: React.CSSProperties
}) {
  return (
    <img
      src="/logo.png"
      alt="FlowAI"
      width={size}
      height={size}
      className={className}
      style={{
        width: size,
        height: size,
        objectFit: 'contain',
        display: 'block',
        flexShrink: 0,
        ...(tone === 'light' ? { filter: 'brightness(0) invert(1)' } : null),
        ...style,
      }}
    />
  )
}
