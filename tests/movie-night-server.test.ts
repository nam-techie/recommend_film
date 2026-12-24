import { beforeEach, describe, expect, it, vi } from 'vitest'
const state = vi.hoisted(() => ({ plan: 'premium', data: {} as Record<string, any>, detail: vi.fn(), cold: false, deliveryFails: false, notificationFails: false, notificationWait: null as Promise<void> | null, notificationEntered: false }))
vi.mock('server-only', () => ({}))
vi.mock('@/lib/server/firebase-admin', () => ({ getFirebaseAdminApp: () => ({}) }))
vi.mock('@/lib/server/monetization', () => ({ getUserEntitlement: async () => ({ plan: state.plan }) }))
vi.mock('@/lib/api', () => ({ fetchMovieDetail: state.detail }))
function read(path: string) { return path ? path.split('/').reduce((node, key) => node?.[key], state.data) ?? null : state.data }
function put(path: string, value: unknown) {
  const parts = path.split('/'); let node = state.data
  for (const key of parts.slice(0, -1)) node = node[key] ||= {}
  if (value === null) delete node[parts.at(-1)!]
  else node[parts.at(-1)!] = value
}
const snap = (value: any): any => ({ val: () => value, exists: () => value !== null && value !== undefined, child: (key: string) => snap(value?.[key] ?? null) })
function ref(path = ''): any {
  return {
    get: async () => snap(read(path)),
    endAt: () => ref(path), remove: async () => put(path, null),
    orderByChild: () => ref(path), orderByKey: () => ref(path), limitToLast: () => ref(path), limitToFirst: () => ref(path),
    update: async (updates: Record<string, unknown>) => {
      if (state.deliveryFails) throw new Error('offline delivery')
      for (const [key, value] of Object.entries(updates)) put(path ? path + '/' + key : key, value)
    },
    transaction: async (fn: (value: any) => any) => {
      if (state.notificationWait && path.endsWith('-reminder')) { state.notificationEntered = true; await state.notificationWait }
      if (state.notificationFails && path.startsWith('notifications/')) throw new Error('notification unavailable')
      const initial = structuredClone(read(path))
      if (initial && state.cold && fn(null) === undefined) return { committed: false, snapshot: snap(initial) }
      const next = fn(initial)
      if (next === undefined) return { committed: false, snapshot: snap(initial) }
      put(path, next); return { committed: true, snapshot: snap(next) }
    },
  }
}
vi.mock('firebase-admin/database', () => ({ getDatabase: () => ({ ref }) }))
import { runNightSchedules } from '@/lib/server/movie-night-schedule'
import { createNight, mutateNight } from '@/lib/server/movie-nights'
import { getNightView } from '@/lib/server/movie-night-access'
import { movieNightAccountDeletionUpdates } from '@/lib/server/movie-night-delivery'
const id = '11111111-1111-4111-8111-111111111111'
const current = () => state.data.movieNightsByOwner.host[id]
const create = () => createNight('host', { id, name: 'Friends', kind: 'night' })
const act = (uid: string, action: string, values: Record<string, unknown> = {}) => mutateNight(uid, 'host', id, { action, revision: current().revision, ...values })
beforeEach(() => {
  vi.clearAllMocks(); state.plan = 'premium'; state.cold = false; state.deliveryFails = false; state.notificationFails = false; state.notificationWait = null; state.notificationEntered = false
  state.data = { friendships: { host: { friend: { displayName: 'Friend' } }, friend: { host: { displayName: 'Host' } } },
    publicProfiles: { host: { displayName: 'Host' }, friend: { displayName: 'Friend' } } }
  state.detail.mockImplementation(async slug => ({ status: true, movie: { slug, name: 'Film', year: 2026 } }))
})
describe('Movie Night server lifecycle', () => {
  it('supports idempotent creation, explicit joining, voting and host confirmation', async () => {
    await create(); await create()
    expect(Object.keys(state.data.movieNightsByOwner.host)).toHaveLength(1)
    await act('host', 'invite', { targetUid: 'friend' })
    expect((await getNightView('friend', 'host', id)).candidates).toEqual([])
    await act('friend', 'join'); await act('friend', 'add', { slug: 'film' }); await act('host', 'open')
    await act('friend', 'vote', { slug: 'film', choice: true, round: 1 })
    await act('host', 'select', { slug: 'film' })
    expect(current()).toMatchObject({ phase: 'selected', winner: 'film' })
    expect(state.data.notifications.friend['night-selected-host:' + id]).toBeTruthy()
  })
  it('keeps free guest participation while rejecting free host creation', async () => {
    state.plan = 'normal'
    await expect(create()).rejects.toMatchObject({ status: 403 })
    state.plan = 'premium'; await create(); await act('host', 'invite', { targetUid: 'friend' })
    // Mutation policy is loaded from the OWNER, not an asserted guest plan.
    await act('friend', 'join')
    await expect(act('friend', 'invite', { targetUid: 'other' })).rejects.toMatchObject({ status: 403 })
    await expect(getNightView('other', 'host', id)).rejects.toMatchObject({ status: 404 })
  })
  it('enforces current friendship, opt-out and expired invitation', async () => {
    await create()
    state.data.publicProfiles.friend.allowWatchPartyInvites = false
    await expect(act('host', 'invite', { targetUid: 'friend' })).rejects.toMatchObject({ status: 403 })
    state.data.publicProfiles.friend.allowWatchPartyInvites = true
    await act('host', 'invite', { targetUid: 'friend' })
    current().invited.friend.expiresAt = 1
    await expect(act('friend', 'join')).rejects.toMatchObject({ status: 404 })
    await act('friend', 'decline')
    expect(current().invited.friend).toBeUndefined()
  })
  it('keeps downgrade read/delete but rejects new mutations including post-fetch downgrade', async () => {
    await create()
    state.detail.mockImplementationOnce(async slug => { state.plan = 'normal'; return { status: true, movie: { slug, name: 'Film', year: 2026 } } })
    await expect(act('host', 'add', { slug: 'film' })).rejects.toMatchObject({ status: 403 })
    expect((await getNightView('host', 'host', id)).locked).toBe(true)
    await act('host', 'delete')
    expect(state.data.movieNightsByOwner.host[id]).toBeUndefined()
  })
  it('handles a cold transaction cache and rejects stale revision/round', async () => {
    await create(); state.cold = true
    await act('host', 'add', { slug: 'film' })
    await expect(mutateNight('host', 'host', id, { action: 'rename', name: 'Stale', revision: 1 })).rejects.toMatchObject({ status: 409 })
    await act('host', 'open')
    await expect(act('host', 'vote', { slug: 'film', choice: true, round: 0 })).rejects.toMatchObject({ status: 409 })
    await expect(act('host', 'vote', { slug: 'constructor', choice: true, round: 1 })).rejects.toMatchObject({ status: 409 })
  })
  it('does not present a committed mutation as failed when notification delivery fails', async () => {
    await create(); state.deliveryFails = true
    const result = await act('host', 'invite', { targetUid: 'friend' })
    expect(result.warning).toContain('Thao tác đã lưu')
    expect(current().invited.friend).toBeTruthy()
  })
  it('allows self-exit after blocking without removing other member votes', async () => {
    await create(); await act('host', 'invite', { targetUid: 'friend' }); await act('friend', 'join')
    await act('host', 'add', { slug: 'film' }); await act('host', 'open')
    await act('host', 'vote', { slug: 'film', choice: true, round: 1 })
    await act('friend', 'vote', { slug: 'film', choice: false, round: 1 })
    state.data.blocks = { friend: { host: true } }
    await act('friend', 'leave')
    expect(current().votes).toEqual({ host: { film: true } })
    expect(current().members.friend).toBeUndefined()
  })
  it('builds account cleanup only for owned boards and the departing users membership/votes', async () => {
    await create(); await act('host', 'invite', { targetUid: 'friend' }); await act('friend', 'join')
    const otherId = '22222222-2222-4222-8222-222222222222'
    state.data.movieNightIndex.host = { ['other:' + otherId]: { ownerUid: 'other', id: otherId } }
    const updates = await movieNightAccountDeletionUpdates('host')
    expect(updates['movieNightsByOwner/host']).toBeNull()
    expect(updates['movieNightIndex/friend/host:' + id]).toBeNull()
    expect(updates['movieNightsByOwner/other/' + otherId + '/votes/host']).toBeNull()
    expect(updates['movieNightsByOwner/other']).toBeUndefined()
    expect(Object.keys(updates).some(path => path.startsWith('users/') || path.startsWith('watchlists/') || path.endsWith('/votes/friend'))).toBe(false)
  })
})

async function selectedNight() {
  await create(); await act('host', 'invite', { targetUid: 'friend' }); await act('friend', 'join')
  await act('host', 'add', { slug: 'film' }); await act('host', 'open')
  await act('host', 'vote', { slug: 'film', choice: true, round: 1 }); await act('host', 'select', { slug: 'film' })
}
describe('Ultra Movie Night schedule', () => {
  it('requires owner Ultra and rejects client authority, invalid time and unselected film', async () => {
    await create(); state.plan = 'ultra'
    await expect(act('host', 'schedule', { startsAt: Date.now()+3600000 })).rejects.toMatchObject({ status: 409 })
    await act('host','delete'); await selectedNight()
    state.plan = 'premium'
    await expect(act('host','schedule',{startsAt:Date.now()+3600000})).rejects.toMatchObject({status:403})
    state.plan = 'ultra'
    await expect(act('friend','schedule',{startsAt:Date.now()+3600000})).rejects.toMatchObject({status:403})
    for (const startsAt of [0, Date.now(), Date.now()+91*86400000, 'tomorrow']) await expect(act('host','schedule',{startsAt})).rejects.toMatchObject({status:400})
    await expect(act('host','schedule',{startsAt:Date.now()+3600000,plan:'ultra'})).rejects.toMatchObject({status:400})
  })
  it('reschedules with a new token and rejects stale activation; cancellation works after downgrade', async () => {
    state.plan='ultra'; await selectedNight()
    await act('host','schedule',{startsAt:Date.now()+3600000}); const token=current().schedule.token
    await act('host','schedule',{startsAt:Date.now()+7200000})
    expect(current().schedule.token).not.toBe(token)
    await expect(act('host','activate_schedule',{token})).rejects.toMatchObject({status:409})
    state.plan='normal'; await act('host','cancel_schedule')
    expect(current().schedule.status).toBe('cancelled')
    await runNightSchedules(Date.now()+8000000)
    expect(Object.keys(state.data.movieNightScheduleJobs)).toHaveLength(0)
  })
  it('delivers once per phase and activates idempotently without creating any room or granting guest entitlements', async () => {
    state.plan='ultra'; await selectedNight(); const startsAt=Date.now()+3600000
    await act('host','schedule',{startsAt}); const token=current().schedule.token
    await expect(act('host','activate_schedule',{token})).rejects.toMatchObject({status:409})
    await runNightSchedules(startsAt-600000)
    const key='night-schedule-host:'+id+':'+token+'-reminder'
    expect(state.data.notifications.friend[key]).toBeTruthy()
    state.data.notifications.friend[key].read=true
    await runNightSchedules(startsAt-600000)
    expect(state.data.notifications.friend[key].read).toBe(true)
    await Promise.all([runNightSchedules(startsAt), runNightSchedules(startsAt)])
    expect(current().schedule.status).toBe('active'); const revision=current().revision
    await runNightSchedules(startsAt)
    expect(current().revision).toBe(revision)
    expect(Object.keys(state.data.notifications.friend).filter(k=>k.endsWith('-active'))).toHaveLength(1)
    expect(state.data.rooms).toBeUndefined(); expect(state.data.monetization).toBeUndefined()
    expect((await getNightView('friend','host',id)).canSchedule).toBe(false)
  })
  it('does not activate on downgrade and reopening invalidates queued work', async () => {
    state.plan='ultra'; await selectedNight(); const startsAt=Date.now()+3600000
    await act('host','schedule',{startsAt}); state.plan='premium'
    await runNightSchedules(startsAt); expect(current().schedule.status).toBe('scheduled')
    await act('host','reopen'); expect(current().schedule.status).toBe('cancelled')
    await runNightSchedules(startsAt+3600000)
    expect(Object.keys(state.data.movieNightScheduleJobs)).toHaveLength(0)
  })
})

it('retains a job after notification failure and retries without a second activation', async () => {
  state.plan='ultra'; await selectedNight(); const startsAt=Date.now()+3600000
  await act('host','schedule',{startsAt}); state.notificationFails=true
  expect((await runNightSchedules(startsAt)).failed).toBe(1)
  const revision=current().revision
  expect(current().schedule.status).toBe('active')
  expect(Object.keys(state.data.movieNightScheduleJobs)).toHaveLength(1)
  state.notificationFails=false; await runNightSchedules(startsAt)
  expect(current().revision).toBe(revision)
  expect(Object.keys(state.data.movieNightScheduleJobs)).toHaveLength(0)
})

it('a late reminder worker cannot resurrect a job removed by activation', async () => {
  state.plan='ultra'; await selectedNight(); const startsAt=Date.now()+3600000
  await act('host','schedule',{startsAt})
  let release!: () => void
  state.notificationWait = new Promise<void>(resolve => { release=resolve })
  const reminder=runNightSchedules(startsAt-600000)
  await vi.waitFor(()=>expect(state.notificationEntered).toBe(true))
  await runNightSchedules(startsAt)
  release(); await reminder
  expect(Object.keys(state.data.movieNightScheduleJobs)).toHaveLength(0)
  expect(current().schedule.status).toBe('active')
})
