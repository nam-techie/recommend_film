import type { PlanCapabilities } from './plan-capability-types'
import type { UserPersonalizationFeatures } from './personalization'
import type { ViewingInsights } from './viewing-insights'

export type MovieDnaLevel = PlanCapabilities['personalization']['movieDna']
export interface DnaGenre { name: string; affinity: number }
export interface MovieDnaResponse {
  version: 'movie-dna-v1'
  level: MovieDnaLevel
  state: 'disabled' | 'collecting' | 'ready'
  computedAt: number
  windowDays: 180
  sample: { titles: number; minutes: number }
  genres: DnaGenre[]
  full?: {
    favoriteGenres: string[]
    completionPercent: number
    timeBands: { name: 'morning' | 'afternoon' | 'evening' | 'night'; percent: number }[]
    weekly?: { from: number; to: number; minutes: number; sessions: number; completionPercent: number }[]
  }
  advanced?: {
    recentWindowDays: 30
    recentGenres: (DnaGenre & { longTermRank: number | null })[]
    recentState?: 'collecting' | 'ready'
    insights?: string[]
    viewing?: ViewingInsights
  }
}

function ranked(values: Record<string, number>): DnaGenre[] {
  const merged = new Map<string, DnaGenre>()
  for (const [raw, value] of Object.entries(values)) {
    const name = raw.normalize('NFKC').trim().slice(0, 100)
    if (!name || !Number.isFinite(value) || value <= 0) continue
    const key = name.toLocaleLowerCase('vi-VN')
    const affinity = Math.round(Math.min(1, value) * 100)
    if (!merged.has(key) || merged.get(key)!.affinity < affinity) merged.set(key, { name, affinity })
  }
  return [...merged.values()].sort((a, b) => b.affinity - a.affinity || a.name.localeCompare(b.name, 'vi'))
}
export function buildMovieDna(input: {
  level: MovieDnaLevel; features: UserPersonalizationFeatures; recent: Record<string, number>; favoriteGenres?: unknown
  recentSample?: { titles: number; activeSeconds: number }
  viewingInsights?: ViewingInsights
  weekly?: { from: number; to: number; activeSeconds: number; sessions: number; completed: number }[]
}): MovieDnaResponse {
  const { level, features } = input
  const state = !features.enabled ? 'disabled' : features.eligible ? 'ready' : 'collecting'
  const result: MovieDnaResponse = {
    version: 'movie-dna-v1', level, state, computedAt: features.computedAt, windowDays: 180,
    sample: { titles: features.enabled ? features.qualifiedTitles : 0, minutes: features.enabled ? Math.floor(features.activeSeconds / 60) : 0 }, genres: [],
  }
  // Never serialize locked details or infer a taste profile from insufficient data.
  if (state !== 'ready') return result
  const genres = ranked(features.genreAffinity)
  result.genres = genres.slice(0, level === 'preview' ? 2 : 8)
  if (level === 'preview') return result
  const preferences = Array.isArray(input.favoriteGenres) ? input.favoriteGenres : []
  const favoriteGenres = [...new Set(preferences.filter((value): value is string => typeof value === 'string')
    .map(value => value.normalize('NFKC').trim()).filter(value => value && value.length <= 100))].slice(0, 20)
  const bands = ['morning', 'afternoon', 'evening', 'night'] as const
  const weights = bands.map(name => Math.max(0, Number.isFinite(features.preferredTimeBands[name]) ? features.preferredTimeBands[name] : 0))
  const total = weights.reduce((sum, weight) => sum + weight, 0)
  result.full = {
    favoriteGenres,
    completionPercent: Number.isFinite(features.completionRate) ? Math.round(Math.max(0, Math.min(1, features.completionRate)) * 100) : 0,
    timeBands: bands.map((name, i) => ({ name, percent: total ? Math.round(weights[i] / total * 100) : 0 })),
    weekly: input.weekly?.slice(0, 4).map(week => ({ from: week.from, to: week.to, minutes: Math.floor(week.activeSeconds / 60), sessions: week.sessions,
      completionPercent: week.sessions ? Math.round(week.completed / week.sessions * 100) : 0 })),
  }
  const recentReady = input.recentSample ? input.recentSample.titles >= 3 && input.recentSample.activeSeconds >= 3600 : false
  if (level === 'advanced') result.advanced = {
    recentWindowDays: 30,
    recentState: recentReady ? 'ready' : 'collecting',
    recentGenres: (recentReady ? ranked(input.recent) : []).slice(0, 8).map(genre => {
      const index = genres.findIndex(value => value.name.toLocaleLowerCase('vi-VN') === genre.name.toLocaleLowerCase('vi-VN'))
      return { ...genre, longTermRank: index < 0 ? null : index + 1 }
    }),
    insights: [],
    viewing: input.viewingInsights,
  }
  if (result.advanced && recentReady) {
    const rising = result.advanced.recentGenres.filter((genre, index) => genre.longTermRank !== null && genre.longTermRank > index + 1)
    result.advanced.insights = rising.length
      ? rising.slice(0, 3).map(genre => `${genre.name} có thứ hạng cao hơn trong 30 ngày gần đây so với toàn bộ 180 ngày.`)
      : ['Chưa thấy thể loại nào tăng thứ hạng trong nhóm thể loại nổi bật gần đây.']
  }
  return result
}

export const MOVIE_DNA_LABELS: Record<MovieDnaLevel, string> = { preview: 'Bản xem trước', full: 'Phân tích đầy đủ', advanced: 'Phân tích nâng cao' }
export const DNA_TIME_LABELS = { morning: 'Sáng · 6–12h', afternoon: 'Chiều · 12–18h', evening: 'Tối · 18–24h', night: 'Đêm · 0–6h' }
