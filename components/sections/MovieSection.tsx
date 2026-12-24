'use client'

import Link from 'next/link'
import { useRef, type ReactNode } from 'react'
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react'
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
      <div className="mb-4 flex items-end justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-title-1 text-fg">{title}</h2>
          {subtitle && <p className="mt-1 text-sm text-fg-muted">{subtitle}</p>}
        </div>
        {href && <Link href={href} className="flex min-h-11 shrink-0 items-center gap-1 text-sm font-semibold text-fg-secondary hover:text-accent-soft">Xem tất cả <ArrowRight className="h-4 w-4" aria-hidden /></Link>}
      </div>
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
