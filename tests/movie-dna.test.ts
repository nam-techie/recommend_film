import { describe, expect, it } from 'vitest'
import { buildMovieDna } from '@/lib/movie-dna'
import type { UserPersonalizationFeatures } from '@/lib/personalization'
const features = (): UserPersonalizationFeatures => ({
  uid: 'u', enabled: true, eligible: true, qualifiedTitles: 3, activeSeconds: 7200,
  genreAffinity: { Action: 1, Drama: 0.8, Comedy: 0.5, Horror: 0.3 }, completionRate: 0.666,
  preferredTimeBands: { morning: 600, afternoon: 600, evening: 1200, night: 0 }, computedAt: 100, windowDays: 180,
})
describe('Movie DNA tier projections', () => {
  it('preview returns only two genres and never serializes paid or raw data', () => {
    const result = buildMovieDna({ level: 'preview', features: features(), recent: { Horror: 1 }, favoriteGenres: ['private'] })
    expect(result.genres.map(genre => genre.name)).toEqual(['Action', 'Drama'])
    expect(result).not.toHaveProperty('full'); expect(result).not.toHaveProperty('advanced')
    expect(result).not.toHaveProperty('uid'); expect(result).not.toHaveProperty('genreAffinity')
    expect(JSON.stringify(result)).not.toContain('private')
  })
  it('Plus returns observed genres, explicit preferences, time distribution and session completion', () => {
    const result = buildMovieDna({ level: 'full', features: features(), recent: { Horror: 1 }, favoriteGenres: ['Drama', 'Drama', null, 42, ''] })
    expect(result.genres).toHaveLength(4)
    expect(result.full).toEqual({ favoriteGenres: ['Drama'], completionPercent: 67,
      timeBands: [{ name: 'morning', percent: 25 }, { name: 'afternoon', percent: 25 }, { name: 'evening', percent: 50 }, { name: 'night', percent: 0 }] })
    expect(result).not.toHaveProperty('advanced')
  })
  it('Ultra compares recent rankings with long-term rankings, not incompatible score deltas', () => {
    const result = buildMovieDna({ level: 'advanced', features: features(), recent: { Horror: 1, Action: 0.6 }, recentSample: { titles: 3, activeSeconds: 3600 } })
    expect(result.advanced?.recentGenres).toEqual([{ name: 'Horror', affinity: 100, longTermRank: 4 }, { name: 'Action', affinity: 60, longTermRank: 1 }])
  })
  it.each(['disabled', 'collecting'] as const)('returns no taste details for %s', state => {
    const source = features(); source.enabled = state !== 'disabled'; source.eligible = false
    const result = buildMovieDna({ level: 'advanced', features: source, recent: { Horror: 1 }, favoriteGenres: ['Drama'] })
    expect(result.state).toBe(state); expect(result.genres).toEqual([])
    expect(result).not.toHaveProperty('full'); expect(result).not.toHaveProperty('advanced')
    if (state === 'disabled') expect(result.sample).toEqual({ titles: 0, minutes: 0 })
  })
  it('bounds and normalizes genres, tolerates missing metadata without inventing themes or runtime', () => {
    const source = features()
    source.genreAffinity = { Action: 1, ' action ': 0.5, bad: NaN, missing: -1 }
    const result = buildMovieDna({ level: 'full', features: source, recent: {} })
    expect(result.genres).toEqual([{ name: 'Action', affinity: 100 }])
    expect(result).not.toHaveProperty('themes'); expect(result).not.toHaveProperty('runtime')
    source.genreAffinity = {}; source.preferredTimeBands = { morning: 0, afternoon: 0, evening: 0, night: 0 }
    expect(buildMovieDna({ level: 'full', features: source, recent: {} }).genres).toEqual([])
  })
})
