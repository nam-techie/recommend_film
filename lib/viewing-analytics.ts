import type { PlaybackSessionRecord } from './analytics'
import type { MovieDnaLevel } from './movie-dna'

const DAY = 86_400_000
export interface ViewingPeriod {
  titles: number
  episodes: number
  sessions: number
  minutes: number
  completionPercent: number | null
  returnSessions: number
  genres: { name: string; percent: number }[]
  timeBands: { name: string; percent: number }[]
}
export interface ViewingAnalytics {
  level: MovieDnaLevel
  state: 'disabled' | 'empty' | 'ready'
  computedAt: number
  basic: Pick<ViewingPeriod, 'titles' | 'episodes' | 'sessions' | 'minutes'>
  /** Minutes watched per day in Vietnam, keyed YYYY-MM-DD. */
  days: Record<string, number>
  full?: ViewingPeriod & {
    weeks: { label: string; minutes: number; sessions: number }[]
    months: { label: string; minutes: number; sessions: number }[]
  }
  advanced?: {
    state: 'insufficient' | 'ready'
    recentTitles: number
    previousTitles: number
    shifts: { name: string; recentPercent: number; previousPercent: number; change: number }[]
    recentGenreCount: number
    previousGenreCount: number
    newGenres: string[]
  }
  recap: {
    month: string
    private: true
    basic: Pick<ViewingPeriod, 'titles' | 'episodes' | 'sessions' | 'minutes'>
    full?: ViewingPeriod
  }
}

function basic(period: ViewingPeriod) {
  return { titles: period.titles, episodes: period.episodes, sessions: period.sessions, minutes: period.minutes }
}

function summarize(sessions: PlaybackSessionRecord[]): ViewingPeriod {
  const titles = new Set<string>(), episodes = new Set<string>(), watched = new Set<string>(), finished = new Set<string>()
  const genres = new Map<string, { name: string; seconds: number }>()
  const bands = new Map<string, number>()
  let seconds = 0, returnSessions = 0
  for (const session of sessions) {
    const active = Math.min(session.activeSeconds, DAY / 1000)
    seconds += active
    titles.add(session.movieSlug)
    if (session.episodeKey) {
      const key = JSON.stringify([session.movieSlug, session.episodeKey])
      if (episodes.has(key)) returnSessions++
      episodes.add(key)
    }
    // Counted per episode: finishing one over three evenings is still one finished episode.
    const episode = JSON.stringify([session.movieSlug, session.episodeKey || ''])
    watched.add(episode)
    if (session.completed) finished.add(episode)
    const hour = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', hourCycle: 'h23' }).format(session.startedAt))
    const band = hour < 6 ? 'Đêm' : hour < 12 ? 'Sáng' : hour < 18 ? 'Chiều' : 'Tối'
    bands.set(band, (bands.get(band) || 0) + active)
    const unique = new Map<string, string>()
    for (const raw of Array.isArray(session.genres) ? session.genres : []) {
      if (typeof raw !== 'string') continue
      const name = raw.normalize('NFKC').trim().slice(0, 100)
      if (name) unique.set(name.toLocaleLowerCase('vi-VN'), name)
    }
    // Split multi-genre time equally so the distribution totals 100 percent.
    for (const [key, name] of unique) {
      const entry = genres.get(key) || { name, seconds: 0 }
      entry.seconds += active / unique.size
      genres.set(key, entry)
    }
  }
  const genreSeconds = [...genres.values()].reduce((sum, value) => sum + value.seconds, 0)
  return {
    titles: titles.size, episodes: episodes.size, sessions: sessions.length, minutes: Math.floor(seconds / 60),
    completionPercent: watched.size ? Math.round(finished.size / watched.size * 100) : null,
    returnSessions,
    genres: [...genres.values()].map(value => ({ name: value.name, percent: Math.round(value.seconds / genreSeconds * 100) }))
      .sort((a, b) => b.percent - a.percent || a.name.localeCompare(b.name, 'vi')),
    timeBands: ['Sáng', 'Chiều', 'Tối', 'Đêm'].map(name => ({ name, percent: seconds ? Math.round((bands.get(name) || 0) / seconds * 100) : 0 })),
  }
}

export function buildViewingAnalytics(uid: string, level: MovieDnaLevel, records: PlaybackSessionRecord[], enabled: boolean, now = Date.now()): ViewingAnalytics {
  const sessions = enabled ? records.filter(row => row && row.uid === uid && row.finalized && row.qualified &&
    row.source !== 'estimated_embed' && row.reliability !== 'estimated_embed' &&
    Number.isFinite(row.startedAt) && row.startedAt <= now && row.startedAt >= now - 180 * DAY &&
    Number.isFinite(row.activeSeconds) && row.activeSeconds > 0 && typeof row.movieSlug === 'string' && row.movieSlug.length > 0) : []
  const period = summarize(sessions)
  const local = new Date(now + 7 * 3600_000)
  const monthEnd = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), 1) - 7 * 3600_000
  const monthStart = Date.UTC(local.getUTCFullYear(), local.getUTCMonth() - 1, 1) - 7 * 3600_000
  const recap = summarize(sessions.filter(row => row.startedAt >= monthStart && row.startedAt < monthEnd))
  const days: Record<string, number> = {}
  for (const row of sessions) {
    const day = new Date(row.startedAt + 7 * 3600_000).toISOString().slice(0, 10)
    days[day] = (days[day] || 0) + Math.min(row.activeSeconds, DAY / 1000) / 60
  }
  const result: ViewingAnalytics = {
    level, state: !enabled ? 'disabled' : sessions.length ? 'ready' : 'empty', computedAt: now,
    basic: basic(period), days,
    recap: { month: new Date(monthStart + 7 * 3600_000).toISOString().slice(0, 7), private: true, basic: basic(recap) },
  }
  if (!enabled || level === 'preview') return result
  result.full = {
    ...period,
    weeks: Array.from({ length: 8 }, (_, index) => {
      const end = now - (7 - index) * 7 * DAY
      const start = end - 7 * DAY
      const value = summarize(sessions.filter(row => row.startedAt >= start && row.startedAt < end))
      return { label: new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit' }).format(start), minutes: value.minutes, sessions: value.sessions }
    }),
    months: Array.from({ length: 5 }, (_, index) => {
      const start = Date.UTC(local.getUTCFullYear(), local.getUTCMonth() - 5 + index, 1) - 7 * 3600_000
      const end = Date.UTC(local.getUTCFullYear(), local.getUTCMonth() - 4 + index, 1) - 7 * 3600_000
      const value = summarize(sessions.filter(row => row.startedAt >= start && row.startedAt < end))
      return { label: new Date(start + 7 * 3600_000).toISOString().slice(0, 7), minutes: value.minutes, sessions: value.sessions }
    }),
  }
  result.recap.full = recap
  if (level !== 'advanced') return result
  const recent = summarize(sessions.filter(row => row.startedAt >= now - 30 * DAY))
  const previous = summarize(sessions.filter(row => row.startedAt < now - 30 * DAY))
  const ready = [recent, previous].every(value => value.titles >= 3 && value.minutes >= 60 && value.genres.length > 0)
  const normalize = (name: string) => name.toLocaleLowerCase('vi-VN')
  const previousGenres = new Map(previous.genres.map(value => [normalize(value.name), value]))
  const recentGenres = new Map(recent.genres.map(value => [normalize(value.name), value]))
  result.advanced = {
    state: ready ? 'ready' : 'insufficient', recentTitles: recent.titles, previousTitles: previous.titles,
    recentGenreCount: ready ? recent.genres.length : 0, previousGenreCount: ready ? previous.genres.length : 0,
    newGenres: ready ? recent.genres.filter(value => !previousGenres.has(normalize(value.name))).map(value => value.name) : [],
    shifts: ready ? [...new Set([...previousGenres.keys(), ...recentGenres.keys()])].map(key => {
      const recentValue = recentGenres.get(key), previousValue = previousGenres.get(key)
      return { name: recentValue?.name || previousValue!.name, recentPercent: recentValue?.percent || 0, previousPercent: previousValue?.percent || 0, change: (recentValue?.percent || 0) - (previousValue?.percent || 0) }
    }).sort((a, b) => Math.abs(b.change) - Math.abs(a.change)).slice(0, 8) : [],
  }
  return result
}
