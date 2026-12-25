import { describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({ paths: [] as string[] }))
vi.mock('server-only', () => ({}))
vi.mock('@/lib/server/firebase-admin', () => ({ getFirebaseAdminApp: () => ({}) }))
vi.mock('@/lib/server/audit', () => ({ createPendingAudit: vi.fn(), finishAudit: vi.fn(), validateAuditReason: vi.fn() }))
vi.mock('@/lib/server/operational-delivery', () => ({ queueUserOperationalDelivery: vi.fn() }))
vi.mock('firebase-admin/auth', () => ({ getAuth: () => ({ getUser: async (uid: string) => ({ uid, providerData: [], metadata: {}, disabled: false, emailVerified: false }) }) }))
vi.mock('firebase-admin/database', () => ({ getDatabase: () => ({ ref: (path: string) => ({ get: async () => { state.paths.push(path); return { val: () => null } } }) }) }))
import { getAdminUserDetail } from '@/lib/server/admin-users'

describe('basic admin user detail', () => {
  it('reads only the selected profile and entitlement, never audit logs', async () => {
    state.paths = []
    const result = await getAdminUserDetail('u')
    expect(result.user.uid).toBe('u')
    expect(result).not.toHaveProperty('audits')
    expect(state.paths.sort()).toEqual(['monetization/entitlements/u', 'publicProfiles/u'])
  })
})
