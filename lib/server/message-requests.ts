import 'server-only'

import { getDatabase } from 'firebase-admin/database'
import type { DecodedIdToken } from 'firebase-admin/auth'
import type { PublicProfile } from '@/lib/account-types'
import { conversationPath, MESSAGE_LIMIT, STRANGER_MESSAGES, type MessageRequest } from '@/lib/friend-chat-types'
import { getFirebaseAdminApp } from '@/lib/server/firebase-admin'
import { MonetizationError } from '@/lib/server/monetization-error'

const NEW_PEOPLE_PER_DAY = 20
const DAY = 24 * 60 * 60_000
const validUid = (value: unknown): value is string => typeof value === 'string' && /^[A-Za-z0-9:_-]{1,128}$/.test(value)
const person = ({ uid, username, displayName, avatar }: Pick<PublicProfile, 'uid' | 'username' | 'displayName' | 'avatar'>) => ({ uid, username, displayName, ...(avatar ? { avatar } : {}) })
const db = () => getDatabase(getFirebaseAdminApp())
const read = async <T>(path: string) => (await db().ref(path).get()).val() as T | null

/** Opens a conversation for both, and lists it in both inboxes. */
function opened(me: PublicProfile, other: PublicProfile, entry: { from: string; text: string; at: number }) {
  return {
    [`directPeers/${me.uid}/${other.uid}`]: { ...person(other), open: true }, [`directPeers/${other.uid}/${me.uid}`]: { ...person(me), open: true },
    [`directInbox/${me.uid}/${other.uid}`]: entry, [`directInbox/${other.uid}/${me.uid}`]: entry,
    [`directRequests/${me.uid}/${other.uid}`]: null, [`directRequests/${other.uid}/${me.uid}`]: null,
  }
}

/** A message to somebody who is not a friend: three at most, until they answer. Answering a request accepts it. */
export async function sendStrangerMessage(identity: DecodedIdToken, input: { to?: unknown; text?: unknown }) {
  const uid = identity.uid, to = input.to
  const text = typeof input.text === 'string' ? input.text.trim().slice(0, MESSAGE_LIMIT) : ''
  if (!validUid(to) || to === uid || !text) throw new MonetizationError('INVALID_MESSAGE', 'Tin nhắn không hợp lệ.')
  if (identity.firebase?.sign_in_provider === 'anonymous' || identity.email_verified !== true) throw new MonetizationError('VERIFIED_ACCOUNT_REQUIRED', 'Hãy xác minh email trước khi nhắn cho người lạ.', 403)
  const [me, other, blocked, blockedBy, friend, friendBack, open, incoming] = await Promise.all([
    read<PublicProfile>(`publicProfiles/${uid}`), read<PublicProfile>(`publicProfiles/${to}`), read(`blocks/${uid}/${to}`), read(`blocks/${to}/${uid}`),
    read(`friendships/${uid}/${to}`), read(`friendships/${to}/${uid}`), read(`directPeers/${uid}/${to}/open`), read<MessageRequest>(`directRequests/${uid}/${to}`),
  ])
  if (!me || !other || blocked || blockedBy) throw new MonetizationError('MESSAGE_REFUSED', 'Không nhắn được cho người này.', 403)
  const now = Date.now()
  const entry = { from: uid, text: text.slice(0, 100), at: now }
  const message = { [`directMessages/${conversationPath(uid, to)}/${db().ref('directMessages').push().key}`]: { from: uid, text, at: now } }

  if (friend && friendBack) { await db().ref().update({ ...message, [`directInbox/${uid}/${to}`]: entry, [`directInbox/${to}/${uid}`]: entry }); return { left: null } }
  if (open || incoming) { await db().ref().update({ ...message, ...opened(me, other, entry) }); return { left: null } }
  if (other.allowMessageRequests === false) throw new MonetizationError('FRIENDS_ONLY', `${other.displayName} chỉ nhận tin nhắn từ bạn bè.`, 403)

  const rate = await db().ref(`directRequestRate/${uid}`).transaction((stored: Record<string, number> | null) => {
    const recent = Object.fromEntries(Object.entries(stored || {}).filter(([, at]) => at > now - DAY))
    if (!recent[to] && Object.keys(recent).length >= NEW_PEOPLE_PER_DAY) return
    return { ...recent, [to]: recent[to] || now }
  }, undefined, false)
  if (!rate.committed) throw new MonetizationError('TOO_MANY_PEOPLE', `Bạn chỉ nhắn được cho ${NEW_PEOPLE_PER_DAY} người lạ mỗi ngày.`, 429)
  const request = await db().ref(`directRequests/${to}/${uid}`).transaction((stored: MessageRequest | null) => {
    const count = stored?.count || 0
    if (count >= STRANGER_MESSAGES) return
    return { ...person(me), ...(stored?.hidden ? { hidden: true } : {}), text: entry.text, at: now, count: count + 1 }
  }, undefined, false)
  if (!request.committed) throw new MonetizationError('WAIT_FOR_REPLY', `Bạn đã gửi đủ ${STRANGER_MESSAGES} tin. Hãy chờ ${other.displayName} trả lời.`, 429)
  const count = (request.snapshot.val() as MessageRequest).count
  await db().ref().update({ ...message, [`directInbox/${uid}/${to}`]: { ...entry, pending: count }, [`directPeers/${uid}/${to}`]: person(other) })
  return { left: STRANGER_MESSAGES - count }
}

/** The sender is never told that a request was deleted. */
export async function answerMessageRequest(uid: string, input: { from?: unknown; action?: unknown }) {
  const from = input.from
  if (!validUid(from) || from === uid) throw new MonetizationError('INVALID_MESSAGE', 'Người gửi không hợp lệ.')
  if (input.action === 'block') {
    await db().ref().update({ [`blocks/${uid}/${from}`]: true, ...Object.fromEntries(['friendships', 'friendRequests', 'sentFriendRequests', 'directRequests', 'directPeers'].flatMap((list) => [[`${list}/${uid}/${from}`, null], [`${list}/${from}/${uid}`, null]])), [`directInbox/${uid}/${from}`]: null })
    return { done: true }
  }
  const request = await read<MessageRequest>(`directRequests/${uid}/${from}`)
  if (!request) throw new MonetizationError('REQUEST_NOT_FOUND', 'Tin nhắn chờ này không còn.', 404)
  if (input.action === 'delete') { await db().ref(`directRequests/${uid}/${from}/hidden`).set(true); return { done: true } }
  if (input.action !== 'accept') throw new MonetizationError('INVALID_ACTION', 'Thao tác không hợp lệ.')
  const [me, other] = await Promise.all([read<PublicProfile>(`publicProfiles/${uid}`), read<PublicProfile>(`publicProfiles/${from}`)])
  if (!me || !other) throw new MonetizationError('REQUEST_NOT_FOUND', 'Tài khoản này không còn.', 404)
  await db().ref().update(opened(me, other, { from, text: request.text, at: request.at }))
  return { done: true }
}
