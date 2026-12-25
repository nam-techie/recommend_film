'use client'

import type { ReactNode } from 'react'
import { Rail } from '@/components/sections/Rail'
import { SectionHeading } from '@/components/sections/SectionHeading'
import { MovieCard } from '@/components/ui/MovieCard'
import type { Movie } from '@/lib/api'

interface MovieRailProps {
  movies: Movie[]
  /** `wide` shows landscape stills, `ranked` numbers the films like a chart. */
  layout?: 'poster' | 'wide' | 'ranked'
  onMovieClick?: (movie: Movie) => void
  renderMovieMeta?: (movie: Movie) => ReactNode
}

export function MovieRail({ label, movies, layout = 'poster', onMovieClick, renderMovieMeta }: MovieRailProps & { label: string }) {
  return (
    <Rail label={label} className={layout === 'poster' ? undefined : `movie-rail-${layout}`}>
      {movies.map((movie, index) => (
        <div key={movie._id || movie.slug} className="min-w-0">
          <div onClick={() => onMovieClick?.(movie)}><MovieCard movie={movie} wide={layout === 'wide'} rank={layout === 'ranked' ? index + 1 : undefined} /></div>
          {renderMovieMeta?.(movie)}
        </div>
      ))}
    </Rail>
  )
}

export interface MovieSectionProps extends MovieRailProps {
  title: string
  subtitle?: string
  href?: string
}

export function MovieSection({ title, subtitle, href, ...rail }: MovieSectionProps) {
  if (!rail.movies.length) return null
  return (
    <section className="deferred-section">
      <SectionHeading title={title} subtitle={subtitle} href={href} />
      <MovieRail label={title} {...rail} />
    </section>
  )
}
