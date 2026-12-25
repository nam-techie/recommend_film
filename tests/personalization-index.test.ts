import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { PlaybackSessionRecord } from '@/lib/analytics'

const state = vi.hoisted(() => ({ sessions: {} as Record<string, PlaybackSessionRecord>, enabled: true, error: null as Error | null, rootReads: vi.fn(), write: vi.fn() }))
vi.mock('server-only', () => ({}))
vi.mock('@/lib/server/firebase-admin', () => ({ getFirebaseAdminApp: () => ({}) }))
vi.mock('@/lib/api', () => ({ fetchFeaturedMovies: vi.fn() }))
vi.mock('@/lib/server/content', () => ({ getPublicHomeContent: vi.fn() }))
vi.mock('@/lib/server/monetization', () => ({ getUserEntitlement: vi.fn() }))
vi.mock('firebase-admin/database', () => ({ getDatabase: () => ({ ref: (path: string) => ({
  get: async () => {
    if (path === 'analytics/playbackSessions') { state.rootReads(); throw new Error('Full scan forbidden') }
    return { exists: () => true, val: () => state.enabled }
  },
  set: state.write,
  orderByChild: (field: string) => ({ equalTo: (uid: string) => ({ get: async () => {
    expect(field).toBe('uid'); expect(uid).toBe('u')
    if (state.error) throw state.error
    return { val: () => state.sessions }
  } }) }),
}) }) }))
import { computeUserFeatures } from '@/lib/server/personalization'

function seed(titles: number, seconds: number) {
  for (let i = 0; i < titles; i++) state.sessions[String(i)] = { uid: 'u', movieSlug: `movie-${i}`, genres: ['Action'], activeSeconds: seconds, qualified: true, finalized: true, completed: false, startedAt: Date.now() } as PlaybackSessionRecord
}

describe('recommendation features safety and eligibility', () => {
  beforeEach(() => { state.sessions = {}; state.enabled = true; state.error = null; state.rootReads.mockClear(); state.write.mockClear() })
  it('fails meaningfully on a missing uid index without a root read or write', async () => {
    state.error = new Error('Index not defined, add .indexOn')
    await expect(computeUserFeatures('u')).rejects.toMatchObject({ code: 'ANALYTICS_UID_INDEX_MISSING', status: 503 })
    expect(state.rootReads).not.toHaveBeenCalled()
    expect(state.write).not.toHaveBeenCalled()
  })
  it('propagates other failures without full scanning', async () => {
    state.error = new Error('Connection lost')
    await expect(computeUserFeatures('u')).rejects.toThrow('Connection lost')
    expect(state.rootReads).not.toHaveBeenCalled()
  })
  it('keeps the user-facing three-title and sixty-minute rule', async () => {
    seed(1, 3600)
    expect((await computeUserFeatures('u')).eligible).toBe(false)
    state.sessions = {}; seed(3, 100)
    expect((await computeUserFeatures('u')).eligible).toBe(false)
    state.sessions = {}; seed(3, 1200)
    expect((await computeUserFeatures('u')).eligible).toBe(true)
    expect(state.write).not.toHaveBeenCalled()
    state.enabled = false
    expect((await computeUserFeatures('u')).eligible).toBe(false)
  })
  it('does not query history or persist features after consent is disabled', async () => {
    state.enabled = false; state.error = new Error('History must not be read')
    expect(await computeUserFeatures('u')).toMatchObject({ enabled: false, qualifiedTitles: 0, genreAffinity: {} })
    expect(state.write).not.toHaveBeenCalled()
  })
  it('ignores cross-user, future and invalid sessions', async () => {
    seed(3, 1200)
    state.sessions['0'].uid = 'other'
    state.sessions['1'].startedAt = Date.now() + 86400000
    state.sessions['2'].activeSeconds = NaN
    expect(await computeUserFeatures('u')).toMatchObject({ eligible: false, activeSeconds: 0, qualifiedTitles: 0 })
  })
})
