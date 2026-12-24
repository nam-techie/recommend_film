import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MovieDnaPanel } from '@/components/account/MovieDnaPanel'
import type { MovieDnaResponse } from '@/lib/movie-dna'
const state = vi.hoisted(() => ({
  user: null as { uid: string; getIdToken: () => Promise<string> } | null,
  plan: 'premium', fetch: vi.fn(),
}))
vi.mock('@/components/auth/AuthProvider', () => ({ useAuth: () => ({ user: state.user }) }))
vi.mock('@/hooks/useEntitlement', () => ({ useEntitlement: () => ({ entitlement: { uid: state.user?.uid, plan: state.plan } }) }))
const response = (body: unknown, ok = true) => ({ ok, json: async () => body })
const dna = (): MovieDnaResponse => ({
  version: 'movie-dna-v1', level: 'full', state: 'ready', computedAt: 1, windowDays: 180,
  sample: { titles: 3, minutes: 60 }, genres: [{ name: 'Hành động', affinity: 100 }],
  full: { favoriteGenres: ['Hài'], completionPercent: 67, timeBands: [{ name: 'evening', percent: 100 }] },
})
beforeEach(() => {
  state.user = { uid: 'u', getIdToken: async () => 'token-u' }; state.plan = 'premium'
  state.fetch.mockReset().mockImplementation(async () => response(dna()))
  vi.stubGlobal('fetch', state.fetch)
})
afterEach(() => vi.unstubAllGlobals())
describe('Movie DNA account panel', () => {
  it('renders data, explains scope and supports refreshing', async () => {
    render(<MovieDnaPanel />)
    expect(screen.getByRole('status')).toHaveTextContent('Đang tổng hợp')
    expect(await screen.findByText('Hành động')).toBeInTheDocument()
    expect(screen.getByText('67%')).toBeInTheDocument()
    expect(screen.getByText(/Một tập hoàn tất/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Quản lý cá nhân hóa' })).toHaveAttribute('href', '/account?tab=privacy')
    fireEvent.click(screen.getByRole('button', { name: 'Làm mới Movie DNA' }))
    await waitFor(() => expect(state.fetch).toHaveBeenCalledTimes(2))
  })
  it('shows explicit disabled and cold-start states without paid upsell', async () => {
    state.fetch.mockResolvedValue(response({ ...dna(), state: 'disabled', genres: [], full: undefined }))
    const { unmount } = render(<MovieDnaPanel />)
    expect(await screen.findByText('Movie DNA đang tắt')).toBeInTheDocument()
    expect(screen.queryByText('Hành động')).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'So sánh quyền lợi' })).not.toBeInTheDocument()
    unmount()
    state.fetch.mockResolvedValue(response({ ...dna(), state: 'collecting', genres: [], full: undefined }))
    render(<MovieDnaPanel />)
    expect(await screen.findByText('Gu phim cần thêm thời gian')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Khám phá phim' })).toHaveAttribute('href', '/search')
  })
  it('preview has a contextual pricing link but no locked details or automatic checkout', async () => {
    state.plan = 'normal'; state.fetch.mockResolvedValue(response({ ...dna(), level: 'preview', full: undefined }))
    render(<MovieDnaPanel />); await screen.findByText('Hành động')
    expect(screen.queryByText('Mức hoàn tất phiên xem')).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'So sánh quyền lợi' })).toHaveAttribute('href', '/pricing')
  })
  it('recovers from a failed read', async () => {
    state.fetch.mockResolvedValueOnce(response({ error: 'Tạm mất kết nối' }, false))
    render(<MovieDnaPanel />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Tạm mất kết nối')
    fireEvent.click(screen.getByRole('button', { name: 'Làm mới Movie DNA' }))
    expect(await screen.findByText('Hành động')).toBeInTheDocument()
  })
  it('drops old account data and ignores a late response after switching users', async () => {
    let finish!: (value: unknown) => void
    state.fetch.mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
    const { rerender } = render(<MovieDnaPanel />)
    await waitFor(() => expect(state.fetch).toHaveBeenCalledTimes(1))
    state.user = { uid: 'other', getIdToken: async () => 'token-other' }
    state.fetch.mockResolvedValue(response({ ...dna(), genres: [{ name: 'Gu của B', affinity: 100 }] }))
    rerender(<MovieDnaPanel />)
    await screen.findByText('Gu của B')
    await act(async () => { finish(response(dna())) })
    expect(screen.queryByText('Hành động')).not.toBeInTheDocument()
    state.user = null; rerender(<MovieDnaPanel />)
    expect(screen.queryByText('Gu của B')).not.toBeInTheDocument()
  })
  it('removes paid details immediately on downgrade and refreshes on consent events', async () => {
    const { rerender } = render(<MovieDnaPanel />); await screen.findByText('67%')
    state.plan = 'normal'
    state.fetch.mockResolvedValue(response({ ...dna(), level: 'preview', full: undefined }))
    rerender(<MovieDnaPanel />)
    expect(screen.queryByText('67%')).not.toBeInTheDocument()
    await screen.findByRole('link', { name: 'So sánh quyền lợi' })
    state.fetch.mockResolvedValue(response({ ...dna(), state: 'disabled', full: undefined, genres: [] }))
    act(() => window.dispatchEvent(new Event('cinemind:personalization-changed')))
    expect(await screen.findByText('Movie DNA đang tắt')).toBeInTheDocument()
    expect(screen.queryByText('Hành động')).not.toBeInTheDocument()
  })
})
