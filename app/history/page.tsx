'use client'

import Link from '@/components/AppLink'
import { Trash2 } from 'lucide-react'
import { RecentDeck } from '@/components/sections/RecentDeck'
import { Button } from '@/components/ui/button'
import { MovieImage } from '@/components/ui/MovieImage'
import { PageHeader } from '@/components/ui/PageHeader'
import { WatchProgressBar } from '@/components/ui/WatchProgressBar'
import { useWatchProgress } from '@/hooks/useWatchProgress'
import { episodeText } from '@/lib/watch-sync'

const formatTime = (seconds: number) => {
  const total = Math.max(0, Math.floor(seconds))
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const secs = total % 60
  const pad = (value: number) => value.toString().padStart(2, '0')
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(secs)}` : `${minutes}:${pad(secs)}`
}

const dayName = (time: number) => {
  const startOfToday = new Date().setHours(0, 0, 0, 0)
  if (time >= startOfToday) return 'Hôm nay'
  if (time >= startOfToday - 86_400_000) return 'Hôm qua'
  return new Intl.DateTimeFormat('vi-VN', { weekday: 'long', day: 'numeric', month: 'numeric' }).format(time)
}

export default function HistoryPage() {
  const { episodeRecords, deleteMovieProgress } = useWatchProgress()
  const days = new Map<string, typeof episodeRecords>()
  for (const item of [...episodeRecords].sort((a, b) => b.updatedAt - a.updatedAt)) {
    const day = dayName(item.updatedAt)
    days.set(day, [...(days.get(day) || []), item])
  }

  return (
    <div className="page-shell py-8 lg:py-12">
      <PageHeader title="Lịch sử xem" description="Bấm vào phim để xem tiếp đúng chỗ đang dở." />

      {!days.size ? (
        <div className="rounded-lg border border-border bg-surface-1 px-6 py-16 text-center">
          <h2 className="text-title-2 text-fg">Bạn chưa xem phim nào</h2>
          <p className="mt-2 text-sm text-fg-secondary">Phim xem dở sẽ nằm ở đây, bấm vào là xem tiếp đúng chỗ.</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Button asChild variant="play" className="h-11 rounded-full px-6"><Link href="/top-rated">Xem phim điểm cao</Link></Button>
            <Button asChild variant="glass" className="h-11 rounded-full px-6"><Link href="/ai-recommender">Tả phim muốn xem</Link></Button>
          </div>
        </div>
      ) : (
        <div className="space-y-10">
          <RecentDeck records={episodeRecords} />
          {[...days].map(([day, items]) => (
            <section key={day}>
              <h2 className="text-title-2 mb-4 text-fg first-letter:uppercase">{day}</h2>
              <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
                {items.map((item) => (
                  <li
                    key={`${item.movieSlug}:${item.episodeKey}`}
                    className="flex items-center gap-2 rounded-lg border border-border bg-surface-1 p-3 transition-colors hover:border-accent/40"
                  >
                    <Link
                      href={`/movie/${item.movieSlug}?watch=1&episode=${encodeURIComponent(item.episodeId)}&t=${Math.floor(item.currentTime)}`}
                      className="flex min-w-0 flex-1 items-center gap-4 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    >
                      <span className="relative h-24 w-16 shrink-0 overflow-hidden rounded-md bg-surface-2">
                        <MovieImage src={item.poster} alt="" fallbackLabel={item.movieTitle} fill sizes="64px" className="object-cover" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold text-fg">{item.movieTitle}</span>
                        <span className="block truncate text-sm text-fg-secondary">{episodeText(item)}{item.source === 'watch_party' ? ' · Xem chung' : ''}</span>
                        <span className="mt-1.5 block text-xs text-fg-muted">{formatTime(item.currentTime)} / {formatTime(item.duration)}</span>
                        <WatchProgressBar percentage={item.percentage} size="sm" className="mt-2" />
                      </span>
                    </Link>
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label={`Xoá lịch sử ${item.movieTitle}`}
                      onClick={() => void deleteMovieProgress(item.movieSlug)}
                      className="shrink-0 text-fg-muted hover:text-bad"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden />
                    </Button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  )
}
