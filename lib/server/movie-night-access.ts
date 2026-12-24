import 'server-only'
import { getDatabase } from 'firebase-admin/database'
import { getFirebaseAdminApp } from './firebase-admin'
import { getUserEntitlement } from './monetization'
import { getPlanCapabilities } from '@/lib/plan-capabilities.mjs'
import { MonetizationError } from './monetization-error'
import { projectNight, nightGroupInsights, nightBalancedShortlist, validNightId, validNightUid, type MovieNight, type NightIndexItem } from '@/lib/movie-night'
export const nightDb = () => getDatabase(getFirebaseAdminApp())
export const nightError = (message: string, status = 400): never => { throw new MonetizationError('MOVIE_NIGHT', message, status) }
export function nightRef(owner: string, id: string) {
  if (!validNightUid(owner) || !validNightId(id)) nightError('Không tìm thấy nhóm phim.', 404)
  return nightDb().ref('movieNightsByOwner/' + owner + '/' + id)
}
export async function hostPolicy(owner: string) {
  if (!validNightUid(owner)) return nightError('Không tìm thấy nhóm phim.', 404)
  return getPlanCapabilities((await getUserEntitlement(owner)).plan)
}
export async function requireNightFriend(owner: string, uid: string, invitation = false) {
  if (owner === uid) return
  if (!validNightUid(uid)) nightError('Người nhận không hợp lệ.')
  const db = nightDb()
  const paths = ['friendships/' + owner + '/' + uid, 'friendships/' + uid + '/' + owner, 'blocks/' + owner + '/' + uid, 'blocks/' + uid + '/' + owner]
  const [a, b, blockedA, blockedB] = await Promise.all(paths.map(path => db.ref(path).get()))
  if (!a.exists() || !b.exists() || blockedA.exists() || blockedB.exists()) nightError('Chỉ bạn bè hiện tại không chặn nhau mới tham gia được.', 403)
  if (invitation && (await db.ref('publicProfiles/' + uid + '/allowWatchPartyInvites').get()).val() === false) nightError('Người nhận đã tắt lời mời xem chung.', 403)
}
export async function readNight(uid: string, owner: string, id: string, exitOnly = false) {
  const night = (await nightRef(owner, id).get()).val() as MovieNight | null
  const invited = night?.invited?.[uid]
  if (!validNightUid(uid) || !night || (uid !== owner && !night.members?.[uid] && !(invited && (exitOnly || invited.expiresAt > Date.now())))) nightError('Không tìm thấy nhóm phim hoặc lời mời đã hết hạn.', 404)
  // Leaving only removes this user's data; losing friendship cannot prevent exit.
  if (!exitOnly) await requireNightFriend(owner, uid)
  return night!
}
export async function getNightView(uid: string, owner: string, id: string) {
  const [night, policy] = await Promise.all([readNight(uid, owner, id), hostPolicy(owner)])
  const view = projectNight(night, uid, !policy.social.movieNightHost, policy.roomMaxMembers)
  return { ...view, canSchedule: uid === owner && policy.hosting.schedule,
    ...(view.status === 'joined' && policy.social.movieNightHost ? { groupInsights: nightGroupInsights(night), balancedShortlist: nightBalancedShortlist(night) } : {}) }
}
export async function nightRate(uid: string) {
  const minute = Math.floor(Date.now() / 60000)
  const result = await nightDb().ref('movieNightRate/' + uid).transaction((current: { minute: number; count: number } | null) => {
    const count = current?.minute === minute ? current.count : 0
    return count >= 60 ? undefined : { minute, count: count + 1 }
  })
  if (!result.committed) nightError('Bạn thao tác quá nhanh. Hãy thử lại sau một phút.', 429)
}
export async function getNightIndex(uid: string) {
  const db = nightDb()
  const [owned, links, policy] = await Promise.all([
    db.ref('movieNightsByOwner/' + uid).get(),
    db.ref('movieNightIndex/' + uid).orderByChild('updatedAt').limitToLast(50).get(), hostPolicy(uid),
  ])
  const index = (links.val() || {}) as Record<string, { ownerUid: string; id: string }>
  const nights = Object.values(owned.val() || {}) as MovieNight[]
  let unavailable = 0
  const external = await Promise.all(Object.values(index).map(async link => {
    try { return await readNight(uid, link.ownerUid, link.id) }
    catch (error) { if (!(error instanceof MonetizationError) || error.status >= 500) unavailable++; return null }
  }))
  for (const night of external) if (night && !nights.some(existing => existing.ownerUid === night.ownerUid && existing.id === night.id)) nights.push(night)
  const items: NightIndexItem[] = nights.map(night => ({ id: night.id, ownerUid: night.ownerUid, ownerName: night.ownerName, name: night.name,
    kind: night.kind, phase: night.phase, status: night.members?.[uid] || uid === night.ownerUid ? 'joined' : 'invited', updatedAt: night.updatedAt }))
  return { items: items.sort((a, b) => b.updatedAt - a.updatedAt), canHost: policy.social.movieNightHost, memberLimit: policy.roomMaxMembers, recentOnly: Object.keys(index).length >= 50, unavailable }
}
export async function getNightFriends(uid: string) {
  const snapshot = await nightDb().ref('friendships/' + uid).orderByKey().limitToFirst(101).get()
  const friends = Object.entries(snapshot.val() || {}).slice(0, 100).map(([key, value]) => {
    const friend = value as { displayName?: string }
    return { uid: key, name: typeof friend.displayName === 'string' ? friend.displayName.slice(0, 80) : 'Bạn của bạn' }
  }).filter(friend => validNightUid(friend.uid))
  return { friends, truncated: Object.keys(snapshot.val() || {}).length > 100 }
}
