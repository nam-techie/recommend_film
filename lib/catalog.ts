import type { SearchParams } from '@/lib/api'

export interface CatalogQuery {
  keyword: string
  type: string
  genre: string
  country: string
  year: string
  language: string
  sortField: string
  sortType: 'asc' | 'desc'
  page: number
  limit: number
}

type RawParams = Record<string, string | string[] | undefined>

function one(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] || '' : value || ''
}

export const CATALOG_TYPES: Record<string, string> = { 'phim-le': 'Phim lẻ', 'phim-bo': 'Phim bộ', 'phim-chieu-rap': 'Phim chiếu rạp', 'hoat-hinh': 'Hoạt hình', 'tv-shows': 'Chương trình TV' }

const allowedTypes = new Set(['all', ...Object.keys(CATALOG_TYPES)])
const allowedLanguages = new Set(['all', 'vietsub', 'thuyet-minh', 'long-tieng'])
// The provider silently ignores any other field.
const allowedSortFields = new Set(['modified.time', 'year', '_id'])
const safeSlug = (value: string) => value === 'all' || /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)
const allowedYear = (value: string) => value === 'all' || /^(19|20)\d{2}$/.test(value)

export function parseCatalogQuery(params: RawParams): CatalogQuery {
  const page = Number(one(params.page))
  const limit = Number(one(params.limit))
  return {
    keyword: one(params.keyword).trim().slice(0, 100),
    type: allowedTypes.has(one(params.type)) ? one(params.type) : 'all',
    genre: safeSlug(one(params.genre)) ? one(params.genre) : 'all',
    country: safeSlug(one(params.country)) ? one(params.country) : 'all',
    year: allowedYear(one(params.year)) ? one(params.year) : 'all',
    language: allowedLanguages.has(one(params.language)) ? one(params.language) : 'all',
    sortField: allowedSortFields.has(one(params.sort_field)) ? one(params.sort_field) : 'modified.time',
    sortType: one(params.sort_type) === 'asc' ? 'asc' : 'desc',
    page: Number.isFinite(page) && page > 0 ? Math.floor(page) : 1,
    limit: [16, 24, 32, 48].includes(limit) ? limit : 24,
  }
}

export function catalogSearchParams(query: CatalogQuery): SearchParams {
  return {
    keyword: query.keyword || undefined,
    type_list: query.type !== 'all' ? query.type : undefined,
    category: query.genre !== 'all' ? query.genre : undefined,
    country: query.country !== 'all' ? query.country : undefined,
    year: query.year !== 'all' ? query.year : undefined,
    sort_lang: query.language !== 'all' ? query.language : undefined,
    sort_field: query.sortField,
    sort_type: query.sortType,
    page: query.page,
    limit: query.limit,
  }
}

export function catalogQueryString(query: CatalogQuery, overrides: Partial<CatalogQuery> = {}) {
  const value = { ...query, ...overrides }
  const params = new URLSearchParams()
  if (value.keyword) params.set('keyword', value.keyword)
  if (value.type !== 'all') params.set('type', value.type)
  if (value.genre !== 'all') params.set('genre', value.genre)
  if (value.country !== 'all') params.set('country', value.country)
  if (value.year !== 'all') params.set('year', value.year)
  if (value.language !== 'all') params.set('language', value.language)
  if (value.sortField !== 'modified.time') params.set('sort_field', value.sortField)
  if (value.sortType !== 'desc') params.set('sort_type', value.sortType)
  if (value.limit !== 24) params.set('limit', String(value.limit))
  if (value.page > 1) params.set('page', String(value.page))
  return params.toString()
}
