import { getPlanCapabilities } from './plan-capabilities.mjs'
import { canUseCinemaTheme, isCinemaTheme, resolveCinemaTheme } from './cinema-theme-catalog.mjs'

// Independent of room JSON: concurrent playback/heartbeat saves cannot revert a theme.
const SCRIPT = `
local raw = redis.call('GET', KEYS[1])
local state = raw and cjson.decode(raw) or {selectedThemeId='default',revision=0}
if state.revision ~= tonumber(ARGV[2]) then return cjson.encode({ok=false,code='THEME_CONFLICT',state=state}) end
state = {selectedThemeId=ARGV[1],revision=state.revision+1}
redis.call('SET', KEYS[1], cjson.encode(state), 'EX', ARGV[3])
return cjson.encode({ok=true,state=state})
`
export class CinemaThemeStore {
  constructor(redis = null) { this.redis = redis; this.rooms = new Map() }
  key(roomId) { return 'watch-party:theme:' + roomId }
  async read(roomId) {
    const raw = this.redis ? await this.redis.get(this.key(roomId)) : this.rooms.get(roomId)
    const value = typeof raw === 'string' ? JSON.parse(raw) : raw
    return value && isCinemaTheme(value.selectedThemeId) && Number.isSafeInteger(value.revision) && value.revision >= 0
      ? { selectedThemeId: value.selectedThemeId, revision: value.revision } : { selectedThemeId: 'default', revision: 0 }
  }
  async update(room, themeId, revision) {
    if (this.redis) return JSON.parse(await this.redis.eval(SCRIPT, {
      keys: [this.key(room.id)], arguments: [themeId, String(revision), String(Math.max(1, Math.ceil((room.expiresAt - Date.now()) / 1000) + 60))],
    }))
    const state = this.rooms.get(room.id) || { selectedThemeId: 'default', revision: 0 }
    if (revision !== state.revision) return { ok: false, code: 'THEME_CONFLICT', state: { ...state } }
    const next = { selectedThemeId: themeId, revision: state.revision + 1 }
    this.rooms.set(room.id, next); return { ok: true, state: { ...next } }
  }
  async delete(roomId) { if (this.redis) await this.redis.del(this.key(roomId)); else this.rooms.delete(roomId) }
}
export function themeSnapshot(roomId, state, ownerPlan, checkedAt = Date.now()) {
  return { roomId, ...state, themeId: resolveCinemaTheme(ownerPlan, state.selectedThemeId), ownerPlan, checkedAt,
    availableThemes: [...getPlanCapabilities(ownerPlan).cinema.themes] }
}
export function registerThemeHandlers(socket, { io, store, themes, getAccountPlan }) {
  const activeRoom = async () => {
    const { roomId, memberId } = socket.data.identity
    const room = await store.getRoom(roomId)
    return room?.members?.[memberId]?.connected && !['closing', 'closed'].includes(room.status) && room.expiresAt > Date.now() ? room : null
  }
  socket.on('cinema:theme_sync', async (_payload, ack) => {
    try {
      const room = await activeRoom()
      if (!room) return ack?.({ ok: false, code: 'ROOM_NOT_FOUND' })
      if (!(await store.allow('theme-sync:' + room.id + ':' + socket.data.identity.memberId, 12, 60000))) return ack?.({ ok: false, code: 'RATE_LIMITED' })
      const checkedAt = Date.now()
      const ownerPlan = await getAccountPlan(room.ownerUid)
      const snapshot = themeSnapshot(room.id, await themes.read(room.id), ownerPlan, checkedAt)
      ack?.({ ok: true, snapshot })
    } catch { ack?.({ ok: false, code: 'THEME_UNAVAILABLE' }) }
  })
  socket.on('cinema:theme_change', async (payload, ack) => {
    try {
      if (socket.data.identity.deviceRole === 'remote') return ack?.({ ok: false, code: 'SCREEN_ONLY' })
      if (!payload || !isCinemaTheme(payload.themeId) || !Number.isSafeInteger(payload.revision) || payload.revision < 0 ||
        Object.keys(payload).some(key => !['themeId', 'revision'].includes(key))) return ack?.({ ok: false, code: 'INVALID_THEME' })
      let room = await activeRoom()
      if (!room) return ack?.({ ok: false, code: 'ROOM_NOT_FOUND' })
      if (room.members[socket.data.identity.memberId].uid !== room.ownerUid) return ack?.({ ok: false, code: 'OWNER_ONLY' })
      if (!(await store.allow('theme-change:' + room.id + ':' + room.ownerUid, 6, 10000))) return ack?.({ ok: false, code: 'RATE_LIMITED' })
      const checkedAt = Date.now(), ownerPlan = await getAccountPlan(room.ownerUid)
      if (!canUseCinemaTheme(ownerPlan, payload.themeId)) return ack?.({ ok: false, code: 'THEME_LOCKED' })
      room = await activeRoom()
      if (!room || room.members[socket.data.identity.memberId].uid !== room.ownerUid) return ack?.({ ok: false, code: 'ROOM_NOT_FOUND' })
      const result = await themes.update(room, payload.themeId, payload.revision)
      const snapshot = themeSnapshot(room.id, result.state, ownerPlan, checkedAt)
      if (result.ok) io.to(room.id).emit('cinema:theme', snapshot)
      ack?.({ ok: result.ok, code: result.code, snapshot })
    } catch { ack?.({ ok: false, code: 'THEME_UNAVAILABLE' }) }
  })
}
