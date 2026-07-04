import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { Avatar, Badge, avColor } from '@/components/flowai/primitives'

describe('avColor', () => {
  it('is deterministic - the same seed always maps to the same color', () => {
    expect(avColor('Nischay Maharjan')).toBe(avColor('Nischay Maharjan'))
  })

  it('returns a hex color from the palette', () => {
    expect(avColor('anything')).toMatch(/^#[0-9a-f]{6}$/i)
  })

  it('spreads different names across the palette', () => {
    const colors = new Set(['Nischay', 'Sandis', 'Abiral', 'Rabin', 'Trishan'].map(avColor))
    expect(colors.size).toBeGreaterThan(1)
  })
})

describe('<Avatar />', () => {
  it('renders the initials of the first two words when no photo is given', () => {
    render(<Avatar name="Nischay Maharjan" />)
    expect(screen.getByText('NM')).toBeInTheDocument()
  })

  it('renders a photo with the name as alt text when a url is provided', () => {
    render(<Avatar name="Rabin Tamang" url="https://cdn.example.com/r.png" />)
    const img = screen.getByRole('img', { name: 'Rabin Tamang' })
    expect(img).toHaveAttribute('src', 'https://cdn.example.com/r.png')
  })

  it('applies the requested size class', () => {
    const { container } = render(<Avatar name="A B" size="lg" />)
    expect(container.querySelector('.av.av-lg')).toBeTruthy()
  })
})

describe('<Badge />', () => {
  it('renders its children with the kind modifier class', () => {
    const { container } = render(<Badge kind="success">Active</Badge>)
    const badge = container.querySelector('.badge')
    expect(badge).toHaveClass('badge-success')
    expect(badge).toHaveTextContent('Active')
  })

  it('omits the modifier class when no kind is given', () => {
    const { container } = render(<Badge>Plain</Badge>)
    expect(container.querySelector('.badge')?.className).not.toMatch(/badge-\w/)
  })
})
