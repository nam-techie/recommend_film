import { describe, expect, it, vi } from 'vitest'
import { bannerPicks, homeTopics, topRated, uniqueRails } from '@/lib/home-data'
import { episodeLabel, movieScore, type Movie } from '@/lib/api'
import imageLoader, { sameOriginImage } from '@/lib/image-loader'

vi.mock('server-only', () => ({}))
vi.mock('@/lib/server/content', () => ({ getPublicHomeContent: vi.fn() }))

const movie = (slug: string, more: object = {}) => ({ slug, name: slug, poster_url: 'p', thumb_url: `uploads/${slug}.jpg`, actor: ['x'], content: 'long', ...more }) as unknown as Movie
const imdb = (vote_average: number, vote_count = 5000) => ({ imdb: { id: 'tt', vote_average, vote_count } })

describe('home rails', () => {
  it('shows each title once, refills from the extras and drops unused fields', () => {
    const [first, second] = uniqueRails([['1', '2', '9'].map((slug) => movie(slug)), ['2', '3', '4', '5'].map((slug) => movie(slug))], 2, [movie('9')])
    expect(first.map((item) => item.slug)).toEqual(['1', '2'])
    expect(second.map((item) => item.slug)).toEqual(['3', '4'])
    expect(second[0]).not.toHaveProperty('actor')
    expect(second[0]).not.toHaveProperty('content')
  })

  it('puts only liked films with a clean picture on the banner', () => {
    expect(bannerPicks([movie('cam', { ...imdb(9), quality: 'CAM' }), movie('dull', imdb(5)), movie('unknown'), movie('good', imdb(8))]).map((item) => item.slug)).toEqual(['good'])
  })

  it('gives each genre its own picture and skips genres without a film', () => {
    const genre = (slug: string) => ({ category: [{ slug }] })
    expect(homeTopics([movie('a', genre('hanh-dong')), movie('b', genre('kinh-di'))]).map((topic) => [topic.href, topic.image.endsWith('a.jpg') || topic.image.endsWith('b.jpg')])).toEqual([['/genre/hanh-dong', true], ['/genre/kinh-di', true]])
  })

  it('passes over films whose picture path was copied from another site', () => {
    const action = { category: [{ slug: 'hanh-dong' }] }
    const films = [movie('gone', { ...action, thumb_url: 'https://phimimg.com/wikipedia/en/gone.jpeg' }), movie('kept', { ...action, thumb_url: 'https://phimimg.com/uploads/kept.webp' })]
    expect(homeTopics(films).map((topic) => topic.image)).toEqual(['https://phimimg.com/uploads/kept.webp'])
  })
})

describe('scores', () => {
  it('trusts IMDb from 1,000 votes, then TMDB from 100, then says nothing', () => {
    const tmdb = (vote_average: number, vote_count: number) => ({ type: 'movie', id: '1', vote_average, vote_count })
    expect(movieScore({ imdb: { id: 'tt', vote_average: 8.4, vote_count: 1000 }, tmdb: tmdb(6, 9000) })).toEqual({ value: 8.4, source: 'IMDb' })
    expect(movieScore({ imdb: { id: 'tt', vote_average: 10, vote_count: 3 }, tmdb: tmdb(6.5, 100) })).toEqual({ value: 6.5, source: 'TMDB' })
    expect(movieScore({ tmdb: tmdb(10, 2) })).toBeNull()
    expect(movieScore({ imdb: { id: null } })).toBeNull()
  })

  it('ranks best first and ignores repeats and thinly voted titles', () => {
    expect(topRated([movie('few', imdb(10, 2)), movie('b', imdb(7)), movie('a', imdb(9)), movie('a', imdb(9))]).map((item) => item.slug)).toEqual(['a', 'b'])
  })
})

describe('poster label and pictures', () => {
  it.each([['Full', 'FHD', ''], ['Hoàn Tất (16/16)', 'FHD', 'Đủ 16 tập'], ['Tập 8', 'FHD', 'Tập 8'], ['Hoàn Tất (12/16)', 'HD', 'Hoàn Tất (12/16)'], ['Full', 'CAM', 'Bản quay lén']])('reads %s in %s as "%s"', (episode_current, quality, label) => {
    expect(episodeLabel({ episode_current, quality })).toBe(label)
  })

  it('asks TMDB directly for the right size, and copies it to our address only for WebGL', () => {
    const still = 'https://image.tmdb.org/t/p/original/x.jpg'
    expect([128, 384, 640, 1920].map((width) => imageLoader({ src: still, width }))).toEqual(['w185', 'w300', 'w780', 'w1280'].map((size) => `https://image.tmdb.org/t/p/${size}/x.jpg`))
    expect(sameOriginImage(still, 1600)).toBe(`/api/img?u=${encodeURIComponent('https://image.tmdb.org/t/p/w1280/x.jpg')}&w=1280&q=72`)
    expect(imageLoader({ src: 'https://phimimg.com/a.jpg', width: 192 })).toContain('/api/img?u=')
  })
})
