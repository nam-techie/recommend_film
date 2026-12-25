import { beforeEach, describe, expect, it, vi } from 'vitest'
const state = vi.hoisted(() => ({ auth: vi.fn(), dna: vi.fn() }))
vi.mock('@/lib/server/firebase-admin', () => ({
  requireUser: state.auth,
  AdminAccessError: class AdminAccessError extends Error { constructor(public status: number, message: string) { super(message) } },
}))
vi.mock('@/lib/server/movie-dna', () => ({ getOwnMovieDna: state.dna }))
import { AdminAccessError } from '@/lib/server/firebase-admin'
import { GET } from '@/app/api/me/movie-dna/route'

beforeEach(() => { vi.clearAllMocks(); state.auth.mockResolvedValue({ uid: 'own' }); state.dna.mockResolvedValue({ level: 'preview' }) })
describe('private Movie DNA API', () => {
  it('ignores caller-supplied identity, tier and detail level', async () => {
    const result = await GET(new Request('http://localhost/api/me/movie-dna?uid=victim&plan=ultra&level=advanced'))
    expect(result.status).toBe(200)
    expect(result.headers.get('Cache-Control')).toBe('private, no-store')
    expect(state.dna).toHaveBeenCalledWith('own')
  })
  it('rejects unauthenticated/revoked identity before reading private data', async () => {
    state.auth.mockRejectedValue(new AdminAccessError(401, 'Unauthorized'))
    expect((await GET(new Request('http://localhost/api/me/movie-dna'))).status).toBe(401)
    expect(state.dna).not.toHaveBeenCalled()
  })
})
