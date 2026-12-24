import 'server-only'
import { getDatabase } from 'firebase-admin/database'
import { getFirebaseAdminApp } from '@/lib/server/firebase-admin'
import { auditPresentation, normalizeAuditEvent, type AuditEvent, type AuditStatus } from '@/lib/audit'
import { MonetizationError } from '@/lib/server/monetization-error'

function decodeCursor(value: string, uid: string): string {
  try {
    if (value.length > 2048) throw new Error('cursor too long')
    const cursor = JSON.parse(Buffer.from(value, 'base64url').toString('utf8'))
    if (cursor.uid !== uid || typeof cursor.key !== 'string' || !cursor.key || cursor.key.length > 768 || /[.#$\[\]/\u0000-\u001f\u007f]/.test(cursor.key)) throw new Error('invalid cursor')
    return cursor.key
  } catch { throw new MonetizationError('INVALID_AUDIT_CURSOR', 'Con trỏ audit không hợp lệ cho người dùng này.', 400) }
}

// RTDB supports one orderBy: targetUid is the indexed filter and the key is
// the stable tie-breaker. Push keys follow insertion order, not completedAt.
export async function listAdminUserAudit(uid: string, input: { limit?: number; cursor?: string | null; status?: AuditStatus | null } = {}) {
  const limit = Number.isFinite(input.limit) ? Math.min(50, Math.max(1, Math.floor(input.limit!))) : 20
  const key = input.cursor ? decodeCursor(input.cursor, uid) : null
  const ref = getDatabase(getFirebaseAdminApp()).ref('monetization/auditLogs').orderByChild('targetUid')
  const query = key ? ref.startAt(uid).endBefore(uid, key) : ref.equalTo(uid)
  const snapshot = await query.limitToLast(limit + 1).get()
  const rows: Array<{ key: string; event: AuditEvent }> = []
  snapshot.forEach(child => {
    const value = child.val() as Partial<AuditEvent>
    if (value.targetUid === uid && child.key) rows.push({ key: child.key, event: normalizeAuditEvent({ ...value, id: child.key }) })
  })
  rows.reverse()
  const page = rows.slice(0, limit)
  return {
    items: page.filter(({ event }) => !input.status || event.status === input.status).map(({ event }) => ({ ...event, ...auditPresentation(event) })),
    nextCursor: rows.length > limit && page.length ? Buffer.from(JSON.stringify({ uid, key: page[page.length - 1].key })).toString('base64url') : null,
  }
}
