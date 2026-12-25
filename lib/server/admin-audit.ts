import 'server-only'

import { getDatabase } from 'firebase-admin/database'
import { auditPresentation, normalizeAuditEvent, type AuditCategory, type AuditEvent, type AuditStatus } from '@/lib/audit'
import type { TransactionalEmailOutboxItem } from '@/lib/transactional-email'
import { getFirebaseAdminApp } from '@/lib/server/firebase-admin'

export interface AuditCursor { createdAt: number; id: string }

function compareCursor(a: AuditCursor, b: AuditCursor) {
  return a.createdAt === b.createdAt ? a.id.localeCompare(b.id) : a.createdAt - b.createdAt
}

async function allEvents() {
  const snapshot = await getDatabase(getFirebaseAdminApp()).ref('monetization/auditLogs').get()
  return Object.entries((snapshot.val() || {}) as Record<string, Partial<AuditEvent>>)
    .map(([id, value]) => normalizeAuditEvent({ ...value, id: value.id || id }))
    .sort((a, b) => b.createdAt - a.createdAt || b.id.localeCompare(a.id))
}

export async function listAdminNotifications(adminUid: string, limit = 20) {
  const database = getDatabase(getFirebaseAdminApp())
  const [events, stateSnapshot] = await Promise.all([
    allEvents(),
    database.ref(`monetization/adminAuditState/${adminUid}`).get(),
  ])
  const state = stateSnapshot.val() as AuditCursor | null
  const terminal = events.filter((event) => event.status !== 'pending')
  const isRead = (event: AuditEvent) => Boolean(state && compareCursor({ createdAt: event.createdAt, id: event.id }, state) <= 0)
  return {
    items: terminal.slice(0, Math.min(Math.max(limit, 1), 50)).map((event) => ({ ...event, ...auditPresentation(event), read: isRead(event) })),
    unreadCount: Math.min(terminal.filter((event) => !isRead(event)).length, 100),
    newestCursor: terminal[0] ? { createdAt: terminal[0].createdAt, id: terminal[0].id } : null,
  }
}

export async function markAdminNotificationsRead(adminUid: string, cursor?: AuditCursor | null) {
  const target = cursor || (await listAdminNotifications(adminUid, 1)).newestCursor
  if (!target) return { ok: true, cursor: null }
  const ref = getDatabase(getFirebaseAdminApp()).ref(`monetization/adminAuditState/${adminUid}`)
  await ref.transaction((current: AuditCursor | null) => !current || compareCursor(current, target) < 0 ? target : current, undefined, false)
  return { ok: true, cursor: target }
}

export async function listAdminAudit(input: {
  limit?: number
  cursor?: AuditCursor | null
  category?: AuditCategory | null
  status?: AuditStatus | null
  action?: string | null
  target?: string | null
  from?: number | null
  to?: number | null
}) {
  const pageSize = Math.min(Math.max(input.limit || 50, 1), 50)
  let events = await allEvents()
  if (input.cursor) events = events.filter((event) => compareCursor({ createdAt: event.createdAt, id: event.id }, input.cursor!) < 0)
  if (input.category) events = events.filter((event) => event.category === input.category)
  if (input.status) events = events.filter((event) => event.status === input.status)
  if (input.action) events = events.filter((event) => event.action === input.action)
  if (input.target) events = events.filter((event) => event.targetUid === input.target || event.targetId === input.target || event.actorUid === input.target)
  if (input.from) events = events.filter((event) => event.createdAt >= input.from!)
  if (input.to) events = events.filter((event) => event.createdAt <= input.to!)
  const page = events.slice(0, pageSize)
  const outboxSnapshot = await getDatabase(getFirebaseAdminApp()).ref('monetization/transactionalEmailOutbox').get()
  const outbox = (outboxSnapshot.val() || {}) as Record<string, TransactionalEmailOutboxItem>
  return {
    items: page.map((event) => ({ ...event, ...auditPresentation(event), emailDelivery: outbox[event.id] ? { status: outbox[event.id].status, attempts: outbox[event.id].attempts, lastError: outbox[event.id].lastError || null } : null })),
    nextCursor: events.length > pageSize && page.at(-1) ? { createdAt: page.at(-1)!.createdAt, id: page.at(-1)!.id } : null,
  }
}
