'use client'

import Link from 'next/link'
import type { ReactNode } from 'react'
import { ArrowRight } from 'lucide-react'
import { MovieCard } from '@/components/ui/MovieCard'
import type { Movie } from '@/lib/api'

interface MovieSectionProps {
  title: string
  subtitle?: string
  href?: string
  movies: Movie[]
  onMovieClick?: (movie: Movie) => void
  renderMovieMeta?: (movie: Movie) => ReactNode
}

export function MovieSection({ title, subtitle, href, movies, onMovieClick, renderMovieMeta }: MovieSectionProps) {
  if (!movies.length) return null

  return (
    <section className="deferred-section">
      <div className="mb-5 flex items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-fg sm:text-3xl">{title}</h2>
          {subtitle && <p className="mt-1 text-sm text-fg-muted">{subtitle}</p>}
        </div>
        {href && <Link href={href} className="flex shrink-0 items-center gap-1 text-sm font-semibold text-fg-secondary hover:text-fg">Xem tất cả <ArrowRight className="h-4 w-4" /></Link>}
      </div>
      <div className="movie-rail">
        {movies.map((movie) => <div key={movie._id || movie.slug}><div onClick={() => onMovieClick?.(movie)}><MovieCard movie={movie} /></div>{renderMovieMeta?.(movie)}</div>)}
      </div>
    </section>
  )
}
