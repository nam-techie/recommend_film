import 'server-only'
import { fetchMovieDetail, searchMovies, type Movie } from '@/lib/api'
import { validMovieSlug } from '@/lib/movie-lists'

// Editorial slugs are already public. Never hydrate a private library here.
export async function retrieveEditorialCandidates(slugs: string[], catalog: Movie[]): Promise<Movie[]> {
  const known = new Map(catalog.map(movie => [movie.slug, movie]))
  const selected = [...new Set(slugs.filter(validMovieSlug))].slice(0, 12)
  const results = await Promise.allSettled(selected.map(async slug => {
    if (known.has(slug)) return known.get(slug)!
    const result = await fetchMovieDetail(slug, { signal: AbortSignal.timeout(4000) })
    return result.status && result.movie?.slug === slug ? result.movie : null
  }))
  return results.flatMap(result => result.status === 'fulfilled' && result.value ? [result.value] : [])
}

// Generic public catalog requests deliberately receive no UID, watch history,
// favorite genre, library slug or other private personalization input.
export async function retrieveRecommendationCandidates(baseline: Movie[], expand: boolean): Promise<Movie[]> {
  if (!expand) return baseline
  const results = await Promise.allSettled([2, 3].map(async page => searchMovies(
    { page, limit: 24 }, { signal: AbortSignal.timeout(4000) },
  )))
  const candidates = [...baseline]
  for (const result of results) {
    if (result.status !== 'fulfilled' || !Array.isArray(result.value.items)) continue
    candidates.push(...result.value.items.slice(0, 24))
  }
  return candidates
}
