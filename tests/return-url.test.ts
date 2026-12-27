import { describe, expect, it } from 'vitest'
import { safeReturnUrl } from '@/lib/utils'

describe('safeReturnUrl', () => {
  it('keeps paths on this site', () => {
    expect(safeReturnUrl('/movie/dune?watch=1')).toBe('/movie/dune?watch=1')
    expect(safeReturnUrl('/')).toBe('/')
  })

  it.each(['//evil.example', '/\\evil.example', '/\t/evil.example', 'https://evil.example', 'javascript:alert(1)', '', null])('sends %s to the account page', (value) => {
    expect(safeReturnUrl(value)).toBe('/account')
  })
})
