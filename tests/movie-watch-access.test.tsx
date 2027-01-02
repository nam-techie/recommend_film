import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { MovieDetail } from '@/lib/api'

const mocks = vi.hoisted(() => ({
  viewer: { uid: 'viewer', getIdToken: vi.fn(async () => 'test-token') },
  user: null as null | object, query: '', records: [] as object[], player: vi.fn(),
  recorded: '', signal: vi.fn(), finalize: vi.fn(async () => undefined), save: vi.fn(),
}))
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(mocks.query) }))
vi.mock('@/hooks/useAppearance', () => ({ useAppearance: () => ({ titleStyle: 'default' }) }))
vi.mock('@/hooks/useShowcase', () => ({ useNearViewport: () => [() => undefined, false] }))
vi.mock('next/dynamic', () => ({ default: (load: () => unknown) => String(load).includes('SyncedHlsPlayer') ? (props: object) => { mocks.player(props); return <div data-testid="movie-player" /> } : () => null }))
vi.mock('@/components/auth/AuthProvider', () => ({ useAuth: () => ({ user: mocks.user, loading: false }) }))
vi.mock('@/components/auth/AuthDialog', () => ({ AuthDialog: ({ reason }: { reason?: string }) => <p>{reason}</p> }))
vi.mock('@/hooks/useWatchProgress', () => ({ useWatchProgress: () => ({ ready: true, episodeRecords: mocks.records, saveProgress: mocks.save }) }))
vi.mock('@/hooks/usePlaybackAnalytics', () => ({ usePlaybackAnalytics: (metadata: { episodeKey: string }) => (mocks.recorded = metadata.episodeKey, { signal: mocks.signal, finalize: mocks.finalize }) }))
vi.mock('@/components/account/MovieLibraryActions', () => ({ MovieLibraryActions: () => null }))
vi.mock('@/components/ui/MovieImage', () => ({ MovieImage: () => null }))

import { MovieDetailPage } from '@/components/pages/MovieDetailPage'

const episode = (number: number) => ({ name: `Tập ${number}`, slug: `tap-${number}`, link_m3u8: `/${number}.m3u8`, link_embed: '' })
const detail = (episodes = 1) => ({
  movie: { slug: 'van-gioi-doc-ton', name: 'Vạn Giới Độc Tôn', origin_name: 'Ten Thousand Worlds', content: 'Phim thử nghiệm', year: 2021, poster_url: '', thumb_url: '', category: [], country: [], actor: [], director: [], type: 'series', time: 'Đang cập nhật', episode_total: 24, quality: 'HD', lang: 'Vietsub', episode_current: 'Tập 1' },
  episodes: [{ server_name: 'Vietsub', server_data: Array.from({ length: episodes }, (_, index) => episode(index + 1)) }, ...(episodes > 1 ? [{ server_name: 'Thuyết Minh', server_data: [episode(2), episode(1)] }] : [])],
} as unknown as MovieDetail)
const allowed = () => new Response(JSON.stringify({ allowed: true, plan: 'ultra', usage: null, playbackGrant: { grantId: 'grant-1', expiresAt: Date.now() + 60_000 } }))
const record = (slug: string, more: object = {}) => ({ movieSlug: 'van-gioi-doc-ton', episodeId: `0-${Number(slug.split('-')[1]) - 1}-${slug}`, episodeName: slug, currentTime: 700, duration: 1400, percentage: 50, completed: false, updatedAt: 1, ...more })
const opened = () => JSON.parse(vi.mocked(fetch).mock.calls.at(-1)![1]!.body as string).episodeKey
const lastPlayer = () => mocks.player.mock.calls.at(-1)![0] as { initialTime: number; episode: { name: string }; onRequestServerChange?: () => void; onProgress: (time: number, duration: number, reason: string) => void }

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn()); window.scrollTo = vi.fn() as never
  mocks.user = mocks.viewer; mocks.query = ''; mocks.records = []; mocks.player.mockClear()
})
afterEach(() => { vi.unstubAllGlobals() })

describe('movie watch-access feedback', () => {
  it('records the film session under the key its permission was given for', async () => {
    vi.mocked(fetch).mockImplementation(async () => allowed())
    render(<MovieDetailPage initialDetail={detail(3)} />)
    fireEvent.click(screen.getByRole('button', { name: /^Tập 2/ }))
    await screen.findByTestId('movie-player')
    expect(mocks.recorded).toBe(opened())
  })

  it('does not jump to another episode when a version lacks the one being watched', async () => {
    vi.mocked(fetch).mockImplementation(async () => allowed())
    render(<MovieDetailPage initialDetail={detail(3)} />)
    expect(screen.getByRole('button', { name: 'Thuyết Minh' })).toBeEnabled()
    fireEvent.click(screen.getByRole('button', { name: /^Tập 3/ }))
    await screen.findByTestId('movie-player')
    expect(screen.getByRole('button', { name: 'Thuyết Minh' })).toBeDisabled()
    expect(lastPlayer().onRequestServerChange).toBeUndefined()
    fireEvent.click(screen.getByRole('button', { name: /^Tập 2/ }))
    await waitFor(() => expect(lastPlayer().episode.name).toBe('Tập 2'))
    expect(screen.getByRole('button', { name: 'Thuyết Minh' })).toBeEnabled()
  })

  it('shows retry instead of upgrade on a server failure and opens the movie after retry succeeds', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(new Response(JSON.stringify({ error: 'Không thể kiểm tra quyền xem phim.' }), { status: 500 })).mockResolvedValueOnce(allowed())
    render(<MovieDetailPage initialDetail={detail()} />)
    fireEvent.click(screen.getByRole('button', { name: /Xem ngay/ }))
    expect(await screen.findByRole('heading', { name: 'Chưa mở được phim' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Xem gói nâng cấp' })).not.toBeInTheDocument()
    expect(screen.queryByTestId('movie-player')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }))
    expect(await screen.findByTestId('movie-player')).toBeInTheDocument()
    expect(screen.queryByText(/không giới hạn/)).not.toBeInTheDocument()
    expect(fetch).toHaveBeenCalledTimes(2)
  })

  it('still locks a free account when the server reports a daily quota', async () => {
    vi.mocked(fetch).mockResolvedValue(new Response(JSON.stringify({ error: 'CinePass xem tối đa 3 phim khác nhau mỗi ngày.', code: 'MOVIE_DAILY_LIMIT', usage: { moviesUsed: 3, moviesLimit: 3, episodesUsed: 0, episodesLimit: 5, resetsAt: Date.now() + 60_000 } }), { status: 403 }))
    render(<MovieDetailPage initialDetail={detail()} />)
    fireEvent.click(screen.getByRole('button', { name: /Xem ngay/ }))
    expect(await screen.findByRole('heading', { name: 'Hôm nay bạn đã xem hết lượt' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Xem gói nâng cấp' })).toHaveAttribute('href', '/pricing')
    expect(screen.queryByTestId('movie-player')).not.toBeInTheDocument()
  })

  it('keeps playback closed on network failure without claiming the plan is insufficient', async () => {
    vi.mocked(fetch).mockRejectedValue(new TypeError('Failed to fetch'))
    render(<MovieDetailPage initialDetail={detail()} />)
    fireEvent.click(screen.getByRole('button', { name: /Xem ngay/ }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Thử lại' })).toBeInTheDocument())
    expect(screen.queryByTestId('movie-player')).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Xem gói nâng cấp' })).not.toBeInTheDocument()
  })

  it('asks a guest to sign in, then starts the film without another press', async () => {
    mocks.user = null
    vi.mocked(fetch).mockResolvedValue(allowed())
    const view = render(<MovieDetailPage initialDetail={detail()} />)
    fireEvent.click(screen.getByRole('button', { name: /Xem ngay/ }))
    expect(screen.getByText('Đăng nhập miễn phí để xem Vạn Giới Độc Tôn.')).toBeInTheDocument()
    expect(fetch).not.toHaveBeenCalled()
    mocks.user = mocks.viewer
    view.rerender(<MovieDetailPage initialDetail={detail()} />)
    expect(await screen.findByTestId('movie-player')).toBeInTheDocument()
    expect(fetch).toHaveBeenCalledTimes(1)
  })
})

describe('picking a film up again', () => {
  it('opens a "Xem tiếp" link on its episode and second, once', async () => {
    mocks.query = 'watch=1&episode=0-2-tap-3&t=700'
    vi.mocked(fetch).mockImplementation(async () => allowed())
    const view = render(<MovieDetailPage initialDetail={detail(4)} />)
    await screen.findByTestId('movie-player')
    expect(opened()).toBe('tap-3')
    expect(lastPlayer()).toMatchObject({ initialTime: 695, episode: { name: 'Tập 3' } })
    view.rerender(<MovieDetailPage initialDetail={detail(4)} />)
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('offers the unfinished episode, or the next one after a finished episode', () => {
    mocks.records = [record('tap-1', { completed: true, updatedAt: 1 }), record('tap-2', { updatedAt: 2 })]
    const view = render(<MovieDetailPage initialDetail={detail(4)} />)
    expect(screen.getByRole('button', { name: 'Xem tiếp Tập 2' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Tập 1, đã xem' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Tập 2, xem được 50%' })).toHaveAttribute('aria-current', 'true')
    view.unmount()
    mocks.records = [record('tap-2', { completed: true })]
    render(<MovieDetailPage initialDetail={detail(4)} />)
    expect(screen.getByRole('button', { name: 'Xem Tập 3' })).toBeInTheDocument()
  })

  it('keeps the episode and the second when another server is picked', async () => {
    vi.mocked(fetch).mockImplementation(async () => allowed())
    render(<MovieDetailPage initialDetail={detail(4)} />)
    fireEvent.click(screen.getByRole('button', { name: 'Tập 2' }))
    await screen.findByTestId('movie-player')
    act(() => lastPlayer().onProgress(321, 1400, 'timeupdate'))
    await act(async () => { lastPlayer().onRequestServerChange!() })
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2))
    await screen.findByTestId('movie-player')
    expect(lastPlayer()).toMatchObject({ initialTime: 321, episode: { name: 'Tập 2', serverName: 'Thuyết Minh' } })
  })
})
