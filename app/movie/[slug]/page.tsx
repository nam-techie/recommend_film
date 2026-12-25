import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { MovieDetailPage } from '@/components/pages/MovieDetailPage'
import { getImageUrl, searchMovies, type Movie } from '@/lib/api'
import { getMoviePageData } from '@/lib/movie-data'

interface PageProps { params: { slug: string } }

export const revalidate = 600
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
  const category = movie.category?.[0]?.slug
  if (!category) return []
  try {
    const items: Movie[] = (await searchMovies({ category, limit: 13 })).items || []
    return items.filter((item) => item.slug !== movie.slug && item.poster_url).slice(0, 12)
      .map(({ _id, slug, name, origin_name, year, poster_url, thumb_url, episode_current, quality, tmdb, category }) => ({ _id, slug, name, origin_name, year, poster_url, thumb_url, episode_current, quality, tmdb, category: category?.slice(0, 3) }) as Movie)
  } catch {
    return []
  }
}

export default async function MoviePage({ params }: PageProps) {
  if (!params.slug || params.slug.length < 2) notFound()
  try {
    const detail = await getMoviePageData(params.slug)
    if (!detail?.movie || detail.status === false) notFound()
    return <MovieDetailPage slug={params.slug} initialDetail={detail} related={await relatedMovies(detail.movie)} />
  } catch (error) {
    // Only a film the provider does not have is "not found". An outage must not be cached as a missing page.
    if ((error as { status?: number }).status === 404) notFound()
    throw error
  }
}
