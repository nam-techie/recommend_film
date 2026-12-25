import type { PlaybackSessionRecord } from './analytics'

export interface ViewingInsights {
  sessions: number
  titles: number
  returningTitles: number
  taggedSessionPercent: number
  genreCount: number
  genreBalancePercent: number | null
}

// Callers supply only the authenticated user's qualified, in-window sessions.
export function summarizeViewingInsights(sessions: PlaybackSessionRecord[]): ViewingInsights {
  const titles = new Map<string, number>()
  const genres = new Map<string, number>()
  let count = 0, tagged = 0
  for (const session of sessions) {
    if (!session.finalized || !session.qualified || session.source === 'estimated_embed' || session.reliability === 'estimated_embed'
      || !session.movieSlug || !Number.isFinite(session.activeSeconds) || session.activeSeconds <= 0) continue
    count++
    titles.set(session.movieSlug, (titles.get(session.movieSlug) || 0) + 1)
    const keys = [...new Set((Array.isArray(session.genres) ? session.genres : [])
      .filter((genre): genre is string => typeof genre === 'string' && Boolean(genre.trim()))
      .map(genre => genre.normalize('NFKC').trim().toLocaleLowerCase('vi-VN')))]
    if (!keys.length) continue
    tagged++
    const weight = Math.min(session.activeSeconds, 86400) / keys.length
    for (const key of keys) genres.set(key, (genres.get(key) || 0) + weight)
  }
  const weights = [...genres.values()]
  const total = weights.reduce((sum, value) => sum + value, 0)
  const entropy = total ? -weights.reduce((sum, value) => { const p = value / total; return sum + p * Math.log(p) }, 0) : 0
  return {
    sessions: count, titles: titles.size, returningTitles: [...titles.values()].filter(value => value > 1).length,
    taggedSessionPercent: count ? Math.round(tagged / count * 100) : 0,
    genreCount: genres.size,
    genreBalancePercent: tagged < 3 || titles.size < 3 ? null : genres.size > 1 ? Math.round(entropy / Math.log(genres.size) * 100) : genres.size === 1 ? 0 : null,
  }
}
