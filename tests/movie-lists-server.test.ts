import { beforeEach, describe, expect, it, vi } from 'vitest'
const state = vi.hoisted(() => ({ plan: 'premium', data: {} as Record<string, any>, reads: vi.fn(), writes: vi.fn(), detail: vi.fn(), conflict: false, nullCache: false }))
vi.mock('server-only', () => ({}))
vi.mock('@/lib/server/firebase-admin', () => ({ getFirebaseAdminApp: () => ({}) }))
vi.mock('@/lib/server/monetization', () => ({ getUserEntitlement: async () => ({ plan: state.plan }) }))
vi.mock('@/lib/api', () => ({ fetchMovieDetail: state.detail }))
function value(path: string) { return path.split('/').reduce((node, key) => node?.[key], state.data) ?? null }
function put(path: string, input: unknown) {
  const keys = path.split('/'); let node = state.data
  for (const key of keys.slice(0, -1)) node = node[key] ||= {}
  if (input === null) delete node[keys.at(-1)!]
  else node[keys.at(-1)!] = input
}
function snap(input: any, key = ''): any {
  return { val: () => input, exists: () => input !== null && input !== undefined, key,
    child: (name: string) => snap(input?.[name] ?? null, name),
    forEach: (fn: (s: any) => void) => Object.entries(input || {}).forEach(([name, v]) => fn(snap(v, name))) }
}
vi.mock('firebase-admin/database', () => ({ getDatabase: () => ({ ref: (path: string) => reference(path) }) }))
function reference(path: string, after = '', limit = Infinity): any {
  return {
    child: (key: string) => reference(path + '/' + key), orderByKey: () => reference(path, after, limit),
    startAt: (key: string) => reference(path, key, limit), limitToFirst: (count: number) => reference(path, after, count),
    get: async () => { state.reads(path); const raw = value(path); return snap(limit === Infinity ? raw : Object.fromEntries(Object.entries(raw || {}).sort(([a], [b]) => a.localeCompare(b)).filter(([key]) => key >= after).slice(0, limit))) },
    transaction: async (fn: (v: any) => any) => {
      const original = value(path)
      if (state.nullCache && original) { const proposal = fn(null); if (proposal === undefined) return { committed: false, snapshot: snap(original) } }
      if (state.conflict && path.startsWith('movieLists/')) {
        const list = Object.values(original || {})[0] as any; if (list) list.revision++
      }
      const result = fn(original)
      if (result === undefined) return { committed: false, snapshot: snap(original) }
      state.writes(path); put(path, result); return { committed: true, snapshot: snap(result) }
    },
  }
}
import { deleteOwnList, getOwnListPage, getOwnLists, getLibraryPage, saveOwnList } from '@/lib/server/movie-lists'
import { limitListRequest, listRequestBody } from '@/lib/server/movie-list-request'
const id = '11111111-1111-4111-8111-111111111111'
const smart = () => ({ id, name: 'Sci-fi', kind: 'smart', rules: ['sciFi'], movies: [], revision: 1, createdAt: 1, updatedAt: 1 })
beforeEach(() => {
  vi.clearAllMocks(); state.plan = 'premium'; state.conflict = false; state.nullCache = false
  state.data = { movieLists: { u: { [id]: smart() } }, watchlists: { u: { film: { title: 'Film', status: 'planned' } }, other: { private: { title: 'Secret' } } } }
  state.detail.mockImplementation(async slug => ({ status: true, movie: { slug, category: [{ slug: 'vien-tuong' }], type: 'single', time: '90 phút' } }))
})
describe('private list authority and lifecycle', () => {
  it('creates a free manual list, validates library membership and does not write core library', async () => {
    state.plan = 'normal'
    const created = await saveOwnList('u', { name: 'Saved', kind: 'manual', movies: ['film'] })
    expect(created.revision).toBe(1); expect(created.movies).toEqual(['film'])
    expect(state.writes.mock.calls.every(([path]) => path === 'movieLists/u')).toBe(true)
    await expect(saveOwnList('u', { name: 'Bad', kind: 'manual', movies: ['private'] })).rejects.toMatchObject({ code: 'MOVIE_NOT_SAVED' })
  })
  it('fails closed for smart create/edit/evaluate after downgrade but keeps definitions/deletion', async () => {
    state.plan = 'normal'
    expect((await getOwnLists('u')).lists[0]).toMatchObject({ locked: true, rules: ['sciFi'] })
    await expect(saveOwnList('u', { name: 'Smart', kind: 'smart', rules: ['recent'] })).rejects.toMatchObject({ status: 403 })
    await expect(saveOwnList('u', { name: 'Manual bypass', kind: 'manual', revision: 1 }, id)).rejects.toMatchObject({ status: 403 })
    await expect(getOwnListPage('u', id)).rejects.toMatchObject({ status: 403 })
    expect(state.detail).not.toHaveBeenCalled()
    await deleteOwnList('u', id, 1)
    expect((await getOwnLists('u')).lists).toHaveLength(0)
  })
  it('checks UID boundary and hides absent foreign IDs', async () => {
    await expect(getOwnListPage('other', id)).rejects.toMatchObject({ status: 404 })
    await expect(getOwnListPage('u', '../other')).rejects.toMatchObject({ status: 404 })
    expect((await getOwnListPage('u', id)).items.map(item => item.title)).toEqual(['Film'])
    expect(state.reads.mock.calls.some(([path]) => path.includes('watchlists/other'))).toBe(false)
  })
  it('updates with an initially empty transaction cache and rejects stale/concurrent edits', async () => {
    state.nullCache = true
    await saveOwnList('u', { name: 'Renamed', kind: 'smart', rules: ['unwatched'], revision: 1 }, id)
    await expect(saveOwnList('u', { name: 'Stale', kind: 'smart', rules: ['recent'], revision: 1 }, id)).rejects.toMatchObject({ status: 409 })
    state.conflict = true
    await expect(saveOwnList('u', { name: 'Race', kind: 'smart', rules: ['recent'], revision: 2 }, id)).rejects.toMatchObject({ status: 409 })
  })
  it('enforces list count atomically and preserves manual references removed from library', async () => {
    state.data.movieLists.u = Object.fromEntries(Array.from({ length: 20 }, (_, index) => ['id' + index, smart()]))
    await expect(saveOwnList('u', { name: '21', kind: 'manual' })).rejects.toMatchObject({ code: 'LIST_LIMIT' })
    state.data.movieLists.u = { [id]: { ...smart(), kind: 'manual', rules: [], movies: ['gone'] } }
    await saveOwnList('u', { name: 'Keep', kind: 'manual', movies: ['gone'], revision: 1 }, id)
    expect(await getOwnListPage('u', id)).toMatchObject({ items: [], unavailable: 1 })
  })
  it('evaluates current library state without history or personalization reads', async () => {
    state.data.movieLists.u[id].rules = ['unwatched']
    expect((await getOwnListPage('u', id)).items).toHaveLength(1)
    state.data.watchlists.u.film.watchStatus = 'watching'
    expect((await getOwnListPage('u', id)).items).toHaveLength(0)
    expect(state.detail).not.toHaveBeenCalled()
    expect(state.reads.mock.calls.every(([path]) => /^(movieLists|watchlists)\/u/.test(path))).toBe(true)
  })
  it('marks catalog failures partial and rechecks entitlement after metadata fetch', async () => {
    state.detail.mockRejectedValueOnce(new Error('catalog down'))
    expect(await getOwnListPage('u', id)).toMatchObject({ items: [], unavailable: 1 })
    state.detail.mockImplementationOnce(async () => { state.plan = 'normal'; return { status: true, movie: { slug: 'film', category: [] } } })
    await expect(getOwnListPage('u', id)).rejects.toMatchObject({ status: 403 })
  })
  it('paginates without treating an empty matching page as end of library', async () => {
    state.data.watchlists.u = Object.fromEntries(Array.from({ length: 25 }, (_, i) => ['film-' + String(i).padStart(2, '0'), { title: 'Film', status: 'planned' }]))
    const first = await getLibraryPage('u')
    expect(first.scanned).toBe(20); expect(first.next).toBe('film-19')
    const last = await getLibraryPage('u', first.next!)
    expect(last.scanned).toBe(5); expect(last.next).toBeNull()
  })
  it('limits requests and rejects oversized/malformed JSON before parsing mutation', async () => {
    state.data.movieListRate = { u: { minute: Math.floor(Date.now() / 60000), count: 60 } }
    await expect(limitListRequest('u')).rejects.toMatchObject({ status: 429 })
    await expect(listRequestBody(new Request('http://local', { method: 'POST', body: 'invalid' }))).rejects.toMatchObject({ code: 'INVALID_BODY' })
    await expect(listRequestBody(new Request('http://local', { method: 'POST', body: 'x'.repeat(65537) }))).rejects.toMatchObject({ status: 413 })
  })
})
