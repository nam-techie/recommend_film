import assert from 'node:assert/strict'
import test from 'node:test'
import { authorizeRemoteAccess } from '../remote-access.js'

const member = { uid: 'u', connected: true, accountPlan: 'ultra' }
test('remote ignores stale/client plan and blocks free pairing or commands', async () => {
  await assert.rejects(authorizeRemoteAccess(member, async () => 'normal'), { code: 'REMOTE_PLAN_REQUIRED' })
  await assert.rejects(authorizeRemoteAccess(member, async () => 'normal', 'play'), { code: 'REMOTE_PLAN_REQUIRED' })
})
test('Plus can pair and seek but cannot invoke advanced commands directly', async () => {
  assert.equal(await authorizeRemoteAccess(member, async () => 'premium'), 'premium')
  for (const type of ['play', 'pause', 'seek', 'seek_relative', 'toggle', 'resync', 'episode_previous', 'episode_next']) assert.equal(await authorizeRemoteAccess(member, async () => 'premium', type), 'premium')
  for (const type of ['volume', 'mute', 'fullscreen', 'ban', 'episode']) await assert.rejects(authorizeRemoteAccess(member, async () => 'premium', type), { code: 'REMOTE_PLAN_REQUIRED' })
})
test('Ultra advanced commands still require a connected authenticated screen', async () => {
  for (const type of ['volume', 'mute', 'fullscreen']) assert.equal(await authorizeRemoteAccess(member, async () => 'ultra', type), 'ultra')
  await assert.rejects(authorizeRemoteAccess({ ...member, connected: false }, async () => 'ultra', 'play'), { code: 'SCREEN_OFFLINE' })
  await assert.rejects(authorizeRemoteAccess({ connected: true }, async () => 'ultra', 'play'), { code: 'SCREEN_OFFLINE' })
})
test('each command refreshes entitlement, downgrade revokes a paired handset, lookup fails closed', async () => {
  let plan = 'ultra', reads = 0
  const lookup = async uid => { assert.equal(uid, 'u'); reads++; return plan }
  await authorizeRemoteAccess(member, lookup, 'volume')
  plan = 'normal'
  await assert.rejects(authorizeRemoteAccess(member, lookup, 'play'), { code: 'REMOTE_PLAN_REQUIRED' })
  assert.equal(reads, 2)
  await assert.rejects(authorizeRemoteAccess(member, async () => { throw new Error('unavailable') }, 'play'), /unavailable/)
})
