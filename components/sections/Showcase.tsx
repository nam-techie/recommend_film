'use client'

import dynamic from 'next/dynamic'
import Link from '@/components/AppLink'
import { useRouter } from 'next/navigation'
import { useMemo, useState } from 'react'
import { Info, Play } from 'lucide-react'
import { MovieSection, type MovieSectionProps } from '@/components/sections/MovieSection'
import { SectionHeading } from '@/components/sections/SectionHeading'
import { Button } from '@/components/ui/button'
import { useAppearance } from '@/hooks/useAppearance'
import { useNearViewport, useShowcase } from '@/hooks/useShowcase'
import { SITE_THEMES } from '@/lib/appearance'
import { episodeLabel, getImageUrl, movieScore, type Movie } from '@/lib/api'
import imageLoader from '@/lib/image-loader'
import type { ShowcaseId } from '@/lib/plan-capability-types'

const AccordionGallery = dynamic(() => import('@/components/effects/AccordionGallery'), { ssr: false })
const DepthCarousel = dynamic(() => import('@/components/effects/DepthCarousel'), { ssr: false })

type Kind = Exclude<ShowcaseId, 'morph'>

const HEIGHT: Record<Kind, string> = { accordion: 'h-[420px]', depth: 'h-[460px]' }

const picture = (path: string, width: number) => imageLoader({ src: getImageUrl(path), width })
const facts = (movie: Movie) => {
  const score = movieScore(movie)
  return [score ? `★ ${score.value.toFixed(1)}` : '', movie.year || '', episodeLabel(movie), movie.category?.slice(0, 2).map((item) => item.name).join(', ')].filter(Boolean).join(' · ')
}

function Stage({ kind, movies, title }: { kind: Kind; movies: Movie[]; title: string }) {
  const router = useRouter()
  const [active, setActive] = useState(0)
  const colours = SITE_THEMES[useAppearance().theme]
  const open = (index: number) => { const movie = movies[index]; if (movie) router.push(`/movie/${movie.slug}`) }

  const accordion = useMemo(() => movies.slice(0, 7).map((movie) => ({ image: picture(movie.thumb_url || movie.poster_url, 640), label: movie.name, detail: facts(movie), link: `/movie/${movie.slug}`, alt: movie.name })), [movies])
  const posters = useMemo(() => movies.map((movie) => ({ image: picture(movie.poster_url, 384), alt: movie.name })), [movies])

  if (kind === 'accordion') return <AccordionGallery items={accordion} height={420} expandRatio={0.42} overlayColor={colours.bg} accentColor={colours.accent} grayscale={false} defaultIndex={0} ariaLabel={title} />

  const current = movies[active] || movies[0]
  // The stack starts beside its details and fans out to the right edge.
  return (
    <div className="grid h-full grid-cols-[minmax(0,1fr)_minmax(0,2fr)] items-center gap-6">
      <div className="flex min-w-0 flex-col items-start gap-3 pl-6">
        <p className="flex min-h-[5rem] max-w-full items-end font-display text-3xl font-bold leading-tight text-fg" aria-live="polite"><span className="line-clamp-2">{current.name}</span></p>
        <p className="max-w-full truncate text-sm text-fg-muted">{facts(current)}</p>
        <div className="flex items-center gap-3">
          <Button asChild size="sm" variant="play" className="rounded-full px-5"><Link href={`/movie/${current.slug}?watch=1`}><Play className="h-4 w-4 fill-current" />Xem ngay</Link></Button>
          <Button asChild size="sm" variant="glass" className="rounded-full px-4"><Link href={`/movie/${current.slug}`}><Info className="h-4 w-4" />Chi tiết</Link></Button>
        </div>
      </div>
      <div className="h-full min-w-0">
        <DepthCarousel items={posters} cardWidth={280} cardHeight={420} lead={72} spread={160} visibleCards={6} falloff={0.09} blur={2} tint={colours.bg} showIndicators={false} ariaLabel={title} onChange={setActive} onSelect={open} />
      </div>
    </div>
  )
}

/** A movie rail shown with a richer effect when the plan, screen and settings allow it. */
export function Showcase({ kind, ...section }: MovieSectionProps & { kind: Kind }) {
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
