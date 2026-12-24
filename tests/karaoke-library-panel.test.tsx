import { act, fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { KaraokeLibraryPanel } from '@/components/karaoke/KaraokeLibraryPanel'

const song = (videoId: string, title: string) => ({ videoId, title, favorite: true, savedAt: 1, url: 'https://www.youtube.com/watch?v=' + videoId })
const library = { revision: 1, songs: { a: song('a', 'Bài A'), b: song('b', 'Bài B') }, playlists: { p: { id: 'p', name: 'Cuối tuần', videoIds: ['a'] } } }
const setup = (playlistMode: boolean, remaining = 20) => {
  const props = { library, loading: false, playlistMode, remaining, canQueue: true, busy: false, mutate: vi.fn(async () => {}), reload: vi.fn(async () => {}), exportSongs: vi.fn(async () => {}), enqueue: vi.fn(async () => {}), run: async (job: () => Promise<unknown>) => { await job() } }
  render(<KaraokeLibraryPanel {...props} />); return props
}
const click = (name: string | RegExp) => act(async () => { fireEvent.click(screen.getByRole('button', { name })) })

describe('karaoke library', () => {
  it('offers bulk actions only for chosen songs and never overfills the queue', async () => {
    const props = setup(false, 1)
    expect(screen.queryByRole('region', { name: 'Bài đã chọn' })).toBeNull()
    fireEvent.click(screen.getByLabelText('Chọn Bài A')); fireEvent.click(screen.getByLabelText('Chọn Bài B'))
    expect(screen.getByRole('button', { name: 'Thêm vào hàng chờ' })).toBeDisabled()
    fireEvent.click(screen.getByLabelText('Chọn Bài B')); await click('Thêm vào hàng chờ')
    expect(props.enqueue).toHaveBeenCalledWith([{ url: library.songs.a.url, label: 'Bài A' }]); expect(screen.queryByRole('region', { name: 'Bài đã chọn' })).toBeNull()
  })
  it('deletes a playlist only after a second click', async () => {
    const props = setup(true)
    await click('Xóa playlist'); expect(props.mutate).not.toHaveBeenCalled()
    await click('Bấm lần nữa để xóa'); expect(props.mutate).toHaveBeenCalledWith({ action: 'playlist:delete', id: 'p' })
  })
})
