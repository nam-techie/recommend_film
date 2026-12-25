import { beforeEach, describe, expect, it, vi } from 'vitest'
const state = vi.hoisted(() => ({ auth: vi.fn(), get: vi.fn(), save: vi.fn(), page: vi.fn(), remove: vi.fn(), limit: vi.fn() }))
vi.mock('server-only', () => ({}))
vi.mock('@/lib/server/firebase-admin', () => ({ requireUser: state.auth, AdminAccessError: class extends Error {} }))
vi.mock('@/lib/server/movie-lists', () => ({ getOwnLists: state.get, saveOwnList: state.save, getOwnListPage: state.page, deleteOwnList: state.remove }))
vi.mock('@/lib/server/movie-list-request', async () => {
  const { NextResponse } = await import('next/server')
  return { listJson: (body: unknown) => NextResponse.json(body, { headers: { 'Cache-Control': 'private, no-store' } }), listRequestBody: (r: Request) => r.json(), limitListRequest: state.limit }
})
import { GET, POST } from '@/app/api/me/lists/route'
import { GET as PAGE, PATCH, DELETE } from '@/app/api/me/lists/[id]/route'
import { MonetizationError } from '@/lib/server/monetization-error'
beforeEach(() => {
  vi.clearAllMocks(); state.auth.mockResolvedValue({ uid: 'own' }); state.get.mockResolvedValue({ lists: [], canUseSmartLists: false })
  state.save.mockResolvedValue({ id: 'id' }); state.page.mockResolvedValue({ items: [], next: null })
})
describe('list route ownership', () => {
  it('ignores forged query UID and plan and uses private no-store response', async () => {
    const response = await GET(new Request('http://local/api/me/lists?uid=other&plan=ultra'))
    expect(state.get).toHaveBeenCalledWith('own'); expect(state.limit).toHaveBeenCalledWith('own')
    expect(response.headers.get('cache-control')).toBe('private, no-store')
  })
  it('requires authentication before any read or write', async () => {
    state.auth.mockRejectedValue(new MonetizationError('UNAUTHENTICATED', 'Login', 401))
    expect((await POST(new Request('http://local', { method: 'POST', body: '{}' }))).status).toBe(401)
    expect(state.save).not.toHaveBeenCalled(); expect(state.limit).not.toHaveBeenCalled()
  })
  it('forwards mutations only under token owner and requested ID/revision', async () => {
    const body = { name: 'A', kind: 'manual', revision: 3 }
    await PATCH(new Request('http://local', { method: 'PATCH', body: JSON.stringify(body) }), { params: { id: 'id' } })
    expect(state.save).toHaveBeenCalledWith('own', body, 'id')
    await DELETE(new Request('http://local', { method: 'DELETE', body: '{"revision":3}' }), { params: { id: 'id' } })
    expect(state.remove).toHaveBeenCalledWith('own', 'id', 3)
  })
  it('passes pagination and preserves server lock status', async () => {
    state.page.mockRejectedValue(new MonetizationError('SMART_LIST_LOCKED', 'Upgrade', 403))
    const response = await PAGE(new Request('http://local?after=film&uid=other'), { params: { id: 'id' } })
    expect(state.page).toHaveBeenCalledWith('own', 'id', 'film')
    expect(response.status).toBe(403)
  })
})
