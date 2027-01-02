import { beforeEach, expect, it } from 'vitest'
import { addOnline, readOnline } from '@/lib/online-clock'

const evening = new Date(2027, 0, 2, 23, 59).getTime()
beforeEach(() => window.localStorage.clear())

it('adds up within a day and starts over on the next one', () => {
  addOnline(40, evening)
  expect(addOnline(20, evening)).toBe(60)
  expect(readOnline(evening + 120_000)).toBe(0)
  expect(addOnline(1, evening + 120_000)).toBe(1)
})

it('ignores a damaged value', () => {
  window.localStorage.setItem('cinemind:online-today', '{"day":"2027-1-2","seconds":"many"}')
  expect(readOnline(evening)).toBe(0)
})
