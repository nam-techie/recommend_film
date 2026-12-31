import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({ user: null as null | { uid: string }, cloud: {} as Record<string, unknown>, writes: [] as Array<[string, unknown]> }))
vi.mock('@/lib/firebase', () => ({ database: {} }))
vi.mock('@/components/auth/AuthProvider', () => ({ useAuth: () => ({ user: state.user, loading: false }) }))
vi.mock('firebase/database', () => ({
  ref: (_db: unknown, path: string) => path,
  get: async (path: string) => ({ val: () => state.cloud[path] ?? null }),
  set: async (path: string, value: unknown) => { state.writes.push([path, value]) },
  remove: async () => undefined,
  onValue: (_path: string, listener: (snapshot: { val: () => unknown }) => void) => { listener({ val: () => true }); return () => undefined },
}))
import { useWatchProgress } from '@/hooks/useWatchProgress'
import type { WatchProgress } from '@/lib/watch-party-types'

const film = (slug: string, updatedAt = 1) => ({ movieSlug: slug, movieTitle: slug, episodeId: '0-0-tap-1', episodeName: 'Tập 1', serverName: 'Vietsub', currentTime: 100, duration: 1000, percentage: 10, completed: false, source: 'solo', updatedAt }) as WatchProgress
beforeEach(() => { localStorage.clear(); state.cloud = {}; state.writes = []; state.user = { uid: 'an' } })

it('keeps two accounts on one browser apart, on screen, in the cloud and on the public profile', async () => {
  const view = renderHook(() => useWatchProgress())
  await waitFor(() => expect(view.result.current.ready).toBe(true))
  await act(() => view.result.current.saveProgress(film('phim-cua-an')))
  expect(Object.keys(view.result.current.records)).toEqual(['phim-cua-an'])

  state.writes = []
  state.user = { uid: 'binh' }
  view.rerender()
  await waitFor(() => expect(view.result.current.ready).toBe(true))
  expect(view.result.current.records).toEqual({})
  expect(JSON.stringify(state.writes)).not.toContain('phim-cua-an')

  state.user = { uid: 'an' }
  view.rerender()
  await waitFor(() => expect(Object.keys(view.result.current.records)).toEqual(['phim-cua-an']))
})

it('does not hand the old shared history to whoever signs in next', async () => {
  localStorage.setItem('cinemind:watch-progress:v2', JSON.stringify({ cu: { resume: film('cu'), episodes: { a: film('cu') } } }))
  const view = renderHook(() => useWatchProgress())
  await waitFor(() => expect(view.result.current.ready).toBe(true))
  expect(view.result.current.records).toEqual({})
  expect(localStorage.getItem('cinemind:watch-progress:v2')).toBeNull()
})

it('asks the cloud where the other device got to', async () => {
  const view = renderHook(() => useWatchProgress())
  await waitFor(() => expect(view.result.current.ready).toBe(true))
  await act(() => view.result.current.saveProgress(film('phim', 1)))
  const further = { ...film('phim', 9), currentTime: 900 }
  state.cloud['users/an/watchProgressV2/phim'] = { resume: further, episodes: { x: further } }
  await act(async () => { expect((await view.result.current.latestProgress('phim'))?.currentTime).toBe(900) })
})
