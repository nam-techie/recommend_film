'use client'

import { useRef, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { SectionHeading } from '@/components/sections/SectionHeading'
import { MovieCard } from '@/components/ui/MovieCard'
import type { Movie } from '@/lib/api'
import { cn } from '@/lib/utils'

interface MovieSectionProps {
  title: string
  subtitle?: string
  href?: string
  movies: Movie[]
  /** Big position numbers beside each poster (Top 10 rail). */
  ranked?: boolean
  onMovieClick?: (movie: Movie) => void
  renderMovieMeta?: (movie: Movie) => ReactNode
}

export function MovieSection({ title, subtitle, href, movies, ranked, onMovieClick, renderMovieMeta }: MovieSectionProps) {
  const rail = useRef<HTMLDivElement>(null)
  if (!movies.length) return null

  const scroll = (direction: 1 | -1) => rail.current?.scrollBy({ left: direction * rail.current.clientWidth * 0.85, behavior: 'smooth' })

  return (
    <section className="deferred-section group/rail">
      <SectionHeading title={title} subtitle={subtitle} href={href} />
      <div className="relative">
        <div ref={rail} className={cn('movie-rail', ranked && 'movie-rail-ranked')}>
          {movies.map((movie, index) => (
            <div key={movie._id || movie.slug} className="min-w-0">
              <div className={cn(ranked && 'flex items-end')} onClick={() => onMovieClick?.(movie)}>
                {ranked && <span aria-hidden className="rank-number">{index + 1}</span>}
                <div className="min-w-0 flex-1"><MovieCard movie={movie} /></div>
              </div>
              {renderMovieMeta?.(movie)}
            </div>
          ))}
        </div>
        {([[-1, ChevronLeft, 'left-0', 'Cuộn về trước'], [1, ChevronRight, 'right-0', 'Cuộn tiếp']] as const).map(([direction, Icon, side, label]) => (
          <button key={label} type="button" aria-label={`${label}: ${title}`} onClick={() => scroll(direction)} className={cn('rail-arrow', side)}>
            <Icon className="h-6 w-6" aria-hidden />
          </button>
        ))}
      </div>
    </section>
  )
}
