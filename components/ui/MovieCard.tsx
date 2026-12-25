import Link from '@/components/AppLink'
import { Star } from 'lucide-react'
import { MovieImage } from '@/components/ui/MovieImage'
import { HoverPreview, type PreviewMovie } from '@/components/ui/HoverPreview'
import { episodeLabel, getImageUrl, movieScore, type Movie } from '@/lib/api'
import { cn } from '@/lib/utils'

/** Score, year and original title in one quiet line under the name. */
export function MovieMeta({ movie }: { movie: Movie }) {
  const score = movieScore(movie)
  const other = movie.origin_name && movie.origin_name !== movie.name ? movie.origin_name : ''
  if (!score && !movie.year && !other) return null
  return (
    <p className="mt-1 flex items-center gap-2 text-xs text-fg-muted">
      {score && (
        <span className="inline-flex shrink-0 items-center gap-1 font-semibold text-fg-secondary" title={`Điểm ${score.source}`}>
          <Star className="h-3 w-3 fill-rating text-rating" aria-hidden />{score.value.toFixed(1)}
        </span>
      )}
      {movie.year > 0 && <span className="shrink-0">{movie.year}</span>}
      {other && <span className="truncate">{other}</span>}
    </p>
  )
}

interface MovieCardProps {
  movie: Movie
  /** Landscape picture instead of the poster. */
  wide?: boolean
  /** Place in a Top 10, shown big beside the name. */
  rank?: number
}

export function MovieCard({ movie, wide = false, rank }: MovieCardProps) {
  const episode = episodeLabel(movie)

  // Only these fields cross to the client when a server page renders the card.
  const preview: PreviewMovie = {
    slug: movie.slug, name: movie.name, originName: movie.origin_name, backdrop: movie.thumb_url, poster: movie.poster_url,
    year: movie.year, episode, rating: movieScore(movie)?.value, categories: movie.category?.slice(0, 3).map((item) => item.name) || [],
  }

  return (
    <HoverPreview movie={preview}>
      <article className="min-w-0">
        <Link href={`/movie/${movie.slug}`} className="group block rounded-lg">
          <div className={cn('relative overflow-hidden rounded-lg bg-surface-2 ring-1 ring-white/[0.07] transition-shadow duration-200 group-hover:shadow-card group-hover:ring-accent/50', wide ? 'aspect-video' : 'aspect-[2/3]')}>
            <MovieImage
              src={getImageUrl(wide ? movie.thumb_url || movie.poster_url : movie.poster_url)}
              alt={movie.name}
              fallbackLabel={movie.name}
              fill
              sizes={wide ? '(max-width: 640px) 78vw, (max-width: 1024px) 44vw, 340px' : '(max-width: 640px) 44vw, (max-width: 1024px) 29vw, 220px'}
              className="object-cover transition-transform duration-300 motion-safe:group-hover:scale-[1.04]"
            />
            {/* The one label a poster carries. Score and year live in the line below. */}
            {episode && <span className="absolute left-2 top-2 rounded-sm bg-black/80 px-1.5 py-0.5 text-xs font-semibold text-white">{episode}</span>}
          </div>

          <div className="mt-2 flex items-center gap-3">
            {rank && <span className="rank-number" aria-hidden>{rank}</span>}
            <div className="min-w-0 flex-1">
              <h3 className="truncate text-sm font-semibold text-fg transition-colors group-hover:text-accent-soft">{movie.name}</h3>
              <MovieMeta movie={movie} />
            </div>
          </div>
        </Link>
      </article>
    </HoverPreview>
  )
}
