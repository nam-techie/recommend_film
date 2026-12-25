import Link from '@/components/AppLink'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { MovieGrid } from '@/components/ui/MovieGrid'
import { PageHeader } from '@/components/ui/PageHeader'
import { Button } from '@/components/ui/button'
import { SearchAutocomplete } from '@/components/search/SearchAutocomplete'
import { CatalogFilters } from '@/components/search/CatalogFilters'
import { catalogQueryString, type CatalogQuery } from '@/lib/catalog'
import type { Country, Genre, Movie } from '@/lib/api'

interface CatalogPageProps {
  title: string
  description?: string
  movies: Movie[]
  query: CatalogQuery
  totalItems?: number
  totalPages?: number
  genres?: Genre[]
  countries?: Country[]
  showSearch?: boolean
}

const arrow = 'flex h-11 w-11 items-center justify-center rounded-full border border-border'

export function CatalogPage({ title, description, movies, query, totalItems = movies.length, totalPages = 1, genres = [], countries = [], showSearch = false }: CatalogPageProps) {
  const previous = query.page > 1 ? `?${catalogQueryString(query, { page: query.page - 1 })}` : null
  const next = query.page < totalPages ? `?${catalogQueryString(query, { page: query.page + 1 })}` : null
  return (
    <div className="page-shell min-h-[70vh] py-8 lg:py-12">
      <PageHeader title={title} description={[`${totalItems.toLocaleString('vi-VN')} phim`, description].filter(Boolean).join('. ')} />

      {/* The header already has a search box from xl up. */}
      {showSearch && <div className="relative z-30 mb-4 xl:hidden"><SearchAutocomplete initialValue={query.keyword} variant="hero" preservedQuery={catalogQueryString(query, { keyword: '', page: 1 })} /></div>}
      <CatalogFilters query={query} genres={genres} countries={countries} extended={showSearch} />

      {movies.length ? <MovieGrid movies={movies} /> : (
        <div className="rounded-lg border border-border bg-surface-1 px-6 py-16 text-center">
          <h2 className="text-title-2 text-fg">Không có phim nào khớp</h2>
          <p className="mt-2 text-sm text-fg-secondary">Thử từ khóa ngắn hơn, bỏ bớt bộ lọc, hoặc tả phim để CineMind tìm giúp.</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Button asChild variant="play" className="h-11 rounded-full px-6"><Link href="/ai-recommender">Tả phim muốn xem</Link></Button>
            <Button asChild variant="glass" className="h-11 rounded-full px-6"><Link href="/search">Xem phim mới</Link></Button>
          </div>
        </div>
      )}

      {totalPages > 1 && (
        <nav className="mt-12 flex items-center justify-center gap-4" aria-label="Phân trang">
          {previous ? <Link href={previous} aria-label="Trang trước" className={`${arrow} text-fg hover:border-accent/50 hover:bg-surface-2`}><ChevronLeft className="h-5 w-5" /></Link> : <span className={`${arrow} opacity-40`} aria-hidden><ChevronLeft className="h-5 w-5" /></span>}
          <span className="text-sm text-fg-secondary">Trang <strong className="text-fg">{query.page.toLocaleString('vi-VN')}</strong> / {totalPages.toLocaleString('vi-VN')}</span>
          {next ? <Link href={next} aria-label="Trang sau" className={`${arrow} text-fg hover:border-accent/50 hover:bg-surface-2`}><ChevronRight className="h-5 w-5" /></Link> : <span className={`${arrow} opacity-40`} aria-hidden><ChevronRight className="h-5 w-5" /></span>}
        </nav>
      )}
    </div>
  )
}
