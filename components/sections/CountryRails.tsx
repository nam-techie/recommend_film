import Link from '@/components/AppLink'
import { ArrowRight } from 'lucide-react'
import { MovieRail } from '@/components/sections/MovieSection'
import type { HomePageData } from '@/lib/home-data'

/** Three countries in one panel, name on the left and landscape stills on the right. */
export function CountryRails({ rows }: { rows: HomePageData['countries'] }) {
  const filled = rows.filter((row) => row.movies.length)
  if (!filled.length) return null
  return (
    <section aria-label="Phim theo quốc gia" className="deferred-section space-y-8 rounded-xl bg-surface-1 p-4 sm:p-6 lg:p-8">
      {filled.map((row) => (
        <div key={row.href} className="grid grid-cols-1 gap-3 lg:grid-cols-[13rem_minmax(0,1fr)] lg:items-center lg:gap-6">
          <div className="flex items-center justify-between gap-4 lg:block">
            <h2 className="text-title-2 text-fg">{row.title}</h2>
            <Link href={row.href} className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-fg-secondary hover:text-accent-soft">Xem tất cả <ArrowRight className="h-4 w-4" aria-hidden /></Link>
          </div>
          <MovieRail label={row.title} movies={row.movies} layout="wide" />
        </div>
      ))}
    </section>
  )
}
