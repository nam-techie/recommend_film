import type { Movie } from './api'
import type { PlanCapabilities } from './plan-capability-types'
import type { PersonalizedRecommendation, RecommendationReasonCode, RecommendationStrategy, UserPersonalizationFeatures } from './personalization'

export interface RecommendationSignals {
  favoriteGenres: string[]
  librarySlugs: Set<string>
  completedSlugs: Set<string>
  dismissedSlugs: Set<string>
  recent: Record<string, number>
  completedGenres: Record<string, number>
  contextGenres?: Record<string, number>
  recentlyViewed?: Record<string, number>
}
export const emptyRecommendationSignals = (): RecommendationSignals => ({
  favoriteGenres: [], librarySlugs: new Set(), completedSlugs: new Set(), dismissedSlugs: new Set(), recent: {}, completedGenres: {},
})
export function recommendationLimit(value: number) {
  return Number.isFinite(value) ? Math.max(1, Math.min(24, Math.floor(value))) : 12
}
const genreKey = (value: string) => value.normalize('NFKC').trim().toLocaleLowerCase('vi-VN')
function affinityFor(genres: string[], values: Record<string, number>) {
  const normalized = new Map(Object.entries(values).map(([genre, value]) => [genreKey(genre), Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0]))
  return genres.reduce((total, genre) => total + (normalized.get(genreKey(genre)) || 0), 0) / Math.max(1, genres.length)
}

// Deterministic, explainable ranking, not an LLM. Only server-resolved policy
// enables extra signals. Caller must not pass a client-requested plan.
export interface RecommendationRankingInput {
  candidates: Movie[]; editorialSlugs: Set<string>; features: UserPersonalizationFeatures
  policy: PlanCapabilities['personalization']; signals: RecommendationSignals; limit: number; now?: number
  scorer?: RecommendationScorer
}

// Keep scoring replaceable, but eligibility and exclusions remain local policy.
// This adapter is deterministic and never calls an external model.
export interface RecommendationScorer {
  readonly id: string
  score(values: Readonly<RecommendationScoreSignals>): number
}
export interface RecommendationScoreSignals {
  history: boolean; personal: boolean; affinity: number; freshness: number
  editorial: number; catalogPosition: number; favorite: boolean; library: boolean
  completion: number; recent: number; context: number; repeat: number
}
export const deterministicRecommendationScorer: RecommendationScorer = {
  id: 'deterministic-v2',
  score(value) {
    const base = value.history
      ? value.affinity * 0.6 + value.freshness * 0.15 + value.editorial * 0.15 + value.catalogPosition * 0.1
      : value.editorial * 0.7 + value.catalogPosition * 0.3
    return base + (value.personal ? (value.favorite ? 0.3 : 0) + (value.library ? 0.35 : 0)
      + value.completion * 0.1 + value.recent * 0.35 + value.context * 0.12 - value.repeat * 0.3 : 0)
  },
}

function scoreRecommendation(values: RecommendationScoreSignals, scorer: RecommendationScorer) {
  const fallback = deterministicRecommendationScorer.score(values)
  try {
    const score = scorer.score(Object.freeze({ ...values }))
    // Bound scores before rounding so an adapter cannot produce Infinity.
    return Number.isFinite(score) ? Math.max(-1000, Math.min(1000, score)) : fallback
  } catch {
    return fallback
  }
}

export function rankRecommendations(input: RecommendationRankingInput): { items: PersonalizedRecommendation[]; strategy: RecommendationStrategy } {
  const { features, policy, signals, editorialSlugs } = input
  const limit = recommendationLimit(input.limit)
  const unique = new Map<string, Movie>()
  for (const movie of input.candidates) {
    if (!movie || typeof movie.slug !== 'string' || !movie.slug) continue
    if (!unique.has(movie.slug) || (!unique.get(movie.slug)?.category?.length && movie.category?.length)) unique.set(movie.slug, movie)
  }
  const favorites = new Set(signals.favoriteGenres.map(genreKey))
  const personal = features.enabled && (features.eligible || (policy.profilePreferences && favorites.size > 0) ||
    (policy.librarySignals && [...unique.keys()].some(slug => signals.librarySlugs.has(slug))))
  const strategy: RecommendationStrategy = { level: policy.level, mode: !features.enabled ? 'disabled' : personal ? 'personalized' : 'cold_start', version: 'tier-v2' }
  const now = typeof input.now === 'number' && Number.isFinite(input.now) ? input.now : Date.now()
  const year = new Date(now).getUTCFullYear()
  const history = features.enabled && features.eligible
  const scorer = input.scorer ?? deterministicRecommendationScorer
  const candidates = [...unique.values()]
  const ranked: PersonalizedRecommendation[] = candidates
    .filter(movie => !features.enabled || (!signals.dismissedSlugs.has(movie.slug) && !(policy.librarySignals && signals.completedSlugs.has(movie.slug))))
    .map((movie, index) => {
      const genres = (movie.category || []).map(category => category.name).filter(name => typeof name === 'string')
      const affinity = history ? affinityFor(genres, features.genreAffinity) : 0
      const favorite = features.enabled && policy.profilePreferences ? genres.find(genre => favorites.has(genreKey(genre))) : undefined
      const library = features.enabled && policy.librarySignals && signals.librarySlugs.has(movie.slug)
      const recent = history && policy.recentBehavior ? affinityFor(genres, signals.recent) : 0
      const completion = history && policy.librarySignals ? affinityFor(genres, signals.completedGenres) : 0
      const context = features.enabled && features.eligible && policy.recentBehavior ? affinityFor(genres, signals.contextGenres || {}) : 0
      const lastViewed = signals.recentlyViewed?.[movie.slug]
      const ageDays = typeof lastViewed === 'number' ? (now - lastViewed) / 86400000 : Infinity
      const repeat = features.enabled && features.eligible && policy.recentBehavior && ageDays >= 0 && ageDays <= 30 ? Math.pow(0.5, ageDays / 7) : 0
      const editorial = editorialSlugs.has(movie.slug) ? 1 : 0
      const freshness = Number.isFinite(movie.year) && movie.year > 0 ? Math.max(0, Math.min(1, (movie.year - (year - 8)) / 8)) : 0.25
      const catalogPosition = Math.max(0, 1 - index / Math.max(candidates.length, 1))
      const score = scoreRecommendation({ history, personal,
        affinity, freshness, editorial, catalogPosition, favorite: Boolean(favorite), library: Boolean(library), completion, recent, context, repeat }, scorer)
      let reasonCode: RecommendationReasonCode = editorial ? 'editorial_pick' : 'trending_fallback'
      let reason = editorial ? 'Lựa chọn từ biên tập CineMind' : 'Gợi ý từ danh mục phim'
      if (personal && affinity > 0) { reasonCode = 'because_genre_affinity'; reason = 'Gần với thể loại bạn thường xem' }
      if (personal && completion > 0) { reasonCode = 'because_completed_similar'; reason = 'Gần với thể loại bạn thường xem đến cuối' }
      if (personal && recent > 0) { reasonCode = 'because_recent_viewing'; reason = 'Gần với gu xem trong 30 ngày gần đây' }
      if (favorite) { reasonCode = 'because_favorite_genre'; reason = `Thuộc thể loại yêu thích: ${favorite}` }
      if (library) { reasonCode = 'because_watchlist'; reason = 'Từ thư viện phim của bạn' }
      if (personal && context > 0) reason += ' · Gần với thể loại bạn thường chọn trong khung giờ này'
      return { movie, score: Math.round(score * 1000) / 1000, reasonCode, reason, exploration: false }
    }).sort((a, b) => b.score - a.score)
  const ordered = personal && policy.diversify ? diversifyRecommendations(ranked) : ranked
  return { items: selectRecommendationExploration(ordered, limit, personal), strategy }
}

function diversifyRecommendations(ranked: PersonalizedRecommendation[]) {
    const remaining = [...ranked], diverse: PersonalizedRecommendation[] = []
    const counts = new Map<string, number>()
    const typeCounts = new Map<string, number>()
    while (remaining.length) {
      let best = 0, bestScore = -Infinity
      remaining.forEach((item, index) => {
        const genres = item.movie.category || []
        const type = ['single', 'series', 'hoathinh'].includes(item.movie.type) ? item.movie.type : null
        const penalty = genres.reduce((sum, genre) => sum + (counts.get(genreKey(genre.name)) || 0), 0) / Math.max(1, genres.length) * 0.15
          + (type ? (typeCounts.get(type) || 0) * 0.05 : 0)
        if (item.score - penalty > bestScore) { bestScore = item.score - penalty; best = index }
      })
      const [item] = remaining.splice(best, 1); diverse.push(item)
      if (['single', 'series', 'hoathinh'].includes(item.movie.type)) typeCounts.set(item.movie.type, (typeCounts.get(item.movie.type) || 0) + 1)
      for (const genre of item.movie.category || []) counts.set(genreKey(genre.name), (counts.get(genreKey(genre.name)) || 0) + 1)
    }
    return diverse
}

function selectRecommendationExploration(ranked: PersonalizedRecommendation[], limit: number, personal: boolean) {
  const explorationCount = personal && limit > 1 ? Math.max(1, Math.round(limit * 0.2)) : 0
  const items = ranked.slice(0, Math.max(0, limit - explorationCount))
  const used = new Set(items.map(item => item.movie.slug))
  for (const item of ranked.filter(item => !used.has(item.movie.slug) && ['editorial_pick', 'trending_fallback'].includes(item.reasonCode)).slice(0, explorationCount)) {
    items.push({ ...item, exploration: true }); used.add(item.movie.slug)
  }
  // Fill remaining slots even when there are no exploration candidates.
  for (const item of ranked) if (items.length < limit && !used.has(item.movie.slug)) { items.push(item); used.add(item.movie.slug) }
  return items
}
