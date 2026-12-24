import { describe, expect, it } from 'vitest'
import { featureRuntime, libraryMovie, matchesSmartRules, parseListInput } from '@/lib/movie-lists'
import type { Movie } from '@/lib/api'
const item = libraryMovie('film', { title: 'Film', status: 'planned' })!
const film = { slug: 'film', type: 'single', time: '119 phút', year: 2026, category: [{ slug: 'vien-tuong' }], tmdb: { vote_average: 7.2, vote_count: 150 } } as Movie
describe('private list schema and strict rules', () => {
  it('normalizes and deduplicates valid input', () => {
    expect(parseListInput({ name: '  Cuối tuần ', kind: 'manual', movies: ['film', 'film'] })).toEqual({ name: 'Cuối tuần', kind: 'manual', movies: ['film'], rules: [] })
  })
  it.each([
    { name: 'a', kind: 'manual', uid: 'other' }, { name: 'a', kind: 'smart', rules: [] },
    { name: 'a', kind: 'smart', rules: ['__proto__'] }, { name: 'a', kind: 'manual', movies: ['../other'] },
    { name: 'a', kind: 'manual', movies: Array(201).fill('film') }, { name: 'x'.repeat(81), kind: 'manual' },
    { name: 'a', kind: 'manual', rules: ['recent'] }, { name: 'a', kind: 'smart', rules: ['recent'], movies: ['film'] },
  ])('rejects malformed or privilege-bearing input %#', raw => { expect(() => parseListInput(raw)).toThrow() })
  it('uses AND semantics and changes with library state/year', () => {
    expect(matchesSmartRules(item, film, ['sciFi', 'unwatched', 'short', 'highlyRated', 'recent'], 2026)).toBe(true)
    expect(matchesSmartRules({ ...item, watchStatus: 'watching' }, film, ['unwatched'])).toBe(false)
    expect(matchesSmartRules(item, film, ['recent'], 2028)).toBe(false)
    expect(matchesSmartRules(item, { ...film, year: 2027 }, ['recent'], 2026)).toBe(false)
  })
  it.each(['120 phút', '90-120 phút', '24 phút/tập', 'Đang cập nhật', '2 giờ', '0 phút'])('never guesses runtime for %s', time => {
    expect(matchesSmartRules(item, { ...film, time }, ['short'])).toBe(false)
  })
  it('never treats episode runtime as film runtime or missing ratings as highly rated', () => {
    expect(featureRuntime({ ...film, type: 'series' })).toBeNull()
    expect(matchesSmartRules(item, { ...film, tmdb: undefined }, ['highlyRated'])).toBe(false)
    expect(matchesSmartRules(item, { ...film, tmdb: { ...film.tmdb!, vote_count: 3 } }, ['highlyRated'])).toBe(false)
    expect(matchesSmartRules(item, null, ['sciFi'])).toBe(false)
    expect(matchesSmartRules(item, null, ['unwatched'])).toBe(true)
  })
  it('projects only safe known library fields and normalizes legacy statuses', () => {
    expect(libraryMovie('film', { title: 'Film', status: 'completed', uid: 'secret', arbitrary: 1 })).toMatchObject({ watchStatus: 'completed' })
    expect(libraryMovie('film', { title: 'Film', uid: 'secret' })).not.toHaveProperty('uid')
    expect(libraryMovie('x/y', { title: 'Bad' })).toBeNull()
  })
})
