import 'server-only'
import { getDatabase } from 'firebase-admin/database'
import { getFirebaseAdminApp } from '@/lib/server/firebase-admin'
import { readUserPlaybackSessions } from '@/lib/server/user-playback-sessions'
import type { PlaybackSessionRecord } from '@/lib/analytics'
import type { UserPersonalizationFeatures } from '@/lib/personalization'
import { summarizeViewingInsights } from '@/lib/viewing-insights'

export async function personalizationEnabled(uid: string) {
  const snapshot = await getDatabase(getFirebaseAdminApp()).ref(`users/${uid}/settings/personalizationEnabled`).get()
  return !snapshot.exists() || snapshot.val() !== false
}
export function emptyFeatures(uid: string, enabled: boolean, now = Date.now()): UserPersonalizationFeatures {
  return { uid, enabled, eligible: false, qualifiedTitles: 0, activeSeconds: 0, genreAffinity: {}, completionRate: 0,
    preferredTimeBands: { morning: 0, afternoon: 0, evening: 0, night: 0 }, computedAt: now, windowDays: 180 }
}
function normalized(values: Record<string, number>) {
  const maximum = Math.max(...Object.values(values), 1)
  return Object.fromEntries(Object.entries(values).map(([key, value]) => [key, Math.round(value / maximum * 1000) / 1000]))
}

// Read-only: a delayed GET must never recreate a profile after the user resets it.
export async function loadRecommendationHistory(uid: string, options: { context?: boolean } = {}) {
  const now = Date.now()
  const enabled = await personalizationEnabled(uid)
  const features = emptyFeatures(uid, enabled, now)
  const recent: Record<string, number> = Object.create(null)
  const completedGenres: Record<string, number> = Object.create(null)
  const contextGenres: Record<string, number> = Object.create(null)
  const recentlyViewed: Record<string, number> = Object.create(null)
  const recentSample = { titles: 0, activeSeconds: 0 }
  const weekly = Array.from({ length: 4 }, (_, index) => ({ from: now - (index + 1) * 7 * 86400000, to: now - index * 7 * 86400000, activeSeconds: 0, sessions: 0, completed: 0 }))
  if (!enabled) return { features, recent, completedGenres, contextGenres, recentlyViewed, recentSample, weekly: [], viewingInsights: undefined }
  const snapshot = await readUserPlaybackSessions(uid) // Keep indexed UID query; never fall back to a full scan.
  const sessions = Object.values((snapshot.val() || {}) as Record<string, PlaybackSessionRecord>)
    .filter(session => session && session.uid === uid && session.finalized && session.qualified &&
      Number.isFinite(session.startedAt) && session.startedAt >= now - 180 * 86400000 && session.startedAt <= now &&
      Number.isFinite(session.activeSeconds) && session.activeSeconds > 0 && typeof session.movieSlug === 'string')
  const titles = new Set<string>(), affinity: Record<string, number> = Object.create(null)
  const timeFormatter = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', hourCycle: 'h23' })
  const bandFor = (at: number) => {
    const hour = Number(timeFormatter.format(at))
    return hour < 6 ? 'night' : hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening'
  }
  const currentBand = bandFor(now), contextTitles = new Set<string>(), recentTitles = new Set<string>()
  let completed = 0, contextSeconds = 0
  for (const session of sessions) {
    const seconds = Math.min(session.activeSeconds, 86400)
    features.activeSeconds += seconds; completed += session.completed ? 1 : 0; titles.add(session.movieSlug)
    // Completion is episode/session-level, not proof an entire series is finished.
    const band = bandFor(session.startedAt)
    features.preferredTimeBands[band] += seconds
    const ageDays = (now - session.startedAt) / 86400000
    const week = weekly[Math.floor(ageDays / 7)]
    if (week) { week.activeSeconds += seconds; week.sessions++; if (session.completed) week.completed++ }
    if (ageDays <= 30) { recentTitles.add(session.movieSlug); recentSample.activeSeconds += seconds }
    if (options.context && ageDays <= 30) recentlyViewed[session.movieSlug] = Math.max(recentlyViewed[session.movieSlug] || 0, session.startedAt)
    const matchesContext = options.context && ageDays <= 30 && band === currentBand
    if (matchesContext) { contextTitles.add(session.movieSlug); contextSeconds += seconds }
    for (const genre of Array.isArray(session.genres) ? session.genres : []) {
      if (typeof genre !== 'string' || !genre.trim()) continue
      const weight = seconds * (session.completed ? 1.25 : 1)
      affinity[genre] = (affinity[genre] || 0) + weight
      if (session.completed) completedGenres[genre] = (completedGenres[genre] || 0) + weight
      if (ageDays <= 30) recent[genre] = (recent[genre] || 0) + weight * Math.pow(0.5, ageDays / 7)
      if (matchesContext) contextGenres[genre] = (contextGenres[genre] || 0) + weight * Math.pow(0.5, ageDays / 7)
    }
  }
  features.activeSeconds = Math.round(features.activeSeconds)
  features.qualifiedTitles = titles.size
  features.eligible = titles.size >= 3 && features.activeSeconds >= 3600
  features.completionRate = sessions.length ? completed / sessions.length : 0
  features.genreAffinity = normalized(affinity)
  recentSample.titles = recentTitles.size
  return { features, recent: normalized(recent), completedGenres: normalized(completedGenres), recentlyViewed, recentSample, weekly,
    viewingInsights: summarizeViewingInsights(sessions),
    contextGenres: contextTitles.size >= 3 && contextSeconds >= 3600 ? normalized(contextGenres) : {} }
}
