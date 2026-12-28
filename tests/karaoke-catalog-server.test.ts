import { beforeEach, expect, it, vi } from 'vitest'

const db = vi.hoisted(() => ({ data: {} as Record<string, any>, day: null as any }))
vi.mock('server-only', () => ({}))
vi.mock('@/lib/server/firebase-admin', () => ({ getFirebaseAdminApp: () => ({}) }))
vi.mock('firebase-admin/database', () => ({ getDatabase: () => ({ ref: (path: string) => path === 'karaokeCatalog' ? {
  child: (id: string) => ({ get: async () => ({ exists: () => id in db.data }), set: async (value: any) => { db.data[id] = value } }),
  orderByChild: () => ({ limitToLast: () => ({ get: async () => ({ val: () => ({ ...db.data }) }) }) }),
  update: async (changes: any) => { for (const [id, value] of Object.entries(changes)) if (value) db.data[id] = value; else delete db.data[id] },
} : { transaction: async (change: any) => { const next = change(db.day); if (next) db.day = next; return { committed: !!next } } } }) }))
import { sharedSongs, shareSong } from '@/lib/server/karaoke-catalog'

const video = (id: string, more: any = {}) => ({ id, snippet: { title: 'Bạc Phận Karaoke', channelTitle: 'Kênh', categoryId: '10', ...more.snippet }, status: { embeddable: true, privacyStatus: 'public', ...more.status } })
const answer = (...items: any[]) => vi.stubGlobal('fetch', vi.fn(async () => Response.json({ items })))
beforeEach(() => { db.data = {}; db.day = null; vi.stubEnv('YOUTUBE_API_KEY', 'k') })

it('keeps a picked song once, under the title YouTube gives', async () => {
  answer(video('aaaaaaaaaaa'))
  expect(await shareSong('u', 'aaaaaaaaaaa')).toEqual({ videoId: 'aaaaaaaaaaa', title: 'Bạc Phận Karaoke', channel: 'Kênh' })
  expect(await shareSong('u', 'aaaaaaaaaaa')).toBeNull(); expect(fetch).toHaveBeenCalledOnce(); expect(JSON.stringify(db.data)).not.toContain('"u"')
})

it('refuses videos that cannot play here or are not music, and stops at 40 a day', async () => {
  answer(video('bbbbbbbbbbb', { status: { embeddable: false } })); expect(await shareSong('u', 'bbbbbbbbbbb')).toBeNull()
  answer(video('ccccccccccc', { snippet: { title: 'Tin tức', categoryId: '25' } })); expect(await shareSong('u', 'ccccccccccc')).toBeNull()
  expect(db.data).toEqual({}); db.day = { ...db.day, count: 40 }
  answer(video('ddddddddddd')); expect(await shareSong('u', 'ddddddddddd')).toBeNull(); expect(fetch).not.toHaveBeenCalled()
})

it('checks old songs again and drops the ones that are gone', async () => {
  const old = Date.now() - 25 * 86_400_000
  db.data = { eeeeeeeeeee: { title: 'Cũ', channel: 'K', at: old }, fffffffffff: { title: 'Mất', channel: 'K', at: old }, ggggggggggg: { title: 'Mới', channel: 'K', at: Date.now() } }
  answer(video('eeeeeeeeeee'))
  expect((await sharedSongs('k')).map((song) => song.title).sort()).toEqual(['Bạc Phận Karaoke', 'Mới']); expect(Object.keys(db.data).sort()).toEqual(['eeeeeeeeeee', 'ggggggggggg'])
})
