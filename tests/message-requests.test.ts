import { beforeEach, describe, expect, it, vi } from 'vitest'

const store = vi.hoisted(() => {
  const rows = new Map<string, unknown>()
  const val = (path: string): unknown => {
    if (rows.has(path)) return rows.get(path)
    const [parent, key] = [path.slice(0, path.lastIndexOf('/')), path.slice(path.lastIndexOf('/') + 1)]
    return (rows.get(parent) as Record<string, unknown> | undefined)?.[key] ?? null
  }
  const put = (path: string, value: unknown) => {
    const cut = path.lastIndexOf('/'), parent = rows.get(path.slice(0, cut))
    if (parent && typeof parent === 'object') rows.set(path.slice(0, cut), { ...parent, [path.slice(cut + 1)]: value })
    else if (value === null) rows.delete(path); else rows.set(path, value)
  }
  let keys = 0
  return { rows, val, ref: (path = '') => ({
    get: async () => ({ val: () => val(path) }), set: async (value: unknown) => put(path, value), push: () => ({ key: `m${++keys}` }),
    update: async (changes: Record<string, unknown>) => Object.entries(changes).forEach(([key, value]) => put(key, value)),
    transaction: async (change: (now: unknown) => unknown) => { const next = change(val(path)); if (next !== undefined) put(path, next); return { committed: next !== undefined, snapshot: { val: () => val(path) } } },
  }) }
})
vi.mock('server-only', () => ({}))
vi.mock('firebase-admin/database', () => ({ getDatabase: () => store }))
vi.mock('@/lib/server/firebase-admin', () => ({ getFirebaseAdminApp: () => ({}) }))
import { answerMessageRequest, sendStrangerMessage } from '@/lib/server/message-requests'

const as = (uid: string, more = {}) => ({ uid, email_verified: true, firebase: { sign_in_provider: 'password' }, ...more }) as never
const say = (from: string, to: string, text = 'chào bạn') => sendStrangerMessage(as(from), { to, text })
const messages = () => [...store.rows.keys()].filter((key) => key.startsWith('directMessages/')).length
beforeEach(() => { store.rows.clear(); for (const uid of ['an', 'binh']) store.rows.set(`publicProfiles/${uid}`, { uid, username: uid, displayName: uid }) })

describe('messages from strangers', () => {
  it('stops after three, and an answer opens the conversation for both', async () => {
    expect([await say('an', 'binh'), await say('an', 'binh'), await say('an', 'binh')]).toEqual([{ left: 2 }, { left: 1 }, { left: 0 }])
    await expect(say('an', 'binh')).rejects.toMatchObject({ code: 'WAIT_FOR_REPLY', status: 429 })
    expect(messages()).toBe(3)
    expect(store.val('directInbox/binh/an')).toBeNull()
    expect(await say('binh', 'an', 'chào An')).toEqual({ left: null })
    expect(store.val('directPeers/an/binh/open')).toBe(true)
    expect(store.val('directRequests/binh/an')).toBeNull()
    expect(await say('an', 'binh')).toEqual({ left: null })
  })

  it('deleting a request does not hand out three new messages, and stays hidden', async () => {
    await say('an', 'binh'); await answerMessageRequest('binh', { from: 'an', action: 'delete' })
    await say('an', 'binh'); await say('an', 'binh')
    expect(store.val('directRequests/binh/an')).toMatchObject({ hidden: true, count: 3 })
    await expect(say('an', 'binh')).rejects.toMatchObject({ code: 'WAIT_FOR_REPLY' })
  })

  it('refuses blocked people, closed inboxes, unverified accounts and mass messaging', async () => {
    await expect(sendStrangerMessage(as('an', { email_verified: false }), { to: 'binh', text: 'x' })).rejects.toMatchObject({ code: 'VERIFIED_ACCOUNT_REQUIRED' })
    store.rows.set('publicProfiles/binh', { uid: 'binh', username: 'binh', displayName: 'binh', allowMessageRequests: false })
    await expect(say('an', 'binh')).rejects.toMatchObject({ code: 'FRIENDS_ONLY' })
    await answerMessageRequest('binh', { from: 'an', action: 'block' })
    await expect(say('an', 'binh')).rejects.toMatchObject({ code: 'MESSAGE_REFUSED' })
    for (let i = 0; i < 21; i++) store.rows.set(`publicProfiles/p${i}`, { uid: `p${i}`, username: `p${i}`, displayName: `p${i}` })
    for (let i = 0; i < 20; i++) await say('an', `p${i}`)
    await expect(say('an', 'p20')).rejects.toMatchObject({ code: 'TOO_MANY_PEOPLE' })
  })
})
