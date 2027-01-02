import { beforeEach, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({ identity: {} as object }))
vi.mock('server-only', () => ({}))
vi.mock('firebase-admin/app', () => ({ getApps: () => [{}], initializeApp: vi.fn(), cert: vi.fn(), applicationDefault: vi.fn() }))
vi.mock('firebase-admin/auth', () => ({ getAuth: () => ({ verifyIdToken: async () => state.identity }) }))
vi.mock('firebase-admin/database', () => ({ getDatabase: vi.fn() }))
import { requireAdmin, requireOwner } from '@/lib/server/firebase-admin'

const request = new Request('http://x', { headers: { authorization: 'Bearer t' } })
beforeEach(() => { vi.stubEnv('ADMIN_FIREBASE_UIDS', 'chu') })

it('lets an admin in only after signing in with the authenticator code', async () => {
  state.identity = { uid: 'chu', firebase: {} }
  await expect(requireAdmin(request)).rejects.toMatchObject({ status: 403, message: expect.stringContaining('Google Authenticator') })
  await expect(requireAdmin(request, false)).resolves.toMatchObject({ uid: 'chu' })
  state.identity = { uid: 'chu', firebase: { sign_in_second_factor: 'totp' } }
  await expect(requireAdmin(request)).resolves.toMatchObject({ uid: 'chu' })
})

it('shows who is watching to the owner alone, not to appointed admins', async () => {
  state.identity = { uid: 'admin-khac', admin: true, firebase: { sign_in_second_factor: 'totp' } }
  await expect(requireAdmin(request)).resolves.toMatchObject({ uid: 'admin-khac' })
  await expect(requireOwner(request)).rejects.toMatchObject({ status: 403 })
  state.identity = { uid: 'chu', firebase: {} }
  await expect(requireOwner(request)).resolves.toMatchObject({ uid: 'chu' })
})
