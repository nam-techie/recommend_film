import type { WatchlistMovie } from '@/lib/account-types'
import type { PlaybackSessionRecord } from '@/lib/analytics'
import type { UserPersonalizationFeatures, RecommendationEventType } from '@/lib/personalization'
import type { WatchProgressMovieV2 } from '@/lib/watch-party-types'

export interface PreferenceSources {
  favoriteGenres: string[] | null
  library: Record<string, WatchlistMovie> | null
  enabled: boolean | null
  sessions: Record<string, PlaybackSessionRecord> | null
  cached: UserPersonalizationFeatures | null
  events: Record<string, { type: RecommendationEventType }> | null
  legacy: Record<string, WatchProgressMovieV2> | null
}

export function summarizePreferenceSessions(sessions: PlaybackSessionRecord[]) {
  const genres: Record<string, number> = {}
  const bands: Record<string, number> = { morning: 0, afternoon: 0, evening: 0, night: 0 }
  let activeSeconds = 0
  for (const session of sessions) {
    const seconds = Number.isFinite(session.activeSeconds) ? Math.max(0, session.activeSeconds) : 0
    activeSeconds += seconds
    for (const genre of session.genres || []) genres[genre] = (genres[genre] || 0) + seconds * (session.completed ? 1.25 : 1)
    if (Number.isFinite(session.startedAt) && session.startedAt > 0) {
      const hour = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', hourCycle: 'h23' }).format(session.startedAt))
      bands[hour < 6 ? 'night' : hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening'] += seconds
    }
  }
  const maximum = Math.max(1, ...Object.values(genres))
  const topGenres = Object.entries(genres).filter(([, score]) => score > 0).sort((a, b) => b[1] - a[1]).map(([genre, score]) => ({ genre, score: Math.round(score / maximum * 1000) / 1000 }))
  const band = Object.entries(bands).sort((a, b) => b[1] - a[1])[0]
  return { sessions: sessions.length, titles: new Set(sessions.map(item => item.movieSlug)).size, activeSeconds, topGenres, preferredTimeBand: band?.[1] ? band[0] : null }
}

export function aggregateAdminPreferences(uid: string, sources: PreferenceSources, errors: Partial<Record<keyof PreferenceSources, string>> = {}) {
  const library = Object.entries(sources.library || {}).map(([slug, item]) => ({
    movieSlug: item.movieSlug || slug, title: item.title || slug,
    favorite: item.favorite ?? item.status === 'favorite',
    watchLater: item.watchLater ?? item.status === 'planned',
    watchStatus: item.watchStatus ?? (item.status === 'watching' || item.status === 'completed' ? item.status : null),
  }))
  const sessions = Object.values(sources.sessions || {}).filter(item => item.uid === uid)
  const estimated = sessions.filter(item => item.source === 'estimated_embed' || item.reliability === 'estimated_embed')
  const verified = sessions.filter(item => item.source !== 'estimated_embed' && (!item.reliability || item.reliability === 'verified'))
  const interactions = { impression: 0, click: 0, qualified_play: 0, completion: 0, dismiss: 0 }
  for (const event of Object.values(sources.events || {})) if (Object.prototype.hasOwnProperty.call(interactions, event.type)) interactions[event.type] += 1
  const legacy = Object.values(sources.legacy || {}).flatMap(movie => {
    const episodes = Object.values(movie.episodes || {})
    return episodes.length ? episodes : movie.resume ? [movie.resume] : []
  })
  return {
    uid, personalizationEnabled: errors.enabled ? null : sources.enabled !== false,
    favoriteGenres: Array.isArray(sources.favoriteGenres) ? sources.favoriteGenres : [],
    library, counts: { favorite: library.filter(item => item.favorite).length, watchLater: library.filter(item => item.watchLater).length, watching: library.filter(item => item.watchStatus === 'watching').length, completed: library.filter(item => item.watchStatus === 'completed').length },
    behavioral: summarizePreferenceSessions(verified), estimated: summarizePreferenceSessions(estimated),
    cached: sources.cached, interactions,
    legacy: { titles: Object.keys(sources.legacy || {}).length, episodes: legacy.length, estimatedSeconds: legacy.reduce((sum, item) => sum + Math.max(0, Number(item.secondsWatched) || 0), 0) },
    errors,
  }
}

export type AdminUserPreferences = ReturnType<typeof aggregateAdminPreferences>
