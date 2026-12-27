import { isDiscountCodeValid, normalizeDiscountCode } from '@/lib/monetization'

/** The code sits after "#": browsers never send that part to a server, so it stays out of logs and link previews. */
export const giftLink = (origin: string, code: string) => `${origin}/redeem#${encodeURIComponent(code)}`

export function codeFromHash(hash: string) {
  try {
    const code = normalizeDiscountCode(decodeURIComponent(hash.replace(/^#/, '')))
    return isDiscountCodeValid(code) ? code : ''
  } catch {
    return ''
  }
}
