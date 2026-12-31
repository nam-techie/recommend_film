import { expect, it, vi } from 'vitest'
vi.mock('@/lib/firebase', () => ({ database: null }))
vi.mock('@/components/auth/AuthProvider', () => ({ useAuth: () => ({ user: null }) }))
import { mergeProgress } from '@/hooks/useWatchProgress'
import type { WatchProgress, WatchProgressMovieV2 } from '@/lib/watch-party-types'

const at = (currentTime: number, updatedAt: number) => ({ currentTime, updatedAt }) as WatchProgress
const film = (episodes: Record<string, WatchProgress>): WatchProgressMovieV2 => ({ resume: Object.values(episodes).sort((a, b) => b.updatedAt - a.updatedAt)[0], episodes })

it('keeps the episodes of both devices and the newer record of each', () => {
  const phone = film({ one: at(100, 1), two: at(50, 5) }), laptop = film({ one: at(900, 3), three: at(20, 2) })
  const merged = mergeProgress(phone, laptop)!
  expect(Object.fromEntries(Object.entries(merged.episodes).map(([key, record]) => [key, record.currentTime]))).toEqual({ one: 900, two: 50, three: 20 })
  expect(merged.resume.currentTime).toBe(50)
  expect(mergeProgress(undefined, laptop)).toBe(laptop)
})
