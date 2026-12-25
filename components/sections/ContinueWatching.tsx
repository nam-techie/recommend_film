'use client'

import dynamic from 'next/dynamic'
import Link from '@/components/AppLink'
import { useMemo, useState } from 'react'
import { Play } from 'lucide-react'
import { MovieImage } from '@/components/ui/MovieImage'
import { WatchProgressBar } from '@/components/ui/WatchProgressBar'
import { Button } from '@/components/ui/button'
import { useCarouselScreen, useNearViewport } from '@/hooks/useShowcase'
import { useWatchProgress } from '@/hooks/useWatchProgress'
import imageLoader from '@/lib/image-loader'
import type { WatchProgress } from '@/lib/watch-party-types'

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
    src: imageLoader({ src: item.poster || '/poster-fallback.svg', width: 640 }),
    title: item.movieTitle,
    alt: item.movieTitle,
    subtitle: `${item.episodeName} · ${timeLeft(item)}`,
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

export function ContinueWatching() {
  const carousel = useCarouselScreen()
  const { records } = useWatchProgress()
  const items = useMemo(() => Object.values(records)
    .filter((item) => !item.completed && item.duration > 0)
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, 8), [records])

  if (!items.length) return null

  return (
    <section aria-labelledby="continue-watching-heading">
      <div className="mb-5 flex items-end justify-between gap-4">
        <div>
          <p className="text-eyebrow mb-1.5 text-accent-soft">Tiếp tục</p>
          <h2 id="continue-watching-heading" className="text-title-1 text-fg">Xem tiếp</h2>
        </div>
      </div>

      {/* The carousel loops, so with only a few titles it would repeat them on screen. */}
      {carousel && items.length >= 4 ? <ResumeCarousel items={items} /> : <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {items.map((item) => {
          return (
            <Link
              key={item.movieSlug}
              href={resumeHref(item)}
              className="group relative overflow-hidden rounded-lg border border-border bg-surface-1 transition-[transform,border-color,box-shadow] duration-300 hover:z-10 hover:border-accent/50 hover:shadow-raised motion-safe:hover:scale-[1.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <div className="relative aspect-video overflow-hidden bg-surface-2">
                <MovieImage
                  src={item.poster}
                  alt=""
                  fallbackLabel={item.movieTitle}
                  fill
                  sizes="(max-width: 640px) 92vw, (max-width: 1280px) 46vw, 300px"
                  className="object-cover transition-transform duration-300 motion-safe:group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent" />

                <span className="absolute bottom-2 right-2 rounded-sm bg-black/80 px-1.5 py-0.5 text-xs font-semibold text-fg">
                  {timeLeft(item)}
                </span>
              </div>

              <div className="p-3">
                <h3 className="truncate text-sm font-semibold text-fg group-hover:text-accent-soft">{item.movieTitle}</h3>
                <p className="mt-0.5 truncate text-xs text-fg-muted">{item.episodeName} · {item.serverName}</p>
                <WatchProgressBar percentage={item.percentage} size="sm" className="mt-2.5" />
              </div>
            </Link>
          )
        })}
      </div>}
    </section>
  )
}
