import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ViewingStats } from '@/components/account/ViewingStats'

const state = vi.hoisted(() => ({ user: null as { uid: string; getIdToken: () => Promise<string> } | null, plan: 'ultra', fetch: vi.fn() }))
vi.mock('@/components/auth/AuthProvider', () => ({ useAuth: () => ({ user: state.user }) }))
vi.mock('@/hooks/useEntitlement', () => ({ useEntitlement: () => ({ entitlement: { uid: state.user?.uid, plan: state.plan } }) }))
vi.mock('@/components/monetization/MonetizationLink', () => ({ MonetizationLink: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a> }))

const basic = { titles: 3, episodes: 9, sessions: 12, minutes: 90 }
const full = (genre = 'Hành động') => ({ level: 'advanced', state: 'ready', basic, days: { '2026-12-01': 90 }, recap: {}, full: { ...basic, completionPercent: 67, returnSessions: 0, genres: [{ name: genre, percent: 60 }], timeBands: [{ name: 'Tối', percent: 100 }], weeks: [{ label: '01/12', minutes: 30, sessions: 2 }, { label: '08/12', minutes: 60, sessions: 4 }], months: [{ label: '2026-10', minutes: 60, sessions: 1 }, { label: '2026-11', minutes: 180, sessions: 2 }] }, advanced: { state: 'ready', shifts: [{ name: genre, previousPercent: 20, recentPercent: 60, change: 40 }], newGenres: ['Hài'] } })
const answer = (body: unknown, ok = true) => ({ ok, json: async () => body })

beforeEach(() => {
  state.user = { uid: 'u', getIdToken: async () => 'token' }; state.plan = 'ultra'
  state.fetch.mockReset().mockImplementation(async () => answer(full()))
  vi.stubGlobal('fetch', state.fetch)
})
afterEach(() => vi.unstubAllGlobals())

describe('viewing statistics', () => {
  it('reads once for a paid plan and says the numbers in everyday words', async () => {
    render(<ViewingStats />)
    expect(await screen.findByText('1,5 giờ')).toBeInTheDocument()
    expect(screen.getByText('67%')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Tuần từ 08/12: 1 giờ, 4 lượt xem' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Tháng 11' }).parentElement).toHaveTextContent('Bạn xem 3 giờ, nhiều hơn tháng trước đó 2 giờ.')
    expect(screen.getByText(/Xem nhiều hơn/)).toHaveTextContent('Xem nhiều hơn Hành động: từ 20% thành 60%')
    // Coming back to the tab must not call the server again.
    act(() => window.dispatchEvent(new Event('focus')))
    expect(state.fetch).toHaveBeenCalledTimes(1)
  })

  it('gives the free plan its two genres and a way to compare plans', async () => {
    state.plan = 'normal'
    state.fetch.mockImplementation(async (path: string) => answer(path.endsWith('movie-dna') ? { genres: [{ name: 'Tâm lý', affinity: 100 }] } : { level: 'preview', state: 'ready', basic, days: {} }))
    render(<ViewingStats />)
    expect(await screen.findByText('Tâm lý')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'So sánh các gói' })).toHaveAttribute('href', '/pricing')
    expect(screen.queryByText('Mỗi tuần bạn xem bao nhiêu')).not.toBeInTheDocument()
  })

  it('explains why there is nothing, and recovers from a failed read', async () => {
    state.fetch.mockResolvedValueOnce(answer({ ...full(), state: 'disabled' }))
    const view = render(<ViewingStats />)
    expect(await screen.findByRole('heading', { name: 'Thống kê đang tắt' })).toBeInTheDocument()
    view.unmount()
    state.fetch.mockResolvedValueOnce(answer({ error: 'Tạm mất kết nối' }, false))
    render(<ViewingStats />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Tạm mất kết nối')
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }))
    expect(await screen.findByText('Giờ hay xem')).toBeInTheDocument()
  })

  it('never shows one account the numbers of another', async () => {
    let finish!: (value: unknown) => void
    state.fetch.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve }))
    const view = render(<ViewingStats />)
    await waitFor(() => expect(state.fetch).toHaveBeenCalledTimes(1))
    state.user = { uid: 'other', getIdToken: async () => 'token-other' }
    state.fetch.mockResolvedValue(answer(full('Gu của B')))
    view.rerender(<ViewingStats />)
    expect((await screen.findAllByText(/Gu của B/)).length).toBeGreaterThan(0)
    await act(async () => { finish(answer(full())) })
    expect(screen.queryByText('Hành động')).not.toBeInTheDocument()
    state.user = null; view.rerender(<ViewingStats />)
    expect(screen.queryByText(/Gu của B/)).not.toBeInTheDocument()
  })
})
