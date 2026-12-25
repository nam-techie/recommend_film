import type { Metadata } from 'next'
import { CatalogPage } from '@/components/pages/CatalogPage'
import { CATALOG_TYPES, catalogSearchParams, parseCatalogQuery, type CatalogQuery } from '@/lib/catalog'
import { fetchCountries, fetchGenres, searchMovies } from '@/lib/api'

type Props = { searchParams: Record<string, string | string[] | undefined> }

const pageTitle = (query: CatalogQuery) => query.keyword ? `Kết quả cho “${query.keyword}”` : CATALOG_TYPES[query.type] || 'Phim mới cập nhật'

export function generateMetadata({ searchParams }: Props): Metadata {
  return { title: `${pageTitle(parseCatalogQuery(searchParams))} - CineMind` }
}

export default async function SearchPage({ searchParams }: Props) {
  const query = parseCatalogQuery(searchParams)
  const [genres, countries, response] = await Promise.all([
    fetchGenres(),
    fetchCountries(),
    searchMovies(catalogSearchParams(query)),
  ])
  const items = response.items || []
  return <CatalogPage title={pageTitle(query)} movies={items} query={query} totalItems={response.pagination?.totalItems || items.length} totalPages={response.pagination?.totalPages || 1} genres={genres} countries={countries} showSearch />
}
