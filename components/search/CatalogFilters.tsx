'use client'

import { useEffect, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { SlidersHorizontal } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { CATALOG_TYPES, catalogQueryString, type CatalogQuery } from '@/lib/catalog'
import type { Country, Genre } from '@/lib/api'
import { cn } from '@/lib/utils'

interface CatalogFiltersProps {
  query: CatalogQuery
  genres: Genre[]
  countries: Country[]
  /** The search page also filters by type and language. */
  extended?: boolean
}

const EMPTY = { type: 'all', genre: 'all', country: 'all', year: 'all', language: 'all', sortField: 'modified.time', sortType: 'desc', page: 1 } as const
const address = (query: CatalogQuery) => catalogQueryString({ ...query, page: 1 })

export function CatalogFilters({ query, genres, countries, extended = false }: CatalogFiltersProps) {
  const router = useRouter()
  const pathname = usePathname()
  const [filters, setFilters] = useState(query)
  const [open, setOpen] = useState(false)

  useEffect(() => setFilters(query), [query])
  const update = (patch: Partial<CatalogQuery>) => setFilters((current) => ({ ...current, ...patch }))
  const apply = (next: CatalogQuery) => {
    const search = address(next)
    router.push(search ? `${pathname}?${search}` : pathname)
    setOpen(false)
  }

  const chosen = [filters.type, filters.genre, filters.country, filters.year, filters.language].filter((value) => value !== 'all').length
  const changed = address(filters) !== address(query)
  const thisYear = new Date().getFullYear()

  return (
    <section aria-label="Bộ lọc" className="mb-8">
      <Button type="button" variant="outline" aria-expanded={open} onClick={() => setOpen((value) => !value)} className="h-11 w-full lg:hidden"><SlidersHorizontal aria-hidden />Lọc phim{chosen > 0 && ` (${chosen})`}</Button>
      <div className={cn('mt-3 grid-cols-2 gap-2 lg:mt-0 lg:flex lg:flex-wrap lg:items-center', open ? 'grid' : 'hidden')}>
        {extended && <FilterSelect label="Loại" value={filters.type} onChange={(type) => update({ type })} options={[['all', 'Tất cả'], ...Object.entries(CATALOG_TYPES)]} />}
        {genres.length > 0 && <FilterSelect label="Thể loại" value={filters.genre} onChange={(genre) => update({ genre })} options={[['all', 'Tất cả'], ...genres.map((item): [string, string] => [item.slug, item.name])]} />}
        {countries.length > 0 && <FilterSelect label="Quốc gia" value={filters.country} onChange={(country) => update({ country })} options={[['all', 'Tất cả'], ...countries.map((item): [string, string] => [item.slug, item.name])]} />}
        <FilterSelect label="Năm" value={filters.year} onChange={(year) => update({ year })} options={[['all', 'Tất cả'], ...Array.from({ length: 30 }, (_, index): [string, string] => [String(thisYear - index), String(thisYear - index)])]} />
        {extended && <FilterSelect label="Tiếng" value={filters.language} onChange={(language) => update({ language })} options={[['all', 'Tất cả'], ['vietsub', 'Vietsub'], ['thuyet-minh', 'Thuyết minh'], ['long-tieng', 'Lồng tiếng']]} />}
        <FilterSelect label="Xếp" value={filters.sortField} onChange={(sortField) => update({ sortField })} options={[['modified.time', 'Mới cập nhật'], ['year', 'Năm phát hành'], ['_id', 'Mới thêm']]} />
        {/* Choosing changes nothing yet: one press, one trip to the server. */}
        {changed && <Button type="button" onClick={() => apply(filters)} className="col-span-2 h-11 px-6">Xem kết quả</Button>}
        {chosen > 0 && <Button type="button" variant="ghost" onClick={() => apply({ ...query, ...EMPTY })} className="col-span-2 h-11 px-4 text-fg-secondary">Bỏ lọc</Button>}
      </div>
    </section>
  )
}

function FilterSelect({ label, value, onChange, options }: { label: string; value: string; onChange: (value: string) => void; options: Array<[string, string]> }) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger aria-label={label} className={cn('h-11 gap-2 bg-surface-1 lg:w-auto lg:min-w-40', value !== options[0][0] && 'border-accent/50')}>
        <span className="truncate"><span className="text-fg-muted">{label}: </span><SelectValue /></span>
      </SelectTrigger>
      <SelectContent position="popper" sideOffset={6} className="z-[120] max-h-80 border-white/10 bg-surface-2">
        {options.map(([optionValue, optionLabel]) => <SelectItem key={optionValue} value={optionValue} className="min-h-10">{optionLabel}</SelectItem>)}
      </SelectContent>
    </Select>
  )
}
