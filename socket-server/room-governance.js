import { getPlanCapabilities } from './plan-capabilities.mjs'

export const GUEST_PASS_MS = 2 * 60 * 60 * 1000
const empty = () => ({ revision: 0, coHosts: {}, bans: {}, muted: {}, micRevoked: {}, kicked: {}, passes: {}, issuedPasses: 0, audit: [] })
const deny = code => Object.assign(new Error(code), { code, statusCode: 403 })
const CAS = `
local raw = redis.call('GET', KEYS[1])
local revision = raw and cjson.decode(raw).revision or 0
if revision ~= tonumber(ARGV[1]) then return 0 end
redis.call('SET', KEYS[1], ARGV[2], 'EX', ARGV[3])
return 1
`
export class RoomGovernanceStore {
  constructor(redis = null) { this.redis = redis; this.rooms = new Map() }
  key(id) { return 'watch-party:governance:' + id }
  async read(id) {
    const raw = this.redis ? await this.redis.get(this.key(id)) : this.rooms.get(id)
    return raw ? structuredClone(typeof raw === 'string' ? JSON.parse(raw) : raw) : empty()
  }
  async commit(room, previousRevision, state) {
    if (this.redis) return Boolean(await this.redis.eval(CAS, { keys: [this.key(room.id)], arguments: [
      String(previousRevision), JSON.stringify(state), String(Math.max(1, Math.ceil((room.expiresAt - Date.now()) / 1000) + 60)),
    ] }))
    if ((this.rooms.get(room.id)?.revision || 0) !== previousRevision) return false
    this.rooms.set(room.id, structuredClone(state)); return true
  }
  async delete(id) { if (this.redis) await this.redis.del(this.key(id)); else this.rooms.delete(id) }
}
export function isRoomRestricted(state, member) {
  return !member || Boolean(state.bans[member.uid] || state.kicked[member.memberId])
}
export function activeGuestPass(state, uid, ownerPlan, now = Date.now()) {
  const pass = state.passes[uid]
  return !state.bans[uid] && getPlanCapabilities(ownerPlan).hosting.guestPasses > 0 && pass && !pass.revoked && pass.expiresAt > now ? pass : null
}
export async function roomAuthority(room, memberId, governance, getAccountPlan) {
  const member = room?.members?.[memberId]
  if (!room || !member?.connected || room.expiresAt <= Date.now() || ['closed', 'closing'].includes(room.status)) throw deny('ROOM_NOT_FOUND')
  const state = await governance.read(room.id)
  if (isRoomRestricted(state, member)) throw deny('ROOM_RESTRICTED')
  const ownerPlan = await getAccountPlan(room.ownerUid)
  const caps = getPlanCapabilities(ownerPlan).hosting
  const owner = member.uid === room.ownerUid
  const scopes = caps.coHost ? state.coHosts[member.uid]?.scopes || [] : []
  return { state, ownerPlan, owner, member, caps, scopes,
    playback: room.hostMemberId === memberId || scopes.includes('playback'),
    moderation: (owner && caps.moderation !== 'none') || scopes.includes('moderation') }
}
export async function mayControlPlayback(room, memberId, governance, getAccountPlan) {
  try { return (await roomAuthority(room, memberId, governance, getAccountPlan)).playback } catch { return false }
}
export function governanceView(room, auth, now = Date.now()) {
  const { state, member, owner, ownerPlan, caps, scopes } = auth
  const manager = owner || scopes.includes('moderation')
  const members = {}
  for (const person of Object.values(room.members)) {
    const pass = activeGuestPass(state, person.uid, ownerPlan, now)
    members[person.memberId] = {
      coHostScopes: caps.coHost ? state.coHosts[person.uid]?.scopes || [] : [],
      guestExpiresAt: pass?.expiresAt || null,
      ...(manager ? { muted: Boolean(state.muted[person.uid]), micRevoked: Boolean(state.micRevoked[person.uid]) } : {}),
    }
  }
  return { roomId: room.id, revision: state.revision, checkedAt: now, owner, ownerPlan,
    canControlPlayback: auth.playback, canModerate: auth.moderation, members,
    ownMuted: Boolean(state.muted[member.uid]), ownMicRevoked: Boolean(state.micRevoked[member.uid]),
    ownGuestExpiresAt: activeGuestPass(state, member.uid, ownerPlan, now)?.expiresAt || null,
    ...(owner ? { remainingPasses: Math.max(0, caps.guestPasses - state.issuedPasses), bans: Object.values(state.bans),
      audit: caps.moderation === 'advanced' ? state.audit : [] } : {}),
  }
}
export function transitionGovernance(room, auth, payload, now = Date.now()) {
  const { owner, caps, member: actor } = auth
  const state = structuredClone(auth.state)
  if (payload.revision !== state.revision) throw deny('GOVERNANCE_CONFLICT')
  const action = payload.action
  if (!['cohost', 'kick', 'ban', 'unban', 'mute', 'unmute', 'revoke_mic', 'restore_mic', 'guest', 'revoke_guest'].includes(action)) throw deny('INVALID_ACTION')
  if (!owner && (!auth.scopes.includes('moderation') || !['kick', 'mute', 'unmute', 'revoke_mic', 'restore_mic'].includes(action))) throw deny('OWNER_ONLY')
  if (action === 'kick' ? caps.moderation === 'none' : caps.moderation !== 'advanced') throw deny('ULTRA_REQUIRED')
  const savedBan = action === 'unban' ? Object.entries(state.bans).find(([, value]) => value.memberId === payload.memberId) : null
  const target = room.members[payload.memberId]
  const uid = savedBan?.[0] || target?.uid
  if (!uid || uid === room.ownerUid || uid === actor.uid) throw deny('INVALID_TARGET')
  if (!owner && state.coHosts[uid]?.scopes?.length) throw deny('OWNER_ONLY')
  if (action === 'cohost') {
    if (!Array.isArray(payload.scopes) || payload.scopes.some(scope => !['playback', 'moderation'].includes(scope)) || payload.scopes.length > 2) throw deny('INVALID_SCOPES')
    if (payload.scopes.length && (!target?.connected || isRoomRestricted(state, target))) throw deny('INVALID_TARGET')
    if (payload.scopes.length) state.coHosts[uid] = { scopes: [...new Set(payload.scopes)] }
    else delete state.coHosts[uid]
  }
  if (action === 'kick' || action === 'ban') {
    for (const person of Object.values(room.members)) if (person.uid === uid) state.kicked[person.memberId] = true
    delete state.coHosts[uid]
    if (state.passes[uid]) state.passes[uid].revoked = true
    if (action === 'ban') state.bans[uid] = { memberId: target.memberId, displayName: target.displayName }
  }
  if (action === 'unban') delete state.bans[uid]
  if (action === 'mute') state.muted[uid] = true
  if (action === 'unmute') delete state.muted[uid]
  if (action === 'revoke_mic') state.micRevoked[uid] = true
  if (action === 'restore_mic') delete state.micRevoked[uid]
  if (action === 'guest') {
    if (!target?.connected || isRoomRestricted(state, target)) throw deny('INVALID_TARGET')
    if (state.issuedPasses >= caps.guestPasses) throw deny('GUEST_LIMIT')
    if (state.passes[uid]) throw deny('GUEST_ALREADY_ISSUED')
    state.passes[uid] = { expiresAt: Math.min(room.expiresAt, now + GUEST_PASS_MS), issuedAt: now, revoked: false }
    state.issuedPasses++
  }
  if (action === 'revoke_guest') {
    if (!state.passes[uid]) throw deny('GUEST_NOT_FOUND')
    state.passes[uid].revoked = true
  }
  state.revision++
  state.audit = [...state.audit.slice(-99), { action, actorMemberId: actor.memberId, targetMemberId: payload.memberId, at: now }]
  return { state, targetUid: uid }
}
export function registerGovernanceHandlers(socket, { io, store, governance, getAccountPlan, removeMember, revokeMic, refreshGuests }) {
  const identity = socket.data.identity
  const snapshot = async () => {
    const room = await store.getRoom(identity.roomId)
    return governanceView(room, await roomAuthority(room, identity.memberId, governance, getAccountPlan))
  }
  socket.on('room:governance_sync', async (_payload, ack) => {
    try {
      if (!(await store.allow('governance-sync:' + identity.roomId + ':' + identity.memberId, 15, 60000))) throw deny('RATE_LIMITED')
      ack?.({ ok: true, snapshot: await snapshot() })
    } catch (error) { ack?.({ ok: false, code: error.code || 'GOVERNANCE_UNAVAILABLE' }) }
  })
  socket.on('room:governance_change', async (payload, ack) => {
    try {
      if (identity.deviceRole === 'remote') throw deny('SCREEN_ONLY')
      if (!payload || !Number.isSafeInteger(payload.revision) || typeof payload.memberId !== 'string' || payload.memberId.length > 100 ||
        Object.keys(payload).some(key => !['revision', 'action', 'memberId', 'scopes'].includes(key))) throw deny('INVALID_ACTION')
      if (!(await store.allow('governance-change:' + identity.roomId + ':' + identity.memberId, 12, 10000))) throw deny('RATE_LIMITED')
      const room = await store.getRoom(identity.roomId)
      const auth = await roomAuthority(room, identity.memberId, governance, getAccountPlan)
      const change = transitionGovernance(room, auth, payload)
      if (!(await governance.commit(room, auth.state.revision, change.state))) throw deny('GOVERNANCE_CONFLICT')
      // Persist policy first. Socket middleware and periodic provider revocation
      // continue to enforce it if a downstream disconnect/provider call fails.
      let pending = false
      try {
        if (['kick', 'ban'].includes(payload.action)) {
          for (const person of Object.values(room.members)) if (person.uid === change.targetUid) await removeMember(room, person)
        }
        if (payload.action === 'revoke_mic') {
          for (const person of Object.values(room.members)) if (person.uid === change.targetUid) await revokeMic(room.id, person.memberId)
        }
        if (['guest', 'revoke_guest'].includes(payload.action)) await refreshGuests(room)
      } catch { pending = true }
      io.to(room.id).emit('room:governance_changed', { revision: change.state.revision })
      ack?.({ ok: true, enforcementPending: pending, snapshot: governanceView(room, { ...auth, state: change.state }) })
    } catch (error) { ack?.({ ok: false, code: error.code || 'GOVERNANCE_UNAVAILABLE' }) }
  })
}
