import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { MovieDetailPage } from '@/components/pages/MovieDetailPage'
import { fetchMovieCast, fetchMovieStills, getImageUrl, searchMovies, type CastMember, type Movie } from '@/lib/api'
import { toCard } from '@/lib/home-data'
import { getMoviePageData } from '@/lib/movie-data'

interface PageProps { params: { slug: string } }

export const revalidate = 900
// Without this Next.js renders the page again for every visit and ignores `revalidate`. Empty: nothing at build time, each film on first visit.
export function generateStaticParams() { return [] }

function plainText(value?: string) {
  return (value || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  try {
    const detail = await getMoviePageData(params.slug)
    const movie = detail.movie
    const description = plainText(movie.content).slice(0, 155) || `Xem ${movie.name} chất lượng cao tại CineMind.`
    const image = getImageUrl(movie.thumb_url || movie.poster_url)
    return {
      title: `${movie.name}${movie.origin_name ? ` (${movie.origin_name})` : ''} - CineMind`,
      description,
      alternates: { canonical: `/movie/${movie.slug}` },
      openGraph: { title: movie.name, description, type: 'video.movie', images: [{ url: image, alt: movie.name }] },
      twitter: { card: 'summary_large_image', title: movie.name, description, images: [image] },
    }
  } catch {
    return { title: 'Phim không tồn tại - CineMind' }
  }
}

// Related titles are a bonus: a provider error must not take the movie page down.
async function relatedMovies(movie: Movie): Promise<Movie[]> {
  const category = movie.category?.[0]?.slug, country = movie.country?.[0]?.slug
  if (!category) return []
  const search = async (filter: { country?: string }): Promise<Movie[]> => {
    try { return ((await searchMovies({ category, ...filter, limit: 13 })).items || []).filter((item: Movie) => item.slug !== movie.slug && item.poster_url) } catch { return [] }
  }
  // Same genre and country first; the genre alone fills up what is missing.
  const near = country ? await search({ country }) : []
  const more = near.length >= 12 ? [] : await search({})
  return [...new Map([...near, ...more].map((item) => [item.slug, item])).values()].slice(0, 12).map((item) => toCard(item))
}

const namesOnly = (names: string[] = []): CastMember[] => names.filter((name) => name && name !== 'Đang cập nhật').map((name) => ({ name, character: '', photo: null }))

export default async function MoviePage({ params }: PageProps) {
  if (!params.slug || params.slug.length < 2) notFound()
  try {
    const detail = await getMoviePageData(params.slug)
    if (!detail?.movie || detail.status === false) notFound()
    const [related, stills, cast] = await Promise.all([relatedMovies(detail.movie), fetchMovieStills(params.slug), fetchMovieCast(params.slug)])
    return <MovieDetailPage initialDetail={detail} related={related} stills={stills.slice(0, 12)} cast={(cast.length ? cast : namesOnly(detail.movie.actor)).slice(0, 16)} />
  } catch (error) {
    // Only a film the provider does not have is "not found". An outage must not be cached as a missing page.
    if ((error as { status?: number }).status === 404) notFound()
    throw error
  }
}
