import { describe, expect, it } from 'vitest'
import { rankRecommendations, emptyRecommendationSignals, recommendationLimit } from '@/lib/recommendation-ranking'
import { getPlanCapabilities } from '@/lib/plan-capabilities.mjs'
import type { AccountPlan } from '@/lib/plan-capability-types'
import type { Movie } from '@/lib/api'
import type { UserPersonalizationFeatures } from '@/lib/personalization'

const movie = (slug: string, genre: string): Movie => ({ _id: slug, slug, name: slug, year: 2026, category: [{ id: genre, name: genre, slug: genre }] } as Movie)
const features = (): UserPersonalizationFeatures => ({ uid: 'u', enabled: true, eligible: true, qualifiedTitles: 3, activeSeconds: 3600, genreAffinity: { Action: 1 }, completionRate: 0, preferredTimeBands: { morning: 0, afternoon: 0, evening: 0, night: 0 }, computedAt: 1, windowDays: 180 })
function input(plan: AccountPlan = 'normal') {
  return { candidates: [movie('action', 'Action'), movie('drama', 'Drama'), movie('comedy', 'Comedy')], editorialSlugs: new Set<string>(), features: features(), policy: getPlanCapabilities(plan).personalization, signals: emptyRecommendationSignals(), limit: 3, now: Date.UTC(2026, 8, 20) }
}
describe('tier-aware deterministic recommendation ranking', () => {
  it('keeps free history ranking unaffected by paid signals', () => {
    const baseline = input(), changed = input()
    changed.signals.favoriteGenres = ['Comedy']; changed.signals.librarySlugs.add('comedy')
    changed.signals.recent = { Comedy: 1 }; changed.signals.completedSlugs.add('action')
    expect(rankRecommendations(changed)).toEqual(rankRecommendations(baseline))
    expect(rankRecommendations(changed).items[0].movie.slug).toBe('action')
  })
  it('Plus uses explicit preferences and library during cold start', () => {
    const value = input('premium')
    value.features.eligible = false
    value.signals.favoriteGenres = [' comedy ']; value.signals.librarySlugs.add('comedy')
    const result = rankRecommendations(value)
    expect(result.strategy).toMatchObject({ level: 'personalized', mode: 'personalized' })
    expect(result.items[0]).toMatchObject({ movie: { slug: 'comedy' }, reasonCode: 'because_watchlist' })
  })
  it('free cold start does not get paid boosts or lose generic fallback', () => {
    const value = input(); value.features.eligible = false; value.signals.favoriteGenres = ['Comedy']
    value.editorialSlugs.add('drama')
    expect(rankRecommendations(value)).toMatchObject({ strategy: { mode: 'cold_start' }, items: [{ movie: { slug: 'drama' } }, {}, {}] })
  })
  it('Ultra reacts to recent genres while Plus retains long-term ranking', () => {
    const value = input('ultra'); value.features.genreAffinity = { Action: 0.6, Drama: 0.5 }
    value.signals.recent = { Drama: 1 }; value.limit = 1
    expect(rankRecommendations(value).items[0]).toMatchObject({ movie: { slug: 'drama' }, reasonCode: 'because_recent_viewing' })
    value.policy = getPlanCapabilities('premium').personalization
    expect(rankRecommendations(value).items[0].movie.slug).toBe('action')
  })
  it('Ultra reduces consecutive genre repetition', () => {
    const value = input('ultra')
    value.candidates = [movie('a1', 'Action'), movie('a2', 'Action'), movie('d1', 'Drama')]
    value.features.genreAffinity = { Action: 1, Drama: 0.9 }
    expect(rankRecommendations(value).items.map(item => item.movie.slug)).toEqual(['a1', 'd1', 'a2'])
  })
  it('filters dismissed films for everyone, completed films for Plus, and fills all slots', () => {
    const value = input('premium'); value.signals.dismissedSlugs.add('comedy'); value.signals.completedSlugs.add('action')
    expect(rankRecommendations(value).items.map(item => item.movie.slug)).toEqual(['drama'])
    value.policy = getPlanCapabilities('normal').personalization
    expect(rankRecommendations(value).items.map(item => item.movie.slug)).toEqual(['action', 'drama'])
    const full = input(); full.features.genreAffinity = { Action: 1, Drama: 1, Comedy: 1 }
    expect(rankRecommendations(full).items).toHaveLength(3)
  })
  it('ignores all personal signals and exclusions when disabled', () => {
    const value = input('ultra'); value.features.enabled = false; value.editorialSlugs.add('comedy')
    value.signals.favoriteGenres = ['Action']; value.signals.librarySlugs.add('action')
    value.signals.dismissedSlugs.add('comedy'); value.signals.completedSlugs.add('comedy')
    const result = rankRecommendations(value)
    expect(result.strategy.mode).toBe('disabled')
    expect(result.items[0]).toMatchObject({ movie: { slug: 'comedy' }, reasonCode: 'editorial_pick' })
    expect(result.items.every(item => !item.reasonCode.startsWith('because_'))).toBe(true)
  })
  it('deduplicates catalog movies, prefers genre metadata, and bounds limits', () => {
    const value = input(); value.candidates.unshift({ ...value.candidates[0], category: [] })
    expect(rankRecommendations(value).items).toHaveLength(3)
    expect(rankRecommendations(value).items[0].movie.category).toHaveLength(1)
    expect([NaN, Infinity, -1, 1.8, 999].map(recommendationLimit)).toEqual([12, 12, 1, 1, 24])
  })
})
