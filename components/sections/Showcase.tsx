'use client'

import dynamic from 'next/dynamic'
import Link from '@/components/AppLink'
import { useRouter } from 'next/navigation'
import { useMemo, useState } from 'react'
import { Info, Play } from 'lucide-react'
import { MovieSection } from '@/components/sections/MovieSection'
import { SectionHeading } from '@/components/sections/SectionHeading'
import { Button } from '@/components/ui/button'
import { useNearViewport, useShowcase } from '@/hooks/useShowcase'
import { getImageUrl, type Movie } from '@/lib/api'
import imageLoader from '@/lib/image-loader'
import type { ShowcaseId } from '@/lib/plan-capability-types'

const AccordionGallery = dynamic(() => import('@/components/effects/AccordionGallery'), { ssr: false })
const DepthCarousel = dynamic(() => import('@/components/effects/DepthCarousel'), { ssr: false })
const FlexCarousel = dynamic(() => import('@/components/effects/FlexCarousel'), { ssr: false })

type Kind = Exclude<ShowcaseId, 'morph'>
interface ShowcaseProps {
  kind: Kind
  title: string
  subtitle?: string
  href?: string
  movies: Movie[]
}

const HEIGHT: Record<Kind, string> = { accordion: 'h-[420px]', depth: 'h-[460px]', flex: 'h-[480px]' }

// Through our own proxy: same origin, so WebGL may read the pixels.
const picture = (path: string, width: number) => imageLoader({ src: getImageUrl(path), width })
const facts = (movie: Movie) => [movie.tmdb?.vote_average ? `★ ${movie.tmdb.vote_average.toFixed(1)}` : '', movie.year || '', movie.episode_current, movie.category?.slice(0, 2).map((item) => item.name).join(', ')].filter(Boolean).join(' · ')

function Stage({ kind, movies, title }: { kind: Kind; movies: Movie[]; title: string }) {
  const router = useRouter()
  const [active, setActive] = useState(0)
  const open = (index: number) => { const movie = movies[index]; if (movie) router.push(`/movie/${movie.slug}`) }

  const accordion = useMemo(() => movies.slice(0, 7).map((movie) => ({ image: picture(movie.thumb_url || movie.poster_url, 640), label: movie.name, detail: facts(movie), link: `/movie/${movie.slug}`, alt: movie.name })), [movies])
  const posters = useMemo(() => movies.map((movie) => ({ image: picture(movie.poster_url, 384), alt: movie.name })), [movies])
  const lenses = useMemo(() => movies.map((movie) => ({ src: picture(movie.poster_url, 640), title: movie.name, alt: movie.name })), [movies])

  if (kind === 'accordion') return <AccordionGallery items={accordion} height={420} expandRatio={0.42} overlayColor="#070910" accentColor="#e879f9" defaultIndex={0} ariaLabel={title} />

  const current = movies[active] || movies[0]
  const details = (className: string, titleClass: string) => (
    <div className={className}>
      <p className={`max-w-full truncate font-display font-bold text-fg ${titleClass}`} aria-live="polite">{current.name}</p>
      <p className="max-w-full truncate text-sm text-fg-muted">{facts(current)}</p>
      <div className="flex items-center gap-3">
        <Button asChild size="sm" variant="play" className="rounded-full px-5"><Link href={`/movie/${current.slug}?watch=1`}><Play className="h-4 w-4 fill-current" />Xem ngay</Link></Button>
        <Button asChild size="sm" variant="glass" className="rounded-full px-4"><Link href={`/movie/${current.slug}`}><Info className="h-4 w-4" />Chi tiết</Link></Button>
      </div>
    </div>
  )

  // The depth stack leans to the right, so its details sit on the left to balance it.
  if (kind === 'depth') return (
    <div className="grid h-full grid-cols-[minmax(0,1fr)_minmax(0,2fr)] items-center gap-6">
      {details('flex min-w-0 flex-col items-start gap-3 pl-6', 'text-3xl')}
      <div className="h-full min-w-0">
        <DepthCarousel items={posters} cardWidth={260} cardHeight={390} spread={130} tint="#070910" showIndicators={false} onChange={setActive} onSelect={open} />
      </div>
    </div>
  )

  return (
    <>
      <div className="h-[360px]">
        <FlexCarousel items={lenses} cardHeight={0.82} captureWheel={false} focusOnClick={false} captions={false} onChange={setActive} onSelect={open} />
      </div>
      {details('mt-2 flex h-[112px] flex-col items-center justify-center gap-1 text-center', 'text-lg')}
    </>
  )
}

/** A movie rail shown with a richer effect when the plan, screen and settings allow it. */
export function Showcase({ kind, ...section }: ShowcaseProps) {
  const enabled = useShowcase(kind)
  const [ref, near] = useNearViewport()
  if (!section.movies.length) return null
  if (!enabled) return <MovieSection {...section} />

  return (
    <section ref={ref} aria-label={section.title}>
      <SectionHeading title={section.title} subtitle={section.subtitle} href={section.href} />
      {/* Fixed height, so mounting and unmounting never shifts the page. */}
      <div className={HEIGHT[kind]}>{near && <Stage kind={kind} movies={section.movies} title={section.title} />}</div>
      {/* The canvas effects show one title at a time; every link stays reachable here. */}
      <ul className="sr-only">{section.movies.map((movie) => <li key={movie.slug}><Link href={`/movie/${movie.slug}`}>{movie.name}</Link></li>)}</ul>
    </section>
  )
}
