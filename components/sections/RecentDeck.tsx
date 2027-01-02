'use client'

import { useMemo, useState } from 'react'
import dynamic from 'next/dynamic'
import { useRouter } from 'next/navigation'
import { Play } from 'lucide-react'
import Link from '@/components/AppLink'
import { Button } from '@/components/ui/button'
import { MovieImage } from '@/components/ui/MovieImage'
import { WatchProgressBar } from '@/components/ui/WatchProgressBar'
import type { WatchProgress } from '@/lib/watch-party-types'
import { episodeText } from '@/lib/watch-sync'

const CardSwap = dynamic(() => import('@/components/effects/CardSwap'), { ssr: false })

const href = (item: WatchProgress) => `/movie/${item.movieSlug}?watch=1&episode=${encodeURIComponent(item.episodeId)}&t=${item.completed ? 0 : Math.floor(item.currentTime)}`

/** The last few episodes as a pile of cards that take turns in front. */
export function RecentDeck({ records }: { records: WatchProgress[] }) {
  const router = useRouter()
  const items = useMemo(() => [...records].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 6), [records])
  const [active, setActive] = useState(0)
  if (items.length < 3) return null
  const current = items[active] || items[0]
  return (
    <section aria-label="Vừa xem" className="grid items-center gap-6 overflow-hidden rounded-xl border border-border bg-surface-1 p-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] lg:px-10 lg:py-4">
      <div className="min-w-0">
        <h2 className="text-title-1 line-clamp-2 min-h-[2lh] content-end text-fg">{current.movieTitle}</h2>
        <p className="mt-2 text-base text-fg-secondary">{episodeText(current)}{current.completed ? ', đã xem xong' : ''}</p>
        <WatchProgressBar percentage={current.percentage} size="sm" className="mt-4 max-w-sm" />
        <Button asChild variant="play" className="mt-5 h-12 rounded-full px-7"><Link href={href(current)}><Play className="fill-current" aria-hidden />{current.completed ? 'Xem lại' : 'Xem tiếp'}</Link></Button>
      </div>
      <div className="h-[19rem] sm:h-[24rem]">
        <CardSwap key={items.map((item) => `${item.movieSlug}:${item.episodeKey}`).join()} width={420} height={250} cardDistance={38} verticalDistance={34} skewAmount={4} visibleCards={4} delay={3500} cardRadius={18}
          onChange={setActive} onCardClick={(index) => { if (index === active) router.push(href(items[index])) }}>
          {items.map((item) => (
            <div key={`${item.movieSlug}:${item.episodeKey}`} className="relative h-full w-full cursor-pointer bg-surface-2">
              <MovieImage src={item.poster} alt="" fallbackLabel={item.movieTitle} fill sizes="420px" className="pointer-events-none object-cover" />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 to-transparent p-4 pt-12">
                <p className="truncate font-display text-lg font-bold text-white">{item.movieTitle}</p>
                <p className="truncate text-sm text-white/80">{episodeText(item)}</p>
              </div>
            </div>
          ))}
        </CardSwap>
      </div>
    </section>
  )
}
