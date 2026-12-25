import test from 'node:test'
import assert from 'node:assert/strict'
import { CinemaThemeStore, themeSnapshot, registerThemeHandlers } from '../cinema-themes.js'
import { CINEMA_THEME_IDS, getCinemaTheme, isCinemaTheme, canUseCinemaTheme } from '../cinema-theme-catalog.mjs'

const room = () => ({ id: 'THEME1', ownerUid: 'owner', hostMemberId: 'owner-member', status: 'active', expiresAt: Date.now() + 3600000,
  members: { 'owner-member': { uid: 'owner', connected: true }, viewer: { uid: 'viewer', connected: true }, successor: { uid: 'successor', connected: true } } })
function harness() {
  const state = { room: room(), plan: 'ultra', allowed: true, planFails: false, emitted: [] }
  const themes = new CinemaThemeStore()
  const store = { getRoom: async () => state.room ? structuredClone(state.room) : null, allow: async () => state.allowed }
  const io = { to: () => ({ emit: (...event) => state.emitted.push(event) }) }
  const socket = (memberId = 'owner-member', deviceRole = 'screen') => {
    const handlers = {}
    registerThemeHandlers({ data: { identity: { roomId: 'THEME1', memberId, deviceRole } }, on: (name, fn) => { handlers[name] = fn } },
      { io, store, themes, getAccountPlan: async uid => { assert.equal(uid, 'owner'); if (state.planFails) throw new Error('offline'); return state.plan } })
    return async (event, payload = {}) => { let result; await handlers[event](payload, value => { result = value }); return result }
  }
  return { state, themes, socket }
}
test('six immutable palettes and explicit tier boundaries', () => {
  assert.equal(CINEMA_THEME_IDS.length, 6)
  assert.equal(isCinemaTheme('__proto__'), false)
  assert.equal(getCinemaTheme('unknown').id, 'default')
  assert.equal(Object.isFrozen(getCinemaTheme('neon').palette), true)
  assert.equal(canUseCinemaTheme('normal', 'default'), true)
  assert.equal(canUseCinemaTheme('normal', 'classic'), false)
  assert.equal(canUseCinemaTheme('premium', 'midnight'), true)
  assert.equal(canUseCinemaTheme('premium', 'galaxy'), false)
  for (const id of CINEMA_THEME_IDS) assert.equal(canUseCinemaTheme('ultra', id), true)
})
test('independent theme store rejects stale revisions and survives unrelated room copies', async () => {
  const themes = new CinemaThemeStore(), value = room()
  assert.deepEqual(await themes.read(value.id), { selectedThemeId: 'default', revision: 0 })
  assert.equal((await themes.update(value, 'neon', 0)).ok, true)
  assert.equal((await themes.update(structuredClone(value), 'retro', 0)).code, 'THEME_CONFLICT')
  assert.equal((await themes.read(value.id)).selectedThemeId, 'neon')
  await themes.delete(value.id)
  assert.equal((await themes.read(value.id)).revision, 0)
})
test('only the original owner screen can select; viewer, successor and handset cannot', async () => {
  const { state, socket } = harness(), input = { themeId: 'galaxy', revision: 0 }
  assert.equal((await socket('viewer')('cinema:theme_change', input)).code, 'OWNER_ONLY')
  state.room.hostMemberId = 'successor'
  assert.equal((await socket('successor')('cinema:theme_change', input)).code, 'OWNER_ONLY')
  assert.equal((await socket('owner-member', 'remote')('cinema:theme_change', input)).code, 'SCREEN_ONLY')
  const changed = await socket()('cinema:theme_change', input)
  assert.equal(changed.ok, true); assert.equal(changed.snapshot.themeId, 'galaxy')
  assert.equal(state.emitted[0][0], 'cinema:theme')
})
test('downgrade changes the effective view but preserves the selected preference', async () => {
  const { state, socket, themes } = harness()
  await socket()('cinema:theme_change', { themeId: 'neon', revision: 0 })
  state.plan = 'premium'
  const snapshot = (await socket('viewer')('cinema:theme_sync')).snapshot
  assert.equal(snapshot.themeId, 'default'); assert.equal(snapshot.selectedThemeId, 'neon')
  assert.equal((await themes.read('THEME1')).selectedThemeId, 'neon')
  assert.equal((await socket()('cinema:theme_change', { themeId: 'neon', revision: 1 })).code, 'THEME_LOCKED')
  assert.equal(themeSnapshot('THEME1', await themes.read('THEME1'), 'ultra').themeId, 'neon')
})
test('rejects client authority fields, plan outages, rate limiting and expired rooms', async () => {
  const { state, socket } = harness(), send = socket()
  assert.equal((await send('cinema:theme_change', { themeId: 'neon', revision: 0, plan: 'ultra' })).code, 'INVALID_THEME')
  state.planFails = true
  assert.equal((await send('cinema:theme_sync')).code, 'THEME_UNAVAILABLE')
  state.planFails = false; state.allowed = false
  assert.equal((await send('cinema:theme_change', { themeId: 'neon', revision: 0 })).code, 'RATE_LIMITED')
  state.allowed = true; state.room.expiresAt = 1
  assert.equal((await send('cinema:theme_sync')).code, 'ROOM_NOT_FOUND')
})
