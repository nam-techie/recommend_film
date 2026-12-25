import type { Movie } from './api'
import { featureRuntime } from './movie-lists'
export type DiscoveryLevel = 'basic' | 'personalized' | 'advanced'
export const DISCOVERY_GENRES = {
  'hanh-dong': ['hanh dong', 'action'], 'hai-huoc': ['hai huoc', 'comedy', 'phim hai'],
  'tam-ly': ['tam ly', 'drama'], 'tinh-cam': ['tinh cam', 'romance', 'lang man'],
  'kinh-di': ['kinh di', 'horror'], 'vien-tuong': ['vien tuong', 'sci fi', 'science fiction'],
  'bi-an': ['bi an', 'mystery'], 'phieu-luu': ['phieu luu', 'adventure'],
  'hinh-su': ['hinh su', 'crime'], 'hoat-hinh': ['hoat hinh', 'animation'],
  'tai-lieu': ['tai lieu', 'documentary'], 'chien-tranh': ['chien tranh', 'war'],
} as const
export const DISCOVERY_GENRE_LABELS: Record<string, string> = {
  'hanh-dong': 'Hành động', 'hai-huoc': 'Hài hước', 'tam-ly': 'Tâm lý', 'tinh-cam': 'Tình cảm',
  'kinh-di': 'Kinh dị', 'vien-tuong': 'Viễn tưởng', 'bi-an': 'Bí ẩn', 'phieu-luu': 'Phiêu lưu',
  'hinh-su': 'Hình sự', 'hoat-hinh': 'Hoạt hình', 'tai-lieu': 'Tài liệu', 'chien-tranh': 'Chiến tranh',
}
export const DISCOVERY_SIGNALS = {
  sad: { label: 'Hơi buồn / cảm động', terms: ['buon', 'cam dong', 'sad', 'emotional'], evidence: ['mat mat', 'chia ly', 'noi dau', 'tiec nuoi', 'loss', 'grief'], genres: ['tam-ly'] },
  light: { label: 'Nhẹ nhàng', terms: ['nhe nhang', 'khong qua nang', 'thu gian', 'feel good', 'lighthearted'], evidence: ['hai huoc', 'vui nhon', 'am ap', 'thu gian', 'comedy', 'heartwarming'], genres: ['hai-huoc', 'tinh-cam'] },
  thrilling: { label: 'Hồi hộp', terms: ['hoi hop', 'gay can', 'thrilling', 'thriller'], evidence: ['truy duoi', 'nguy hiem', 'cang thang', 'cuoc dua', 'chase', 'suspense'], genres: ['hanh-dong', 'bi-an'] },
  twist: { label: 'Bất ngờ / plot twist', terms: ['plot twist', 'cu lat', 'bat ngo'], evidence: ['bat ngo', 'su that', 'bi mat', 'twist', 'secret'], genres: ['bi-an'] },
  timeTravel: { label: 'Du hành thời gian', terms: ['du hanh thoi gian', 'time travel'], evidence: ['du hanh thoi gian', 'vuot thoi gian', 'time travel'], genres: ['vien-tuong'] },
  friendship: { label: 'Tình bạn', terms: ['tinh ban', 'friendship'], evidence: ['tinh ban', 'nhom ban', 'friendship', 'friends'], genres: [] },
  revenge: { label: 'Trả thù', terms: ['tra thu', 'revenge'], evidence: ['tra thu', 'bao thu', 'revenge'], genres: ['hanh-dong'] },
} as const
export type DiscoverySignal = keyof typeof DISCOVERY_SIGNALS
export type DiscoveryIntent = {
  genres: string[]; excludedGenres: string[]; signals: DiscoverySignal[]
  type: 'single' | 'series' | null; runtime: { min: number; max: number } | null
  context: 'friends' | 'family' | 'couple' | 'solo' | null
  keyword: string | null; allowWatched: boolean; notes: string[]
  year?: { min: number; max: number } | null
  invalidConstraints?: boolean
  excludeRecent?: boolean
  similarTo?: string | null
  genreMode?: 'all' | 'any'
}
export type DiscoveryPick = { lane: 'closest' | 'different' | 'hidden'; movie: Pick<Movie, 'slug' | 'name' | 'year' | 'poster_url' | 'time'>; reasons: string[]; missing: string[] }
export type DiscoveryResult = {
  version: 'discovery-rules-v1'; level: DiscoveryLevel; intent: DiscoveryIntent; picks: DiscoveryPick[]
  state: 'ready' | 'empty' | 'unrecognized'; personalized: boolean; scanned: number; unavailable: number; notes: string[]
}
export const foldDiscoveryText = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().replace(/[-_]/g, ' ').replace(/\s+/g, ' ').trim()
const has = (text: string, term: string) => (' ' + text.replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ') + ' ').includes(' ' + term + ' ')
function negative(text: string, term: string) {
  const index = text.indexOf(term)
  return index >= 0 && /(?:khong(?: muon| thich| xem)?|tranh|tru|without|not|no)\s+(?:phim\s+)?$/.test(text.slice(Math.max(0, index - 28), index))
}
export function parseDiscoveryPrompt(prompt: string): DiscoveryIntent {
  const quotedTitles = [...prompt.matchAll(/["“]([^"”]{2,100})["”]/g)].map(match => match[1].trim())
  const quoted = quotedTitles[0]
  // A title such as "Horror in 2020" is not a genre/year constraint.
  const text = foldDiscoveryText(prompt.replace(/["“][^"”]*["”]/g, ' ').replace(/(\d)\s*[-–]\s*(\d)/g, '$1 den $2')), genres: string[] = [], excludedGenres: string[] = []
  for (const [slug, terms] of Object.entries(DISCOVERY_GENRES)) for (const term of terms) if (has(text, term)) {
    const target = negative(text, term) ? excludedGenres : genres
    if (!target.includes(slug)) target.push(slug)
  }
  const signals = (Object.keys(DISCOVERY_SIGNALS) as DiscoverySignal[]).filter(key => DISCOVERY_SIGNALS[key].terms.some(term => has(text, term) && !negative(text, term)))
  const notes: string[] = []
  let invalidConstraints = false
  if (quotedTitles.length > 1) { invalidConstraints = true; notes.push('Chỉ đối chiếu một tên phim mỗi lần. Hãy giữ một tên trong dấu ngoặc kép.') }
  let year: DiscoveryIntent['year'] = null
  const yearRange = /\b(?:tu |from )?((?:19|20)\d{2})\s*(?:den|to)\s*((?:19|20)\d{2})\b/.exec(text)
  const yearValues = [...text.matchAll(/\b(truoc|before|sau|after|tu nam|since|nam|year|in)\s+((?:19|20)\d{2})\b/g)]
  if (yearRange) year = { min: Number(yearRange[1]), max: Number(yearRange[2]) }
  else for (const yearValue of yearValues) {
    const value = Number(yearValue[2])
    const condition = /truoc|before/.test(yearValue[1]) ? { min: 1888, max: value - 1 }
      : /sau|after/.test(yearValue[1]) ? { min: value + 1, max: 2099 }
      : /tu nam|since/.test(yearValue[1]) ? { min: value, max: 2099 } : { min: value, max: value }
    year = year ? { min: Math.max(year.min, condition.min), max: Math.min(year.max, condition.max) } : condition
  }
  if (year && year.min > year.max) { invalidConstraints = true; notes.push('Khoảng năm bị đảo ngược. Hãy sửa yêu cầu trước khi tìm phim.') }
  let runtime: DiscoveryIntent['runtime'] = null
  const range = /(\d{1,3})\s*(?:-|den|to)\s*(\d{1,3})\s*(tieng|gio|hours?|hrs?|phut|minutes?|mins?)/.exec(text)
  const duration = /(duoi|it hon|under|less than|toi da|khong qua|at most|khoang|tam|about|around|tren|hon|over|at least|it nhat)?\s*(\d{1,3}(?:[.,]\d)?)\s*(tieng|gio|hours?|hrs?|phut|minutes?|mins?)/.exec(text)
  if (range) { const unit = /tieng|gio|hour|hr/.test(range[3]) ? 60 : 1; runtime = { min: Number(range[1]) * unit, max: Number(range[2]) * unit } }
  else if (duration) {
    const hours = /tieng|gio|hour|hr/.test(duration[3])
    const remaining = text.slice((duration.index || 0) + duration[0].length)
    const extra = hours ? /^\s*(?:va\s+|and\s+)?(\d{1,2})\s*(?:phut|minutes?|mins?)\b/.exec(remaining) : null
    const amount = Math.round(Number(duration[2].replace(',', '.')) * (hours ? 60 : 1) + (extra ? Number(extra[1]) : 0))
    const qualifier = duration[1] || 'khoang'
    runtime = /duoi|it hon|under|less than/.test(qualifier) ? { min: 1, max: amount - 1 }
      : /toi da|khong qua|at most/.test(qualifier) ? { min: 1, max: amount }
      : /it nhat|at least/.test(qualifier) ? { min: amount, max: 600 }
      : /tren|hon|over/.test(qualifier) ? { min: amount + 1, max: 600 } : { min: Math.max(1, amount - 15), max: amount + 15 }
  }
  if (runtime && (runtime.min < 1 || runtime.max > 600 || runtime.min > runtime.max)) { invalidConstraints = true; notes.push('Khoảng thời lượng chưa hợp lệ; hãy dùng số phút từ 1 đến 600.') }
  const type = /\b(phim bo|series|tv series)\b/.test(text) ? 'series' : /\b(phim le|feature film)\b/.test(text) || runtime ? 'single' : null
  if (/\b(phim bo|series|tv series)\b/.test(text) && /\b(phim le|feature film)\b/.test(text)) {
    invalidConstraints = true; notes.push('Hãy chọn phim lẻ hoặc phim bộ trong một yêu cầu để giữ đúng điều kiện định dạng.')
  }
  if (['phim bo', 'series', 'tv series', 'phim le', 'feature film'].some(term => has(text, term) && negative(text, term))) {
    invalidConstraints = true; notes.push('Chưa hỗ trợ phủ định định dạng phim. Hãy ghi rõ định dạng muốn xem.')
  }
  if (type === 'series' && runtime) notes.push('Thời lượng theo tập chưa được hỗ trợ; không coi thời lượng tập là thời lượng cả bộ.')
  const context = /\b(ban be|cung ban|with friends)\b/.test(text) ? 'friends' : /\b(gia dinh|tre em|family|kids)\b/.test(text) ? 'family'
    : /\b(hen ho|nguoi yeu|couple|date night)\b/.test(text) ? 'couple' : /\b(mot minh|alone|solo)\b/.test(text) ? 'solo' : null
  if (context) notes.push('Bối cảnh xem chỉ giúp xếp hạng, không xác nhận phim phù hợp độ tuổi hoặc mọi thành viên.')
  const similarTo = quoted && /\b(giong|tuong tu|similar to|like)\b/.test(text) ? quoted : null
  if (/\b(giong|tuong tu|similar to)\b/.test(text) && !quoted) {
    invalidConstraints = true
    notes.push('Để đối chiếu một phim cụ thể, hãy đặt tên đầy đủ của phim trong dấu ngoặc kép.')
  }
  if (quoted && /\b(khong giong|dung giong|not like|unlike)\b/.test(text)) {
    invalidConstraints = true
    notes.push('Chưa hỗ trợ xác nhận khác nội dung với phim tham chiếu; điều kiện này không được tự bỏ qua.')
  }
  if (/\b(khac|dung giong|khong giong)\b.{0,70}\b(vua xem|moi xem|xem gan day)\b/.test(text)) {
    invalidConstraints = true
    notes.push('Chưa thể xác nhận khác biệt nội dung với các phim vừa xem. Bạn có thể yêu cầu “tránh phim vừa xem” để loại các tựa đã ghi nhận trong 30 ngày.')
  }
  const title = /^(?:tim phim|phim ten|search for|find movie)\s+(.{2,80})$/.exec(text)?.[1]
  return { genres: genres.filter(g => !excludedGenres.includes(g)), excludedGenres, signals, runtime, type, context,
    keyword: similarTo ? null : quoted || title || null, similarTo, genreMode: /\b(hoac|or)\b/.test(text) ? 'any' : 'all', allowWatched: /\b(xem lai|rewatch|re watch)\b/.test(text), notes, year, invalidConstraints,
    excludeRecent: /\b(?:khac|tranh|dung giong|khong giong|exclude|avoid)\b.{0,70}\b(?:vua xem|moi xem|xem gan day|recently watched)\b/.test(text) }
}

function movieGenres(movie: Movie) {
  return (movie.category || []).map(genre => genre.slug === 'khoa-hoc-vien-tuong' || genre.slug === 'khoa-hoc' ? 'vien-tuong' : genre.slug)
}
export function rankDiscoveryCandidates(candidates: Movie[], intent: DiscoveryIntent, input: {
  genreAffinity: Record<string, number>; favorites: string[]; completed: Set<string>; dismissed: Set<string>; recent: Record<string, number>
  personalized: boolean; advanced: boolean
  recentlyViewed?: Set<string>
  reference?: Movie
}): DiscoveryPick[] {
  if (intent.invalidConstraints) return []
  if (intent.excludeRecent && (!input.personalized || !input.recentlyViewed)) return []
  const favorites = new Set(input.favorites.map(foldDiscoveryText))
  const affinity = new Map(Object.entries(input.genreAffinity).map(([key, n]) => [foldDiscoveryText(key), n]))
  const recent = new Map(Object.entries(input.recent).map(([key, n]) => [foldDiscoveryText(key), n]))
  const seen = new Set<string>()
  const ranked = candidates.flatMap(movie => {
    if (!movie || seen.has(movie.slug) || !movie.slug || !movie.name) return []
    seen.add(movie.slug)
    if (input.reference?.slug === movie.slug) return []
    if (intent.excludeRecent && input.recentlyViewed?.has(movie.slug)) return []
    const genres = movieGenres(movie), reasons: string[] = [], missing: string[] = []
    if (intent.year && (!Number.isInteger(movie.year) || movie.year < intent.year.min || movie.year > intent.year.max)) return []
    if (intent.type && movie.type !== intent.type) return []
    if (intent.excludedGenres.some(g => genres.includes(g))) return []
    // Unknown categories cannot establish a requested exclusion.
    if (intent.excludedGenres.length && !genres.length) return []
    if (intent.genres.length && !(intent.genreMode === 'any' ? intent.genres.some(g => genres.includes(g)) : intent.genres.every(g => genres.includes(g)))) return []
    const minutes = featureRuntime(movie)
    if (intent.runtime && (minutes === null || minutes < intent.runtime.min || minutes > intent.runtime.max)) return []
    if (input.personalized && (input.dismissed.has(movie.slug) || (!intent.allowWatched && input.completed.has(movie.slug)))) return []
    let score = 0, taste = 0
    if (intent.similarTo) {
      if (!input.reference) return []
      const overlap = movieGenres(input.reference).filter(genre => genres.includes(genre))
      if (!overlap.length) return []
      score += Math.min(3, overlap.length)
      reasons.push('Có thể loại chung với ' + input.reference.name + '; chưa xác nhận tương đồng cốt truyện')
    }
    if (intent.genres.length) { score += 4; reasons.push('Khớp thể loại đã yêu cầu') }
    if (intent.runtime) { score += 3; reasons.push('Thời lượng nguồn: ' + minutes + ' phút') }
    if (intent.year) reasons.push('Năm phát hành khớp yêu cầu: ' + movie.year)
    if (intent.excludeRecent) reasons.push('Không có lượt xem hợp lệ được ghi nhận trong 30 ngày gần đây')
    const synopsis = foldDiscoveryText((movie.content || '').replace(/<[^>]*>/g, ' ').slice(0, 12000))
    for (const key of intent.signals) {
      const signal = DISCOVERY_SIGNALS[key]
      if (signal.evidence.some(term => has(synopsis, term))) { score += 2; reasons.push('Mô tả có tín hiệu gần với “' + signal.label + '”') }
      else missing.push('Chưa xác minh: ' + signal.label)
    }
    const contextTerms = intent.context === 'friends' ? ['nhom ban', 'tinh ban', 'friends'] : intent.context === 'family' ? ['gia dinh', 'family'] : intent.context === 'couple' ? ['tinh yeu', 'love', 'romance'] : []
    if (contextTerms.some(term => has(synopsis, term))) { score += 1; reasons.push('Mô tả nhắc chủ đề liên quan bối cảnh xem') }
    if (input.personalized) {
      for (const genre of movie.category || []) {
        const key = foldDiscoveryText(genre.name)
        taste += Math.max(0, Math.min(1, affinity.get(key) || 0)) + (favorites.has(key) ? 1 : 0) + (input.advanced ? Math.max(0, Math.min(1, recent.get(key) || 0)) : 0)
      }
      if (taste > 0) { score += Math.min(3, taste); reasons.push('Gần thể loại yêu thích hoặc lịch sử được phép dùng') }
    }
    const rating = movie.tmdb?.vote_average, votes = movie.tmdb?.vote_count
    const rated = typeof rating === 'number' && Number.isFinite(rating) && rating >= 0 && rating <= 10 && typeof votes === 'number' && Number.isFinite(votes) && votes >= 20
    if (rated) { score += rating / 10; reasons.push('TMDB ' + rating.toFixed(1) + '/10 · ' + votes + ' lượt chấm') }
    if (intent.keyword) {
      const keyword = foldDiscoveryText(intent.keyword)
      if (foldDiscoveryText(movie.name).includes(keyword) || foldDiscoveryText(movie.origin_name || '').includes(keyword)) { score += 6; reasons.push('Tên phim khớp từ khóa') }
      else return []
    }
    if (!reasons.length) reasons.push('Ứng viên từ nguồn catalog; chưa có tín hiệu đủ mạnh để khẳng định hợp gu')
    return [{ movie, genres, reasons, missing, score, taste, gem: rated && rating! >= 7 && votes! <= 500 }]
  }).sort((a, b) => b.score - a.score || a.movie.slug.localeCompare(b.movie.slug))
  const first = ranked[0]
  if (!first) return []
  const selections: { lane: DiscoveryPick['lane']; row: typeof first }[] = [{ lane: 'closest', row: first }]
  const different = ranked.find(row => row !== first && row.genres.length && row.genres.some(g => !first.genres.includes(g)))
  if (different) selections.push({ lane: 'different', row: different })
  const hidden = ranked.find(row => row.gem && !selections.some(pick => pick.row === row))
  if (hidden) selections.push({ lane: 'hidden', row: hidden })
  return selections.map(({ lane, row }) => ({ lane, movie: { slug: row.movie.slug, name: row.movie.name, year: row.movie.year, poster_url: row.movie.poster_url, time: row.movie.time }, reasons: row.reasons.slice(0, 5), missing: row.missing }))
}
