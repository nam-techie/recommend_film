import { describe, expect, it } from 'vitest'
import type { PlaybackSessionRecord } from '@/lib/analytics'
import { buildViewingAnalytics } from '@/lib/viewing-analytics'

const now = Date.UTC(2026, 11, 20, 12)
const session = (over: object) => ({ uid: 'u', finalized: true, qualified: true, movieSlug: 'a', episodeKey: '1', activeSeconds: 600, completed: false, genres: [], startedAt: now - 3_600_000, ...over }) as unknown as PlaybackSessionRecord

describe('viewing analytics', () => {
  it('counts an episode finished over several sittings as finished', () => {
    const result = buildViewingAnalytics('u', 'advanced', [session({}), session({}), session({ completed: true }), session({ episodeKey: '2' })], true, now)
    expect(result.full?.completionPercent).toBe(50)
  })
  it('gives every plan its minutes per Vietnamese day, and none when switched off', () => {
    // 18:00 UTC is already the next morning in Vietnam.
    const rows = [session({ startedAt: Date.UTC(2026, 11, 18, 18) }), session({ startedAt: Date.UTC(2026, 11, 19, 3) })]
    expect(buildViewingAnalytics('u', 'preview', rows, true, now).days).toEqual({ '2026-12-19': 20 })
    expect(buildViewingAnalytics('u', 'preview', rows, false, now).days).toEqual({})
  })
})
