import type { PlaybackSessionRecord } from './analytics'
import type { AccountPlan } from './plan-capability-types'

export interface MonthlyRecap {
  month: string
  state: 'disabled' | 'empty' | 'ready'
  titles: number
  sessions: number
  minutes: number
  full?: { genres: string[]; completionPercent: number }
  advanced?: { previousMinutes: number; changeMinutes: number } | null
}

export function buildMonthlyRecap(sessions: PlaybackSessionRecord[], plan: AccountPlan, now = Date.now()): MonthlyRecap {
  const offset = 7 * 3600000, local = new Date(now + offset)
  const year = local.getUTCFullYear(), month = local.getUTCMonth()
  const end = Date.UTC(year, month, 1) - offset
  const start = Date.UTC(year, month - 1, 1) - offset
  const previousStart = Date.UTC(year, month - 2, 1) - offset
  const label = new Date(start + offset).toISOString().slice(0, 7)
  const usable = sessions.filter(session => session.finalized && session.qualified && session.reliability !== 'estimated_embed'
    && session.source !== 'estimated_embed' && Number.isFinite(session.startedAt) && session.startedAt >= previousStart && session.startedAt < end
    && Number.isFinite(session.activeSeconds) && session.activeSeconds > 0 && typeof session.movieSlug === 'string' && session.movieSlug.length > 0)
  const current = usable.filter(session => session.startedAt >= start)
  const previous = usable.filter(session => session.startedAt < start)
  const seconds = (values: PlaybackSessionRecord[]) => values.reduce((sum, session) => sum + Math.min(session.activeSeconds, 86400), 0)
  const total = seconds(current)
  const result: MonthlyRecap = { month: label, state: current.length ? 'ready' : 'empty', titles: new Set(current.map(session => session.movieSlug)).size,
    sessions: current.length, minutes: Math.floor(total / 60) }
  if (plan === 'normal' || !current.length) return result
  const genres = new Map<string, { name: string; seconds: number }>()
  for (const session of current) {
    const unique = new Map((Array.isArray(session.genres) ? session.genres : []).filter((genre): genre is string => typeof genre === 'string' && genre.trim().length > 0)
      .map(genre => [genre.normalize('NFKC').trim().toLocaleLowerCase('vi-VN'), genre.trim()]))
    for (const [key, name] of unique) {
      const row = genres.get(key) || { name, seconds: 0 }
      row.seconds += Math.min(session.activeSeconds, 86400)
      genres.set(key, row)
    }
  }
  result.full = { genres: [...genres.values()].sort((a, b) => b.seconds - a.seconds || a.name.localeCompare(b.name)).slice(0, 5).map(row => row.name),
    completionPercent: Math.round(current.filter(session => session.completed).length / current.length * 100) }
  if (plan === 'ultra') {
    const priorSeconds = seconds(previous)
    const enough = result.titles >= 3 && total >= 3600 && new Set(previous.map(session => session.movieSlug)).size >= 3 && priorSeconds >= 3600
    result.advanced = enough ? { previousMinutes: Math.floor(priorSeconds / 60), changeMinutes: result.minutes - Math.floor(priorSeconds / 60) } : null
  }
  return result
}
