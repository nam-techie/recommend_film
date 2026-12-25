'use client'

import { useRef, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { SectionHeading } from '@/components/sections/SectionHeading'
import { MovieCard } from '@/components/ui/MovieCard'
import type { Movie } from '@/lib/api'
import { cn } from '@/lib/utils'

interface MovieRailProps {
  movies: Movie[]
  /** `wide` shows landscape stills, `ranked` numbers the films like a chart. */
  layout?: 'poster' | 'wide' | 'ranked'
  onMovieClick?: (movie: Movie) => void
  renderMovieMeta?: (movie: Movie) => ReactNode
}

/** One row that scrolls sideways: by finger, or with arrows for a mouse. */
export function MovieRail({ label, movies, layout = 'poster', onMovieClick, renderMovieMeta }: MovieRailProps & { label: string }) {
  const rail = useRef<HTMLDivElement>(null)
  const scroll = (direction: 1 | -1) => rail.current?.scrollBy({ left: direction * rail.current.clientWidth * 0.85, behavior: 'smooth' })

  return (
    <div className="group/rail relative">
      <div ref={rail} className={cn('movie-rail', layout !== 'poster' && `movie-rail-${layout}`)}>
        {movies.map((movie, index) => (
          <div key={movie._id || movie.slug} className="min-w-0">
            <div onClick={() => onMovieClick?.(movie)}><MovieCard movie={movie} wide={layout === 'wide'} rank={layout === 'ranked' ? index + 1 : undefined} /></div>
            {renderMovieMeta?.(movie)}
          </div>
        ))}
      </div>
      {([[-1, ChevronLeft, 'left-0', 'Cuộn về trước'], [1, ChevronRight, 'right-0', 'Cuộn tiếp']] as const).map(([direction, Icon, side, name]) => (
        <button key={name} type="button" aria-label={`${name}: ${label}`} onClick={() => scroll(direction)} className={cn('rail-arrow', side)}>
          <Icon className="h-6 w-6" aria-hidden />
        </button>
      ))}
    </div>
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
