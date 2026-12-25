import 'server-only'

import { fetchMoviesByCategory, fetchMoviesByCountry, fetchTheaterMovies, getImageUrl, type CategoryApiResponse, type Movie } from '@/lib/api'
import { toCard, topRated } from '@/lib/home-data'
import { getNavigationData } from '@/lib/navigation-data'

const DAY = 86_400

export interface Topic { name: string; href: string; image: string; count: number }

/** Next.js rebuilds a page as often as its shortest-lived answer. A second try with a short life brings an incomplete page back in minutes instead of a day. */
async function daily<T>(load: (revalidate: number) => Promise<T>): Promise<T | null> {
  for (const revalidate of [DAY, 300]) {
    try { return await load(revalidate) } catch { /* try once more, then leave it out */ }
  }
  return null
}

async function withPictures(base: string, items: Array<{ name: string; slug: string }>, load: (slug: string, revalidate: number) => Promise<CategoryApiResponse>): Promise<Topic[]> {
  const lists: Array<CategoryApiResponse | null> = []
  // A few at a time, so the free provider does not see sixty requests at once.
  for (let start = 0; start < items.length; start += 8) {
    lists.push(...await Promise.all(items.slice(start, start + 8).map((item) => daily((revalidate) => load(item.slug, revalidate)))))
  }
  const used = new Set<string>()
  return items.flatMap((item, index) => {
    const list = lists[index]
    const count = list?.data?.params?.pagination?.totalItems || 0
    if (list && !count) return []
    const movies: Movie[] = (list?.data?.items || []).filter((movie: Movie) => movie.thumb_url)
    const movie = movies.find((candidate) => !used.has(candidate.slug)) || movies[0]
    if (movie) used.add(movie.slug)
    return [{ name: item.name, href: `${base}/${item.slug}`, image: movie ? getImageUrl(movie.thumb_url) : '', count }]
  })
}

export async function getGenreTopics() {
  const { genres } = await getNavigationData()
  return withPictures('/genre', genres, (slug, revalidate) => fetchMoviesByCategory(slug, { limit: 12 }, { revalidate }))
}

export async function getCountryTopics() {
  const { countries } = await getNavigationData()
  const topics = await withPictures('/country', countries, (slug, revalidate) => fetchMoviesByCountry(slug, { limit: 12 }, { revalidate }))
  return topics.sort((a, b) => b.count - a.count)
}

/** The best scores among every film that ran in cinemas. */
export async function getTopRatedFilms(size = 60) {
  const first = await daily((revalidate) => fetchTheaterMovies(1, 64, revalidate))
  const { totalPages = 1, totalItems = 0 } = first?.data?.params?.pagination || {}
  const rest = await Promise.all(Array.from({ length: Math.min(totalPages, 30) - 1 }, (_, index) => daily((revalidate) => fetchTheaterMovies(index + 2, 64, revalidate))))
  const movies = topRated([first, ...rest].flatMap((page) => (page?.data?.items || []) as Movie[]), size)
  return { movies: movies.map((movie) => toCard(movie)), total: totalItems }
}
