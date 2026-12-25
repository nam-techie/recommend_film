import type { WatchlistMovie } from './account-types'
import type { Movie } from './api'

export const LIST_LIMIT = 20
export const LIST_MOVIE_LIMIT = 200
export const LIST_SCAN_SIZE = 20
export const SMART_RULE_LABELS = {
  sciFi: 'Khoa học viễn tưởng',
  unwatched: 'Chưa đánh dấu đang xem / đã xem',
  short: 'Phim lẻ dưới 120 phút',
  highlyRated: 'TMDB từ 7/10, ít nhất 100 lượt chấm',
  recent: 'Năm phát hành: năm nay hoặc năm trước',
} as const
export type SmartRule = keyof typeof SMART_RULE_LABELS
export type MovieList = {
  id: string; name: string; kind: 'manual' | 'smart'; rules: SmartRule[]; movies: string[]
  revision: number; createdAt: number; updatedAt: number
}
export type ListInput = Pick<MovieList, 'name' | 'kind' | 'rules' | 'movies'>
export type ListSummary = MovieList & { locked: boolean }
export type ListsResponse = { lists: ListSummary[]; canUseSmartLists: boolean }
export type ListPage = { items: WatchlistMovie[]; next: string | null; scanned: number; unavailable: number }

export const validMovieSlug = (value: unknown): value is string =>
  typeof value === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value) && value.length <= 200
export const validListId = (value: string) => /^[a-f0-9-]{36}$/.test(value)

export function parseListInput(value: unknown): ListInput {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Dữ liệu danh sách không hợp lệ.')
  const input = value as Record<string, unknown>
  if (Object.keys(input).some(key => !['name', 'kind', 'rules', 'movies', 'revision'].includes(key))) throw new Error('Trường danh sách không được hỗ trợ.')
  const name = typeof input.name === 'string' ? input.name.normalize('NFKC').trim() : ''
  if (!name || name.length > 80 || /[\u0000-\u001f\u007f]/.test(name)) throw new Error('Tên danh sách cần từ 1 đến 80 ký tự.')
  if (input.kind !== 'manual' && input.kind !== 'smart') throw new Error('Loại danh sách không hợp lệ.')
  const rules = input.rules ?? [], movies = input.movies ?? []
  if (!Array.isArray(rules) || rules.length > 5 || rules.some(rule => typeof rule !== 'string' || !Object.hasOwn(SMART_RULE_LABELS, rule))) throw new Error('Bộ lọc không hợp lệ.')
  if (!Array.isArray(movies) || movies.length > LIST_MOVIE_LIMIT || movies.some(slug => !validMovieSlug(slug))) throw new Error('Danh sách phim không hợp lệ (tối đa 200 phim).')
  if (input.kind === 'smart' ? !rules.length || movies.length > 0 : rules.length > 0) throw new Error('Smart List cần bộ lọc; danh sách thủ công chỉ chứa phim.')
  return { name, kind: input.kind, rules: [...new Set(rules)] as SmartRule[], movies: [...new Set(movies)] }
}

export function libraryMovie(slug: string, raw: unknown): WatchlistMovie | null {
  if (!validMovieSlug(slug) || !raw || typeof raw !== 'object') return null
  const item = raw as Partial<WatchlistMovie>
  if (typeof item.title !== 'string') return null
  const status = ['planned', 'favorite', 'watching', 'completed'].includes(String(item.status)) ? item.status! : 'planned'
  return { movieSlug: slug, title: item.title.slice(0, 300), status,
    ...(typeof item.year === 'number' && Number.isFinite(item.year) ? { year: item.year } : {}),
    favorite: item.favorite ?? status === 'favorite', watchLater: item.watchLater ?? status === 'planned',
    watchStatus: item.watchStatus === 'watching' || item.watchStatus === 'completed' ? item.watchStatus
      : status === 'watching' || status === 'completed' ? status : null,
    addedAt: Number.isFinite(item.addedAt) ? item.addedAt! : 0, updatedAt: Number.isFinite(item.updatedAt) ? item.updatedAt! : 0 }
}

// Conservative: episode lengths/ranges/"updating" are not a feature film runtime.
export function featureRuntime(movie: Movie): number | null {
  if (movie.type !== 'single') return null
  const match = /^(\d{1,3})\s*(?:phút|phut|min|mins|minutes?)$/i.exec((movie.time || '').trim())
  const minutes = match ? Number(match[1]) : 0
  return minutes > 0 && minutes <= 600 ? minutes : null
}

export function matchesSmartRules(item: WatchlistMovie, movie: Movie | null, rules: SmartRule[], year = new Date().getUTCFullYear()) {
  return rules.every(rule => {
    if (rule === 'unwatched') return item.watchStatus !== 'watching' && item.watchStatus !== 'completed' && item.status !== 'watching' && item.status !== 'completed'
    if (!movie) return false
    if (rule === 'sciFi') return Array.isArray(movie.category) && movie.category.some(genre => ['vien-tuong', 'khoa-hoc', 'sci-fi', 'science-fiction'].includes(genre.slug))
    if (rule === 'short') { const minutes = featureRuntime(movie); return minutes !== null && minutes < 120 }
    if (rule === 'highlyRated') return Number.isFinite(movie.tmdb?.vote_average) && movie.tmdb!.vote_average >= 7 && movie.tmdb!.vote_average <= 10 && movie.tmdb!.vote_count >= 100
    return Number.isInteger(movie.year) && movie.year >= year - 1 && movie.year <= year
  })
}
