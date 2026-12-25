import { describe, expect, it, vi } from 'vitest'
import { topRated, uniqueRails } from '@/lib/home-data'
import type { Movie } from '@/lib/api'

vi.mock('server-only', () => ({}))
vi.mock('@/lib/server/content', () => ({ getPublicHomeContent: vi.fn() }))

const movie = (slug: string) => ({ slug, name: slug, poster_url: 'p', actor: ['x'], content: 'long' }) as unknown as Movie
const rail = (id: string, slugs: string[]) => ({ id, title: id, subtitle: '', href: '/', movies: slugs.map(movie) })

describe('home rails', () => {
  it('shows each title once, refills from the extras and drops unused fields', () => {
    const [first, second] = uniqueRails([rail('a', ['1', '2']), rail('b', ['2', '3', '4', '5'])], 2)
    expect(first.movies.map((item) => item.slug)).toEqual(['1', '2'])
    expect(second.movies.map((item) => item.slug)).toEqual(['3', '4'])
    expect(second.movies[0]).not.toHaveProperty('actor')
    expect(second.movies[0]).not.toHaveProperty('content')
  })
})

describe("top rated", () => {
  it("ignores thinly voted titles and repeats, best first", () => {
    const rated = (slug: string, vote_average: number, vote_count: number) => ({ slug, tmdb: { vote_average, vote_count } }) as unknown as Movie
    expect(topRated([rated("few", 10, 2), rated("b", 7, 90), rated("a", 9, 90), rated("a", 9, 90)]).map((item) => item.slug)).toEqual(["a", "b"])
  })
})
