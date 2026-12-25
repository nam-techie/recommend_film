import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RecommendationResponse } from '@/lib/personalization'
import { PersonalizedMovieSection } from '@/components/sections/PersonalizedMovieSection'
import { PersonalizationSetting } from '@/components/account/PersonalizationSetting'

const state = vi.hoisted(() => ({
  user: null as { uid: string; getIdToken: () => Promise<string> } | null,
  plan: 'premium', fetch: vi.fn(),
}))
vi.mock('@/components/auth/AuthProvider', () => ({ useAuth: () => ({ user: state.user }) }))
vi.mock('@/hooks/useEntitlement', () => ({ useEntitlement: () => ({ entitlement: { uid: state.user?.uid, plan: state.plan } }) }))
vi.mock('@/components/ui/MovieCard', () => ({ MovieCard: ({ movie }: { movie: { name: string; slug: string } }) => <a href={'/movie/' + movie.slug}>{movie.name}</a> }))

function payload(enabled = true, name = 'Film A'): RecommendationResponse {
  return {
    features: { uid: state.user?.uid || 'u', enabled, eligible: true, qualifiedTitles: 3, activeSeconds: 3600, genreAffinity: {}, completionRate: 0, preferredTimeBands: { morning: 0, afternoon: 0, evening: 0, night: 0 }, windowDays: 180, computedAt: 1 },
    strategy: { version: 'tier-v1', level: 'personalized', mode: enabled ? 'personalized' : 'disabled' },
    items: [{ movie: { slug: 'film-a', _id: 'a', name } as RecommendationResponse['items'][number]['movie'], reason: 'Từ thư viện phim của bạn', reasonCode: 'because_watchlist', score: 1, exploration: false }],
  }
}
const response = (body: unknown, ok = true) => ({ ok, json: async () => body })
const events = () => state.fetch.mock.calls.filter(call => String(call[0]).endsWith('/events')).flatMap(call => JSON.parse(call[1].body).events)
beforeEach(() => {
  state.user = { uid: 'u', getIdToken: async () => 'token-u' }; state.plan = 'premium'
  state.fetch.mockReset()
  state.fetch.mockImplementation(async (url: string) => response(url.endsWith('/events') ? { accepted: 1 } : payload()))
  vi.stubGlobal('fetch', state.fetch)
})
afterEach(() => vi.unstubAllGlobals())

describe('Personalized Home privacy and recovery', () => {
  it('renders reasons and dismisses separately from navigation clicks', async () => {
    render(<PersonalizedMovieSection />)
    expect(screen.getByRole('status')).toHaveTextContent('Đang chọn')
    expect(await screen.findByText('Film A')).toBeInTheDocument()
    expect(screen.getByText('Từ thư viện phim của bạn')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Ẩn gợi ý Film A' }))
    await waitFor(() => expect(screen.queryByText('Film A')).not.toBeInTheDocument())
    expect(events().some(event => event.type === 'dismiss')).toBe(true)
    expect(events().some(event => event.type === 'click')).toBe(false)
    expect(screen.getByRole('link', { name: 'Quản lý cá nhân hóa' })).toHaveAttribute('href', '/account?tab=privacy')
  })
  it('keeps the film and exposes a retryable failure if saving feedback fails', async () => {
    state.fetch.mockImplementation(async (url: string, options: RequestInit) => {
      const dismiss = url.endsWith('/events') && String(options.body).includes('dismiss')
      return response(url.endsWith('/events') ? { accepted: dismiss ? 0 : 1 } : payload())
    })
    render(<PersonalizedMovieSection />); await screen.findByText('Film A')
    fireEvent.click(screen.getByRole('button', { name: 'Ẩn gợi ý Film A' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Chưa lưu được')
    expect(screen.getByText('Film A')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Ẩn gợi ý Film A' })).not.toBeDisabled()
  })
  it('disabled personalization sends no impressions and shows no dismiss or upgrade CTA', async () => {
    state.fetch.mockResolvedValue(response(payload(false)))
    render(<PersonalizedMovieSection />)
    expect(await screen.findByRole('heading', { name: 'Gợi ý chung' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Ẩn gợi ý/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Xem quyền lợi' })).not.toBeInTheDocument()
    expect(events()).toEqual([])
  })
  it('supports retry after a failed read', async () => {
    state.fetch.mockResolvedValueOnce(response({ error: 'Tạm mất kết nối' }, false))
    render(<PersonalizedMovieSection />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Tạm mất kết nối')
    fireEvent.click(screen.getByRole('button', { name: 'Thử tải lại gợi ý' }))
    expect(await screen.findByText('Film A')).toBeInTheDocument()
  })
  it('does not display the previous account response after an identity change or logout', async () => {
    let finish!: (value: unknown) => void
    state.fetch.mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
    const { rerender } = render(<PersonalizedMovieSection />)
    await waitFor(() => expect(state.fetch).toHaveBeenCalledTimes(1))
    state.user = { uid: 'other', getIdToken: async () => 'token-other' }
    state.fetch.mockImplementation(async (url: string) => response(url.endsWith('/events') ? { accepted: 1 } : payload(true, 'Film B')))
    rerender(<PersonalizedMovieSection />)
    expect(await screen.findByText('Film B')).toBeInTheDocument()
    await act(async () => { finish(response(payload(true, 'Private Film A'))) })
    expect(screen.queryByText('Private Film A')).not.toBeInTheDocument()
    state.user = null; rerender(<PersonalizedMovieSection />)
    expect(screen.queryByText('Film B')).not.toBeInTheDocument()
  })
  it('refetches after tier downgrade and consent changes', async () => {
    const { rerender } = render(<PersonalizedMovieSection />); await screen.findByText('Film A')
    const reads = () => state.fetch.mock.calls.filter(call => !String(call[0]).endsWith('/events')).length
    state.plan = 'normal'; rerender(<PersonalizedMovieSection />)
    await waitFor(() => expect(reads()).toBe(2))
    act(() => { window.dispatchEvent(new Event('cinemind:personalization-changed')) })
    await waitFor(() => expect(reads()).toBe(3))
  })
  it('allows disabled users to enable personalization and announces a Home refresh', async () => {
    const listener = vi.fn(); window.addEventListener('cinemind:personalization-changed', listener)
    try {
      render(<PersonalizationSetting enabled={false} />)
      fireEvent.click(screen.getByRole('button', { name: 'Bật cá nhân hóa' }))
      await screen.findByRole('button', { name: 'Tắt & đặt lại' })
      expect(state.fetch).toHaveBeenCalledWith('/api/me/recommendations', expect.objectContaining({ method: 'POST' }))
      expect(listener).toHaveBeenCalledTimes(1)
    } finally { window.removeEventListener('cinemind:personalization-changed', listener) }
  })
})
