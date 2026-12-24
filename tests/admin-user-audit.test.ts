import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuditEvent } from '@/lib/audit'

const state = vi.hoisted(() => ({ records: {} as Record<string, Partial<AuditEvent>>, reads: [] as Array<{ field: string; uid: string; before: string | null; limit: number }>, refs: vi.fn() }))
vi.mock('server-only', () => ({}))
vi.mock('@/lib/server/firebase-admin', () => ({ getFirebaseAdminApp: () => ({}) }))
vi.mock('firebase-admin/database', () => ({ getDatabase: () => ({ ref: (path: string) => {
  state.refs(path)
  // No unfiltered get is provided: an accidental root read must fail.
  return { orderByChild: (field: string) => {
    let uid = ''; let before: string | null = null; let limit = 0
    const query = {
      equalTo: (value: string) => { uid = value; return query },
      startAt: (value: string) => { uid = value; return query },
      endBefore: (value: string, key: string) => { expect(value).toBe(uid); before = key; return query },
      limitToLast: (value: number) => { limit = value; return query },
      get: async () => {
        state.reads.push({ field, uid, before, limit })
        const rows = Object.entries(state.records).filter(([key, event]) => event.targetUid === uid && (!before || key < before)).sort(([a], [b]) => a < b ? -1 : 1).slice(-limit)
        return { forEach: (visit: (child: { key: string; val: () => Partial<AuditEvent> }) => void) => rows.forEach(([key, value]) => visit({ key, val: () => value })) }
      },
    }
    return query
  } }
} }) }))
import { listAdminUserAudit } from '@/lib/server/admin-user-audit'

describe('indexed user audit pagination', () => {
  beforeEach(() => {
    state.reads = []; state.refs.mockClear()
    state.records = { a: { targetUid: 'u', action: 'user_enabled', createdAt: 10 }, b: { targetUid: 'u', action: 'user_disabled', status: 'failed', createdAt: 10, before: { disabled: false }, after: { disabled: true }, errorCode: 'FAIL' }, c: { targetUid: 'other', createdAt: 20 }, d: { targetUid: 'u', action: 'user_enabled', createdAt: 10 } }
  })
  it('filters on indexed targetUid and pages without skips or duplicates at equal timestamps', async () => {
    const first = await listAdminUserAudit('u', { limit: 2 })
    expect(first.items.map(item => item.id)).toEqual(['d', 'b'])
    expect(state.reads[0]).toEqual({ field: 'targetUid', uid: 'u', before: null, limit: 3 })
    const second = await listAdminUserAudit('u', { limit: 2, cursor: first.nextCursor })
    expect(second.items.map(item => item.id)).toEqual(['a'])
    expect(second.nextCursor).toBeNull()
    expect(first.items[1]).toMatchObject({ status: 'failed', severity: 'error', errorCode: 'FAIL', before: { disabled: false }, after: { disabled: true } })
  })
  it('retains a continuation cursor for a sparse filtered page', async () => {
    const page = await listAdminUserAudit('u', { limit: 1, status: 'failed' })
    expect(page.items).toEqual([])
    expect(page.nextCursor).toBeTruthy()
    const next = await listAdminUserAudit('u', { limit: 1, status: 'failed', cursor: page.nextCursor })
    expect(next.items[0].id).toBe('b')
  })
  it('rejects malformed and cross-user cursors before querying', async () => {
    await expect(listAdminUserAudit('u', { cursor: 'garbage' })).rejects.toMatchObject({ code: 'INVALID_AUDIT_CURSOR' })
    const cursor = Buffer.from(JSON.stringify({ uid: 'other', key: 'b' })).toString('base64url')
    await expect(listAdminUserAudit('u', { cursor })).rejects.toMatchObject({ code: 'INVALID_AUDIT_CURSOR' })
    expect(state.refs).not.toHaveBeenCalled()
  })
  it('caps query size and returns an empty page for an unknown target', async () => {
    expect(await listAdminUserAudit('missing', { limit: 1000 })).toEqual({ items: [], nextCursor: null })
    expect(state.reads[0].limit).toBe(51)
  })
})
