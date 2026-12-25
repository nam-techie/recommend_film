// API types based on the current KKPhim/PhimAPI documentation.
export interface Movie {
  _id: string
  name: string
  slug: string
  origin_name: string
  content?: string
  type: 'single' | 'series' | 'hoathinh'
  status?: string
  poster_url: string
  thumb_url: string
  is_copyright: boolean
  sub_docquyen: boolean
  chieurap: boolean
  trailer_url?: string
  time: string
  episode_current: string
  episode_total?: string
  quality: string
  lang: string
  notify?: string
  showtimes?: string
  year: number
  view?: number
  actor?: string[]
  director?: string[]
  category: Array<{
    id: string
    name: string
    slug: string
  }>
  country: Array<{
    id: string
    name: string
    slug: string
  }>
  created?: {
    time: string
  }
  modified?: {
    time: string
  }
  tmdb?: {
    type: string
    id: string
    season?: number
    vote_average: number
    vote_count: number
  }
  imdb?: {
    id: string | null
    vote_average?: number
    vote_count?: number
  }
}

export interface Episode {
  name: string
  slug: string
  filename: string
  link_embed: string
  link_m3u8: string
}

export interface EpisodeServer {
  server_name: string
  server_data: Episode[]
}

export interface MovieDetail {
  status: boolean
  msg: string
  movie: Movie
  episodes: EpisodeServer[]
}

export interface ApiResponse<T> {
  status: boolean | string
  msg: string
  data?: T
  items?: Movie[]
  pagination?: {
    totalItems: number
    totalItemsPerPage: number
    currentPage: number
    totalPages: number
  }
}

// API Response cho thể loại, quốc gia, năm
export interface CategoryApiResponse {
  status: boolean
  msg: string
  data: {
    seoOnPage: {
      og_type: string
      titleHead: string
      descriptionHead: string
      og_image: string[]
      og_url: string
    }
    breadCrumb: Array<{
      name: string
      slug?: string
      isCurrent: boolean
      position: number
    }>
    titlePage: string
    items: Movie[]
    params: {
      type_slug: string
      slug?: string
      filterCategory: string[]
      filterCountry: string[]
      filterYear: string[]
      filterType: string[]
      sortField: string
      sortType: string
      pagination: {
        totalItems: number
        totalItemsPerPage: number
        currentPage: number
        totalPages: number
      }
    }
    type_list: string
    APP_DOMAIN_FRONTEND: string
    APP_DOMAIN_CDN_IMAGE: string
  }
}

export interface SearchParams {
  keyword?: string
  page?: number
  sort_field?: string
  sort_type?: 'asc' | 'desc'
  sort_lang?: string
  category?: string
  country?: string
  year?: string
  limit?: number
  type_list?: string
}

export interface Genre {
  _id: string
  name: string
  slug: string
}

export interface Country {
  _id: string
  name: string
  slug: string
}

// KKPhim publishes its API documentation at kkphim1.com, while the documented
// JSON API base URL remains phimapi.com.
const API_BASE_URL = process.env.NEXT_PUBLIC_MOVIE_API_URL || 'https://phimapi.com'
const CDN_IMAGE_URL = process.env.NEXT_PUBLIC_MOVIE_IMAGE_URL || 'https://phimimg.com'

// Helper function to build image URL
export function getImageUrl(path: string): string {
  if (!path) return '/poster-fallback.svg'
  if (path.startsWith('http')) return path
  return `${CDN_IMAGE_URL}/${path}`
}

/** A score only once enough people voted; three votes do not make a "10.0". */
export function movieScore({ imdb, tmdb }: Pick<Movie, 'imdb' | 'tmdb'>): { value: number; source: 'IMDb' | 'TMDB' } | null {
  if (imdb?.vote_average && (imdb.vote_count || 0) >= 1000) return { value: imdb.vote_average, source: 'IMDb' }
  if (tmdb?.vote_average && tmdb.vote_count >= 100) return { value: tmdb.vote_average, source: 'TMDB' }
  return null
}

/** What a poster says about episodes. A finished film ("Full") needs no label. */
export function episodeLabel({ episode_current = '', quality }: Pick<Movie, 'episode_current' | 'quality'>) {
  if (quality === 'CAM') return 'Bản quay lén'
  if (/^full$/i.test(episode_current.trim())) return ''
  return episode_current.replace(/^hoàn tất\s*\((\d+)\/\1\)$/i, 'Đủ $1 tập')
}

/** The provider writes "Tên phim ( Phần 3 )". */
export const tidyTitle = (name: string) => name.replace(/\(\s+/g, '(').replace(/\s+\)/g, ')')

// How long an answer is reused, in seconds. Lists change with every new episode; names, stills and casts hardly ever.
const LISTS = 900
const DAY = 86_400

// Helper function to build API URL
function buildApiUrl(endpoint: string, params?: Record<string, any>): string {
  const url = new URL(`${API_BASE_URL}${endpoint}`)
  
  if (params) {
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        url.searchParams.append(key, value.toString())
      }
    })
  }
  
  return url.toString()
}

function normalizeMovieListResponse(response: any): ApiResponse<any> {
  const items = Array.isArray(response?.items)
    ? response.items
    : Array.isArray(response?.data?.items)
      ? response.data.items
      : []

  const pagination = response?.pagination || response?.data?.params?.pagination

  return {
    ...response,
    items,
    pagination
  }
}

function extractLookupItems<T>(response: any): T[] {
  if (Array.isArray(response)) return response
  if (Array.isArray(response?.data)) return response.data
  if (Array.isArray(response?.data?.items)) return response.data.items
  if (Array.isArray(response?.items)) return response.items
  return []
}

// API Functions
export async function fetchNewMovies(page: number = 1): Promise<ApiResponse<any>> {
  try {
    const response = await fetch(buildApiUrl('/v1/api/danh-sach', { page }), {
      next: { revalidate: LISTS }
    })
    if (!response.ok) throw new Error('Failed to fetch new movies')
    return normalizeMovieListResponse(await response.json())
  } catch (error) {
    console.error('Error fetching new movies:', error)
    throw error
  }
}

export async function fetchMovieDetail(slug: string, options: { signal?: AbortSignal } = {}): Promise<MovieDetail> {
  try {
    const response = await fetch(buildApiUrl(`/phim/${slug}`), {
      signal: options.signal,
      next: { revalidate: LISTS }
    })
    if (!response.ok) throw Object.assign(new Error('Failed to fetch movie detail'), { status: response.status })
    return await response.json()
  } catch (error) {
    console.error('Error fetching movie detail:', error)
    throw error
  }
}

export async function searchMovies(params: SearchParams, options: { signal?: AbortSignal } = {}): Promise<ApiResponse<any>> {
  try {
    let endpoint = '/v1/api/danh-sach';
    let queryParams: any = { ...params };
    
    // tim-kiem MUST have a keyword.
    if (params.keyword) {
      endpoint = '/v1/api/tim-kiem';
    } else {
      if (params.type_list) {
        endpoint = `/v1/api/danh-sach/${params.type_list}`;
        delete queryParams.type_list;
      } else if (params.category) {
        endpoint = `/v1/api/the-loai/${params.category}`;
        delete queryParams.category;
      } else if (params.country) {
        endpoint = `/v1/api/quoc-gia/${params.country}`;
        delete queryParams.country;
      } else if (params.year) {
        endpoint = `/v1/api/nam/${params.year}`;
        delete queryParams.year;
      }
    }

    const response = await fetch(buildApiUrl(endpoint, queryParams), {
      signal: options.signal,
      next: { revalidate: LISTS }
    })
    if (!response.ok) throw new Error('Failed to search movies')
    return normalizeMovieListResponse(await response.json())
  } catch (error) {
    console.error('Error searching movies:', error)
    throw error
  }
}

// New function for AI Recommender - Search movies by mood/genre using PhimAPI
export async function searchMoviesByMood(params: {
  category?: string
  country?: string
  year?: string
  sort_field?: 'modified.time' | '_id' | 'year'
  sort_type?: 'asc' | 'desc'
  page?: number
  limit?: number
}): Promise<CategoryApiResponse> {
  try {
    const searchParams = {
      type_list: 'phim-le' as const, // Default to movies
      sort_field: 'modified.time' as const,
      sort_type: 'desc' as const,
      page: 1,
      limit: 24,
      ...params
    }
    
    const response = await fetch(buildApiUrl('/v1/api/danh-sach/phim-le', searchParams))
    if (!response.ok) throw new Error('Failed to search movies by mood')
    return await response.json()
  } catch (error) {
    console.error('Error searching movies by mood:', error)
    throw error
  }
}

export async function fetchMoviesByCategory(
  categorySlug: string, 
  params: Omit<SearchParams, 'category'> = {},
  options: { revalidate?: number } = {}
): Promise<CategoryApiResponse> {
  try {
    const response = await fetch(buildApiUrl(`/v1/api/the-loai/${categorySlug}`, params), {
      next: { revalidate: options.revalidate ?? LISTS }
    })
    if (!response.ok) throw new Error('Failed to fetch movies by category')
    return await response.json()
  } catch (error) {
    console.error('Error fetching movies by category:', error)
    throw error
  }
}

export async function fetchMoviesByCountry(
  countrySlug: string, 
  params: Omit<SearchParams, 'country'> = {},
  options: { revalidate?: number } = {}
): Promise<CategoryApiResponse> {
  try {
    const response = await fetch(buildApiUrl(`/v1/api/quoc-gia/${countrySlug}`, params), {
      next: { revalidate: options.revalidate ?? LISTS }
    })
    if (!response.ok) throw new Error('Failed to fetch movies by country')
    return await response.json()
  } catch (error) {
    console.error('Error fetching movies by country:', error)
    throw error
  }
}

export async function fetchGenres(): Promise<Genre[]> {
  try {
    const response = await fetch(buildApiUrl('/the-loai'), { next: { revalidate: DAY } })
    if (!response.ok) throw new Error('Failed to fetch genres')
    return extractLookupItems<Genre>(await response.json())
  } catch (error) {
    console.error('Error fetching genres:', error)
    throw error
  }
}

export async function fetchCountries(): Promise<Country[]> {
  try {
    const response = await fetch(buildApiUrl('/quoc-gia'), { next: { revalidate: DAY } })
    if (!response.ok) throw new Error('Failed to fetch countries')
    const data = await response.json()
    // Current API wraps lookup values in data.items.
    return extractLookupItems<Country>(data)
  } catch (error) {
    console.error('Error fetching countries:', error)
    throw error
  }
}

// Fetch featured movies (high rated)
export async function fetchFeaturedMovies(page: number = 1): Promise<ApiResponse<any>> {
  try {
    const response = await fetch(buildApiUrl('/v1/api/danh-sach', { page }), {
      next: { revalidate: LISTS }
    })
    if (!response.ok) throw new Error('Failed to fetch featured movies')
    return normalizeMovieListResponse(await response.json())
  } catch (error) {
    console.error('Error fetching featured movies:', error)
    throw error
  }
}

// Tổng hợp API - Fetch movies with filters  
export async function fetchMoviesByFilter(params: {
  type_list: 'phim-bo' | 'phim-le' | 'tv-shows' | 'hoat-hinh' | 'phim-chieu-rap' | 'phim-vietsub' | 'phim-thuyet-minh' | 'phim-long-tieng'
  page?: number
  sort_field?: 'modified.time' | '_id' | 'year'
  sort_type?: 'asc' | 'desc'
  sort_lang?: 'vietsub' | 'thuyet-minh' | 'long-tieng'
  category?: string
  country?: string
  year?: string
  limit?: number
}, options: { signal?: AbortSignal; revalidate?: number } = {}): Promise<CategoryApiResponse> {
  try {
    const { type_list, ...filterParams } = params
    const response = await fetch(buildApiUrl(`/v1/api/danh-sach/${type_list}`, filterParams), {
      signal: options.signal,
      next: { revalidate: options.revalidate ?? LISTS }
    })
    if (!response.ok) throw new Error(`Failed to fetch movies by filter`)
    return await response.json()
  } catch (error) {
    console.error('Error fetching movies by filter:', error)
    throw error
  }
}

// Specific functions for different movie categories
export async function fetchKoreanMovies(page: number = 1, limit: number = 12): Promise<CategoryApiResponse> {
  return fetchMoviesByFilter({
    type_list: 'phim-bo',
    country: 'han-quoc',
    sort_field: 'modified.time',
    sort_type: 'desc',
    page,
    limit
  })
}

export async function fetchChineseMovies(page: number = 1, limit: number = 12): Promise<CategoryApiResponse> {
  return fetchMoviesByFilter({
    type_list: 'phim-bo',
    country: 'trung-quoc',
    sort_field: 'modified.time',
    sort_type: 'desc',
    page,
    limit
  })
}

export async function fetchVietnameseMovies(page: number = 1, limit: number = 12): Promise<CategoryApiResponse> {
  return fetchMoviesByFilter({
    type_list: 'phim-bo',
    country: 'viet-nam',
    sort_field: 'modified.time',
    sort_type: 'desc',
    page,
    limit
  })
}

export async function fetchUSUKMovies(page: number = 1, limit: number = 12): Promise<CategoryApiResponse> {
  return fetchMoviesByFilter({
    type_list: 'phim-le',
    country: 'au-my',
    sort_field: 'modified.time',
    sort_type: 'desc',
    page,
    limit
  })
}

export async function fetchActionMovies(page: number = 1, limit: number = 12): Promise<CategoryApiResponse> {
  return fetchMoviesByFilter({
    type_list: 'phim-le',
    category: 'hanh-dong',
    sort_field: 'modified.time',
    sort_type: 'desc',
    page,
    limit
  })
}

/** Films that ran in cinemas: the provider's best-kept list, most have real scores and stills. */
export async function fetchTheaterMovies(page = 1, limit = 64, revalidate?: number): Promise<CategoryApiResponse> {
  return fetchMoviesByFilter({ type_list: 'phim-chieu-rap', page, limit }, { revalidate })
}

/** Extras from TMDB. Many titles have none, so an empty list is a normal answer and never breaks a page. */
async function fetchExtras(slug: string, kind: 'images' | 'peoples'): Promise<Array<Record<string, any>>> {
  try {
    const response = await fetch(buildApiUrl(`/v1/api/phim/${slug}/${kind}`), { next: { revalidate: DAY }, signal: AbortSignal.timeout(5000) })
    const items = response.ok ? (await response.json())?.data?.[kind] : null
    return Array.isArray(items) ? items : []
  } catch {
    return []
  }
}

const tmdbImage = (path: string) => `https://image.tmdb.org/t/p/original${path}`

/** Wide stills large enough for a banner. lib/image-loader.ts asks TMDB for the size that is shown. */
export async function fetchMovieStills(slug: string): Promise<string[]> {
  return (await fetchExtras(slug, 'images'))
    .filter((image) => image.type === 'backdrop' && image.width >= 1280 && image.file_path)
    .map((image) => tmdbImage(image.file_path))
}

export interface CastMember { name: string; character: string; photo: string | null }

export async function fetchMovieCast(slug: string): Promise<CastMember[]> {
  return (await fetchExtras(slug, 'peoples'))
    .filter((person) => person.known_for_department === 'Acting' && person.name)
    .map((person) => ({ name: person.name, character: person.character || '', photo: person.profile_path ? tmdbImage(person.profile_path) : null }))
}

export async function fetchAnimeMovies(page: number = 1, limit: number = 12): Promise<CategoryApiResponse> {
  return fetchMoviesByFilter({
    type_list: 'hoat-hinh',
    sort_field: 'modified.time',
    sort_type: 'desc',
    page,
    limit
  })
}

// Category helper for movie collections
export interface Category {
  slug: string
  name: string
  description: string
  type: 'country' | 'genre' | 'special'
  apiParams: {
    type_list: 'phim-bo' | 'phim-le' | 'tv-shows' | 'hoat-hinh' | 'phim-vietsub' | 'phim-thuyet-minh' | 'phim-long-tieng'
    country?: string
    category?: string
    year?: string
    sort_field?: 'modified.time' | '_id' | 'year'
    sort_type?: 'asc' | 'desc'
  }
}

// Predefined categories mapping
export const CATEGORIES: Record<string, Category> = {
  'han-quoc': {
    slug: 'han-quoc',
    name: 'Phim Hàn Quốc',
    description: 'Những bộ phim Hàn Quốc hot nhất, K-Drama đặc sắc với cốt truyện hấp dẫn',
    type: 'country',
    apiParams: {
      type_list: 'phim-bo',
      country: 'han-quoc',
      sort_field: 'modified.time',
      sort_type: 'desc'
    }
  },
  'trung-quoc': {
    slug: 'trung-quoc',
    name: 'Phim Trung Quốc',
    description: 'Phim cổ trang Trung Quốc đặc sắc, võ thuật huyền thoại và tình cảm lãng mạn',
    type: 'country',
    apiParams: {
      type_list: 'phim-bo',
      country: 'trung-quoc',
      sort_field: 'modified.time',
      sort_type: 'desc'
    }
  },
  'au-my': {
    slug: 'au-my',
    name: 'Phim US-UK',
    description: 'Blockbuster Hollywood và phim Anh Quốc chất lượng cao, kịch tính và hành động',
    type: 'country',
    apiParams: {
      type_list: 'phim-le',
      country: 'au-my',
      sort_field: 'modified.time',
      sort_type: 'desc'
    }
  },
  'viet-nam': {
    slug: 'viet-nam',
    name: 'Yêu Kiều Mỹ',
    description: 'Phim Việt Nam chất lượng cao, câu chuyện gần gũi và ý nghĩa',
    type: 'country',
    apiParams: {
      type_list: 'phim-bo',
      country: 'viet-nam',
      sort_field: 'modified.time',
      sort_type: 'desc'
    }
  },
  'hanh-dong': {
    slug: 'hanh-dong',
    name: 'Đường về nhà là vào tim ta...',
    description: 'Phim hành động gay cấn, kịch tính với những pha action mãn nhãn',
    type: 'genre',
    apiParams: {
      type_list: 'phim-le',
      category: 'hanh-dong',
      sort_field: 'modified.time',
      sort_type: 'desc'
    }
  },
  'hoat-hinh': {
    slug: 'hoat-hinh',
    name: 'Kho Tàng Anime Mới Nhất',
    description: 'Thế giới hoạt hình Nhật Bản đầy màu sắc, anime hay nhất mọi thời đại',
    type: 'genre',
    apiParams: {
      type_list: 'hoat-hinh',
      sort_field: 'modified.time',
      sort_type: 'desc'
    }
  }
}

// Fetch movies by category slug
export async function fetchMoviesByCategorySlug(
  categorySlug: string,
  page: number = 1,
  limit: number = 24
): Promise<CategoryApiResponse> {
  const category = CATEGORIES[categorySlug]
  
  if (!category) {
    throw new Error(`Category ${categorySlug} not found`)
  }

  return fetchMoviesByFilter({
    ...category.apiParams,
    page,
    limit
  })
}

// Get category info by slug
export function getCategoryInfo(slug: string): Category | null {
  return CATEGORIES[slug] || null
}

// Get all available categories
export function getAllCategories(): Category[] {
  return Object.values(CATEGORIES)
}
