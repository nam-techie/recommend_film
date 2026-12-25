import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Movie } from '@/lib/api'
import type { RecommendationEventInput } from '@/lib/personalization'

const state = vi.hoisted(() => ({
  values: new Map<string, unknown>(), reads: vi.fn(), update: vi.fn(), sessions: vi.fn(),
  entitlement: vi.fn(), catalog: vi.fn(), editorial: vi.fn(), flipConsent: false,
}))
vi.mock('server-only', () => ({}))
vi.mock('@/lib/server/firebase-admin', () => ({ getFirebaseAdminApp: () => ({}) }))
vi.mock('@/lib/server/user-playback-sessions', () => ({ readUserPlaybackSessions: state.sessions }))
vi.mock('@/lib/server/monetization', () => ({ getUserEntitlement: state.entitlement }))
vi.mock('@/lib/api', () => ({ fetchFeaturedMovies: state.catalog }))
vi.mock('@/lib/server/content', () => ({ getPublicHomeContent: state.editorial }))
vi.mock('firebase-admin/database', () => ({ getDatabase: () => ({
  ref: (path = '') => ({
    get: async () => {
      state.reads(path)
      const value = state.values.get(path)
      if (state.flipConsent && path.startsWith('watchlists/')) state.values.set('users/u/settings/personalizationEnabled', false)
      return { exists: () => value !== undefined && value !== null, val: () => value }
    },
    update: state.update,
  }),
}) }))
import { getPersonalizedRecommendations, recordRecommendationEvents, resetPersonalization } from '@/lib/server/personalization'

const movie = (slug: string, genre: string): Movie => ({ slug, _id: slug, name: slug, year: 2026, category: [{ id: genre, slug: genre, name: genre }] } as Movie)
beforeEach(() => {
  vi.clearAllMocks(); state.values.clear(); state.flipConsent = false
  state.entitlement.mockResolvedValue({ plan: 'normal' })
  state.sessions.mockResolvedValue({ val: () => ({}) })
  state.catalog.mockResolvedValue({ items: [movie('action', 'Action'), movie('drama', 'Drama')] })
  state.editorial.mockResolvedValue({ collections: [] })
  state.update.mockResolvedValue(undefined)
})
describe('server recommendation authority and consent', () => {
  it('resolves actual plan each request and never reads paid inputs for free', async () => {
    state.values.set('publicProfiles/u/favoriteGenres', ['Drama'])
    const result = await getPersonalizedRecommendations('u')
    expect(result.strategy).toMatchObject({ level: 'basic', mode: 'cold_start' })
    expect(state.entitlement).toHaveBeenCalledWith('u')
    expect(state.reads).not.toHaveBeenCalledWith('publicProfiles/u/favoriteGenres')
    expect(state.reads).not.toHaveBeenCalledWith('watchlists/u')
    expect(state.update).not.toHaveBeenCalled()
  })
  it('Plus reads only own profile and library and downgrade immediately stops the boost', async () => {
    state.entitlement.mockResolvedValue({ plan: 'premium' })
    state.values.set('publicProfiles/u/favoriteGenres', ['Drama'])
    state.values.set('watchlists/u', { drama: { favorite: true } })
    expect((await getPersonalizedRecommendations('u')).items[0]).toMatchObject({ movie: { slug: 'drama' }, reasonCode: 'because_watchlist' })
    expect(state.reads).toHaveBeenCalledWith('watchlists/u')
    state.entitlement.mockResolvedValue({ plan: 'normal', status: 'expired' }); state.reads.mockClear()
    expect((await getPersonalizedRecommendations('u')).items[0].movie.slug).toBe('action')
    expect(state.reads).not.toHaveBeenCalledWith('watchlists/u')
  })
  it('opt-out skips history, profile, library and feedback reads, returning generic choices', async () => {
    state.entitlement.mockResolvedValue({ plan: 'ultra' })
    state.values.set('users/u/settings/personalizationEnabled', false)
    expect(await getPersonalizedRecommendations('u')).toMatchObject({ features: { enabled: false, genreAffinity: {} }, strategy: { mode: 'disabled' } })
    expect(state.sessions).not.toHaveBeenCalled()
    expect(state.reads.mock.calls.map(call => call[0])).toEqual(['users/u/settings/personalizationEnabled'])
    expect(state.update).not.toHaveBeenCalled()
  })
  it('discards derived signals if consent changes during the request', async () => {
    state.entitlement.mockResolvedValue({ plan: 'premium' }); state.flipConsent = true
    state.values.set('publicProfiles/u/favoriteGenres', ['Drama'])
    const result = await getPersonalizedRecommendations('u')
    expect(result.strategy.mode).toBe('disabled')
    expect(result.items[0].movie.slug).toBe('action')
    expect(state.update).not.toHaveBeenCalled()
  })
  it('uses the available catalog if editorial fails but does not ignore entitlement failure', async () => {
    state.editorial.mockRejectedValue(new Error('Catalog timeout'))
    expect((await getPersonalizedRecommendations('u')).items).toHaveLength(2)
    state.entitlement.mockRejectedValue(new Error('Cannot verify membership'))
    await expect(getPersonalizedRecommendations('u')).rejects.toThrow('Cannot verify membership')
  })
  it('uses completion as a genre signal without treating one finished episode as a finished series', async () => {
    state.entitlement.mockResolvedValue({ plan: 'premium' })
    state.sessions.mockResolvedValue({ val: () => Object.fromEntries(['action', 'second', 'third'].map(slug => [slug, { uid: 'u', movieSlug: slug, activeSeconds: 1200, startedAt: Date.now() - 1000, qualified: true, finalized: true, completed: true, genres: ['Action'] }])) })
    const result = await getPersonalizedRecommendations('u')
    expect(result.items[0]).toMatchObject({ movie: { slug: 'action' }, reasonCode: 'because_completed_similar' })
  })
  it('honors fresh dismiss feedback but ignores expired and future timestamps', async () => {
    state.values.set('personalization/dismissedMovies/u', { action: Date.now(), drama: Date.now() - 181 * 86400000, other: Date.now() + 86400000 })
    expect((await getPersonalizedRecommendations('u')).items.map(item => item.movie.slug)).toEqual(['drama'])
  })
})
describe('recommendation feedback and reset', () => {
  const event: RecommendationEventInput = { type: 'dismiss', movieSlug: 'movie-1', reasonCode: 'because_favorite_genre' }
  it('projects a dismiss atomically with its event and counts events, not update paths', async () => {
    expect(await recordRecommendationEvents('u', [event])).toEqual({ accepted: 1 })
    const paths = state.update.mock.calls[0][0]
    expect(paths['personalization/dismissedMovies/u/movie-1']).toEqual(expect.any(Number))
    const events = Object.entries(paths).filter(([path]) => path.startsWith('personalization/recommendationEvents/u/'))
    expect(events).toHaveLength(1); expect(events[0][1]).toMatchObject({ uid: 'u', ...event })
  })
  it('does not record anything while disabled and can re-enable afterward', async () => {
    state.values.set('users/u/settings/personalizationEnabled', false)
    expect(await recordRecommendationEvents('u', [event])).toEqual({ accepted: 0 })
    expect(state.update).not.toHaveBeenCalled()
    expect(await resetPersonalization('u', true)).toMatchObject({ enabled: true })
    expect(state.update).toHaveBeenCalledWith({
      'users/u/settings/personalizationEnabled': true, 'personalization/userFeatures/u': null,
      'analytics/monetizationSignals/u': null, 'personalization/dismissedMovies/u': null, 'personalization/recommendationEvents/u': null,
    })
  })
  it('rejects malformed events and path injection, and caps batch size', async () => {
    const bad = [null, {}, { ...event, movieSlug: '../other' }, { ...event, reasonCode: 'fake' }] as RecommendationEventInput[]
    expect(await recordRecommendationEvents('u', bad)).toEqual({ accepted: 0 })
    expect(state.update).not.toHaveBeenCalled()
    expect(await recordRecommendationEvents('u', Array.from({ length: 30 }, () => event))).toEqual({ accepted: 24 })
  })
})
