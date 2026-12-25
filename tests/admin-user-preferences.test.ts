import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { PlaybackSessionRecord } from '@/lib/analytics'
import type { WatchlistMovie } from '@/lib/account-types'
import { aggregateAdminPreferences, type PreferenceSources } from '@/lib/admin-user-preferences'

const state = vi.hoisted(() => ({ values: new Map<string, unknown>(), reads: [] as string[], writes: vi.fn(), sessionError: null as Error | null }))
vi.mock('server-only', () => ({}))
vi.mock('@/lib/server/firebase-admin', () => ({ getFirebaseAdminApp: () => ({}) }))
vi.mock('firebase-admin/database', () => ({ getDatabase: () => ({ ref: (path: string) => ({
  get: async () => { state.reads.push(path); return { val: () => state.values.get(path) ?? null } },
  set: state.writes, update: state.writes, transaction: state.writes,
  orderByChild: (field: string) => ({ equalTo: (uid: string) => ({ get: async () => {
    state.reads.push(`${path}?${field}=${uid}`)
    if (state.sessionError) throw state.sessionError
    return { val: () => state.values.get(path) ?? null }
  } }) }),
}) }) }))

import { getAdminUserPreferences } from '@/lib/server/admin-user-preferences'

const empty = (): PreferenceSources => ({ favoriteGenres: null, library: null, enabled: null, sessions: null, cached: null, events: null, legacy: null })
const session = (patch: Partial<PlaybackSessionRecord> = {}): PlaybackSessionRecord => ({ id: 's', uid: 'u', movieSlug: 'movie', movieTitle: 'Movie', episodeKey: 'e', genres: ['Action'], source: 'solo', reliability: 'verified', startedAt: 1_700_000_000_000, lastHeartbeatAt: 1_700_000_020_000, endedAt: null, lastSequence: 1, lastPosition: 20, activeSeconds: 20, duration: 1000, isPlaying: true, visible: true, pictureInPicture: false, qualified: false, completed: false, finalized: false, rollupApplied: false, ...patch })
const movie = (patch: Partial<WatchlistMovie>): WatchlistMovie => ({ movieSlug: 'm', title: 'Movie', status: 'planned', addedAt: 1, updatedAt: 1, ...patch })

describe('admin preference aggregation', () => {
  beforeEach(() => { state.values.clear(); state.reads = []; state.sessionError = null; state.writes.mockClear() })
  it('returns every section with zero signals', () => {
    const result = aggregateAdminPreferences('u', empty())
    expect(result.behavioral).toMatchObject({ sessions: 0, titles: 0, activeSeconds: 0, topGenres: [] })
    expect(result.counts).toEqual({ favorite: 0, watchLater: 0, watching: 0, completed: 0 })
  })
  it('shows one short, unfinished, unqualified title without recommendation eligibility', () => {
    const result = aggregateAdminPreferences('u', { ...empty(), sessions: { s: session() } })
    expect(result.behavioral).toMatchObject({ sessions: 1, titles: 1, activeSeconds: 20, topGenres: [{ genre: 'Action', score: 1 }] })
    expect(result.behavioral.preferredTimeBand).toBeTruthy()
  })
  it('preserves chosen genres and both legacy and independent library flags while disabled', () => {
    const result = aggregateAdminPreferences('u', { ...empty(), enabled: false, favoriteGenres: ['Action', 'Sci-Fi'], sessions: { s: session() }, library: {
      a: movie({ status: 'favorite' }), b: movie({ status: 'planned' }), c: movie({ status: 'watching', favorite: true }), d: movie({ status: 'completed' }), e: movie({ status: 'favorite', favorite: false, watchLater: false }),
    } })
    expect(result.personalizationEnabled).toBe(false)
    expect(result.favoriteGenres).toEqual(['Action', 'Sci-Fi'])
    expect(result.counts).toEqual({ favorite: 2, watchLater: 1, watching: 1, completed: 1 })
    expect(result.library).toHaveLength(5)
    expect(result.behavioral.topGenres).toHaveLength(1)
  })
  it('keeps estimated sessions separate and ignores another user', () => {
    const result = aggregateAdminPreferences('u', { ...empty(), sessions: { s: session(), e: session({ source: 'estimated_embed', reliability: 'estimated_embed', activeSeconds: 100, genres: ['Drama'] }), other: session({ uid: 'other', activeSeconds: 900 }) } })
    expect(result.behavioral.activeSeconds).toBe(20)
    expect(result.behavioral.topGenres).toEqual([{ genre: 'Action', score: 1 }])
    expect(result.estimated.activeSeconds).toBe(100)
  })
  it('retains cached features and counts all interaction types independently', () => {
    const cached = { uid: 'u', enabled: true, eligible: false, qualifiedTitles: 1, activeSeconds: 20, genreAffinity: { Action: 1 }, completionRate: 0, preferredTimeBands: { morning: 20, afternoon: 0, evening: 0, night: 0 }, computedAt: 1, windowDays: 180 as const }
    const result = aggregateAdminPreferences('u', { ...empty(), cached, events: { a: { type: 'impression' }, b: { type: 'click' }, c: { type: 'qualified_play' }, d: { type: 'completion' }, e: { type: 'dismiss' } } })
    expect(result.cached).toEqual(cached)
    expect(result.interactions).toEqual({ impression: 1, click: 1, qualified_play: 1, completion: 1, dismiss: 1 })
  })
  it('reads existing sources without mutating personalization', async () => {
    state.values.set('publicProfiles/u/favoriteGenres', ['Sci-Fi'])
    state.values.set('analytics/playbackSessions', { s: session() })
    const result = await getAdminUserPreferences('u')
    expect(result.favoriteGenres).toEqual(['Sci-Fi'])
    expect(result.behavioral.titles).toBe(1)
    expect(state.writes).not.toHaveBeenCalled()
    expect(state.reads).toContain('analytics/playbackSessions?uid=u')
    expect(state.reads).not.toContain('analytics/playbackSessions')
  })
  it('reports a missing index while preserving other sources and never full-scans', async () => {
    state.sessionError = new Error('Index not defined')
    state.values.set('publicProfiles/u/favoriteGenres', ['Action'])
    const result = await getAdminUserPreferences('u')
    expect(result.errors.sessions).toContain('index uid')
    expect(result.favoriteGenres).toEqual(['Action'])
    expect(state.reads).not.toContain('analytics/playbackSessions')
    expect(state.writes).not.toHaveBeenCalled()
  })
})
