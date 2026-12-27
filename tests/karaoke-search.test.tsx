import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { KaraokeSongSearch } from '@/components/karaoke/KaraokeSongSearch'
import { karaokeQuery, parseSongs } from '@/lib/karaoke-search'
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

  it('adds a found song with one tap, and a pasted link without searching', async () => {
    const search = vi.fn(async () => [song]), add = vi.fn(async () => true)
    const view = render(<KaraokeSongSearch disabled={false} full={false} queued={[]} search={search} add={add} />)
    const box = screen.getByRole('textbox')
    fireEvent.change(box, { target: { value: 'nơi này có anh' } }); fireEvent.click(screen.getByRole('button', { name: 'Tìm' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Thêm Nơi Này Có Anh' }))
    expect(add).toHaveBeenCalledWith('https://www.youtube.com/watch?v=abcdefghijk', 'Nơi Này Có Anh')
    view.rerender(<KaraokeSongSearch disabled={false} full={false} queued={['abcdefghijk']} search={search} add={add} />)
    expect(screen.getByRole('button', { name: /đã có trong hàng chờ/ })).toBeDisabled()
    fireEvent.change(box, { target: { value: 'https://youtu.be/12345678901' } }); fireEvent.click(screen.getByRole('button', { name: 'Thêm' }))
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
