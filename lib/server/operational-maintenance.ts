import 'server-only'

import { getDatabase } from 'firebase-admin/database'
import type { AuditEvent } from '@/lib/audit'
import type { PaymentEmailOutboxItem } from '@/lib/payment'
import type { TransactionalEmailOutboxItem } from '@/lib/transactional-email'
import { getFirebaseAdminApp } from '@/lib/server/firebase-admin'

export async function runOperationalMaintenance(now = Date.now()) {
  const database = getDatabase(getFirebaseAdminApp())
  const root = database.ref('monetization')
  const [auditSnapshot, transactionalSnapshot, receiptSnapshot] = await Promise.all([
    root.child('auditLogs').get(), root.child('transactionalEmailOutbox').get(), root.child('paymentEmailOutbox').get(),
  ])
  const auditCutoff = now - 365 * 24 * 60 * 60_000
  const emailCutoff = now - 30 * 24 * 60 * 60_000
  const updates: Record<string, null> = {}
  for (const [id, event] of Object.entries((auditSnapshot.val() || {}) as Record<string, AuditEvent>)) {
    if (Number(event.createdAt || 0) < auditCutoff) updates[`auditLogs/${id}`] = null
  }
  for (const [id, item] of Object.entries((transactionalSnapshot.val() || {}) as Record<string, TransactionalEmailOutboxItem>)) {
    if ((item.status === 'sent' || item.status === 'skipped') && Number(item.updatedAt || 0) < emailCutoff) updates[`transactionalEmailOutbox/${id}`] = null
  }
  for (const [id, item] of Object.entries((receiptSnapshot.val() || {}) as Record<string, PaymentEmailOutboxItem>)) {
    if (item.status === 'sent' && Number(item.updatedAt || 0) < emailCutoff) updates[`paymentEmailOutbox/${id}`] = null
  }
  if (Object.keys(updates).length) await root.update(updates)
  return { removed: Object.keys(updates).length }
}
