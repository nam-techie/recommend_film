import { beforeEach, describe, expect, it, vi } from 'vitest'

// Fake RTDB that behaves like the SDK without a listener: the updater first sees null,
// returning undefined aborts, anything else is retried against the real value.
const store = vi.hoisted(() => new Map<string, any>())
vi.mock('server-only', () => ({}))
vi.mock('@/lib/server/firebase-admin', () => ({ getFirebaseAdminApp: () => ({}) }))
vi.mock('firebase-admin/database', () => ({
  getDatabase: () => ({
    ref: (path: string) => {
      const snapshot = (value: any) => ({ val: () => value, exists: () => value != null })
      return {
        get: async () => snapshot(store.get(path) ?? null),
        set: async (value: any) => { store.set(path, value) },
        update: async () => {},
        transaction: async (update: (current: any) => any) => {
          if (update(null) === undefined) return { committed: false, snapshot: snapshot(null) }
          const next = update(store.get(path) ?? null)
          if (next === undefined) return { committed: false, snapshot: snapshot(store.get(path) ?? null) }
          store.set(path, next)
          return { committed: true, snapshot: snapshot(next) }
        },
      }
    },
  }),
}))

import { heartbeatPlaybackSession, startPlaybackSession } from '@/lib/server/analytics'

describe('playback transactions on a cold cache', () => {
  beforeEach(() => store.clear())

  it('consumes an existing grant and accepts its heartbeat', async () => {
    store.set('analytics/playbackGrants/grant-1', { uid: 'u1', movieSlug: 'phim', episodeKey: 'tap-1', source: 'solo', expiresAt: Date.now() + 60_000 })
    const started = await startPlaybackSession('u1', { grantId: 'grant-1', clientSessionId: 'client-session-0001', movieSlug: 'phim', episodeKey: 'tap-1', mode: 'verified' } as never)
    expect(started.sessionId).toBeTruthy()
    await expect(heartbeatPlaybackSession('u1', started.sessionId, { sequence: 1, position: 15, duration: 100, isPlaying: true, visible: true, action: 'playing' } as never)).resolves.toHaveProperty('accepted')
  })

  it('still reports a session that does not exist', async () => {
    await expect(heartbeatPlaybackSession('u1', 'missing', { sequence: 1 } as never)).rejects.toMatchObject({ code: 'PLAYBACK_SESSION_NOT_FOUND' })
  })
})
