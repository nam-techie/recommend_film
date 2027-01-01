import assert from 'node:assert/strict'
import test from 'node:test'
import { AccessToken, TrackSource } from 'livekit-server-sdk'
import { applyVoicePermission, buildVoiceGrant, chooseHostSuccessor, claimVacantHost, clearRoomHost, connectedMemberCount, findDeniedMediaEpisode, findEligibleInvitingMember, hashRoomPassword, isAllowedClientOrigin, isAllowedMediaUrl, isPublicRoomDiscoverable, markRoomEmpty, markRoomOccupied, resolveStoredAccountPlan, shouldCloseEmptyRoom, sourceCapability, verifyRoomPassword, WATCH_PARTY_PLAN_CAPABILITIES } from '../watch-party-core.js'

test('room password is salted and validates without storing plaintext', async () => {
  const first = await hashRoomPassword('secret123')
  const second = await hashRoomPassword('secret123')
  assert.notEqual(first, second)
  assert.equal(first.includes('secret123'), false)
  assert.equal(await verifyRoomPassword('secret123', first), true)
  assert.equal(await verifyRoomPassword('wrong123', first), false)
})

test('source capability prioritizes HLS, then iframe', () => {
  assert.equal(sourceCapability({ linkM3u8: 'https://cdn.test/a.m3u8', linkEmbed: 'https://embed.test/a' }), 'full')
  assert.equal(sourceCapability({ linkEmbed: 'https://embed.test/a' }), 'limited')
  assert.equal(sourceCapability({}), 'unavailable')
})

test('media policy allows known HLS hosts and configured CDN hosts only', () => {
  assert.equal(isAllowedMediaUrl('https://s3.phim1280.tv/movie/master.m3u8'), true)
  assert.equal(isAllowedMediaUrl('https://a.kvp1202.com/movie/index.m3u8'), true)
  assert.equal(isAllowedMediaUrl('https://a.kvp1226.com/20261231/x/index.m3u8'), true)
  assert.equal(isAllowedMediaUrl('https://a.kvp12x6.com/index.m3u8'), false)
  assert.equal(isAllowedMediaUrl('https://a.kvp1202.com.evil.test/index.m3u8'), false)
  assert.equal(isAllowedMediaUrl('https://v7.kkphimplayer7.com/movie/master.m3u8'), true)
  assert.equal(isAllowedMediaUrl('https://segments.example.com/a.ts', ['*.example.com']), true)
  assert.equal(isAllowedMediaUrl('https://example.com.evil.test/a.ts', ['*.example.com']), false)
  assert.equal(isAllowedMediaUrl('http://127.0.0.1/private.m3u8', ['127.0.0.1']), false)
  assert.equal(isAllowedMediaUrl('file:///etc/passwd', ['*']), false)
})

test('room creation media policy validates every HLS episode without requiring an upstream probe', () => {
  const allowed = [
    { id: 'one', linkM3u8: 'https://v7.kkphimplayer7.com/movie/master.m3u8' },
    { id: 'two', linkEmbed: 'https://player.phimapi.com/player/2' },
  ]
  assert.equal(findDeniedMediaEpisode(allowed), null)
  const denied = { id: 'three', linkM3u8: 'https://untrusted.example/movie/master.m3u8' }
  assert.equal(findDeniedMediaEpisode([...allowed, denied]), denied)
  assert.equal(findDeniedMediaEpisode([denied], ['untrusted.example']), null)
})

test('room creation accepts the mixed CDN episode list used by Van Gioi Doc Ton', () => {
  const episodes = [
    'https://s5.phim1280.tv/20250308/jss6azUX/index.m3u8',
    'https://s4.phim1280.tv/20250311/ds54ifRQ/index.m3u8',
    'https://s6.kkphimplayer6.com/20250524/NqvcvU4L/index.m3u8',
    'https://v7.kkphimplayer7.com/20260418/CdV6XTO7/index.m3u8',
  ].map((linkM3u8, index) => ({ id: String(index), linkM3u8 }))
  for (const episode of episodes) assert.equal(isAllowedMediaUrl(episode.linkM3u8), true, episode.linkM3u8)
  assert.equal(findDeniedMediaEpisode(episodes), null)
  const denied = { id: 'unknown', linkM3u8: 'https://untrusted.example/index.m3u8' }
  assert.equal(findDeniedMediaEpisode([...episodes, denied]), denied)
})

test('numbered CDN rules reject unrelated hosts and provider lookalikes', () => {
  for (const url of [
    'https://s5.phim1280.tv.evil.test/index.m3u8',
    'https://s6.kkphimplayer6.com.evil.test/index.m3u8',
    'https://s5-phim1280.tv/index.m3u8',
    'https://s6-kkphimplayer6.com/index.m3u8',
    'https://arbitrary.phim1280.tv/index.m3u8',
    'https://arbitrary.kkphimplayer6.com/index.m3u8',
    'https://s5.phim1280.tv@evil.test/index.m3u8',
    'http://192.168.1.1/index.m3u8',
  ]) assert.equal(isAllowedMediaUrl(url), false, url)
})

test('host successor is the earliest connected member with stable tie break', () => {
  const members = {
    host: { memberId: 'host', joinedAt: 1, connected: false },
    b: { memberId: 'b', joinedAt: 10, connected: true },
    a: { memberId: 'a', joinedAt: 10, connected: true },
    old: { memberId: 'old', joinedAt: 2, connected: false }
  }
  assert.equal(chooseHostSuccessor(members, 'host')?.memberId, 'a')
})

test('an empty room becomes hostless and the first connected member can claim host', () => {
  const room = {
    status: 'empty_grace',
    hostMemberId: 'old-host',
    playback: { revision: 4 },
    members: {
      'old-host': { memberId: 'old-host', role: 'host', connected: false },
      first: { memberId: 'first', role: 'viewer', connected: true },
    },
  }
  assert.equal(clearRoomHost(room), 'old-host')
  assert.equal(room.hostMemberId, '')
  assert.equal(room.members['old-host'].role, 'viewer')
  assert.equal(claimVacantHost(room, 'first'), true)
  assert.equal(room.hostMemberId, 'first')
  assert.equal(room.members.first.role, 'host')
  assert.equal(room.status, 'active')
  assert.equal(room.playback.revision, 5)
})

test('a connected host cannot be replaced by a later member', () => {
  const room = {
    status: 'active',
    hostMemberId: 'host',
    playback: { revision: 1 },
    members: {
      host: { memberId: 'host', role: 'host', connected: true },
      guest: { memberId: 'guest', role: 'viewer', connected: true },
    },
  }
  assert.equal(claimVacantHost(room, 'guest'), false)
  assert.equal(room.hostMemberId, 'host')
  assert.equal(room.playback.revision, 1)
})

test('empty room lifecycle hides public rooms immediately and closes after grace period', () => {
  const room = { accessMode: 'public', status: 'active', expiresAt: 50_000, members: { host: { connected: false } } }
  markRoomEmpty(room, 1_000, 300_000)
  assert.equal(room.status, 'empty_grace')
  assert.equal(room.lifecycle.deleteAt, 301_000)
  assert.equal(isPublicRoomDiscoverable(room), false)
  assert.equal(shouldCloseEmptyRoom(room, 300_999), false)
  assert.equal(shouldCloseEmptyRoom(room, 301_000), true)
})

test('rejoining during grace restores room visibility and cancels deletion', () => {
  const room = { accessMode: 'public', status: 'empty_grace', expiresAt: 50_000, members: { host: { connected: true } }, lifecycle: { hardExpiresAt: 50_000, emptySince: 1_000, deleteAt: 301_000 } }
  markRoomOccupied(room)
  assert.equal(room.status, 'active')
  assert.equal(room.lifecycle.deleteAt, null)
  assert.equal(connectedMemberCount(room), 1)
  assert.equal(isPublicRoomDiscoverable(room), true)
})

test('voice permission remains authoritative room state without duplicating media state', () => {
  const room = { voiceEnabled: true, members: { host: {}, guest: {} } }
  applyVoicePermission(room, false)
  assert.equal(room.voiceEnabled, false)
  assert.deepEqual(room.members, { host: {}, guest: {} })
})

test('LiveKit grant is scoped to microphone publishing and room subscription', () => {
  assert.deepEqual(buildVoiceGrant('ABC123', true), {
    roomJoin: true,
    room: 'ABC123',
    canSubscribe: true,
    canPublish: true,
    canPublishData: false,
    canPublishSources: [TrackSource.MICROPHONE]
  })
})

test('LiveKit voice grant can be serialized into a participant JWT', async () => {
  const token = new AccessToken('test-api-key', 'test-api-secret-at-least-32-characters', { identity: 'member_test', name: 'Test Member', ttl: '10m' })
  token.addGrant(buildVoiceGrant('ABC123', true))
  const jwt = await token.toJwt()
  assert.equal(jwt.split('.').length, 3)
})

test('CORS allows configured web origins and local development without allowing arbitrary sites', () => {
  const origins = ['https://cinemind.vercel.app']
  assert.equal(isAllowedClientOrigin('https://cinemind.vercel.app', origins), true)
  assert.equal(isAllowedClientOrigin('http://localhost:3000', origins), true)
  assert.equal(isAllowedClientOrigin('http://127.0.0.1:3000', origins), true)
  assert.equal(isAllowedClientOrigin('https://malicious.example', origins), false)
})

test('room invites require a non-anonymous authenticated room member', () => {
  const room = { members: {
    account: { uid: 'uid-a', isAnonymous: false },
    anonymous: { uid: 'uid-b', isAnonymous: true },
  } }
  assert.equal(findEligibleInvitingMember(room, 'uid-a'), room.members.account)
  assert.equal(findEligibleInvitingMember(room, 'uid-b'), null)
  assert.equal(findEligibleInvitingMember(room, 'missing'), null)
})

test('fresh entitlement resolution downgrades cancelled or expired members before their next action', () => {
  assert.equal(resolveStoredAccountPlan({ plan: 'premium', status: 'active', expiresAt: 2_000 }, 1_000), 'premium')
  assert.equal(resolveStoredAccountPlan({ plan: 'ultra', status: 'cancelled', expiresAt: 2_000 }, 1_000), 'normal')
  assert.equal(resolveStoredAccountPlan({ plan: 'ultra', status: 'active', expiresAt: 999 }, 1_000), 'normal')
  assert.equal(WATCH_PARTY_PLAN_CAPABILITIES.normal.canChat, true)
  assert.equal(WATCH_PARTY_PLAN_CAPABILITIES.premium.canChat, true)
  assert.equal(WATCH_PARTY_PLAN_CAPABILITIES.premium.canVoice, false)
  assert.equal(WATCH_PARTY_PLAN_CAPABILITIES.ultra.canVoice, true)
  assert.equal(WATCH_PARTY_PLAN_CAPABILITIES.ultra.maxMembers, 36)
  assert.equal(WATCH_PARTY_PLAN_CAPABILITIES.premium.maxMembers, 8)
})

test('current movie CDN a.kvp726.com is allowed without admitting lookalikes', () => {
  const episode = { linkM3u8: 'https://a.kvp726.com/20261112/mzuAjwmg/index.m3u8' }
  assert.equal(findDeniedMediaEpisode([episode]), null)
  for (const url of ['https://a.kvp726.com.evil.test/a.m3u8', 'https://a.kvp726.com@evil.test/a.m3u8', 'https://b.kvp726.com/a.m3u8']) assert.equal(isAllowedMediaUrl(url), false)
})
