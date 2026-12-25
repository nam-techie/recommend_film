'use client'

import Link from '@/components/AppLink'
import dynamic from 'next/dynamic'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Bookmark, Info, Play, Star } from 'lucide-react'
import { useAuth } from '@/components/auth/AuthProvider'
import { Button } from '@/components/ui/button'
import { MovieImage } from '@/components/ui/MovieImage'
import { getImageUrl } from '@/lib/api'

// Loaded only after "Lưu": mounting it subscribes to the whole account.
const MovieLibraryActions = dynamic(() => import('@/components/account/MovieLibraryActions').then((module) => module.MovieLibraryActions), { ssr: false })

export interface PreviewMovie {
  slug: string
  name: string
  originName?: string
  backdrop: string
  poster: string
  year?: number
  episode?: string
  quality?: string
  rating?: number
  categories: string[]
}

const OPEN_DELAY = 350
const CLOSE_DELAY = 150

function SaveAction({ movie }: { movie: PreviewMovie }) {
  const { user } = useAuth()
  const [open, setOpen] = useState(false)
  if (!user) return <Button asChild size="sm" variant="glass"><Link href={`/login?returnUrl=${encodeURIComponent(`/movie/${movie.slug}`)}`}><Bookmark className="h-4 w-4" />Lưu</Link></Button>
  if (!open) return <Button type="button" size="sm" variant="glass" onClick={() => setOpen(true)}><Bookmark className="h-4 w-4" />Lưu</Button>
  return <MovieLibraryActions compact movie={{ slug: movie.slug, title: movie.name, poster: getImageUrl(movie.poster), year: movie.year }} />
}

/** Grows a detail card out of a poster after the mouse rests on it. Mouse and keyboard only, never touch. */
export function HoverPreview({ movie, children }: { movie: PreviewMovie; children: ReactNode }) {
  const anchor = useRef<HTMLDivElement>(null)
  const timer = useRef<number>()
  const [box, setBox] = useState<{ left: number; top: number; width: number } | null>(null)

  const cancel = () => window.clearTimeout(timer.current)
  const close = useCallback(() => { window.clearTimeout(timer.current); setBox(null) }, [])
  const closeSoon = () => { cancel(); timer.current = window.setTimeout(close, CLOSE_DELAY) }
  const openSoon = () => {
    cancel()
    timer.current = window.setTimeout(() => {
      if (!anchor.current || !window.matchMedia('(hover: hover) and (min-width: 768px)').matches) return
      const card = anchor.current.getBoundingClientRect()
      const width = Math.min(Math.max(card.width * 1.6, 300), 380)
      const height = width * 9 / 16 + 190
      setBox({
        width,
        left: Math.min(Math.max(12, card.left + card.width / 2 - width / 2), window.innerWidth - width - 12),
        top: Math.max(80, Math.min(card.top - 24, window.innerHeight - height - 12)),
      })
    }, OPEN_DELAY)
  }

  useEffect(() => () => window.clearTimeout(timer.current), [])
  useEffect(() => {
    if (!box) return
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') close() }
    // Only scrolling that moves the poster matters: the page or a rail around it.
    const onScroll = (event: Event) => { if (anchor.current && (event.target as Node).contains(anchor.current)) close() }
    window.addEventListener('keydown', onKey)
    window.addEventListener('scroll', onScroll, { passive: true, capture: true })
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('scroll', onScroll, { capture: true }) }
  }, [box, close])

  return (
    // The portal is a React child, so moving from the poster onto the preview does not count as leaving.
    <div
      ref={anchor}
      className="min-w-0"
      onPointerEnter={(event) => { if (event.pointerType === 'mouse') openSoon() }}
      onPointerLeave={closeSoon}
      onFocus={(event) => { if (event.target.matches(':focus-visible')) openSoon() }}
      onBlur={closeSoon}
    >
      {children}
      {box && createPortal(
        <div className="hover-preview fixed z-[60] overflow-hidden rounded-xl border border-white/15 bg-surface-1 text-left shadow-raised" style={box}>
          <Link href={`/movie/${movie.slug}?watch=1`} tabIndex={-1} aria-hidden className="relative block aspect-video bg-surface-2">
            <MovieImage src={getImageUrl(movie.backdrop || movie.poster)} alt="" fill sizes="380px" className="object-cover" />
            <span className="absolute inset-0 bg-gradient-to-t from-surface-1 to-transparent" />
          </Link>
          <div className="relative -mt-6 space-y-2 p-4 pt-0">
            <p className="font-display text-lg font-bold leading-tight text-fg">{movie.name}</p>
            {movie.originName && movie.originName !== movie.name && <p className="truncate text-xs text-fg-muted">{movie.originName}</p>}
            <p className="flex flex-wrap items-center gap-2 text-xs font-semibold text-fg-secondary">
              {movie.rating ? <span className="inline-flex items-center gap-1 rounded-sm bg-rating px-1.5 py-0.5 text-black"><Star className="h-3 w-3 fill-current" aria-hidden />{movie.rating.toFixed(1)}</span> : null}
              {movie.year ? <span>{movie.year}</span> : null}
              {movie.episode && <span>{movie.episode}</span>}
              {movie.quality && <span className="rounded-sm border border-white/25 px-1.5">{movie.quality}</span>}
            </p>
            {movie.categories.length > 0 && <p className="truncate text-xs text-fg-muted">{movie.categories.join(' • ')}</p>}
            {/* Saving must not also count as a click on the card underneath. */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Button asChild size="sm" variant="play"><Link href={`/movie/${movie.slug}?watch=1`}><Play className="h-4 w-4 fill-current" />Xem ngay</Link></Button>
              <span onClick={(event) => event.stopPropagation()}><SaveAction movie={movie} /></span>
              <Button asChild size="icon" variant="glass" className="ml-auto rounded-full"><Link href={`/movie/${movie.slug}`} aria-label={`Chi tiết ${movie.name}`} title="Chi tiết"><Info className="h-4 w-4" /></Link></Button>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </div>
  )
}
