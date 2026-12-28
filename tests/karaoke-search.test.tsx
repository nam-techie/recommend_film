import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { KaraokeSongSearch } from '@/components/karaoke/KaraokeSongSearch'
import { karaokeQuery, parseSongs } from '@/lib/karaoke-search'
import { findSongs, readCatalog } from '@/lib/karaoke-catalog'
import { MonetizationError } from '@/lib/server/monetization-error'

const requireUser = vi.hoisted(() => vi.fn())
vi.mock('@/lib/server/firebase-admin', () => ({ requireUser }))
vi.mock('@/lib/server/api-response', () => ({ apiError: (e: any, text: string) => Response.json({ error: e?.status ? e.message : text }, { status: e?.status || 500 }) }))

const song = { videoId: 'abcdefghijk', title: 'Nơi Này Có Anh', channel: 'Kara' }

describe('finding a karaoke song', () => {
  it('spells the same search one way and leaves karaoke searches alone', () => {
    expect(karaokeQuery('  Nơi  Này Có Anh ')).toBe('nơi này có anh karaoke')
    expect(karaokeQuery('Beat Lạc Trôi')).toBe('beat lạc trôi'); expect(karaokeQuery('a')).toBe('')
  })

  it('reads titles as plain text and drops anything that is not a video', () => {
    expect(parseSongs({ items: [{ id: { videoId: 'abcdefghijk' }, snippet: { title: 'Em &amp; Anh &#39;24', channelTitle: 'A' } }, { id: {}, snippet: { title: 'kênh' } }] })).toEqual([{ videoId: 'abcdefghijk', title: "Em & Anh '24", channel: 'A' }])
    expect(parseSongs(null)).toEqual([])
  })

  it('looks through the catalogue while typing, without tone marks, exact names first', () => {
    const songs = readCatalog({ channels: ['ACV'], songs: [['aaaaaaaaaaa', 0, 'Có Anh Nơi Này Karaoke'], ['bbbbbbbbbbb', 0, 'Karaoke Nơi Này Có Anh'], ['ccccccccccc', 0, 'Đom Đóm Beat']] })
    expect(findSongs(songs, 'noi nay co anh').map(found => found.videoId)).toEqual(['bbbbbbbbbbb', 'aaaaaaaaaaa'])
    expect(findSongs(songs, 'dom')[0]).toMatchObject({ videoId: 'ccccccccccc', channel: 'ACV' }); expect(findSongs(songs, 'n')).toEqual([])
    for (const typo of ['noi nay co ah', 'nio nay co anh', 'noi nayy co anh']) expect(findSongs(songs, typo).map(found => found.videoId), typo).toContain('bbbbbbbbbbb')
    expect(findSongs(songs, 'noii nayy co anh')).toEqual([])
  })
})

describe('the song box', () => {
  const songs = Array.from({ length: 12 }, (_, i) => [`lactroi${String(i).padStart(4, '0')}`, 0, `Lạc Trôi Karaoke ${i}`])
  const show = (props = {}) => { const search = vi.fn(async () => [song]), add = vi.fn(async () => true); const view = render(<KaraokeSongSearch disabled={false} full={false} queued={[]} search={search} add={add} {...props} />); return { ...view, search, add, box: screen.getByRole('textbox') } }
  const type = (value: string) => fireEvent.change(screen.getByRole('textbox'), { target: { value } })
  const rows = () => screen.queryAllByRole('button', { name: /^Thêm / })
  beforeEach(() => { vi.stubGlobal('fetch', vi.fn(async () => Response.json({ channels: ['ACV'], songs }))) })

  it('shows a few songs while typing and more on Enter, without spending a search', async () => {
    const { box, search, add } = show()
    fireEvent.focus(box); type('lac tr'); await waitFor(() => expect(rows()).toHaveLength(4))
    fireEvent.click(rows()[0]); expect(add).toHaveBeenCalledWith('https://www.youtube.com/watch?v=lactroi0000', 'Lạc Trôi Karaoke 0')
    fireEvent.submit(screen.getByRole('search')); await waitFor(() => expect(rows()).toHaveLength(10))
    fireEvent.click(screen.getByRole('button', { name: 'Xem thêm' })); expect(rows()).toHaveLength(12); expect(search).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Tìm thêm trên YouTube' })); await screen.findByRole('button', { name: 'Thêm Nơi Này Có Anh' }); expect(search).toHaveBeenCalledOnce()
  })

  it('asks YouTube by itself for a song the catalogue does not have, and adds a pasted link at once', async () => {
    const { box, search, add } = show({ queued: ['abcdefghijk'] })
    fireEvent.focus(box); type('bài lạ'); fireEvent.submit(screen.getByRole('search'))
    expect(await screen.findByRole('button', { name: /đã có trong hàng chờ/ })).toBeDisabled(); expect(search).toHaveBeenCalledWith('bài lạ')
    type('https://youtu.be/12345678901'); fireEvent.click(screen.getByRole('button', { name: 'Thêm' }))
    await waitFor(() => expect(add).toHaveBeenLastCalledWith('https://youtu.be/12345678901', '')); expect(search).toHaveBeenCalledOnce()
  })
})

describe('search route', () => {
  const ask = async (q: string) => (await import('@/app/api/karaoke/search/route')).GET(new Request('http://localhost/api/karaoke/search?q=' + encodeURIComponent(q)))
  beforeEach(() => { vi.unstubAllGlobals(); vi.stubEnv('YOUTUBE_API_KEY', 'test-key'); requireUser.mockReset().mockResolvedValue({ uid: 'u' }) })

  it('asks for sign-in first and never puts the key in the address', async () => {
    const fetched = vi.fn(async (..._args: any[]) => Response.json({ items: [] })); vi.stubGlobal('fetch', fetched)
    requireUser.mockRejectedValueOnce(new MonetizationError('UNAUTHENTICATED', 'Đăng nhập', 401))
    expect((await ask('lạc trôi')).status).toBe(401); expect(fetched).not.toHaveBeenCalled()
    expect((await ask('lạc trôi')).status).toBe(200); expect(String(fetched.mock.calls[0][0])).not.toContain('test-key')
  })

  it('points to the link box when search is off or used up', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 403 })))
    expect((await (await ask('lạc trôi')).json()).error).toMatch(/hết lượt.*link/)
    vi.stubEnv('YOUTUBE_API_KEY', ''); expect((await (await ask('lạc trôi')).json()).error).toMatch(/chưa bật.*link/)
  })
})
