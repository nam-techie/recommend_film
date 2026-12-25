import { describe, expect, it } from 'vitest'
import { codeFromHash, giftLink } from '@/lib/gift-link'

describe('gift link', () => {
  it('comes back as the same code and keeps it after "#"', () => {
    const link = new URL(giftLink('https://cine.example', 'NAM-ULTRA_1'))
    expect(link.pathname + link.search).toBe('/redeem')
    expect(codeFromHash(link.hash)).toBe('NAM-ULTRA_1')
  })

  it('accepts a code typed by hand and rejects anything else', () => {
    expect(codeFromHash('#namultra')).toBe('NAMULTRA')
    for (const hash of ['', '#', '#a', '#%E0%A4%A', '#<script>', '#main']) expect(codeFromHash(hash)).toBe(hash === '#main' ? 'MAIN' : '')
  })
})
