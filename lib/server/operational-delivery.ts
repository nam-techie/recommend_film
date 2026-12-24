import 'server-only'

import { getAuth } from 'firebase-admin/auth'
import { getDatabase } from 'firebase-admin/database'
import type { SystemAccountNotification, SystemNotificationType } from '@/lib/account-types'
import type { TransactionalEmailKind, TransactionalEmailOutboxItem } from '@/lib/transactional-email'
import { getFirebaseAdminApp } from '@/lib/server/firebase-admin'

export interface UserOperationalDeliveryInput {
  eventId: string
  uid: string
  notification: {
    type: SystemNotificationType
    title: string
    body: string
    href?: string
    severity?: SystemAccountNotification['severity']
    plan?: 'premium' | 'ultra'
    code?: string
  }
  email?: {
    kind: TransactionalEmailKind
    payload: TransactionalEmailOutboxItem['payload']
  }
  createdAt?: number
}

async function pruneSystemNotifications(uid: string, now: number) {
  const ref = getDatabase(getFirebaseAdminApp()).ref(`notifications/${uid}`)
  const snapshot = await ref.get()
  const items = Object.entries((snapshot.val() || {}) as Record<string, Partial<SystemAccountNotification>>)
    .filter(([, item]) => Boolean(item.eventId))
    .sort(([, a], [, b]) => Number(b.createdAt || 0) - Number(a.createdAt || 0))
  const cutoff = now - 90 * 24 * 60 * 60_000
  const removals = Object.fromEntries(items.filter(([, item], index) => index >= 100 || Number(item.createdAt || 0) < cutoff).map(([id]) => [id, null]))
  if (Object.keys(removals).length) await ref.update(removals)
}

export async function queueUserOperationalDelivery(input: UserOperationalDeliveryInput) {
  const now = input.createdAt || Date.now()
  const notification: SystemAccountNotification = {
    id: input.eventId,
    eventId: input.eventId,
    type: input.notification.type,
    actorUid: 'system',
    actorName: 'CineMind',
    title: input.notification.title,
    body: input.notification.body,
    read: false,
    createdAt: now,
    severity: input.notification.severity || 'success',
    ...(input.notification.href ? { href: input.notification.href } : {}),
    ...(input.notification.plan ? { plan: input.notification.plan } : {}),
    ...(input.notification.code ? { code: input.notification.code } : {}),
  }

  const database = getDatabase(getFirebaseAdminApp())
  await database.ref(`notifications/${input.uid}/${input.eventId}`).transaction((current) => current || notification, undefined, false)
  if (input.email) {
    let user: Awaited<ReturnType<ReturnType<typeof getAuth>['getUser']>> | null = null
    let identityUnavailable = false
    try { user = await getAuth(getFirebaseAdminApp()).getUser(input.uid) }
    catch { identityUnavailable = true }
    const emailVerified = Boolean(user?.email && user.emailVerified)
    const outbox: TransactionalEmailOutboxItem = {
      id: input.eventId,
      eventId: input.eventId,
      kind: input.email.kind,
      uid: input.uid,
      to: emailVerified ? user!.email! : null,
      status: emailVerified || identityUnavailable ? 'pending' : 'skipped',
      attempts: 0,
      nextAttemptAt: now,
      payload: input.email.payload,
      createdAt: now,
      updatedAt: now,
      ...(!emailVerified && !identityUnavailable ? { skipReason: user?.email ? 'unverified' as const : 'no_email' as const } : {}),
    }
    await database.ref(`monetization/transactionalEmailOutbox/${input.eventId}`).transaction((current) => current || outbox, undefined, false)
  }
  await pruneSystemNotifications(input.uid, now).catch(() => undefined)
  return { notification, emailQueued: Boolean(input.email) }
}
