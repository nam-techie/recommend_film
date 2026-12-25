'use client'

import dynamic from 'next/dynamic'
import Link from '@/components/AppLink'
import { useMemo, useState } from 'react'
import { Play } from 'lucide-react'
import { Rail } from '@/components/sections/Rail'
import { SectionHeading } from '@/components/sections/SectionHeading'
import { MovieImage } from '@/components/ui/MovieImage'
import { WatchProgressBar } from '@/components/ui/WatchProgressBar'
import { Button } from '@/components/ui/button'
import { useCarouselScreen, useNearViewport } from '@/hooks/useShowcase'
import { useWatchProgress } from '@/hooks/useWatchProgress'
import { sameOriginImage } from '@/lib/image-loader'
import type { WatchProgress } from '@/lib/watch-party-types'
import { episodeText } from '@/lib/watch-sync'

const FlexCarousel = dynamic(() => import('@/components/effects/FlexCarousel'), { ssr: false })

const formatTime = (seconds: number) => {
  const total = Math.max(0, Math.floor(seconds))
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const secs = total % 60
  const pad = (value: number) => value.toString().padStart(2, '0')
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(secs)}` : `${minutes}:${pad(secs)}`
}

const resumeHref = (item: WatchProgress) => `/movie/${item.movieSlug}?watch=1&episode=${encodeURIComponent(item.episodeId)}&t=${Math.floor(item.currentTime)}`
const timeLeft = (item: WatchProgress) => `Còn ${formatTime(Math.max(0, item.duration - item.currentTime))}`

/** Click a picture to lift it; the button underneath resumes whichever one is in the middle. */
function ResumeCarousel({ items }: { items: WatchProgress[] }) {
  const [active, setActive] = useState(0)
  const [ref, near] = useNearViewport()
  const slides = useMemo(() => items.map((item) => ({
    src: sameOriginImage(item.poster || '/poster-fallback.svg', 640),
    title: item.movieTitle,
    alt: item.movieTitle,
    subtitle: `${episodeText(item)} · ${timeLeft(item)}`,
  })), [items])
  const current = items[active] || items[0]

  return (
    <div ref={ref}>
      {/* Same settings as the React Bits demo. The wheel stays with the page so it still scrolls. */}
      <div className="h-[560px]">{near && <FlexCarousel items={slides} captureWheel={false} onChange={setActive} />}</div>
      <div className="mx-auto flex max-w-xs flex-col items-center gap-3">
        <WatchProgressBar percentage={current.percentage} size="sm" className="w-full" />
        <Button asChild variant="play" className="rounded-full px-6"><Link href={resumeHref(current)}><Play className="h-4 w-4 fill-current" aria-hidden />Xem tiếp</Link></Button>
      </div>
      <ul className="sr-only">{items.map((item) => <li key={item.movieSlug}><Link href={resumeHref(item)}>{item.movieTitle} – {item.episodeName}</Link></li>)}</ul>
    </div>
  )
}

/** Unfinished films in one row; each opens on its episode and second. */
export function ResumeRow({ items }: { items: WatchProgress[] }) {
  return (
    <Rail label="Xem tiếp" className="movie-rail-wide">
      {items.map((item) => (
        <Link key={item.movieSlug} href={resumeHref(item)} className="group block min-w-0 overflow-hidden rounded-lg border border-border bg-surface-1 transition-colors hover:border-accent/50">
          <span className="relative block aspect-video overflow-hidden bg-surface-2">
            <MovieImage src={item.poster} alt="" fallbackLabel={item.movieTitle} fill sizes="(max-width: 640px) 76vw, (max-width: 1024px) 42vw, 340px" className="object-cover transition-transform duration-300 motion-safe:group-hover:scale-105" />
            <span className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
            <span className="absolute bottom-2 right-2 rounded-sm bg-black/80 px-1.5 py-0.5 text-xs font-semibold text-white">{timeLeft(item)}</span>
          </span>
          <span className="block p-3">
            <span className="block truncate text-sm font-semibold text-fg group-hover:text-accent-soft">{item.movieTitle}</span>
            <span className="mt-0.5 block truncate text-xs text-fg-muted">{episodeText(item)}</span>
            <WatchProgressBar percentage={item.percentage} size="sm" className="mt-2.5" />
          </span>
        </Link>
      ))}
    </Rail>
  )
}

export function ContinueWatching() {
  const carousel = useCarouselScreen()
  const { records } = useWatchProgress()
  const items = useMemo(() => Object.values(records)
    .filter((item) => !item.completed && item.duration > 0)
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, 8), [records])

  if (!items.length) return null

  return (
    <section>
      <SectionHeading title="Xem tiếp" href="/history" />
      {/* The carousel loops, so with only a few titles it would repeat them on screen. */}
      {carousel && items.length >= 4 ? <ResumeCarousel items={items} /> : <ResumeRow items={items} />}
    </section>
  )
}
