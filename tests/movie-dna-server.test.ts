import { beforeEach, describe, expect, it, vi } from 'vitest'
const state = vi.hoisted(() => ({
  plan: 'normal', values: new Map<string, unknown>(), reads: vi.fn(), write: vi.fn(),
  sessions: vi.fn(), entitlement: vi.fn(), flipConsent: false,
}))
vi.mock('server-only', () => ({}))
vi.mock('@/lib/server/firebase-admin', () => ({ getFirebaseAdminApp: () => ({}) }))
vi.mock('@/lib/server/monetization', () => ({ getUserEntitlement: state.entitlement }))
vi.mock('@/lib/server/user-playback-sessions', () => ({ readUserPlaybackSessions: state.sessions }))
vi.mock('firebase-admin/database', () => ({ getDatabase: () => ({ ref: (path: string) => ({
  get: async () => {
    state.reads(path)
    const value = state.values.get(path)
    if (state.flipConsent && path.startsWith('publicProfiles/')) state.values.set('users/u/settings/personalizationEnabled', false)
    return { exists: () => value !== undefined, val: () => value }
  }, update: state.write, set: state.write,
}) }) }))
import { getOwnMovieDna } from '@/lib/server/movie-dna'

beforeEach(() => {
  vi.clearAllMocks(); state.values.clear(); state.plan = 'normal'; state.flipConsent = false
  state.entitlement.mockImplementation(async () => ({ plan: state.plan }))
  state.sessions.mockResolvedValue({ val: () => Object.fromEntries(['a','b','c'].map((slug, i) => [slug, {
    uid: 'u', movieSlug: slug, activeSeconds: 1200, startedAt: Date.now() - 1000,
    finalized: true, qualified: true, completed: i === 0, genres: [['Drama'], ['Action'], ['Comedy']][i],
  }])) })
})
describe('Movie DNA own-user server boundary', () => {
  it('uses authoritative plan and does not read profile for preview', async () => {
    const result = await getOwnMovieDna('u')
    expect(result.level).toBe('preview'); expect(result.genres).toHaveLength(2)
    expect(result).not.toHaveProperty('full')
    expect(state.entitlement).toHaveBeenCalledWith('u'); expect(state.sessions).toHaveBeenCalledWith('u')
    expect(state.reads).not.toHaveBeenCalledWith('publicProfiles/u/favoriteGenres')
    expect(state.write).not.toHaveBeenCalled()
  })
  it('returns Plus details but strips them after a downgrade', async () => {
    state.plan = 'premium'; state.values.set('publicProfiles/u/favoriteGenres', ['Drama'])
    expect((await getOwnMovieDna('u')).full?.favoriteGenres).toEqual(['Drama'])
    state.plan = 'normal'; state.reads.mockClear()
    const result = await getOwnMovieDna('u')
    expect(result).not.toHaveProperty('full'); expect(result).not.toHaveProperty('advanced')
    expect(state.reads).not.toHaveBeenCalledWith('publicProfiles/u/favoriteGenres')
  })
  it('returns advanced insights only for Ultra, unknown plans fall back to preview', async () => {
    state.plan = 'ultra'
    expect((await getOwnMovieDna('u')).advanced?.recentGenres).toHaveLength(3)
    state.plan = 'admin'
    expect((await getOwnMovieDna('u')).level).toBe('preview')
  })
  it('disabled consent prevents history/profile reads and any writes', async () => {
    state.plan = 'ultra'; state.values.set('users/u/settings/personalizationEnabled', false)
    expect(await getOwnMovieDna('u')).toMatchObject({ state: 'disabled', genres: [], sample: { titles: 0, minutes: 0 } })
    expect(state.sessions).not.toHaveBeenCalled()
    expect(state.reads.mock.calls.map(call => call[0])).toEqual(['users/u/settings/personalizationEnabled'])
    expect(state.write).not.toHaveBeenCalled()
  })
  it('discards already-read details if consent changes while fetching', async () => {
    state.plan = 'ultra'; state.flipConsent = true
    state.values.set('publicProfiles/u/favoriteGenres', ['Drama'])
    const result = await getOwnMovieDna('u')
    expect(result.state).toBe('disabled'); expect(result.genres).toEqual([])
    expect(result).not.toHaveProperty('full'); expect(result).not.toHaveProperty('advanced')
  })
  it('has explicit cold start and does not read preferences prematurely', async () => {
    state.plan = 'premium'; state.sessions.mockResolvedValue({ val: () => ({}) })
    expect((await getOwnMovieDna('u')).state).toBe('collecting')
    expect(state.reads).not.toHaveBeenCalledWith('publicProfiles/u/favoriteGenres')
  })
  it('fails closed on entitlement failure and propagates history errors instead of fabricating insights', async () => {
    state.entitlement.mockRejectedValueOnce(new Error('Cannot verify membership'))
    await expect(getOwnMovieDna('u')).rejects.toThrow('Cannot verify membership')
    expect(state.sessions).not.toHaveBeenCalled()
    state.sessions.mockRejectedValueOnce(new Error('Missing index'))
    await expect(getOwnMovieDna('u')).rejects.toThrow('Missing index')
  })
})
