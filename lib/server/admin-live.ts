import 'server-only'

import { getDatabase } from 'firebase-admin/database'
import type { PublicProfile } from '@/lib/account-types'
import { byPresence, type LivePerson, type LiveSnapshot } from '@/lib/admin-live'
import type { PlaybackSessionRecord } from '@/lib/analytics'
import { summarizeOnlineSessions, type OnlineSession } from '@/lib/online-presence'
import { getFirebaseAdminApp } from '@/lib/server/firebase-admin'
import type { WatchProgressMovieV2 } from '@/lib/watch-party-types'

const PLAYING_MS = 60_000
const FILM_CACHE_MS = 5 * 60_000
const filmCache = new Map<string, { at: number; film: LivePerson['lastFilm'] }>()
const db = () => getDatabase(getFirebaseAdminApp())

/** The newest "continue watching" record. Kept for a few minutes: reading it walks the person's whole history. */
async function lastFilm(uid: string) {
  const cached = filmCache.get(uid)
  if (cached && Date.now() - cached.at < FILM_CACHE_MS) return cached.film
  const films = (await db().ref(`users/${uid}/watchProgressV2`).get()).val() as Record<string, WatchProgressMovieV2> | null
  const newest = Object.values(films || {}).map((item) => item.resume).filter(Boolean).sort((a, b) => b.updatedAt - a.updatedAt)[0]
  const film = newest ? { slug: newest.movieSlug, title: newest.movieTitle, episode: newest.episodeName, at: newest.updatedAt, percentage: Math.round(newest.percentage || 0) } : null
  filmCache.set(uid, { at: Date.now(), film })
  return film
}

export async function getLiveSnapshot(): Promise<LiveSnapshot> {
  const now = Date.now()
  const [online, playback, profiles] = (await Promise.all([
    db().ref('analytics/onlineSessions').get(),
    db().ref('analytics/playbackSessions').orderByChild('lastHeartbeatAt').startAt(now - PLAYING_MS).get(),
    db().ref('publicProfiles').get(),
  ])).map((snapshot) => snapshot.val() || {}) as [Record<string, Record<string, OnlineSession>>, Record<string, PlaybackSessionRecord>, Record<string, PublicProfile>]
  const playing = new Map<string, PlaybackSessionRecord>()
  for (const item of Object.values(playback)) {
    if (item.finalized || !item.isPlaying) continue
    const other = playing.get(item.uid)
    if (!other || other.lastHeartbeatAt < item.lastHeartbeatAt) playing.set(item.uid, item)
  }
  const people = await Promise.all([...new Set([...Object.keys(profiles), ...Object.keys(online), ...playing.keys()])].map(async (uid): Promise<LivePerson> => {
    const presence = summarizeOnlineSessions(online[uid] || null, now), film = playing.get(uid), profile = profiles[uid]
    return {
      uid, name: profile?.displayName || 'Thành viên', ...(profile?.username ? { username: profile.username } : {}), ...(profile?.avatar ? { avatar: profile.avatar } : {}),
      online: presence.online || Boolean(film), interacting: presence.interacting, onlineSince: presence.onlineSince || film?.startedAt || null, lastSeen: presence.lastSeen || null,
      visitSeconds: presence.onlineSince ? Math.floor((now - presence.onlineSince) / 1000) : presence.sessions[0]?.seconds || 0,
      watching: film ? { slug: film.movieSlug, title: film.movieTitle, ...(film.episodeName ? { episode: film.episodeName } : {}), position: film.lastPosition, duration: film.duration, since: film.startedAt, together: film.source === 'watch_party' } : null,
      lastFilm: await lastFilm(uid).catch(() => null),
    }
  }))
  people.sort(byPresence)
  return { generatedAt: now, online: people.filter((item) => item.online).length, watching: playing.size, people }
}
