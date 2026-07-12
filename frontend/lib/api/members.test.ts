import { describe, it, expect } from 'vitest'
import { memberLabel, type Member } from '@/lib/api/members'

const make = (over: Partial<Member>): Member => ({
  user_id: 'u1', role: 'member', email: null, name: null, avatar_url: null, joined_at: '2026-01-01',
  ...over,
} as Member)

describe('memberLabel', () => {
  it('prefers the display name', () => {
    expect(memberLabel(make({ name: 'Nischay Maharjan', email: 'nischay@flowai.dev' }))).toBe('Nischay Maharjan')
  })

  it('falls back to the email local-part when there is no name', () => {
    expect(memberLabel(make({ name: null, email: 'sandis@flowai.dev' }))).toBe('sandis')
  })

  it('uses the provided fallback when the member is missing', () => {
    expect(memberLabel(undefined, 'Unassigned')).toBe('Unassigned')
  })

  it('defaults to "Member" when neither name nor email exist', () => {
    expect(memberLabel(make({ name: null, email: null }))).toBe('Member')
  })
})
