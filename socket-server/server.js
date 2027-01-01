import { consumeMemoryPairing, CONSUME_PAIRING_LUA } from './remote-pairing.js'
import { CinemaCharacterStore, registerCharacterHandler } from './cinema-characters.js'
import { CinemaThemeStore, registerThemeHandlers } from './cinema-themes.js'
import { RoomGovernanceStore, activeGuestPass, isRoomRestricted, mayControlPlayback, registerGovernanceHandlers } from './room-governance.js'
import http from 'node:http'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { registerKaraoke } from './karaoke.js'
import crypto from 'node:crypto'
import { getPlanCapabilities } from './plan-capabilities.mjs'
import { authorizeRemoteAccess } from './remote-access.js'
import { registerRemoteHandlers, REMOTE_EVENTS, remoteScreenChannel, remoteHandsetChannel } from './remote-handlers.js'
import jwt from 'jsonwebtoken'
import { createClient } from 'redis'
import { createAdapter } from '@socket.io/redis-adapter'
import { Server } from 'socket.io'
import { z } from 'zod'
import { applicationDefault, cert, getApps, initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getDatabase } from 'firebase-admin/database'
import { AccessToken, RoomServiceClient } from 'livekit-server-sdk'
import { applyVoicePermission, attachDeviceSocket, buildVoiceGrant, chooseHostSuccessor, claimVacantHost, clearRoomHost, connectedMemberCount, createPairingRecord, detachDeviceSocket, findDeniedMediaEpisode, findEligibleInvitingMember, hashRoomPassword, isAllowedClientOrigin, isAllowedMediaUrl, isPairingUsable, isPublicRoomDiscoverable, markRoomEmpty, markRoomOccupied, remoteDeviceCount, REMOTE_PAIRING_TTL_MS, resolveStoredAccountPlan, shouldCloseEmptyRoom, sourceCapability, verifyRoomPassword, WATCH_PARTY_PLAN_CAPABILITIES } from './watch-party-core.js'
import { directMessageUpdates, directoryProfile, isAnonymousFirebaseActor, requestIp } from './social-core.js'
import { buildWatchPartyInviteEmail } from './email-templates.js'
import { createEmailDelivery } from './email-delivery.js'
import { firebaseAdminConfig } from './service-config.js'
import dotenv from 'dotenv'
import { CinemaSeatStore, isVipSeat } from './cinema-seats.js'
import { createKeyedLock } from './room-lock.js'

if (process.env.NODE_ENV !== 'production') dotenv.config({ path: new URL('../.env', import.meta.url) })

const PORT = Number(process.env.PORT || 4001)
const IS_PRODUCTION = process.env.NODE_ENV === 'production'
const REDIS_URL = process.env.REDIS_URL || ''
const TOKEN_SECRET = process.env.WATCH_PARTY_TOKEN_SECRET || (IS_PRODUCTION ? '' : 'dev-only-change-me')
const ROOM_TTL_SECONDS = Number(process.env.ROOM_TTL_SECONDS || 43200)
const EMPTY_ROOM_TTL_SECONDS = Number(process.env.EMPTY_ROOM_TTL_SECONDS || 300)
const HOST_GRACE_SECONDS = Number(process.env.HOST_GRACE_SECONDS || 30)
const configuredRoomLimit = Number(process.env.MAX_ROOM_MEMBERS)
const MAX_ROOM_MEMBERS = Math.min(WATCH_PARTY_PLAN_CAPABILITIES.ultra.maxMembers, Number.isInteger(configuredRoomLimit) && configuredRoomLimit > 0 ? configuredRoomLimit : WATCH_PARTY_PLAN_CAPABILITIES.ultra.maxMembers)
const roomMemberLimit = (room) => Math.min(MAX_ROOM_MEMBERS, Number.isInteger(room.maxMembers) && room.maxMembers > 0 ? room.maxMembers : WATCH_PARTY_PLAN_CAPABILITIES[room.ownerPlan]?.maxMembers || MAX_ROOM_MEMBERS)
const CLIENT_ORIGINS = (process.env.CLIENT_ORIGINS || (IS_PRODUCTION ? '' : 'http://localhost:3000,http://localhost:8080'))
  .split(',').map((value) => value.trim().replace(/\/$/, '')).filter(Boolean)
const MEDIA_ALLOWED_HOSTS = (process.env.MEDIA_ALLOWED_HOSTS || '')
  .split(',').map((value) => value.trim().toLowerCase()).filter(Boolean)
const LIVEKIT_URL = process.env.LIVEKIT_URL || ''
const LIVEKIT_API_KEY = process.env.LIVEKIT_API_KEY || ''
const LIVEKIT_API_SECRET = process.env.LIVEKIT_API_SECRET || ''
const APP_BASE_URL = (process.env.APP_BASE_URL || CLIENT_ORIGINS[0] || 'http://localhost:3000').replace(/\/$/, '')
const emailDelivery = createEmailDelivery(process.env)
const mailConfigured = emailDelivery.configured
const mailProvider = emailDelivery.provider
const voiceConfigured = Boolean(LIVEKIT_URL && LIVEKIT_API_KEY && LIVEKIT_API_SECRET)
const livekitRooms = voiceConfigured ? new RoomServiceClient(LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET) : null

if (!TOKEN_SECRET) throw new Error('WATCH_PARTY_TOKEN_SECRET is required in production')
if (IS_PRODUCTION && !REDIS_URL) throw new Error('REDIS_URL is required in production')
if (IS_PRODUCTION && CLIENT_ORIGINS.length === 0) throw new Error('CLIENT_ORIGINS is required in production')

let adminAuth = null
let adminDb = null
let adminCredential = null
let firebaseAdminError = null
let firebaseCredentialSource = null
try {
  const config = firebaseAdminConfig(process.env)
  if (!config.credentialSource) firebaseAdminError = 'CREDENTIALS_NOT_CONFIGURED'
  else {
    firebaseCredentialSource = config.credentialSource
    adminCredential = config.serviceAccount ? cert(config.serviceAccount) : applicationDefault()
    const app = getApps()[0] || initializeApp({ credential: adminCredential, ...(config.projectId ? { projectId: config.projectId } : {}), ...(config.databaseURL ? { databaseURL: config.databaseURL } : {}) })
    adminAuth = getAuth(app)
    if (config.databaseURL) adminDb = getDatabase(app)
    else firebaseAdminError = 'DATABASE_URL_NOT_CONFIGURED'
  }
} catch (error) {
  firebaseAdminError = error?.code || 'INITIALIZATION_FAILED'
  console.error('Firebase Admin initialization failed:', error instanceof Error ? error.message : String(error))
}

let firebaseAuthHealthCache = { value: false, expiresAt: 0 }
let firebaseAuthHealthInFlight = null
const firebaseAuthHealth = async () => {
  if (!adminAuth || !adminCredential) return false
  if (firebaseAuthHealthCache.expiresAt > Date.now()) return firebaseAuthHealthCache.value
  if (firebaseAuthHealthInFlight) return firebaseAuthHealthInFlight
  firebaseAuthHealthInFlight = (async () => {
    try {
      await Promise.race([
        // This verifies the credential can actually call Firebase Auth for the
        // configured project, which is stronger than merely minting OAuth.
        adminAuth.listUsers(1),
        new Promise((_, reject) => setTimeout(() => reject(new Error('FIREBASE_AUTH_HEALTH_TIMEOUT')), 4000)),
      ])
      firebaseAuthHealthCache = { value: true, expiresAt: Date.now() + 60_000 }
    } catch (error) {
      firebaseAuthHealthCache = { value: false, expiresAt: Date.now() + 15_000 }
      log('firebase_admin_health_failed', { error: error instanceof Error ? error.message : String(error) })
    } finally {
      firebaseAuthHealthInFlight = null
    }
    return firebaseAuthHealthCache.value
  })()
  return firebaseAuthHealthInFlight
}

let socialDatabaseHealthCache = { value: false, expiresAt: 0 }
let socialDatabaseHealthInFlight = null
const socialDatabaseHealth = async () => {
  if (!adminDb) return false
  if (socialDatabaseHealthCache.expiresAt > Date.now()) return socialDatabaseHealthCache.value
  if (socialDatabaseHealthInFlight) return socialDatabaseHealthInFlight
  socialDatabaseHealthInFlight = (async () => {
    try {
      await Promise.race([
        adminDb.ref('publicProfiles').limitToFirst(1).get(),
        new Promise((_, reject) => setTimeout(() => reject(new Error('DATABASE_HEALTH_TIMEOUT')), 3000)),
      ])
      socialDatabaseHealthCache = { value: true, expiresAt: Date.now() + 60_000 }
    } catch {
      socialDatabaseHealthCache = { value: false, expiresAt: Date.now() + 15_000 }
    } finally {
      socialDatabaseHealthInFlight = null
    }
    return socialDatabaseHealthCache.value
  })()
  return socialDatabaseHealthInFlight
}

let mailHealthCache = { value: false, expiresAt: 0 }
let mailHealthInFlight = null
const mailHealth = async () => {
  if (!mailConfigured) return false
  if (mailHealthCache.expiresAt > Date.now()) return mailHealthCache.value
  if (!mailHealthInFlight) {
    mailHealthInFlight = (async () => {
      try {
        await emailDelivery.health()
        mailHealthCache = { value: true, expiresAt: Date.now() + 300_000 }
      } catch (error) {
        mailHealthCache = { value: false, expiresAt: Date.now() + 30_000 }
        log('mail_health_failed', { error: error instanceof Error ? error.message : String(error) })
      } finally {
        mailHealthInFlight = null
      }
      return mailHealthCache.value
    })()
  }
  // SMTP is optional. Never let a slow Gmail handshake make Render's readiness
  // endpoint miss its health-check deadline; the in-flight verification stays deduped.
  return Promise.race([
    mailHealthInFlight,
    new Promise((resolve) => setTimeout(() => resolve(false), 4_000)),
  ])
}

const allowedReactions = new Set(getPlanCapabilities('ultra').reactions)
const roomKey = (id) => `watch-party:room:${id}`
const publicRoomsKey = 'watch-party:rooms:public'
const allRoomsKey = 'watch-party:rooms:all'
const ownerRoomKey = (uid) => `watch-party:owner-room:${uid}`
const dedupeKey = (roomId, eventId) => `watch-party:dedupe:${roomId}:${eventId}`
const pairingKey = (code) => `watch-party:remote-pairing:${code}`

const episodeSchema = z.object({
  id: z.string().trim().min(1).max(120), name: z.string().trim().min(1).max(120),
  slug: z.string().trim().min(1).max(120), serverName: z.string().trim().min(1).max(120),
  serverIndex: z.coerce.number().int().nonnegative(), episodeIndex: z.coerce.number().int().nonnegative(),
  linkM3u8: z.string().url().optional(), linkEmbed: z.string().url().optional(),
  capability: z.enum(['full', 'limited', 'unavailable']).optional()
}).refine((episode) => episode.linkM3u8 || episode.linkEmbed, 'Episode source is required')
const movieSchema = z.object({
  slug: z.string().trim().min(1).max(140), title: z.string().trim().min(1).max(180),
  originalTitle: z.string().trim().max(180).optional(), poster: z.string().url().optional(),
  year: z.coerce.number().int().min(1888).max(2200).optional(), duration: z.string().trim().max(80).optional(),
  type: z.enum(['single', 'series', 'hoathinh']).optional(), genres: z.array(z.string().trim().min(1).max(40)).max(5).optional(),
  quality: z.string().trim().max(30).optional(), language: z.string().trim().max(60).optional(), rating: z.coerce.number().min(0).max(10).optional(),
  episodes: z.array(episodeSchema).min(1).max(500)
}).refine((movie) => new Set(movie.episodes.map((episode) => episode.id)).size === movie.episodes.length, 'Episode IDs must be unique')
const createRoomSchema = z.object({
  roomName: z.string().trim().max(80).optional(), accessMode: z.enum(['public', 'link_only', 'password']).default('link_only'),
  password: z.string().min(6).max(64).optional(), movie: movieSchema, initialEpisodeId: z.string().optional(),
  playbackPolicy: z.object({ autoNext: z.boolean() }).optional(),
  replaceActiveRoom: z.boolean().optional().default(false), expectedActiveRoomId: z.string().max(12).optional()
}).refine((input) => input.accessMode !== 'password' || Boolean(input.password), { message: 'Password is required', path: ['password'] })
const joinRoomSchema = z.object({ displayName: z.string().trim().min(1).max(30), password: z.string().max(64).optional(), firebaseIdToken: z.string().min(1).max(5000), anonymous: z.boolean().optional().default(false) })
const playbackSchema = z.object({
  episodeId: z.string().min(1).max(120), currentTime: z.number().finite().nonnegative(), isPlaying: z.boolean(),
  action: z.enum(['play', 'pause', 'seek', 'heartbeat']), clientEventId: z.string().min(8).max(100)
})
const episodeChangeSchema = z.object({
  expectedEpisodeId: z.string().min(1).max(120).optional(),
  episodeId: z.string().min(1).max(120),
  reason: z.enum(['episode_list', 'previous', 'next', 'auto_next']).optional().default('episode_list'),
  shouldPlay: z.boolean().optional().default(false),
  clientEventId: z.string().min(8).max(100).optional()
})
const policySchema = z.object({ autoNext: z.boolean(), clientEventId: z.string().min(8).max(100) })
const remotePairSchema = z.object({ pairingCode: z.string().trim().length(6).transform((value) => value.toUpperCase()) })
const emailLookupSchema = z.object({ email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()) })
const movieInviteSchema = z.object({ friendUid: z.string().regex(/^[A-Za-z0-9:_-]{1,128}$/), movie: z.object({ slug: z.string().regex(/^[a-z0-9-]{1,140}$/), title: z.string().trim().min(1).max(180), poster: z.string().url().max(500).optional() }) })
const roomInviteSchema = z.object({ friendUid: z.string().trim().min(1).max(128) })
class MemoryStore {
  constructor() { this.rooms = new Map(); this.dedupe = new Map(); this.ownerRooms = new Map(); this.pairings = new Map() }
  async ping() { return 'PONG' }
  async getRoom(id) { const room = this.rooms.get(id); return room ? structuredClone(room) : null }
  async setRoom(room) { this.rooms.set(room.id, structuredClone(room)); if (room.ownerUid && room.status !== 'closed') this.ownerRooms.set(room.ownerUid, room.id) }
  async deleteRoom(id) { const room = this.rooms.get(id); this.rooms.delete(id); if (room?.ownerUid && this.ownerRooms.get(room.ownerUid) === id) this.ownerRooms.delete(room.ownerUid) }
  async getActiveRoomByOwner(uid) { const id = this.ownerRooms.get(uid); return id ? this.getRoom(id) : null }
  async listRooms() { return [...this.rooms.values()].filter((room) => isPublicRoomDiscoverable(room) && room.expiresAt > Date.now()).map((room) => structuredClone(room)) }
  async listAllRooms() { return [...this.rooms.values()].map((room) => structuredClone(room)) }
  async dedupeEvent(roomId, eventId) { const key = `${roomId}:${eventId}`; if (this.dedupe.has(key)) return false; this.dedupe.set(key, Date.now()); return true }
  async setPairing(code, record) { const existing = this.pairings.get(code); if (existing && existing.expiresAt > Date.now()) return false; this.pairings.set(code, record); return true }
  async consumePairing(code, roomId, uid) { return consumeMemoryPairing(this.pairings, code, roomId, uid) }
  async allow(key, limit, windowMs) { return rateLimit(key, limit, windowMs) }
}

class RedisStore {
  constructor(client) { this.client = client }
  async ping() { return this.client.ping() }
  async getRoom(id) { const value = await this.client.get(roomKey(id)); return value ? JSON.parse(value) : null }
  async setRoom(room) {
    const ttl = Math.max(1, Math.ceil((room.expiresAt - Date.now()) / 1000) + 60)
    await this.client.set(roomKey(room.id), JSON.stringify(room), { EX: ttl })
    await this.client.zAdd(allRoomsKey, [{ score: room.createdAt, value: room.id }])
    if (room.ownerUid && room.status !== 'closed') await this.client.set(ownerRoomKey(room.ownerUid), room.id, { EX: ttl })
    if (isPublicRoomDiscoverable(room)) await this.client.zAdd(publicRoomsKey, [{ score: room.createdAt, value: room.id }])
    else await this.client.zRem(publicRoomsKey, room.id)
  }
  async deleteRoom(id) { const room = await this.getRoom(id); await Promise.all([this.client.del(roomKey(id)), this.client.zRem(publicRoomsKey, id), this.client.zRem(allRoomsKey, id), ...(room?.ownerUid ? [this.client.del(ownerRoomKey(room.ownerUid))] : [])]) }
  async getActiveRoomByOwner(uid) { const id = await this.client.get(ownerRoomKey(uid)); return id ? this.getRoom(id) : null }
  async listRooms() {
    const ids = await this.client.zRange(publicRoomsKey, 0, -1, { REV: true })
    const rooms = await Promise.all(ids.map((id) => this.getRoom(id)))
    const expired = ids.filter((_, index) => !rooms[index])
    if (expired.length) await this.client.zRem(publicRoomsKey, expired)
    const visible = rooms.filter((room) => room && isPublicRoomDiscoverable(room))
    const hidden = rooms.flatMap((room, index) => room && !isPublicRoomDiscoverable(room) ? [ids[index]] : [])
    if (hidden.length) await this.client.zRem(publicRoomsKey, hidden)
    return visible
  }
  async listAllRooms() {
    const ids = await this.client.zRange(allRoomsKey, 0, -1)
    const rooms = await Promise.all(ids.map((id) => this.getRoom(id)))
    const expired = ids.filter((_, index) => !rooms[index])
    if (expired.length) await this.client.zRem(allRoomsKey, expired)
    return rooms.filter(Boolean)
  }
  async dedupeEvent(roomId, eventId) { return Boolean(await this.client.set(dedupeKey(roomId, eventId), '1', { NX: true, EX: 60 })) }
  async setPairing(code, record) { return Boolean(await this.client.set(pairingKey(code), JSON.stringify(record), { NX: true, EX: Math.max(1, Math.ceil((record.expiresAt - Date.now()) / 1000)) })) }
  async consumePairing(code, roomId, uid) {
    const value = await this.client.eval(CONSUME_PAIRING_LUA, { keys: [pairingKey(code)], arguments: [roomId, uid, String(Date.now())] })
    return value ? JSON.parse(value) : null
  }
  async allow(key, limit, windowMs) {
    const redisKey = `watch-party:rate:${key}:${Math.floor(Date.now() / windowMs)}`
    const count = await this.client.incr(redisKey)
    if (count === 1) await this.client.pExpire(redisKey, windowMs)
    return count <= limit
  }
}

let redisClient = null
let store = new MemoryStore()
if (REDIS_URL) {
  redisClient = createClient({ url: REDIS_URL })
  redisClient.on('error', (error) => log('redis_error', { error: error.message }))
  await redisClient.connect()
  store = new RedisStore(redisClient)
}
const characters = new CinemaCharacterStore(redisClient)
const themes = new CinemaThemeStore(redisClient)
const governance = new RoomGovernanceStore(redisClient)
const readStoredRoom = store.getRoom.bind(store)
store.getRoom = async (id) => characters.hydrate(await readStoredRoom(id))
const deleteStoredRoom = store.deleteRoom.bind(store)
store.deleteRoom = async (id) => { await deleteStoredRoom(id); await characters.delete(id); await themes.delete(id); await governance.delete(id) }

async function refreshRoomGuests(room) {
  const state = await governance.read(room.id)
  const plan = state.issuedPasses > 0 ? await getAccountPlan(room.ownerUid) : 'normal'
  for (const member of Object.values(room.members)) {
    member.guestPassExpiresAt = activeGuestPass(state, member.uid, plan)?.expiresAt || 0
    // Reconcile reservations even when the affected viewer is idle.
    const seats = await cinemaSeats.update(room)
    const vipSeat = Object.entries(seats.snapshot.seats).some(([seat, occupant]) => occupant === member.memberId && isVipSeat(seat))
    if (vipSeat && !getPlanCapabilities(member.accountPlan).cinema.vipSeats && !member.guestPassExpiresAt) {
      const released = await cinemaSeats.update(room, 'release', member.memberId)
      io.to(room.id).emit('cinema:seats', released.snapshot)
    }
    io.to(room.id).emit('room:guest_access', { memberId: member.memberId, expiresAt: member.guestPassExpiresAt })
  }
}


const cinemaSeats = new CinemaSeatStore(redisClient)
const log = (event, data = {}) => console.log(JSON.stringify({ timestamp: new Date().toISOString(), event, ...data }))
const deleteVoiceRoom = async (roomId, attempt = 1) => {
  if (!livekitRooms) return
  try { await livekitRooms.deleteRoom(roomId) }
  catch (error) {
    if (String(error?.code || '').toLowerCase() === 'not_found') return
    if (attempt < 3) return new Promise((resolve) => setTimeout(() => resolve(deleteVoiceRoom(roomId, attempt + 1)), 250 * 2 ** (attempt - 1)))
    log('voice_room_delete_failed', { roomId, attempts: attempt, error: error instanceof Error ? error.message : String(error) })
  }
}
const id = (prefix) => `${prefix}_${crypto.randomUUID().replaceAll('-', '')}`
const roomCode = () => { const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; return Array.from({ length: 6 }, () => chars[crypto.randomInt(chars.length)]).join('') }
const originAllowed = (origin) => isAllowedClientOrigin(origin, CLIENT_ORIGINS)
const corsOrigin = (origin, callback) => callback(null, originAllowed(origin))
const signToken = (room, member, deviceRole = 'screen', screenId) => jwt.sign({ roomId: room.id, memberId: member.memberId, roleAtIssue: member.role, deviceRole, ...(screenId ? { screenId } : {}), sessionId: id('session') }, TOKEN_SECRET, { expiresIn: Math.max(1, Math.floor((room.expiresAt - Date.now()) / 1000)) })
const verifyToken = (token) => jwt.verify(token, TOKEN_SECRET)
const createVoiceToken = async (room, member) => {
  const token = new AccessToken(LIVEKIT_API_KEY, LIVEKIT_API_SECRET, { identity: member.memberId, name: member.displayName, ttl: '10m' })
  token.addGrant(buildVoiceGrant(room.id))
  return token.toJwt()
}
const clientFirebaseTokenErrors = new Set([
  'auth/argument-error',
  'auth/id-token-expired',
  'auth/id-token-revoked',
  'auth/invalid-id-token',
  'auth/user-disabled',
])
const firebaseAdminErrorCodes = new Set([
  'auth/insufficient-permission',
  'auth/internal-error',
  'auth/invalid-credential',
  'auth/project-not-found',
  'auth/quota-exceeded',
  'database/permission-denied',
  'permission_denied',
])
const isFirebaseAdminFailure = (error) => {
  const code = String(error?.code || '').toLowerCase()
  const message = String(error?.message || '').toLowerCase()
  return firebaseAdminErrorCodes.has(code)
    || code.startsWith('app/')
    || code.includes('credential')
    || message.includes('default credentials')
    || message.includes('oauth2 access token')
    || message.includes('credential implementation')
}
const firebaseAdminUnavailable = () => Object.assign(
  new Error('Dịch vụ tài khoản trên máy chủ chưa có Firebase Admin credential hợp lệ.'),
  { statusCode: 503, code: 'FIREBASE_ADMIN_UNAVAILABLE' },
)
const verifyFirebaseToken = async (token) => {
  if (!adminAuth || !adminCredential) throw firebaseAdminUnavailable()
  try {
    return await adminAuth.verifyIdToken(token, true)
  } catch (error) {
    if (clientFirebaseTokenErrors.has(String(error?.code || ''))) {
      throw Object.assign(new Error('Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Hãy đăng nhập lại.'), { statusCode: 401, code: 'AUTH_REQUIRED' })
    }
    firebaseAuthHealthCache = { value: false, expiresAt: Date.now() + 15_000 }
    log('firebase_token_verification_failed', { code: error?.code || undefined, error: error instanceof Error ? error.message : String(error) })
    throw firebaseAdminUnavailable()
  }
}
const planCapabilities = WATCH_PARTY_PLAN_CAPABILITIES
const getAccountPlan = async (uid) => {
  if (!adminDb) throw firebaseAdminUnavailable()
  const [snapshot, restrictionSnapshot] = await Promise.all([adminDb.ref(`monetization/entitlements/${uid}`).get(), adminDb.ref(`entitlementRestrictions/${uid}`).get()])
  const restriction = restrictionSnapshot.exists() ? restrictionSnapshot.val() : null
  if (restriction?.active && (!restriction.expiresAt || restriction.expiresAt > Date.now())) return 'normal'
  if (!snapshot.exists()) return 'normal'
  return resolveStoredAccountPlan(snapshot.val())
}
const refreshMemberPlan = async (member) => {
  const plan = member?.uid ? await getAccountPlan(member.uid) : 'normal'
  const changed = member?.accountPlan !== plan
  if (member) member.accountPlan = plan
  return { plan, changed }
}
// Join tokens never grant publishing. Mic permission is issued only for a live
// participant after checking the current entitlement and authoritative VIP seat.
const cinemaPublishers = new Map()
const publisherKey = (roomId, memberId) => `${roomId}:${memberId}`
const withLock = createKeyedLock()
const withCinemaMemberLock = (roomId, memberId, work) => withLock(publisherKey(roomId, memberId), work)
// Take this only at entry points (event, request, timer); helpers called inside must not take it again.
const withRoomLock = (roomId, work) => withLock(`room:${roomId}`, work)
const revokeCinemaMic = async (roomId, memberId) => {
  if (!livekitRooms || !cinemaPublishers.has(publisherKey(roomId, memberId))) return
  try {
    await livekitRooms.updateParticipant(roomId, memberId, { permission: { canPublish: false, canPublishData: false, canSubscribe: true } })
  } catch (error) {
    if (!['not_found', '404'].includes(String(error?.code || '').toLowerCase()) && error?.status !== 404) throw error
  }
  // Keep watching until the room ends, including reconnects with refreshed provider tokens.
}
let checkingPublishers = false
setInterval(async () => {
  if (checkingPublishers) return
  checkingPublishers = true
  try {
    await Promise.all([...cinemaPublishers.values()].map(async ({ roomId, memberId }) => {
      try {
        const room = await store.getRoom(roomId), member = room?.members?.[memberId]
        const seats = room ? (await cinemaSeats.update(room)).snapshot.seats : {}
        const seat = Object.keys(seats).find(id => seats[id] === memberId)
        const plan = member?.uid ? await getAccountPlan(member.uid) : 'normal'
        const restrictions = await governance.read(roomId)
        if (!room?.voiceEnabled || !member?.connected || isRoomRestricted(restrictions, member) || restrictions.micRevoked[member?.uid] || !isVipSeat(seat) || !getPlanCapabilities(plan).canUseVoice) await revokeCinemaMic(roomId, memberId)
        if (!room || ['closing', 'closed'].includes(room.status)) cinemaPublishers.delete(publisherKey(roomId, memberId))
      } catch {
        // Entitlement checks fail closed; retry revocation on the next pass.
        try { await revokeCinemaMic(roomId, memberId) } catch { log('cinema_mic_revoke_retry', { roomId, memberId }) }
      }
    }))
  } finally { checkingPublishers = false }
}, 5000).unref()
const vietnamDateKey = (now = Date.now()) => {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now)
  const value = Object.fromEntries(parts.map((part) => [part.type, part.value]))
  return `${value.year}-${value.month}-${value.day}`
}
const claimNormalWatchAccess = async (uid, plan, movieSlug, episodeKey) => {
  const { moviesPerDay, episodesPerMoviePerDay } = getPlanCapabilities(plan)
  if (moviesPerDay === null || episodesPerMoviePerDay === null) return
  if (!adminDb) throw firebaseAdminUnavailable()
  const now = Date.now(); const date = vietnamDateKey(now); const movieKey = Buffer.from(movieSlug).toString('base64url')
  const usageRef = adminDb.ref(`monetization/dailyWatchUsage/${date}/${uid}`)
  const initialSnapshot = await usageRef.get(); const initialUsage = initialSnapshot.exists() ? initialSnapshot.val() : null
  let failure = null
  const result = await usageRef.transaction((current) => {
    const usage = current || initialUsage || { date, movies: [], episodesByMovie: {}, updatedAt: now }
    const movies = Array.isArray(usage.movies) ? usage.movies : []
    const episodes = Array.isArray(usage.episodesByMovie?.[movieKey]) ? usage.episodesByMovie[movieKey] : []
    if (!movies.includes(movieSlug) && movies.length >= moviesPerDay) { failure = Object.assign(new Error(`CinePass xem tối đa ${moviesPerDay} phim khác nhau mỗi ngày.`), { statusCode: 403, code: 'MOVIE_DAILY_LIMIT' }); return }
    if (!episodes.includes(episodeKey) && episodes.length >= episodesPerMoviePerDay) { failure = Object.assign(new Error(`CinePass xem tối đa ${episodesPerMoviePerDay} tập trong một phim mỗi ngày.`), { statusCode: 403, code: 'EPISODE_DAILY_LIMIT' }); return }
    return { date, movies: movies.includes(movieSlug) ? movies : [...movies, movieSlug], episodesByMovie: { ...(usage.episodesByMovie || {}), [movieKey]: episodes.includes(episodeKey) ? episodes : [...episodes, episodeKey] }, updatedAt: now }
  }, undefined, false)
  if (!result.committed) throw failure || Object.assign(new Error('Không thể kiểm tra giới hạn xem.'), { statusCode: 503, code: 'WATCH_ACCESS_FAILED' })
}
const bearer = (req) => String(req.headers.authorization || '').match(/^Bearer\s+(.+)$/i)?.[1]
const publicRoom = (room) => ({
  id: room.id, roomName: room.roomName, accessMode: room.accessMode, requiresPassword: room.accessMode === 'password', syncCapability: room.syncCapability,
  movie: { slug: room.movie.slug, title: room.movie.title, poster: room.movie.poster },
  episode: room.movie.episodes.find((episode) => episode.id === room.playback.episodeId),
  playback: { currentTime: room.playback.currentTime, isPlaying: room.playback.isPlaying },
  hostName: room.members[room.hostMemberId]?.displayName || 'Đang chờ host',
  userCount: Object.values(room.members).filter((member) => member.connected).length,
  createdAt: room.createdAt, expiresAt: room.expiresAt, status: room.status,
  maxMembers: roomMemberLimit(room),
  deleteAt: room.lifecycle?.deleteAt || null,
  playbackPolicy: room.playbackPolicy || { autoNext: true }
})
const clientMember = (member) => {
  const copy = structuredClone(member)
  copy.remoteCount = remoteDeviceCount(member)
  delete copy.uid; delete copy.socketIds; delete copy.remoteSocketIds
  return copy
}
const clientRoom = (room) => {
  const copy = structuredClone(room)
  copy.maxMembers = roomMemberLimit(room)
  copy.playbackPolicy ||= { autoNext: true }
  delete copy.passwordHash
  for (const memberId of Object.keys(copy.members)) copy.members[memberId] = clientMember(room.members[memberId])
  return copy
}
const json = (res, status, body) => { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(body)) }
const readBody = async (req) => { const chunks = []; let size = 0; for await (const chunk of req) { size += chunk.length; if (size > 1_000_000) throw new Error('PAYLOAD_TOO_LARGE'); chunks.push(chunk) } return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}') }
const mediaAllowed = (value) => isAllowedMediaUrl(value, MEDIA_ALLOWED_HOSTS)
const redirectStatuses = new Set([301, 302, 303, 307, 308])
async function fetchAllowedMedia(sourceUrl, options = {}, maxRedirects = 5) {
  let currentUrl = sourceUrl
  for (let redirects = 0; redirects <= maxRedirects; redirects += 1) {
    if (!mediaAllowed(currentUrl)) throw Object.assign(new Error('Nguồn media không được cho phép.'), { statusCode: 403, code: 'MEDIA_HOST_DENIED' })
    const response = await fetch(currentUrl, { ...options, redirect: 'manual' })
    if (!redirectStatuses.has(response.status)) return { response, finalUrl: currentUrl }
    const location = response.headers.get('location')
    if (!location) return { response, finalUrl: currentUrl }
    currentUrl = new URL(location, currentUrl).href
  }
  throw Object.assign(new Error('Nguồn media chuyển hướng quá nhiều lần.'), { statusCode: 502, code: 'TOO_MANY_REDIRECTS' })
}
async function probeHlsSource(sourceUrl, timeoutMs = 5000) {
  if (!sourceUrl || !mediaAllowed(sourceUrl)) return { hlsReachable: false, errorCode: 'MEDIA_HOST_DENIED' }
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const { response, finalUrl } = await fetchAllowedMedia(sourceUrl, { method: 'GET', headers: { Range: 'bytes=0-1024' }, signal: controller.signal })
    const contentType = response.headers.get('content-type') || undefined
    const hlsReachable = response.ok && (contentType?.includes('mpegurl') || new URL(finalUrl).pathname.endsWith('.m3u8'))
    return { hlsReachable, contentType, errorCode: hlsReachable ? undefined : 'UPSTREAM_ERROR' }
  } catch (error) {
    return { hlsReachable: false, errorCode: error?.code || (error?.name === 'AbortError' ? 'UPSTREAM_TIMEOUT' : 'UPSTREAM_ERROR') }
  } finally {
    clearTimeout(timer)
  }
}
const proxyPath = (value) => `/api/media/proxy?url=${encodeURIComponent(value)}`
const rewriteHlsManifest = (manifest, sourceUrl) => manifest.split(/\r?\n/).map((line) => {
  if (!line) return line
  if (!line.startsWith('#')) return proxyPath(new URL(line, sourceUrl).href)
  return line.replace(/URI="([^"]+)"/g, (_match, uri) => `URI="${proxyPath(new URL(uri, sourceUrl).href)}"`)
}).join('\n')

const rateLimits = new Map()
function rateLimit(key, limit, windowMs) {
  const now = Date.now(); const values = (rateLimits.get(key) || []).filter((time) => now - time < windowMs)
  if (values.length >= limit) return false
  values.push(now); rateLimits.set(key, values); return true
}

async function closeRoom(roomId, reason = 'host_closed') {
  const room = await store.getRoom(roomId)
  if (!room) return false
  room.status = 'closing'
  if (adminDb) {
    try {
      const inviteSnapshot = await adminDb.ref('watchPartyInvites').orderByChild('roomId').equalTo(roomId).get()
      const inviteUpdates = {}
      inviteSnapshot.forEach((child) => { if (child.val()?.status === 'pending') { inviteUpdates[`${child.key}/status`] = reason === 'hard_expired' ? 'expired' : 'cancelled'; inviteUpdates[`${child.key}/updatedAt`] = Date.now() } })
      if (Object.keys(inviteUpdates).length) await adminDb.ref('watchPartyInvites').update(inviteUpdates)
    } catch (error) { log('invite_status_cleanup_failed', { roomId, error: error instanceof Error ? error.message : String(error) }) }
  }
  room.lifecycle = { ...(room.lifecycle || { hardExpiresAt: room.expiresAt }), closedAt: Date.now(), closeReason: reason }
  io.to(room.id).emit('room:closed', { code: reason.toUpperCase(), reason })
  await store.deleteRoom(room.id)
  await cinemaSeats.delete(room.id)
  io.in(room.id).disconnectSockets(true)
  await deleteVoiceRoom(room.id)
  clearTimeout(hostTimers.get(room.id)); hostTimers.delete(room.id)
  io.emit('room:list_changed')
  log('room_closed', { roomId: room.id, reason })
  return true
}

/** May this account invite that one? Friends both ways, nobody blocked, invites allowed. */
const friendInvite = async (actorUid, friendUid) => {
  const [actorFriendship, targetFriendship, actorBlock, targetBlock, actorProfile, targetProfile, targetSettings] = (await Promise.all([
    `friendships/${actorUid}/${friendUid}`, `friendships/${friendUid}/${actorUid}`, `blocks/${actorUid}/${friendUid}`, `blocks/${friendUid}/${actorUid}`, `publicProfiles/${actorUid}`, `publicProfiles/${friendUid}`, `users/${friendUid}/settings`,
  ].map((path) => adminDb.ref(path).get()))).map((snapshot) => snapshot.val())
  const refusal = !actorFriendship || !targetFriendship || actorBlock || targetBlock ? { code: 'FRIENDSHIP_REQUIRED', error: 'Bạn chỉ có thể mời bạn bè chưa chặn nhau.' }
    : targetProfile?.allowWatchPartyInvites === false ? { code: 'INVITES_DISABLED', error: 'Người bạn này đang tắt lời mời xem chung.' } : null
  return { actorProfile: actorProfile || {}, targetSettings: targetSettings || {}, refusal }
}

const sendInviteEmail = async (friendUid, settings, context, build) => {
  if (!mailConfigured) return { emailStatus: 'skipped', emailReason: 'not_configured' }
  if (settings.emailNotifications === false) return { emailStatus: 'skipped', emailReason: 'disabled' }
  try {
    const account = await adminAuth.getUser(friendUid)
    if (!account.email) return { emailStatus: 'skipped', emailReason: 'no_email' }
    if (!account.emailVerified) return { emailStatus: 'skipped', emailReason: 'unverified' }
    await emailDelivery.send({ to: account.email, ...build() })
    return { emailStatus: 'sent' }
  } catch (error) {
    if (String(error?.code || '').includes('user-not-found')) return { emailStatus: 'skipped', emailReason: 'no_email' }
    const emailReason = isFirebaseAdminFailure(error) ? 'firebase_admin' : mailProvider === 'resend' ? 'email_api_error' : 'smtp_error'
    log('invite_email_failed', { ...context, recipientUid: friendUid, provider: mailProvider || undefined, reason: emailReason, error: error instanceof Error ? error.message : String(error) })
    return { emailStatus: 'failed', emailReason }
  }
}

const server = http.createServer(async (req, res) => {
  const origin = req.headers.origin
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`)
  const requestId = String(req.headers['rndr-id'] || req.headers['cf-ray'] || id('request'))
  const requestStartedAt = Date.now()
  if (url.pathname.startsWith('/api/') && url.pathname !== '/api/media/proxy') {
    res.once('finish', () => log('http_request', {
      requestId,
      method: req.method,
      path: url.pathname,
      status: res.statusCode,
      durationMs: Date.now() - requestStartedAt,
      origin: origin || undefined,
    }))
  }
  if (origin && originAllowed(origin)) res.setHeader('Access-Control-Allow-Origin', origin)
  res.setHeader('Vary', 'Origin')
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization')
  if (req.method === 'OPTIONS') return res.writeHead(204).end()
  const ip = requestIp(req)
  try {
    if (url.pathname === '/health') return json(res, 200, { ok: true, cinema: { regular: 32, vip: 4, capacity: 36, vipMicrophone: true } })
    const disconnectUserMatch = url.pathname.match(/^\/internal\/admin\/users\/([^/]+)\/disconnect$/)
    if (req.method === 'POST' && disconnectUserMatch) {
      const configuredSecret = process.env.WATCH_PARTY_INTERNAL_ADMIN_SECRET || ''
      if (!configuredSecret || bearer(req) !== configuredSecret) return json(res, 403, { code: 'FORBIDDEN', error: 'Internal admin secret không hợp lệ.' })
      const uid = decodeURIComponent(disconnectUserMatch[1])
      let disconnected = 0
      for (const socket of io.sockets.sockets.values()) {
        if (socket.data.identity?.uid === uid) { socket.emit('account:disabled'); socket.disconnect(true); disconnected += 1 }
      }
      return json(res, 200, { ok: true, disconnected })
    }
    if (url.pathname === '/ready') {
      await store.ping()
      const [firebaseAuthHealthy, socialDatabaseHealthy, mailHealthy] = await Promise.all([
        firebaseAuthHealth(),
        socialDatabaseHealth(),
        mailHealth(),
      ])
      const runtimeFirebaseError = firebaseAdminError
        || (!firebaseAuthHealthy ? 'CREDENTIALS_UNAVAILABLE' : !socialDatabaseHealthy ? 'DATABASE_UNAVAILABLE' : null)
      return json(res, 200, {
        ok: true,
        store: redisClient ? 'redis' : 'memory',
        voiceConfigured,
        mailConfigured,
        mailProvider,
        mailHealthy,
        firebaseCredentialSource,
        firebaseAuthConfigured: Boolean(adminAuth && adminCredential),
        firebaseAuthHealthy,
        socialDatabaseConfigured: Boolean(adminDb),
        socialDatabaseHealthy,
        ...(runtimeFirebaseError ? { firebaseAdminError: runtimeFirebaseError } : {}),
      })
    }
    if (req.method === 'GET' && url.pathname === '/api/media/proxy') {
      const sourceUrl = url.searchParams.get('url') || ''
      if (!mediaAllowed(sourceUrl)) return json(res, 403, { code: 'MEDIA_HOST_DENIED', error: 'Nguồn media không được cho phép.' })
      // Generous: one viewer needs a segment every few seconds, this only stops bulk abuse.
      if (!(await store.allow(`proxy:${ip}`, 600, 60_000))) return json(res, 429, { code: 'RATE_LIMITED', error: 'Bạn tải video quá nhanh.' })
      const controller = new AbortController(); const timer = setTimeout(() => controller.abort(), 20_000)
      res.once('close', () => controller.abort())
      try {
        const headers = {}; if (req.headers.range) headers.Range = req.headers.range
        const { response: upstream, finalUrl } = await fetchAllowedMedia(sourceUrl, { headers, signal: controller.signal })
        if (!upstream.ok) return json(res, upstream.status, { code: 'UPSTREAM_ERROR', error: `Nguồn media trả về ${upstream.status}.` })
        const contentType = upstream.headers.get('content-type') || 'application/octet-stream'
        const isManifest = contentType.includes('mpegurl') || new URL(finalUrl).pathname.endsWith('.m3u8')
        res.statusCode = upstream.status
        res.setHeader('Content-Type', isManifest ? 'application/vnd.apple.mpegurl' : contentType)
        res.setHeader('Cache-Control', isManifest ? 'public, max-age=5' : 'public, max-age=3600')
        res.setHeader('Access-Control-Allow-Origin', origin && originAllowed(origin) ? origin : CLIENT_ORIGINS[0] || '*')
        const contentRange = upstream.headers.get('content-range'); if (contentRange) res.setHeader('Content-Range', contentRange)
        const acceptRanges = upstream.headers.get('accept-ranges'); if (acceptRanges) res.setHeader('Accept-Ranges', acceptRanges)
        if (isManifest) return res.end(rewriteHlsManifest(await upstream.text(), finalUrl))
        const length = upstream.headers.get('content-length')
        // fetch() decompresses, so an encoded upstream length would be wrong here.
        if (length && !upstream.headers.get('content-encoding')) res.setHeader('Content-Length', length)
        if (!upstream.body) return res.end()
        clearTimeout(timer) // the timeout covers the upstream response, not a slow viewer
        await pipeline(Readable.fromWeb(upstream.body), res).catch((error) => log('media_proxy_interrupted', { error: error.code || error.message }))
        return
      } finally { clearTimeout(timer) }
    }
    if (req.method === 'POST' && url.pathname === '/api/media/probe') {
      const input = z.object({ linkM3u8: z.string().url().optional(), linkEmbed: z.string().url().optional() }).parse(await readBody(req))
      const { hlsReachable, contentType, errorCode } = input.linkM3u8 ? await probeHlsSource(input.linkM3u8) : { hlsReachable: false, contentType: undefined, errorCode: undefined }
      const directAllowed = Boolean(input.linkM3u8 && mediaAllowed(input.linkM3u8))
      const fallbackAvailable = Boolean(input.linkEmbed)
      return json(res, 200, { hlsReachable, directAllowed, contentType, errorCode, fallbackAvailable, capability: directAllowed ? 'full' : fallbackAvailable ? 'limited' : 'unavailable' })
    }
    if (req.method === 'POST' && url.pathname === '/api/friends/lookup-email') {
      const authToken = bearer(req); if (!authToken) return json(res, 401, { code: 'AUTH_REQUIRED', error: 'Bạn cần đăng nhập để tìm bằng email.' })
      const actor = await verifyFirebaseToken(authToken)
      if (isAnonymousFirebaseActor(actor)) return json(res, 403, { code: 'ANONYMOUS_NOT_ALLOWED', error: 'Tài khoản ẩn danh không thể tìm bằng email.' })
      if (!adminDb) return json(res, 503, { code: 'SOCIAL_DATABASE_NOT_CONFIGURED', error: 'Dịch vụ tìm bạn chưa được cấu hình.' })
      const [uidAllowed, ipAllowed] = await Promise.all([
        store.allow(`email-lookup:${actor.uid}`, 10, 60_000),
        store.allow(`email-lookup-ip:${ip}`, 30, 60_000),
      ])
      if (!uidAllowed || !ipAllowed) return json(res, 429, { code: 'RATE_LIMITED', error: 'Bạn tìm bằng email quá nhiều lần. Hãy thử lại sau một phút.' })
      const { email } = emailLookupSchema.parse(await readBody(req))
      try {
        const account = await adminAuth.getUserByEmail(email)
        const profileSnapshot = await adminDb.ref(`publicProfiles/${account.uid}`).get()
        if (!profileSnapshot.exists()) return json(res, 200, { found: false })
        const profile = directoryProfile(profileSnapshot.val(), account.uid)
        return profile ? json(res, 200, { found: true, profile }) : json(res, 200, { found: false })
      } catch (error) {
        if (String(error?.code || '').includes('user-not-found')) return json(res, 200, { found: false })
        throw error
      }
    }
    if (req.method === 'POST' && url.pathname === '/api/friends/invite-movie') {
      const authToken = bearer(req); if (!authToken) return json(res, 401, { code: 'AUTH_REQUIRED', error: 'Bạn cần đăng nhập để mời bạn bè.' })
      const actor = await verifyFirebaseToken(authToken)
      if (isAnonymousFirebaseActor(actor)) return json(res, 403, { code: 'ANONYMOUS_NOT_ALLOWED', error: 'Tài khoản ẩn danh không gửi lời mời được.' })
      if (!adminDb) return json(res, 503, { code: 'SOCIAL_DATABASE_NOT_CONFIGURED', error: 'Dịch vụ lời mời chưa được cấu hình.' })
      const { friendUid, movie } = movieInviteSchema.parse(await readBody(req))
      if (friendUid === actor.uid) return json(res, 400, { code: 'INVALID_TARGET', error: 'Bạn không thể tự mời chính mình.' })
      const { actorProfile, targetSettings, refusal } = await friendInvite(actor.uid, friendUid)
      if (refusal) return json(res, 403, refusal)
      if (!(await store.allow(`movie-invite:${actor.uid}:${friendUid}:${movie.slug}`, 1, 60_000))) return json(res, 429, { code: 'DUPLICATE_INVITE', error: 'Bạn vừa mời người này xem phim này. Hãy đợi một phút.' })
      if (!(await store.allow(`movie-invite:${actor.uid}`, 20, 3_600_000))) return json(res, 429, { code: 'RATE_LIMITED', error: 'Bạn gửi quá nhiều lời mời. Hãy thử lại sau một giờ.' })
      const now = Date.now(); const inviteId = id('invite'); const actorName = actorProfile.displayName || 'Bạn của bạn'
      await adminDb.ref().update({
        [`notifications/${friendUid}/${inviteId}`]: { id: inviteId, type: 'movie_invite', actorUid: actor.uid, actorName, actorUsername: actorProfile.username || '', actorAvatar: actorProfile.avatar || null, movieSlug: movie.slug, movieTitle: movie.title, read: false, createdAt: now },
        ...directMessageUpdates(adminDb.ref('directMessages').push().key, actor.uid, friendUid, { text: `Mời bạn xem ${movie.title}`, at: now, movie: { slug: movie.slug, title: movie.title, poster: movie.poster || null } }),
      })
      const { emailStatus, emailReason } = await sendInviteEmail(friendUid, targetSettings, { inviteId }, () => buildWatchPartyInviteEmail({ actorName, movieTitle: movie.title, moviePosterUrl: movie.poster, joinUrl: `${APP_BASE_URL}/movie/${encodeURIComponent(movie.slug)}` }))
      return json(res, 200, { inviteId, inAppStatus: 'sent', emailStatus, ...(emailReason ? { emailReason } : {}) })
    }
    const inviteMatch = url.pathname.match(/^\/api\/rooms\/([A-Z0-9]{6})\/invites$/i)
    if (req.method === 'POST' && inviteMatch) {
      const authToken = bearer(req); if (!authToken) return json(res, 401, { code: 'AUTH_REQUIRED', error: 'Bạn cần đăng nhập để mời bạn bè.' })
      const actor = await verifyFirebaseToken(authToken)
      if (!adminDb) return json(res, 503, { code: 'SOCIAL_DATABASE_NOT_CONFIGURED', error: 'Dịch vụ lời mời chưa được cấu hình.' })
      const roomId = inviteMatch[1].toUpperCase(); const room = await store.getRoom(roomId)
      if (!room) return json(res, 404, { code: 'ROOM_NOT_FOUND', error: 'Phòng không tồn tại hoặc đã hết hạn.' })
      const actorMember = findEligibleInvitingMember(room, actor.uid)
      if (!actorMember) return json(res, 403, { code: 'ROOM_MEMBER_REQUIRED', error: 'Bạn cần tham gia phòng bằng tài khoản để gửi lời mời.' })
      const { friendUid } = roomInviteSchema.parse(await readBody(req))
      if (friendUid === actor.uid) return json(res, 400, { code: 'INVALID_TARGET', error: 'Bạn không thể tự mời chính mình.' })
      if (!(await store.allow(`room-invite:${actor.uid}:${friendUid}:${roomId}`, 1, 60_000))) return json(res, 429, { code: 'DUPLICATE_INVITE', error: 'Bạn vừa mời người này. Hãy đợi một phút trước khi gửi lại.' })
      const { actorProfile, targetSettings, refusal } = await friendInvite(actor.uid, friendUid)
      if (refusal) return json(res, 403, refusal)
      const now = Date.now(); const inviteId = id('invite'); const notificationId = id('notification')
      const movieTitle = room.movie.title
      const updates = {
        [`watchPartyInvites/${inviteId}`]: { id: inviteId, roomId, inviterUid: actor.uid, recipientUid: friendUid, movieSlug: room.movie.slug, movieTitle, status: 'pending', createdAt: now, expiresAt: room.expiresAt },
        [`notifications/${friendUid}/${notificationId}`]: { id: notificationId, inviteId, type: 'watch_party_invite', actorUid: actor.uid, actorName: actorProfile.displayName || actorMember.displayName, actorUsername: actorProfile.username || '', actorAvatar: actorProfile.avatar || null, roomId, movieSlug: room.movie.slug, movieTitle, expiresAt: room.expiresAt, read: false, createdAt: now },
        ...directMessageUpdates(adminDb.ref('directMessages').push().key, actor.uid, friendUid, { text: `Rủ bạn xem chung ${movieTitle}`, at: now, roomId, expiresAt: room.expiresAt, movie: { slug: room.movie.slug, title: movieTitle, poster: room.movie.poster || null } }),
      }
      await adminDb.ref().update(updates)
      const { emailStatus, emailReason } = await sendInviteEmail(friendUid, targetSettings, { roomId, inviteId }, () => buildWatchPartyInviteEmail({
        actorName: actorProfile.displayName || actorMember.displayName,
        movieTitle,
        movieOriginalTitle: room.movie.originalTitle,
        moviePosterUrl: room.movie.poster,
        movieYear: room.movie.year,
        movieDuration: room.movie.duration,
        movieType: room.movie.type,
        movieGenres: room.movie.genres,
        movieQuality: room.movie.quality,
        movieLanguage: room.movie.language,
        movieRating: room.movie.rating,
        roomId,
        joinUrl: `${APP_BASE_URL}/watch-party/${roomId}`,
        expiresAt: room.expiresAt,
      }))
      try {
        await adminDb.ref(`watchPartyInvites/${inviteId}`).update({ emailStatus, emailReason: emailReason || null, emailUpdatedAt: Date.now() })
      } catch (error) {
        log('invite_email_status_persist_failed', { roomId, inviteId, error: error instanceof Error ? error.message : String(error) })
      }
      return json(res, 200, { inviteId, inAppStatus: 'sent', emailStatus, ...(emailReason ? { emailReason } : {}) })
    }
    const voiceTokenMatch = url.pathname.match(/^\/api\/rooms\/([A-Z0-9]{6})\/voice-token$/i)
    if (req.method === 'POST' && voiceTokenMatch) {
      if (!voiceConfigured) return json(res, 503, { code: 'VOICE_NOT_CONFIGURED', error: 'Dịch vụ voice chưa được cấu hình.' })
      const roomToken = bearer(req)
      if (!roomToken) return json(res, 401, { code: 'UNAUTHORIZED', error: 'Thiếu token phòng.' })
      let claims
      try { claims = verifyToken(roomToken) } catch { return json(res, 401, { code: 'UNAUTHORIZED', error: 'Token phòng không hợp lệ hoặc đã hết hạn.' }) }
      const roomId = voiceTokenMatch[1].toUpperCase()
      if (claims.roomId !== roomId) return json(res, 403, { code: 'ROOM_MISMATCH', error: 'Token không thuộc phòng này.' })
      const room = await store.getRoom(roomId); const member = room?.members?.[claims.memberId]
      if (!room || !member) return json(res, 404, { code: 'ROOM_NOT_FOUND', error: 'Phòng hoặc thành viên không còn tồn tại.' })
      if (isRoomRestricted(await governance.read(room.id), member)) return json(res, 403, { code: 'ROOM_RESTRICTED', error: 'Phiên phòng đã bị thu hồi.' })
      if (!room.voiceEnabled) return json(res, 403, { code: 'VOICE_DISABLED', error: 'Host chưa bật voice cho phòng.' })
      const { plan: memberPlan, changed: memberPlanChanged } = await refreshMemberPlan(member)
      if (memberPlanChanged) await withRoomLock(roomId, async () => {
        const latest = await store.getRoom(roomId); if (!latest?.members[member.memberId]) return
        latest.members[member.memberId].accountPlan = memberPlan; await store.setRoom(latest)
      })
      if (!member.connected || claims.deviceRole === 'remote') return json(res, 403, { code: 'SCREEN_ONLY', error: 'Hãy tham gia phòng trên thiết bị xem phim.' })
      if (!(await store.allow(`voice-token:${member.memberId}`, 10, 60_000))) return json(res, 429, { code: 'RATE_LIMITED', error: 'Bạn yêu cầu kết nối voice quá nhanh.' })
      try {
        const participantToken = await createVoiceToken(room, member)
        return json(res, 200, { serverUrl: LIVEKIT_URL, participantToken })
      } catch (error) {
        log('voice_token_error', { roomId, memberId: member.memberId, error: error instanceof Error ? error.message : String(error) })
        return json(res, 502, { code: 'VOICE_TOKEN_FAILED', error: 'Không thể tạo quyền truy cập LiveKit.' })
      }
    }
    const remotePairMatch = url.pathname.match(/^\/api\/rooms\/([A-Z0-9]{6})\/remote\/pair$/i)
    if (req.method === 'POST' && remotePairMatch) {
      const roomId = remotePairMatch[1].toUpperCase()
      if (!(await store.allow(`remote-pair:${ip}`, 10, 60_000))) return json(res, 429, { code: 'RATE_LIMITED', error: 'Bạn nhập mã ghép nối quá nhiều lần. Hãy thử lại sau một phút.' })
      const account = await verifyFirebaseToken(bearer(req) || '')
      const { pairingCode } = remotePairSchema.strict().parse(await readBody(req))
      const record = await store.consumePairing(pairingCode, roomId, account.uid)
      if (!isPairingUsable(record, roomId, Date.now())) return json(res, 404, { code: 'PAIRING_INVALID', error: 'Mã ghép nối không đúng hoặc đã hết hạn.' })
      const room = await store.getRoom(roomId); const member = room?.members?.[record.memberId]
      if (!room || !member || room.expiresAt <= Date.now() || ['closing', 'closed'].includes(room.status)) return json(res, 404, { code: 'ROOM_NOT_FOUND', error: 'Phòng không còn tồn tại.' })
      if (member.uid !== account.uid || !record.screenId || isRoomRestricted(await governance.read(roomId), member)) return json(res, 403, { code: 'ROOM_RESTRICTED', error: 'Phiên ghép nối không còn hợp lệ.' })
      await authorizeRemoteAccess(member, getAccountPlan)
      log('remote_paired', { roomId, memberId: member.memberId })
      return json(res, 200, { roomToken: signToken(room, member, 'remote', record.screenId), member: clientMember(member), room: publicRoom(room), expiresAt: room.expiresAt })
    }
    if (req.method === 'GET' && url.pathname === '/api/users/me/active-room') {
      const authToken = bearer(req); if (!authToken) return json(res, 401, { code: 'AUTH_REQUIRED', error: 'Bạn cần đăng nhập.' })
      const owner = await verifyFirebaseToken(authToken); const activeRoom = await store.getActiveRoomByOwner(owner.uid)
      return json(res, 200, { room: activeRoom ? publicRoom(activeRoom) : null })
    }
    const closeMatch = url.pathname.match(/^\/api\/rooms\/([A-Z0-9]{6})$/i)
    if (req.method === 'DELETE' && closeMatch) {
      const authToken = bearer(req); if (!authToken) return json(res, 401, { code: 'AUTH_REQUIRED', error: 'Bạn cần đăng nhập.' })
      const owner = await verifyFirebaseToken(authToken); const room = await store.getRoom(closeMatch[1].toUpperCase())
      if (!room) return json(res, 404, { code: 'ROOM_NOT_FOUND', error: 'Phòng không còn tồn tại.' })
      if (room.ownerUid !== owner.uid) return json(res, 403, { code: 'NOT_OWNER', error: 'Chỉ chủ phòng mới có thể kết thúc phòng.' })
      await closeRoom(room.id, 'host_closed'); return json(res, 200, { ok: true })
    }
    if (req.method === 'POST' && url.pathname === '/api/rooms') {
      const authToken = bearer(req)
      if (!authToken) return json(res, 401, { code: 'AUTH_REQUIRED', error: 'Bạn cần đăng nhập Google để tạo phòng.' })
      const owner = await verifyFirebaseToken(authToken)
      const ownerPlan = await getAccountPlan(owner.uid)
      const ownerCapabilities = planCapabilities[ownerPlan]
      if (!ownerCapabilities.canCreateRoom) return json(res, 403, { code: 'PLAN_REQUIRED', error: 'CinePass Plus hoặc CinePass Ultra mới có thể tạo phòng xem chung.' })
      if (!(await store.allow(`create:${ip}`, 5, 600_000))) return json(res, 429, { code: 'RATE_LIMITED', error: 'Bạn đã tạo quá nhiều phòng.' })
      const input = createRoomSchema.parse(await readBody(req))
      if (!ownerCapabilities.accessModes.includes(input.accessMode)) return json(res, 403, { code: 'ACCESS_MODE_LOCKED', error: 'CinePass Plus chỉ tạo phòng bằng link. Nâng lên CinePass Ultra để mở phòng công khai hoặc có mật khẩu.' })
      const previousRoom = await store.getActiveRoomByOwner(owner.uid)
      if (previousRoom) {
        const replacementConfirmed = input.replaceActiveRoom && input.expectedActiveRoomId?.toUpperCase() === previousRoom.id
        if (!replacementConfirmed) return json(res, 409, { code: 'ACTIVE_ROOM_EXISTS', error: 'Bạn đang có một phòng hoạt động.', activeRoom: publicRoom(previousRoom) })
        await closeRoom(previousRoom.id, 'replaced')
      }
      let code = roomCode(); while (await store.getRoom(code)) code = roomCode()
      const now = Date.now(); const memberId = id('member'); const initial = input.movie.episodes.find((episode) => episode.id === input.initialEpisodeId) || input.movie.episodes.find((episode) => episode.linkM3u8)
      if (!initial?.linkM3u8) return json(res, 400, { code: 'HLS_REQUIRED', error: 'Xem chung cần ít nhất một nguồn HLS để đồng bộ chính xác.' })
      const deniedEpisode = findDeniedMediaEpisode(input.movie.episodes, MEDIA_ALLOWED_HOSTS)
      if (deniedEpisode) return json(res, 400, { code: 'MEDIA_HOST_DENIED', error: 'Host HLS chưa được máy chủ cho phép.' })
      const displayName = String(owner.name || owner.email?.split('@')[0] || 'Host').trim().slice(0, 30)
      const member = { memberId, displayName, role: 'host', uid: owner.uid, accountPlan: ownerPlan, avatar: owner.picture, isAnonymous: false, joinedAt: now, lastSeenAt: now, connected: false, socketIds: [] }
      const room = { id: code, roomName: input.roomName || input.movie.title, accessMode: input.accessMode, maxMembers: Math.min(ownerCapabilities.maxMembers, MAX_ROOM_MEMBERS), ownerPlan, passwordHash: input.accessMode === 'password' ? await hashRoomPassword(input.password) : undefined, syncCapability: sourceCapability(initial) === 'full' ? 'full' : 'limited', ownerUid: owner.uid, ownerDisplayName: displayName, ownerAvatar: owner.picture, movie: { ...input.movie, episodes: input.movie.episodes.map((episode) => ({ ...episode, capability: sourceCapability(episode) })) },
        playback: { episodeId: initial.id, currentTime: 0, isPlaying: false, revision: 0, serverUpdatedAt: now, updatedBy: memberId, action: 'pause' },
        members: { [memberId]: member }, messages: [], hostMemberId: memberId, controlMode: 'host_only', voiceEnabled: false,
        playbackPolicy: input.playbackPolicy || { autoNext: true }, createdAt: now, expiresAt: now + ROOM_TTL_SECONDS * 1000, status: 'empty_grace', emptySince: now,
        lifecycle: { emptySince: now, deleteAt: now + EMPTY_ROOM_TTL_SECONDS * 1000, hardExpiresAt: now + ROOM_TTL_SECONDS * 1000 } }
      await store.setRoom(room); log('room_created', { roomId: room.id, accessMode: room.accessMode, ownerUid: owner.uid })
      return json(res, 201, { roomId: room.id, roomToken: signToken(room, member), member, room: publicRoom(room), expiresAt: room.expiresAt })
    }
    const joinMatch = url.pathname.match(/^\/api\/rooms\/([A-Z0-9]{6})\/join$/i)
    if (req.method === 'POST' && joinMatch) {
      const roomId = joinMatch[1].toUpperCase(); if (!(await store.allow(`join:${ip}:${roomId}`, 20, 60_000))) return json(res, 429, { code: 'RATE_LIMITED', error: 'Bạn thao tác quá nhanh.' })
      const input = joinRoomSchema.parse(await readBody(req)); const room = await store.getRoom(roomId)
      if (room?.accessMode === 'password' && !(await store.allow(`password:${ip}:${roomId}`, 5, 60_000))) return json(res, 429, { code: 'PASSWORD_RATE_LIMITED', error: 'Bạn nhập sai quá nhiều lần. Hãy thử lại sau một phút.' })
      if (room?.accessMode === 'password' && !(await verifyRoomPassword(input.password || '', room.passwordHash))) return json(res, 403, { code: 'WRONG_PASSWORD', error: 'Mật khẩu phòng không đúng.' })
      if (!room) return json(res, 404, { code: 'ROOM_NOT_FOUND', error: 'Phòng không tồn tại hoặc đã hết hạn.' })
      if (Object.keys(room.members).length >= roomMemberLimit(room)) return json(res, 409, { code: 'ROOM_FULL', error: 'Phòng đã đủ người theo giới hạn gói của host.' })
      const account = await verifyFirebaseToken(input.firebaseIdToken)
      if ((await governance.read(roomId)).bans[account.uid]) return json(res, 403, { code: 'ROOM_BANNED', error: 'Bạn đã bị chặn khỏi phòng này.' })
      const accountPlan = await getAccountPlan(account.uid)
      const joiningEpisode = room.movie.episodes.find((episode) => episode.id === room.playback.episodeId) || room.movie.episodes[0]
      await claimNormalWatchAccess(account.uid, accountPlan, room.movie.slug, joiningEpisode?.slug || joiningEpisode?.id || 'episode-0')
      const now = Date.now(); const member = { memberId: id('member'), displayName: input.displayName, role: 'viewer', uid: account?.uid, accountPlan, avatar: input.anonymous ? undefined : account?.picture, isAnonymous: input.anonymous, joinedAt: now, lastSeenAt: now, connected: false, socketIds: [] }
      const joined = await withRoomLock(roomId, async () => {
        const latest = await store.getRoom(roomId)
        if (!latest) return { status: 404, code: 'ROOM_NOT_FOUND', error: 'Phòng không tồn tại hoặc đã hết hạn.' }
        if (Object.keys(latest.members).length >= roomMemberLimit(latest)) return { status: 409, code: 'ROOM_FULL', error: 'Phòng đã đủ người theo giới hạn gói của host.' }
        latest.members[member.memberId] = member; await store.setRoom(latest)
        return { room: latest }
      })
      if (!joined.room) return json(res, joined.status, { code: joined.code, error: joined.error })
      if (adminDb) {
        try {
          const inviteSnapshot = await adminDb.ref('watchPartyInvites').orderByChild('recipientUid').equalTo(account.uid).get()
          const inviteUpdates = {}
          inviteSnapshot.forEach((child) => { const invite = child.val(); if (invite?.roomId === roomId && invite?.status === 'pending') { inviteUpdates[`${child.key}/status`] = 'accepted'; inviteUpdates[`${child.key}/acceptedAt`] = now; inviteUpdates[`${child.key}/updatedAt`] = now } })
          if (Object.keys(inviteUpdates).length) await adminDb.ref('watchPartyInvites').update(inviteUpdates)
        } catch (error) { log('invite_accept_update_failed', { roomId, recipientUid: account.uid, error: error instanceof Error ? error.message : String(error) }) }
      }
      return json(res, 201, { roomToken: signToken(joined.room, member), member, room: publicRoom(joined.room), expiresAt: joined.room.expiresAt })
    }
    const reclaimMatch = url.pathname.match(/^\/api\/rooms\/([A-Z0-9]{6})\/reclaim-host$/i)
    if (req.method === 'POST' && reclaimMatch) {
      const authToken = bearer(req); if (!authToken) return json(res, 401, { code: 'AUTH_REQUIRED', error: 'Bạn cần đăng nhập lại.' })
      const owner = await verifyFirebaseToken(authToken); const reclaimId = reclaimMatch[1].toUpperCase()
      return withRoomLock(reclaimId, async () => {
      const room = await store.getRoom(reclaimId)
      if (!room) return json(res, 404, { code: 'ROOM_NOT_FOUND', error: 'Phòng không tồn tại hoặc đã hết hạn.' })
      if (room.ownerUid !== owner.uid) return json(res, 403, { code: 'NOT_OWNER', error: 'Tài khoản này không phải chủ phòng.' })
      const member = Object.values(room.members).find((item) => item.uid === owner.uid)
      if (!member) return json(res, 409, { code: 'OWNER_NOT_JOINED', error: 'Hãy tham gia phòng trước khi lấy lại quyền host.' })
      const currentHost = room.members[room.hostMemberId]
      if (currentHost) currentHost.role = 'viewer'
      member.role = 'host'; room.hostMemberId = member.memberId; room.status = 'active'; room.playback.revision += 1
      await store.setRoom(room); io.to(room.id).emit('host:changed', { hostMemberId: member.memberId, room: clientRoom(room) })
      return json(res, 200, { ok: true, roomToken: signToken(room, member) })
      })
    }
    const previewMatch = url.pathname.match(/^\/api\/rooms\/([A-Z0-9]{6})\/preview$/i)
    if (req.method === 'GET' && previewMatch) { const room = await store.getRoom(previewMatch[1].toUpperCase()); return room ? json(res, 200, publicRoom(room)) : json(res, 404, { code: 'ROOM_NOT_FOUND', error: 'Phòng không tồn tại hoặc đã hết hạn.' }) }
    if (req.method === 'GET' && url.pathname === '/api/rooms') {
      const search = (url.searchParams.get('search') || '').toLowerCase(); const limit = Math.min(24, Math.max(1, Number(url.searchParams.get('limit') || 12)))
      let rooms = (await store.listRooms()).filter((room) => !search || room.roomName.toLowerCase().includes(search) || room.movie.title.toLowerCase().includes(search))
      rooms.sort((a, b) => publicRoom(b).userCount - publicRoom(a).userCount || b.createdAt - a.createdAt)
      return json(res, 200, { rooms: rooms.slice(0, limit).map(publicRoom), nextCursor: null })
    }
    return json(res, 404, { code: 'NOT_FOUND', error: 'Không tìm thấy tài nguyên.' })
  } catch (error) {
    const validation = error instanceof z.ZodError
    const adminFailure = !validation && isFirebaseAdminFailure(error)
    log('http_error', { path: url.pathname, code: adminFailure ? 'FIREBASE_ADMIN_UNAVAILABLE' : error?.code, error: validation ? 'VALIDATION_ERROR' : error.message })
    const status = validation ? 400 : adminFailure ? 503 : error.statusCode || (error.message === 'PAYLOAD_TOO_LARGE' ? 413 : 500)
    return json(res, status, {
      code: validation ? 'VALIDATION_ERROR' : adminFailure ? 'FIREBASE_ADMIN_UNAVAILABLE' : error.code || 'INTERNAL_ERROR',
      error: validation ? 'Dữ liệu không hợp lệ.' : adminFailure ? 'Firebase Admin trên máy chủ chưa có credential hợp lệ.' : error.statusCode ? error.message : 'Máy chủ gặp sự cố.',
    })
  }
})

const io = new Server(server, {
  cors: { origin: corsOrigin, methods: ['GET', 'POST'] },
  allowRequest: (request, callback) => callback(null, originAllowed(request.headers.origin)),
  transports: ['websocket', 'polling'],
})
if (redisClient) { const sub = redisClient.duplicate(); await sub.connect(); io.adapter(createAdapter(redisClient, sub)) }
registerKaraoke(io, { verifyFirebaseToken, getAccountPlan, livekit: livekitRooms, credentials: { url: LIVEKIT_URL, key: LIVEKIT_API_KEY, secret: LIVEKIT_API_SECRET } })

io.use(async (socket, next) => {
  try {
    const claims = verifyToken(socket.handshake.auth?.roomToken || '')
    const room = await store.getRoom(claims.roomId); const member = room?.members?.[claims.memberId]
    if (!room || !member) return next(new Error('UNAUTHORIZED'))
    if (isRoomRestricted(await governance.read(room.id), member)) return next(new Error('ROOM_RESTRICTED'))
    if (member.uid) {
      const firebaseActor = await verifyFirebaseToken(socket.handshake.auth?.firebaseIdToken || '')
      if (firebaseActor.uid !== member.uid) return next(new Error('UNAUTHORIZED'))
    }
    if (room.expiresAt <= Date.now() || ['closing', 'closed'].includes(room.status)) return next(new Error('ROOM_NOT_FOUND'))
    const remote = claims.deviceRole === 'remote'
    const screenId = remote ? claims.screenId : socket.handshake.auth?.screenId
    if (remote && (typeof screenId !== 'string' || !/^[a-f0-9-]{36}$/.test(screenId))) return next(new Error('PAIRING_EXPIRED'))
    if (remote) await authorizeRemoteAccess(member, getAccountPlan)
    socket.data.identity = { roomId: room.id, memberId: member.memberId, uid: member.uid || null, deviceRole: remote ? 'remote' : 'screen',
      screenId: typeof screenId === 'string' && /^[a-f0-9-]{36}$/.test(screenId) ? screenId : null, expiresAt: claims.exp * 1000 }; next()
  } catch (error) { next(new Error(['REMOTE_PLAN_REQUIRED', 'SCREEN_OFFLINE'].includes(error.code) ? error.code : 'UNAUTHORIZED')) }
})

const hostTimers = new Map()
async function saveAndBroadcast(room, event = 'room:snapshot') { await store.setRoom(room); io.to(room.id).emit(event, clientRoom(room)); io.emit('room:list_changed') }
async function transferHost(roomId) {
  const room = await store.getRoom(roomId); if (!room || !['host_reconnecting', 'empty_grace'].includes(room.status)) return
  const successor = chooseHostSuccessor(room.members, room.hostMemberId)
  if (!successor) {
    const previous = clearRoomHost(room)
    clearTimeout(hostTimers.get(roomId)); hostTimers.delete(roomId)
    await store.setRoom(room)
    io.to(room.id).emit('host:changed', { previousHostMemberId: previous, hostMemberId: '', room: clientRoom(room) })
    log('room_became_hostless', { roomId })
    return
  }
  const previous = clearRoomHost(room); successor.role = 'host'; room.hostMemberId = successor.memberId; room.status = 'active'; room.hostReconnectDeadline = null; room.playback.revision += 1
  clearTimeout(hostTimers.get(roomId)); hostTimers.delete(roomId)
  await store.setRoom(room); io.to(room.id).emit('host:changed', { previousHostMemberId: previous, hostMemberId: room.hostMemberId, room: clientRoom(room) }); log('host_transferred', { roomId, hostMemberId: room.hostMemberId })
}

io.on('connection', (socket) => {
  const { roomId, memberId, deviceRole } = socket.data.identity
  const isRemote = deviceRole === 'remote'
  const onRoom = (event, handler) => socket.on(event, (...args) => withRoomLock(roomId, () => handler(...args))
    .catch((error) => log('room_event_failed', { roomId, memberId, event, error: error instanceof Error ? error.message : String(error) })))
  void withRoomLock(roomId, async () => {
  const room = await store.getRoom(roomId); if (!room?.members[memberId]) return socket.disconnect(true)
  const connectingMember = room.members[memberId]
  if (connectingMember?.uid) connectingMember.accountPlan = await getAccountPlan(connectingMember.uid).catch(() => 'normal')

  // A paired handset rides on its member's identity but never counts as presence:
  // it joins the fan-out channels, then only relays commands to its own screen.
  if (isRemote) {
    const handsetMember = room.members[memberId]
    attachDeviceSocket(handsetMember, socket.id, 'remote'); handsetMember.lastSeenAt = Date.now()
    socket.join(roomId); socket.join(`${roomId}:${memberId}`)
    socket.join(remoteHandsetChannel(roomId, memberId, socket.data.identity.screenId))
    await store.setRoom(room)
    socket.emit('room:snapshot', clientRoom(room))
    socket.to(`${roomId}:${memberId}`).emit('remote:attached', { remoteCount: remoteDeviceCount(handsetMember) })
    log('remote_attached', { roomId, memberId, remoteCount: remoteDeviceCount(handsetMember) })
  } else {
    const wasEmptyRoom = room.status === 'empty_grace' || connectedMemberCount(room) === 0
    const member = room.members[memberId]; attachDeviceSocket(member, socket.id, 'screen'); member.lastSeenAt = Date.now(); markRoomOccupied(room)
    const currentHost = room.members[room.hostMemberId]
    const claimedHost = (!room.hostMemberId || (wasEmptyRoom && !currentHost?.connected)) && claimVacantHost(room, memberId)
    if (claimedHost) { clearTimeout(hostTimers.get(roomId)); hostTimers.delete(roomId) }
    if (memberId === room.hostMemberId && room.status === 'host_reconnecting') { room.status = 'active'; room.hostReconnectDeadline = null; clearTimeout(hostTimers.get(roomId)); hostTimers.delete(roomId); log('host_resumed', { roomId }) }
    socket.join(roomId); socket.join(`${roomId}:${memberId}`); await store.setRoom(room); socket.emit('room:snapshot', clientRoom(room)); socket.to(roomId).emit('room:member_joined', clientMember(member)); io.emit('room:list_changed')
    if (claimedHost) { io.to(roomId).emit('host:changed', { previousHostMemberId: '', hostMemberId: memberId, room: clientRoom(room) }); log('host_claimed', { roomId, hostMemberId: memberId }) }
  }

  if (!isRemote && socket.data.identity.screenId) socket.join(remoteScreenChannel(roomId, memberId, socket.data.identity.screenId))
  }).catch((error) => { log('room_connect_failed', { roomId, memberId, error: error instanceof Error ? error.message : String(error) }); socket.disconnect(true) })
  registerRemoteHandlers(socket, { io, store, governance, getAccountPlan })
  registerCharacterHandler(socket, { io, store, characters })
  registerThemeHandlers(socket, { io, store, themes, getAccountPlan })
  registerGovernanceHandlers(socket, { io, store, governance, getAccountPlan,
    refreshGuests: refreshRoomGuests,
    revokeMic: async (id, member) => {
      // Provider revocation works across workers, not only the local publisher map.
      if (!livekitRooms) return
      try { await livekitRooms.updateParticipant(id, member, { permission: { canPublish: false, canPublishData: false, canSubscribe: true } }) }
      catch (error) { if (!['not_found', '404'].includes(String(error?.code || '').toLowerCase()) && error?.status !== 404) throw error }
    },
    removeMember: async (current, person) => {
      io.to(`${current.id}:${person.memberId}`).emit('room:removed', { reason: 'moderation' })
      io.in(`${current.id}:${person.memberId}`).disconnectSockets(true)
      await cinemaSeats.update(current, 'release', person.memberId)
      if (livekitRooms) {
        try { await livekitRooms.removeParticipant(current.id, person.memberId) }
        catch (error) { if (!['not_found', '404'].includes(String(error?.code || '').toLowerCase()) && error?.status !== 404) throw error }
      }
    },
  })
  socket.use(async (packet, next) => {
    try {
      if (isRemote && (!REMOTE_EVENTS.has(packet[0]) || socket.data.identity.expiresAt <= Date.now())) {
        const ack = packet.at(-1); if (typeof ack === 'function') ack({ ok: false, code: socket.data.identity.expiresAt <= Date.now() ? 'PAIRING_EXPIRED' : 'SCREEN_ONLY' }); return
      }
      const current = await store.getRoom(roomId), person = current?.members?.[memberId]
      const state = await governance.read(roomId)
      if (!current || current.expiresAt <= Date.now() || isRoomRestricted(state, person)) {
        socket.emit('room:removed', { reason: 'moderation' }); socket.disconnect(true); return
      }
      const code = packet[0] === 'chat:send' && state.muted[person.uid] ? 'CHAT_MUTED'
        : packet[0] === 'voice:microphone' && state.micRevoked[person.uid] ? 'MIC_REVOKED' : null
      if (code) { const ack = packet.at(-1); if (typeof ack === 'function') ack({ ok: false, code }); return }
      next()
    } catch { const ack = packet.at(-1); if (typeof ack === 'function') ack({ ok: false, code: 'GOVERNANCE_UNAVAILABLE' }) }
  })
  socket.on('room:resume', async (ack) => { const fresh = await store.getRoom(roomId); ack?.({ ok: Boolean(fresh), room: fresh ? clientRoom(fresh) : null }); if (fresh) socket.emit('room:snapshot', clientRoom(fresh)) })
  onRoom('cinema:sync', async (_payload, ack) => {
    try {
      const fresh = await store.getRoom(roomId)
      if (!fresh?.members[memberId] || ['closing', 'closed'].includes(fresh.status)) return ack?.({ ok: false, code: 'ROOM_NOT_FOUND' })
      const member = fresh.members[memberId]
      const plan = await refreshMemberPlan(member)
      await refreshRoomGuests(fresh)
      if (plan.changed) { await store.setRoom(fresh); io.to(roomId).emit('room:member_joined', clientMember(member)) }
      const result = await cinemaSeats.update(fresh, isRemote ? 'read' : 'renew', memberId)
      io.to(roomId).emit('cinema:seats', result.snapshot)
      ack?.(result)
    } catch { ack?.({ ok: false, code: 'SEAT_SERVICE_UNAVAILABLE' }) }
  })
  socket.on('cinema:claim', (payload, ack) => withCinemaMemberLock(roomId, memberId, () => withRoomLock(roomId, async () => {
    try {
      if (isRemote) return ack?.({ ok: false, code: 'SCREEN_ONLY' })
      const fresh = await store.getRoom(roomId)
      if (!fresh?.members[memberId]?.connected || ['closing', 'closed'].includes(fresh.status)) return ack?.({ ok: false, code: 'ROOM_NOT_FOUND' })
      if (typeof payload?.seatId !== 'string' || payload.seatId.length > 3) return ack?.({ ok: false, code: 'INVALID_SEAT' })
      if (!(await store.allow(`cinema:${memberId}`, 8, 5000))) return ack?.({ ok: false, code: 'RATE_LIMITED' })
      const member = fresh.members[memberId]
      const plan = await refreshMemberPlan(member)
      await refreshRoomGuests(fresh)
      if (plan.changed) { await store.setRoom(fresh); io.to(roomId).emit('room:member_joined', clientMember(member)) }
      if (isVipSeat(payload.seatId) && !getPlanCapabilities(plan.plan).cinema.vipSeats && !(member.guestPassExpiresAt > Date.now())) return ack?.({ ok: false, code: 'ULTRA_REQUIRED' })
      if (!isVipSeat(payload.seatId)) await revokeCinemaMic(roomId, memberId)
      const result = await cinemaSeats.update(fresh, 'claim', memberId, payload.seatId)
      io.to(roomId).emit('cinema:seats', result.snapshot)
      ack?.(result)
    } catch { ack?.({ ok: false, code: 'SEAT_SERVICE_UNAVAILABLE' }) }
  })))
  socket.on('sync:request', async (payload, ack) => { const fresh = await store.getRoom(roomId); const response = { serverTime: Date.now(), clientSentAt: payload?.clientSentAt, playback: fresh?.playback }; ack?.(response); socket.emit('sync:pong', response) })
  onRoom('heartbeat:user', async () => { const fresh = await store.getRoom(roomId); if (fresh?.members[memberId]) { fresh.members[memberId].lastSeenAt = Date.now(); if (!isRemote) fresh.members[memberId].connected = true; await store.setRoom(fresh) } })
  onRoom('playback:update', async (payload, ack) => {
    const parsed = playbackSchema.safeParse(payload); const fresh = await store.getRoom(roomId)
    // Handsets steer playback through remote:command so the screen stays the single
    // source of truth for what its <video> element is actually doing.
    if (isRemote) return ack?.({ ok: false, code: 'SCREEN_ONLY' })
    if (!parsed.success) return ack?.({ ok: false, code: 'VALIDATION_ERROR' })
    if (!fresh || fresh.status !== 'active' || !(await mayControlPlayback(fresh, memberId, governance, getAccountPlan))) { log('playback_rejected', { roomId, memberId }); return ack?.({ ok: false, code: 'HOST_ONLY' }) }
    if (parsed.data.episodeId !== fresh.playback.episodeId) return ack?.({ ok: false, code: 'EPISODE_CHANGED' })
    if (!(await store.allow(`playback:${memberId}`, 10, 1000))) return ack?.({ ok: false, code: 'RATE_LIMITED' })
    if (!(await store.dedupeEvent(roomId, parsed.data.clientEventId))) return ack?.({ ok: true, duplicate: true, revision: fresh.playback.revision })
    if (!fresh.movie.episodes.some((episode) => episode.id === parsed.data.episodeId)) return ack?.({ ok: false, code: 'EPISODE_NOT_FOUND' })
    fresh.playback = { ...parsed.data, revision: fresh.playback.revision + 1, serverUpdatedAt: Date.now(), updatedBy: memberId }; delete fresh.playback.clientEventId
    await store.setRoom(fresh); io.to(roomId).emit('playback:sync', fresh.playback); ack?.({ ok: true, revision: fresh.playback.revision, serverUpdatedAt: fresh.playback.serverUpdatedAt })
  })
  onRoom('episode:change', async (payload, ack) => {
    const parsed = episodeChangeSchema.safeParse(payload); const fresh = await store.getRoom(roomId)
    if (!parsed.success) return ack?.({ ok: false, code: 'VALIDATION_ERROR' })
    if (isRemote || !fresh || fresh.status !== 'active' || !(await mayControlPlayback(fresh, memberId, governance, getAccountPlan))) return ack?.({ ok: false, code: 'HOST_ONLY' })
    if (parsed.data.expectedEpisodeId && parsed.data.expectedEpisodeId !== fresh.playback.episodeId) return ack?.({ ok: false, code: 'EPISODE_CHANGED' })
    if (!(await store.allow(`episode:${memberId}`, 5, 2000))) return ack?.({ ok: false, code: 'RATE_LIMITED' })
    if (parsed.data.clientEventId && !(await store.dedupeEvent(roomId, parsed.data.clientEventId))) return ack?.({ ok: true, duplicate: true, revision: fresh.playback.revision })
    const episode = fresh.movie.episodes.find((item) => item.id === parsed.data.episodeId); if (!episode) return ack?.({ ok: false, code: 'EPISODE_NOT_FOUND' })
    if (!episode.linkM3u8) return ack?.({ ok: false, code: 'HLS_REQUIRED' })
    try { await Promise.all(Object.values(fresh.members).map((member) => refreshMemberPlan(member))) }
    catch { return ack?.({ ok: false, code: 'PLAN_CHECK_FAILED' }) }
    const blockedMembers = []
    for (const member of Object.values(fresh.members)) {
      if (!member.uid || (member.accountPlan || 'normal') !== 'normal') continue
      try { await claimNormalWatchAccess(member.uid, 'normal', fresh.movie.slug, episode.slug || episode.id) }
      catch (error) { blockedMembers.push({ member, error }) }
    }
    for (const { member, error } of blockedMembers) {
      member.connected = false
      io.to(`${roomId}:${member.memberId}`).emit('watch:blocked', { code: error.code || 'DAILY_LIMIT', error: error.message })
      io.in(`${roomId}:${member.memberId}`).disconnectSockets(true)
    }
    fresh.syncCapability = 'full'; fresh.playbackPolicy ||= { autoNext: true }
    fresh.playback = { episodeId: episode.id, currentTime: 0, isPlaying: parsed.data.shouldPlay, revision: fresh.playback.revision + 1, serverUpdatedAt: Date.now(), updatedBy: memberId, action: 'episode_change' }
    await store.setRoom(fresh); io.to(roomId).emit('episode:sync', { room: clientRoom(fresh), playback: fresh.playback }); ack?.({ ok: true, revision: fresh.playback.revision })
    log('episode_changed', { roomId, memberId, episodeId: episode.id, reason: parsed.data.reason, shouldPlay: parsed.data.shouldPlay })
  })
  onRoom('room:policy_update', async (payload, ack) => {
    const parsed = policySchema.safeParse(payload); const fresh = await store.getRoom(roomId)
    if (!parsed.success) return ack?.({ ok: false, code: 'VALIDATION_ERROR' })
    if (isRemote || !fresh || fresh.status !== 'active' || !(await mayControlPlayback(fresh, memberId, governance, getAccountPlan))) return ack?.({ ok: false, code: 'HOST_ONLY' })
    if (!(await store.dedupeEvent(roomId, parsed.data.clientEventId))) return ack?.({ ok: true, duplicate: true })
    fresh.playbackPolicy = { autoNext: parsed.data.autoNext }
    await store.setRoom(fresh)
    io.to(roomId).emit('room:policy_changed', { playbackPolicy: fresh.playbackPolicy })
    ack?.({ ok: true })
  })
  onRoom('chat:send', async (payload, ack) => {
    const fresh = await store.getRoom(roomId); const sender = fresh?.members[memberId]; const text = String(payload?.text || '').trim().replace(/\s+/g, ' ').slice(0, 200)
    if (!fresh || !sender || !text) return ack?.({ ok: false, code: 'VALIDATION_ERROR' })
    let senderPlan
    try { senderPlan = (await refreshMemberPlan(sender)).plan } catch { return ack?.({ ok: false, code: 'PLAN_CHECK_FAILED' }) }
    if (!planCapabilities[senderPlan]?.canChat) { await store.setRoom(fresh); return ack?.({ ok: false, code: 'PLAN_REQUIRED' }) }
    if (!(await store.allow(`chat:${memberId}`, 5, 10_000))) return ack?.({ ok: false, code: 'RATE_LIMITED' })
    const message = { id: id('message'), type: 'user', memberId, displayName: sender.displayName, text, timestamp: Date.now(), videoTime: fresh.playback.currentTime }
    fresh.messages = [...fresh.messages.slice(-99), message]; await store.setRoom(fresh); io.to(roomId).emit('chat:new', message); ack?.({ ok: true })
  })
  onRoom('reaction:send', async (payload, ack) => {
    const fresh = await store.getRoom(roomId); const sender = fresh?.members[memberId]; const emoji = String(payload?.emoji || '')
    if (!fresh || !sender || !allowedReactions.has(emoji)) return ack?.({ ok: false, code: 'VALIDATION_ERROR' })
    let senderPlan; let senderPlanChanged = false
    try { const refreshed = await refreshMemberPlan(sender); senderPlan = refreshed.plan; senderPlanChanged = refreshed.changed } catch { return ack?.({ ok: false, code: 'PLAN_CHECK_FAILED' }) }
    if (!planCapabilities[senderPlan]?.canReact) { await store.setRoom(fresh); return ack?.({ ok: false, code: 'PLAN_REQUIRED' }) }
    if (!getPlanCapabilities(senderPlan).reactions.includes(emoji)) {
      if (senderPlanChanged) await store.setRoom(fresh)
      return ack?.({ ok: false, code: 'PLAN_REQUIRED' })
    }
    if (!(await store.allow(`reaction:${memberId}`, 5, 5000))) return ack?.({ ok: false, code: 'RATE_LIMITED' })
    if (senderPlanChanged) await store.setRoom(fresh)
    const premium = senderPlan === 'ultra' && !getPlanCapabilities('premium').reactions.includes(emoji)
    io.to(roomId).emit('reaction:new', { id: id('reaction'), memberId, displayName: sender.displayName, emoji, premium, timestamp: Date.now() }); ack?.({ ok: true })
  })
  socket.on('voice:microphone', (_payload, ack) => withCinemaMemberLock(roomId, memberId, async () => {
    try {
      if (isRemote || !livekitRooms) return ack?.({ ok: false, code: 'SCREEN_ONLY' })
      if (!(await store.allow(`mic:${memberId}`, 6, 5000))) return ack?.({ ok: false, code: 'RATE_LIMITED' })
      const fresh = await store.getRoom(roomId), member = fresh?.members[memberId]
      if (!member?.connected || !fresh.voiceEnabled) return ack?.({ ok: false, code: 'VOICE_DISABLED' })
      const { plan } = await refreshMemberPlan(member)
      const seats = (await cinemaSeats.update(fresh, 'renew', memberId)).snapshot.seats
      const seat = Object.keys(seats).find(id => seats[id] === memberId)
      if (!getPlanCapabilities(plan).canUseVoice || !isVipSeat(seat)) { await revokeCinemaMic(roomId, memberId); return ack?.({ ok: false, code: 'VIP_REQUIRED' }) }
      const key = publisherKey(roomId, memberId)
      cinemaPublishers.set(key, { roomId, memberId })
      await livekitRooms.updateParticipant(roomId, memberId, { permission: { canPublish: true, canSubscribe: true, canPublishData: false, canPublishSources: buildVoiceGrant(roomId, true).canPublishSources } })
      // Recheck after the provider request, in case a seat change raced this grant.
      const current = await store.getRoom(roomId)
      const latestSeats = current ? (await cinemaSeats.update(current)).snapshot.seats : {}
      const restrictions = await governance.read(roomId)
      if (!current?.voiceEnabled || restrictions.micRevoked[member.uid] || isRoomRestricted(restrictions, member) || !Object.entries(latestSeats).some(([id, owner]) => owner === memberId && isVipSeat(id))) {
        await revokeCinemaMic(roomId, memberId); return ack?.({ ok: false, code: 'VIP_REQUIRED' })
      }
      ack?.({ ok: true })
    } catch { ack?.({ ok: false, code: 'VOICE_NOT_READY' }) }
  }))
  onRoom('voice:permission', async (payload, ack) => {
    const fresh = await store.getRoom(roomId)
    if (!fresh || fresh.hostMemberId !== memberId) return ack?.({ ok: false, code: 'HOST_ONLY' })
    let hostPlan
    try { hostPlan = (await refreshMemberPlan(fresh.members[memberId])).plan } catch { return ack?.({ ok: false, code: 'PLAN_CHECK_FAILED' }) }
    if (!planCapabilities[hostPlan]?.canVoice) { await store.setRoom(fresh); return ack?.({ ok: false, code: 'ULTRA_REQUIRED' }) }
    const enabled = Boolean(payload?.enabled)
    if (enabled && !voiceConfigured) return ack?.({ ok: false, code: 'VOICE_NOT_CONFIGURED' })
    applyVoicePermission(fresh, enabled)
    await store.setRoom(fresh)
    io.to(roomId).emit('voice:permission_changed', { enabled })
    if (!enabled) void deleteVoiceRoom(roomId)
    ack?.({ ok: true })
  })
  socket.on('remote:pair_code', async (_payload, ack) => {
    if (isRemote) return ack?.({ ok: false, code: 'SCREEN_ONLY' })
    if (!(await store.allow(`remote-code:${memberId}`, 5, 60_000))) return ack?.({ ok: false, code: 'RATE_LIMITED' })
    const fresh = await store.getRoom(roomId)
    if (!fresh?.members[memberId] || fresh.expiresAt <= Date.now() || ['closing','closed'].includes(fresh.status)) return ack?.({ ok: false, code: 'ROOM_NOT_FOUND' })
    if (!socket.data.identity.screenId) return ack?.({ ok: false, code: 'SCREEN_RECONNECT_REQUIRED' })
    try { await authorizeRemoteAccess(fresh.members[memberId], getAccountPlan) }
    catch (error) { return ack?.({ ok: false, code: error.code || 'PLAN_CHECK_FAILED' }) }
    const record = { ...createPairingRecord(roomId, memberId, Date.now(), REMOTE_PAIRING_TTL_MS), uid: fresh.members[memberId].uid, screenId: socket.data.identity.screenId }
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const code = roomCode()
      if (await store.setPairing(code, record)) return ack?.({ ok: true, pairingCode: code, expiresAt: record.expiresAt })
    }
    ack?.({ ok: false, code: 'PAIRING_UNAVAILABLE' })
  })
  socket.on('room:close', async (ack) => {
    const fresh = await store.getRoom(roomId)
    if (isRemote) return ack?.({ ok: false, code: 'SCREEN_ONLY' })
    if (!fresh || (fresh.hostMemberId !== memberId && fresh.ownerUid !== fresh.members[memberId]?.uid)) return ack?.({ ok: false, code: 'HOST_ONLY' })
    ack?.({ ok: true })
    setTimeout(() => { void withRoomLock(roomId, () => closeRoom(roomId, 'host_closed')) }, 0)
  })

  const disconnectMember = async () => {
    const fresh = await store.getRoom(roomId); if (!fresh?.members[memberId]) return
    const current = fresh.members[memberId]; detachDeviceSocket(current, socket.id); current.lastSeenAt = Date.now()
    if (isRemote) {
      await store.setRoom(fresh)
      socket.to(`${roomId}:${memberId}`).emit('remote:detached', { remoteCount: remoteDeviceCount(current) })
      return
    }
    if (!current.connected) socket.to(roomId).emit('room:member_left', { memberId })
    if (memberId === fresh.hostMemberId && !current.connected) {
      fresh.status = 'host_reconnecting'; fresh.hostReconnectDeadline = Date.now() + HOST_GRACE_SECONDS * 1000; io.to(roomId).emit('host:reconnecting', { graceSeconds: HOST_GRACE_SECONDS }); clearTimeout(hostTimers.get(roomId)); hostTimers.set(roomId, setTimeout(() => void withRoomLock(roomId, () => transferHost(roomId)), HOST_GRACE_SECONDS * 1000))
    }
    if (!Object.values(fresh.members).some((item) => item.connected)) {
      markRoomEmpty(fresh, Date.now(), EMPTY_ROOM_TTL_SECONDS * 1000)
    }
    await store.setRoom(fresh); io.emit('room:list_changed')
  }
  onRoom('room:leave', async (ack) => {
    await disconnectMember()
    const fresh = await store.getRoom(roomId)
    if (fresh && !isRemote && !fresh.members[memberId]?.connected) {
      await revokeCinemaMic(roomId, memberId).catch(() => undefined)
      const result = await cinemaSeats.update(fresh, 'release', memberId)
      io.to(roomId).emit('cinema:seats', result.snapshot)
    }
    await transferHost(roomId); ack?.({ ok: true }); setTimeout(() => socket.disconnect(true), 0)
  })
  onRoom('disconnect', disconnectMember)
})

setInterval(async () => {
  try {
    for (const { id: roomId } of await store.listAllRooms()) await withRoomLock(roomId, async () => {
      const room = await store.getRoom(roomId); if (!room) return
      if (room.status === 'host_reconnecting' && room.hostReconnectDeadline && room.hostReconnectDeadline <= Date.now()) await transferHost(room.id)
      if (room.lifecycle?.hardExpiresAt && room.lifecycle.hardExpiresAt - Date.now() <= 600_000 && !room.lifecycle.expiryWarningSentAt) { room.lifecycle.expiryWarningSentAt = Date.now(); await store.setRoom(room); io.to(room.id).emit('room:expiry_warning', { expiresAt: room.lifecycle.hardExpiresAt }) }
      if (room.lifecycle?.hardExpiresAt && room.lifecycle.hardExpiresAt <= Date.now()) { return closeRoom(room.id, 'hard_expired') }
      if (shouldCloseEmptyRoom(room, Date.now()) || (room.emptySince && Date.now() - room.emptySince > EMPTY_ROOM_TTL_SECONDS * 1000)) await closeRoom(room.id, 'empty_timeout')
    })
  } catch (error) {
    log('room_cleanup_error', { error: error instanceof Error ? error.message : String(error) })
  }
}, 30_000).unref()

server.on('error', (error) => {
  if (error.code === 'EADDRINUSE') {
    console.error(`Watch Party port ${PORT} is already in use. Stop the previous dev process before running npm run dev again.`)
    process.exitCode = 1
    return
  }
  log('server_error', { error: error.message })
})
server.listen(PORT, process.env.NODE_ENV === 'development' && process.env.KARAOKE_PILOT_ALLOW_ALL_LOCAL === 'true' ? '127.0.0.1' : undefined, () => log('server_started', { port: PORT, store: redisClient ? 'redis' : 'memory' }))
