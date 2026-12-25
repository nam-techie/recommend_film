import { beforeEach, describe, expect, it, vi } from 'vitest'
const state = vi.hoisted(() => ({ auth: vi.fn(), recommendations: vi.fn(), reset: vi.fn(), events: vi.fn() }))
vi.mock('@/lib/server/firebase-admin', () => ({ requireUser: state.auth }))
vi.mock('@/lib/server/api-response', () => ({ apiError: () => new Response('{}', { status: 401 }) }))
vi.mock('@/lib/server/personalization', () => ({ getPersonalizedRecommendations: state.recommendations, resetPersonalization: state.reset, recordRecommendationEvents: state.events }))
import { GET, POST, DELETE } from '@/app/api/me/recommendations/route'
import { POST as EVENTS } from '@/app/api/me/recommendations/events/route'

beforeEach(() => {
  vi.clearAllMocks(); state.auth.mockResolvedValue({ uid: 'authenticated' })
  state.recommendations.mockResolvedValue({ items: [] }); state.reset.mockResolvedValue({})
  state.events.mockResolvedValue({ accepted: 1 })
})
describe('own-identity recommendation routes', () => {
  it('ignores forged UID and tier and never caches personalized responses publicly', async () => {
    const response = await GET(new Request('http://localhost/api/me/recommendations?uid=victim&plan=ultra&limit=99'))
    expect(response.headers.get('Cache-Control')).toBe('private, no-store')
    expect(state.recommendations).toHaveBeenCalledWith('authenticated', 24)
  })
  it('binds enable, disable and feedback to the authenticated user', async () => {
    await POST(new Request('http://localhost')); await DELETE(new Request('http://localhost'))
    expect(state.reset.mock.calls).toEqual([['authenticated', true], ['authenticated', false]])
    const events = [{ type: 'dismiss', movieSlug: 'film', reasonCode: 'editorial_pick' }]
    await EVENTS(new Request('http://localhost', { method: 'POST', body: JSON.stringify({ uid: 'victim', events }) }))
    expect(state.events).toHaveBeenCalledWith('authenticated', events)
  })
  it.each([GET, POST, DELETE, EVENTS])('rejects unauthenticated requests before invoking a service', async handler => {
    state.auth.mockRejectedValue(new Error('Unauthorized'))
    expect((await handler(new Request('http://localhost'))).status).toBe(401)
    expect(state.recommendations).not.toHaveBeenCalled(); expect(state.reset).not.toHaveBeenCalled(); expect(state.events).not.toHaveBeenCalled()
  })
})
