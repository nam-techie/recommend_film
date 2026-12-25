import 'server-only'
import { getDatabase } from 'firebase-admin/database'
import { getFirebaseAdminApp } from './firebase-admin'
import { getUserEntitlement } from './monetization'
import { MonetizationError } from './monetization-error'
import { getPlanCapabilities } from '@/lib/plan-capabilities.mjs'
import { fetchMoviesByFilter, fetchMovieDetail, searchMovies, type Movie } from '@/lib/api'
import { DISCOVERY_SIGNALS, foldDiscoveryText, parseDiscoveryPrompt, rankDiscoveryCandidates, type DiscoveryResult } from '@/lib/discovery'
import { loadRecommendationHistory, personalizationEnabled } from './personalization-features'
import { readRecommendationSignals } from './personalization-signals'
import { validMovieSlug } from '@/lib/movie-lists'

export function parseDiscoveryInput(raw: unknown) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new MonetizationError('DISCOVERY_INPUT', 'Yêu cầu tìm phim không hợp lệ.')
  const value = raw as Record<string, unknown>
  if (Object.keys(value).some(key => !['prompt', 'personalize'].includes(key)) || typeof value.prompt !== 'string' || value.prompt.trim().length < 3 || value.prompt.length > 600 || (value.personalize !== undefined && typeof value.personalize !== 'boolean')) throw new MonetizationError('DISCOVERY_INPUT', 'Nhập yêu cầu từ 3 đến 600 ký tự; không gửi UID hoặc gói từ trình duyệt.')
  return { prompt: value.prompt.trim(), personalize: value.personalize === true }
}
async function consumeRequest(uid: string) {
  const minute = Math.floor(Date.now() / 60000)
  const result = await getDatabase(getFirebaseAdminApp()).ref('discoveryRate/' + uid).transaction((current: { minute: number; count: number } | null) => {
    const count = current?.minute === minute ? current.count : 0
    if (count >= 6) return
    return { minute, count: count + 1 }
  })
  if (!result.committed) throw new MonetizationError('DISCOVERY_RATE_LIMIT', 'Đang xử lý nhiều yêu cầu. Hãy thử lại sau một phút.', 429)
}
const emptyTaste = () => ({ genreAffinity: {} as Record<string, number>, favorites: [] as string[], completed: new Set<string>(), dismissed: new Set<string>(), recent: {} as Record<string, number>, recentlyViewed: undefined as Set<string> | undefined, personalized: false, advanced: false })
export async function discoverMovies(uid: string, raw: unknown): Promise<DiscoveryResult> {
  const { prompt, personalize } = parseDiscoveryInput(raw)
  const entitlement = await getUserEntitlement(uid)
  const policy = getPlanCapabilities(entitlement.plan).personalization
  const intent = parseDiscoveryPrompt(prompt)
  const level = policy.naturalLanguageDiscovery
  const base = { version: 'discovery-rules-v1' as const, level, intent, picks: [], personalized: false, scanned: 0, unavailable: 0, notes: [...intent.notes] }
  if (intent.invalidConstraints) return { ...base, state: 'unrecognized' }
  if (intent.excludeRecent && (!personalize || level === 'basic')) return { ...base, state: 'unrecognized', notes: [...base.notes, 'Loại phim vừa xem cần quyền cá nhân hóa Plus/Ultra và lựa chọn dùng lịch sử. Điều kiện này chưa được áp dụng; không trả danh sách thay thế.'] }
  if (!intent.genres.length && !intent.excludedGenres.length && !intent.signals.length && !intent.runtime && !intent.keyword && !intent.context && !intent.type && !intent.year && !intent.excludeRecent && !intent.similarTo) return { ...base, state: 'unrecognized', notes: [...base.notes, 'Chưa nhận diện được yêu cầu. Thử ghi thể loại, thời lượng bằng số phút, hoặc tên phim trong dấu ngoặc kép.'] }
  await consumeRequest(uid)
  let reference: Movie | undefined
  if (intent.similarTo) {
    const result = await searchMovies({ keyword: intent.similarTo, limit: 12, page: 1 }, { signal: AbortSignal.timeout(4000) }).catch(() => null)
    const title = foldDiscoveryText(intent.similarTo)
    const matches = (result?.items || []).filter(movie => foldDiscoveryText(movie.name) === title || foldDiscoveryText(movie.origin_name || '') === title)
    if (matches.length !== 1 || !validMovieSlug(matches[0].slug)) return { ...base, state: 'unrecognized', notes: [...base.notes, 'Chưa xác định duy nhất phim tham chiếu. Hãy dùng tên gốc đầy đủ trong dấu ngoặc kép.'] }
    const detail = await fetchMovieDetail(matches[0].slug, { signal: AbortSignal.timeout(4000) }).catch(() => null)
    if (!detail?.status || detail.movie?.slug !== matches[0].slug || !detail.movie.category?.length) return { ...base, state: 'empty', notes: [...base.notes, 'Phim tham chiếu chưa có metadata đủ tin cậy để đối chiếu.'] }
    reference = detail.movie
  }
  const retrievalGenres = intent.genres.length ? intent.genres : reference ? reference.category.map(genre => genre.slug) : [...new Set(intent.signals.flatMap(key => [...DISCOVERY_SIGNALS[key].genres]))]
  const queryGenres: string[] = intent.keyword ? [''] : retrievalGenres.slice(0, 2)
  if (!queryGenres.length) queryGenres.push('')
  let unavailable = 0, catalogRequestsSucceeded = 0
  const pools = await Promise.all(queryGenres.map(async category => {
    try {
      const options = { signal: AbortSignal.timeout(6000) }
      if (intent.keyword) {
        const response = await searchMovies({ keyword: intent.keyword, page: 1, limit: 24 }, options)
        if (response.status === false || response.status === 'error') throw new Error('Catalog unavailable')
        catalogRequestsSucceeded++
        return (response.items || response.data?.items || []) as Movie[]
      }
      const response = await fetchMoviesByFilter({ type_list: intent.type === 'series' ? 'phim-bo' : 'phim-le', ...(category ? { category } : {}), ...(intent.year && intent.year.min === intent.year.max ? { year: String(intent.year.min) } : {}), limit: 24, page: 1 }, options)
      if (!response.status) throw new Error('Catalog unavailable')
      catalogRequestsSucceeded++
      return response.data?.items || []
    } catch { unavailable++; return [] }
  }))
  if (!catalogRequestsSucceeded) throw new MonetizationError('DISCOVERY_CATALOG', 'Chưa kết nối được nguồn phim. Hãy thử lại; yêu cầu của bạn vẫn còn trong ô nhập.', 503)
  const unique = new Map<string, Movie>()
  for (let index = 0; index < 24; index++) for (const pool of pools) {
    const movie = pool[index]
    if (movie && validMovieSlug(movie.slug)) unique.set(movie.slug, movie)
  }
  // Detail fetch supplies runtime, synopsis and rating; listing payloads are not
  // treated as proof when those fields are absent. Bound provider work for all tiers.
  const candidates = [...unique.values()].slice(0, 24)
  const detailed: Movie[] = []
  for (let offset = 0; offset < candidates.length; offset += 6) {
    const batch = await Promise.all(candidates.slice(offset, offset + 6).map(async movie => {
      try {
        const response = await fetchMovieDetail(movie.slug, { signal: AbortSignal.timeout(4000) })
        if (!response.status || response.movie?.slug !== movie.slug) { unavailable++; return null }
        return response.movie
      } catch { unavailable++; return null }
    }))
    detailed.push(...batch.filter((movie): movie is Movie => movie !== null))
  }
  let taste = emptyTaste()
  if (personalize && level !== 'basic' && await personalizationEnabled(uid)) {
    const history = await loadRecommendationHistory(uid, { context: intent.excludeRecent })
    if (history.features.enabled) {
      const signals = await readRecommendationSignals(uid, policy)
      taste = { genreAffinity: history.features.eligible ? history.features.genreAffinity : {}, favorites: signals.favoriteGenres,
        completed: signals.completedSlugs, dismissed: signals.dismissedSlugs, recent: policy.recentBehavior ? history.recent : {},
        recentlyViewed: intent.excludeRecent ? new Set(Object.keys(history.recentlyViewed)) : undefined,
        personalized: true, advanced: policy.recentBehavior }
    }
  }
  // Revoke paid/private signals before serializing if consent/tier changed mid-request.
  const freshPolicy = getPlanCapabilities((await getUserEntitlement(uid)).plan).personalization
  if (taste.personalized && (!(await personalizationEnabled(uid)) || freshPolicy.naturalLanguageDiscovery === 'basic')) taste = emptyTaste()
  else if (!freshPolicy.recentBehavior) { taste.recent = {}; taste.advanced = false }
  const picks = rankDiscoveryCandidates(detailed, intent, { ...taste, reference })
  const notes = [...base.notes, 'Xử lý theo quy tắc và metadata, không phải model AI. Chỉ khảo sát tối đa 24 ứng viên, không phải toàn bộ kho phim.',
    'Mô tả chủ đề/tâm trạng chỉ là tín hiệu từ nội dung nguồn, không xác nhận plot twist hoặc mức độ nhẹ/nặng của phim.']
  if (personalize && !taste.personalized) notes.push(freshPolicy.naturalLanguageDiscovery === 'basic' ? 'CinePass dùng yêu cầu hiện tại; Plus/Ultra có thể kết hợp gu khi bạn cho phép.' : 'Cá nhân hóa đang tắt; không dùng gu hoặc lịch sử riêng.')
  if (unavailable) notes.push('Một phần dữ liệu nguồn chưa tải được; danh sách có thể chưa đầy đủ.')
  if (intent.excludeRecent) notes.push(taste.personalized ? 'Điều kiện phim vừa xem loại đúng các tựa có phiên hợp lệ trong 30 ngày; chưa thể xác nhận khác biệt nội dung với mọi phim đã xem.' : 'Không được phép đọc lịch sử nên chưa thể xác nhận điều kiện phim vừa xem. Không trả kết quả thay thế.')
  if (!picks.length) notes.push('Không có ứng viên đủ điều kiện trong phần catalog đã đọc. Không tự nới thể loại/thời lượng bạn yêu cầu.')
  return { ...base, level: freshPolicy.naturalLanguageDiscovery, state: picks.length ? 'ready' : 'empty', picks, personalized: taste.personalized, scanned: detailed.length, unavailable, notes }
}
