import { getPlanCapabilities } from './plan-capabilities.mjs'
import { authorizeRemoteAccess } from './remote-access.js'
import { mayControlPlayback, isRoomRestricted } from './room-governance.js'
import { normalizeRemoteCommand, sanitizeScreenState } from './watch-party-core.js'

export const REMOTE_EVENTS = new Set(['remote:command', 'remote:sync'])
export const remoteScreenChannel = (roomId, memberId, screenId) => `${roomId}:${memberId}:screen:${screenId}`
export const remoteHandsetChannel = (roomId, memberId, screenId) => `${roomId}:${memberId}:handset:${screenId}`
const playbackCommands = new Set(['play', 'pause', 'toggle', 'seek', 'seek_relative', 'episode_previous', 'episode_next'])
const reject = code => { throw Object.assign(new Error(code), { code, statusCode: 403 }) }
export function adjacentRemoteEpisode(room, direction) {
  if (room?.movie?.type !== 'series') return null
  const current = room.movie.episodes.find(item => item.id === room.playback.episodeId)
  if (!current) return null
  return room.movie.episodes.find(item => item.serverIndex === current.serverIndex && item.episodeIndex === current.episodeIndex + direction && item.linkM3u8 && item.capability !== 'unavailable') || null
}
export async function remoteContext(room, identity, governance, getAccountPlan, command) {
  if (!room || room.expiresAt <= Date.now() || ['closing', 'closed'].includes(room.status)) reject('ROOM_NOT_FOUND')
  if (!identity.screenId || !Number.isFinite(identity.expiresAt) || identity.expiresAt <= Date.now()) reject('PAIRING_EXPIRED')
  const member = room.members[identity.memberId]
  if (isRoomRestricted(await governance.read(room.id), member)) reject('ROOM_RESTRICTED')
  const plan = await authorizeRemoteAccess(member, getAccountPlan, command?.type)
  if (command && command.expectedEpisodeId !== room.playback.episodeId) reject('EPISODE_CHANGED')
  const controls = room.status === 'active' && await mayControlPlayback(room, identity.memberId, governance, getAccountPlan)
  if (command && playbackCommands.has(command.type) && !controls) reject('HOST_ONLY')
  const previous = controls ? adjacentRemoteEpisode(room, -1) : null, next = controls ? adjacentRemoteEpisode(room, 1) : null
  if (command?.type === 'episode_previous' && !previous || command?.type === 'episode_next' && !next) reject('EPISODE_NOT_FOUND')
  return { plan, controls, previous, next,
    snapshot: { roomId: room.id, roomName: room.roomName, title: room.movie.title, episodeId: room.playback.episodeId,
      episodeName: room.movie.episodes.find(item => item.id === room.playback.episodeId)?.name || '',
      isPlaying: room.playback.isPlaying, currentTime: room.playback.currentTime,
      plan, commands: getPlanCapabilities(plan).remote.commands.filter(type => !playbackCommands.has(type) || controls),
      previousEpisode: previous?.name || null, nextEpisode: next?.name || null, expiresAt: room.expiresAt } }
}
export function registerRemoteHandlers(socket, { io, store, governance, getAccountPlan }) {
  const identity = socket.data.identity
  const isRemote = identity.deviceRole === 'remote'
  const context = async command => {
    const room = await store.getRoom(identity.roomId)
    const value = await remoteContext(room, identity, governance, getAccountPlan, command)
    const screens = await io.in(remoteScreenChannel(identity.roomId, identity.memberId, identity.screenId)).fetchSockets()
    // Relay once even if a tab was duplicated. Never fan out a toggle/episode intent.
    if (!screens.length) reject('SCREEN_OFFLINE')
    return { ...value, room, screen: screens[0] }
  }
  socket.on('remote:sync', async (_payload, ack) => {
    try {
      if (!isRemote) reject('REMOTE_ONLY')
      if (!(await store.allow('remote-sync:' + socket.id, 15, 60000))) reject('RATE_LIMITED')
      const value = await context()
      io.to(value.screen.id).emit('remote:state_request')
      ack?.({ ok: true, snapshot: value.snapshot })
    } catch (error) { ack?.({ ok: false, code: error.code || 'PLAN_CHECK_FAILED' }) }
  })
  socket.on('remote:command', async (payload, ack) => {
    try {
      if (!isRemote) reject('REMOTE_ONLY')
      const command = normalizeRemoteCommand(payload)
      if (!command) reject('VALIDATION_ERROR')
      if (!(await store.allow('remote-cmd:' + identity.memberId, 25, 2000))) reject('RATE_LIMITED')
      const value = await context(command)
      // Native fullscreen requires a gesture on the actual screen. Do not report
      // success or pretend a handset gesture can authorize it on another device.
      if (command.type === 'fullscreen') reject('FULLSCREEN_REQUIRES_SCREEN')
      const episode = command.type === 'episode_previous' ? value.previous : command.type === 'episode_next' ? value.next : null
      const envelope = { ...command, expectedEpisodeId: value.room.playback.episodeId, ...(episode ? { episodeId: episode.id } : {}), issuedAt: Date.now() }
      io.to(value.screen.id).timeout(6000).emit('remote:execute', envelope, (error, responses) => {
        const result = responses?.[0]
        ack?.(error || !result ? { ok: false, code: 'SCREEN_TIMEOUT' } : { ok: result.ok === true, code: typeof result.code === 'string' ? result.code.slice(0, 64) : undefined })
      })
    } catch (error) { ack?.({ ok: false, code: error.code || 'PLAN_CHECK_FAILED' }) }
  })
  socket.on('remote:screen_state', async (payload, ack) => {
    try {
      if (isRemote) reject('SCREEN_ONLY')
      if (!identity.screenId) reject('PAIRING_EXPIRED')
      if (!(await store.allow('remote-state:' + socket.id, 90, 60000))) reject('RATE_LIMITED')
      const room = await store.getRoom(identity.roomId)
      if (!room || room.expiresAt <= Date.now() || ['closed','closing'].includes(room.status)) reject('ROOM_NOT_FOUND')
      const state = sanitizeScreenState(payload)
      if (!state || state.episodeId !== room.playback.episodeId) reject('VALIDATION_ERROR')
      io.to(remoteHandsetChannel(identity.roomId, identity.memberId, identity.screenId)).emit('remote:screen_state', { ...state, serverTime: Date.now() })
      ack?.({ ok: true })
    } catch (error) { ack?.({ ok: false, code: error.code || 'REMOTE_UNAVAILABLE' }) }
  })
}
