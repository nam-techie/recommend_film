'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { get, onValue, ref, remove, set } from 'firebase/database'
import { database } from '@/lib/firebase'
import { useAuth } from '@/components/auth/AuthProvider'
import { WatchProgress, WatchProgressMovieV2 } from '@/lib/watch-party-types'
import { makeEpisodeKey } from '@/lib/watch-sync'

/** Before 2027 every account on a browser shared these. All of it was also sent to the cloud. */
const SHARED_KEYS = ['cinemind:watch-progress:v1', 'cinemind:watch-progress:v2']
const localKey = (owner: string) => `cinemind:watch-progress:v3:${owner}`
const CLOUD_WAIT_MS = 3000
type ProgressStore = Record<string, WatchProgressMovieV2>
const NOTHING: ProgressStore = {}

function parseLocal<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback
  try { return JSON.parse(localStorage.getItem(key) || '') as T } catch { return fallback }
}
function normalize(progress: WatchProgress, previous?: WatchProgress): WatchProgress {
  const episodeKey = progress.episodeKey || makeEpisodeKey(progress.serverName, progress.episodeId)
  const elapsed = previous && progress.currentTime >= previous.currentTime ? Math.min(30, progress.currentTime - previous.currentTime) : 0
  return { ...progress, episodeKey, sourceId: progress.sourceId || `${progress.serverName}:${progress.episodeId}`, secondsWatched: (previous?.secondsWatched || 0) + elapsed, version: 2 }
}
/** Newer record per episode, so a film watched on two devices keeps the episodes of both. */
export function mergeProgress(a: WatchProgressMovieV2 | undefined, b: WatchProgressMovieV2 | undefined): WatchProgressMovieV2 | undefined {
  if (!a || !b) return a || b
  const episodes = { ...a.episodes }
  for (const [key, record] of Object.entries(b.episodes || {})) if (!episodes[key] || record.updatedAt >= episodes[key].updatedAt) episodes[key] = record
  return { resume: b.resume.updatedAt >= a.resume.updatedAt ? b.resume : a.resume, episodes }
}
function writeLocal(owner: string, store: ProgressStore) {
  try { localStorage.setItem(localKey(owner), JSON.stringify(store)) } catch { /* Full or blocked: the cloud copy remains. */ }
}

export function useWatchProgress() {
  const { user, loading } = useAuth()
  const owner = user?.uid || ''
  // Tagged with its owner: right after switching accounts, nothing of the previous one may be shown, saved or shared.
  const [saved, setSaved] = useState<{ owner: string; store: ProgressStore; ready: boolean }>({ owner: '', store: NOTHING, ready: false })
  const [sharing, setSharing] = useState({ owner: '', recent: false })
  const store = saved.owner === owner ? saved.store : NOTHING
  /** The records of this account are in, the cloud ones too unless they are slow. */
  const ready = !loading && saved.owner === owner && saved.ready
  const shareRecent = sharing.owner === owner && sharing.recent

  useEffect(() => {
    if (!owner || !database) return
    return onValue(ref(database, `users/${owner}/settings/privacy/showRecentMovies`), (snapshot) => setSharing({ owner, recent: snapshot.val() === true }), () => setSharing({ owner, recent: false }))
  }, [owner])
  useEffect(() => {
    if (loading) return
    let cancelled = false
    const local = parseLocal<ProgressStore>(localKey(owner), {})
    const db = owner ? database : null
    setSaved({ owner, store: local, ready: !db })
    if (!db) return
    const show = () => { if (!cancelled) setSaved((current) => ({ ...current, ready: true })) }
    const timer = window.setTimeout(show, CLOUD_WAIT_MS)
    const load = async () => {
      const [v2Snapshot, v1Snapshot] = await Promise.all([
        get(ref(db, `users/${owner}/watchProgressV2`)),
        get(ref(db, `users/${owner}/watchProgress`))
      ])
      if (cancelled) return
      const cloud = (v2Snapshot.val() || {}) as ProgressStore
      const legacyCloud = (v1Snapshot.val() || {}) as Record<string, WatchProgress>
      // Read again: the viewer may have been watching while the cloud answered.
      const merged = parseLocal<ProgressStore>(localKey(owner), {})
      for (const [slug, progress] of Object.entries(legacyCloud)) if (!cloud[slug] && !merged[slug]) { const item = normalize(progress); merged[slug] = { resume: item, episodes: { [item.episodeKey!]: item } } }
      for (const slug of Object.keys(cloud)) merged[slug] = mergeProgress(merged[slug], cloud[slug])!
      writeLocal(owner, merged)
      setSaved({ owner, store: merged, ready: true })
      SHARED_KEYS.forEach((key) => localStorage.removeItem(key))
      // Only what the cloud does not have yet, and without holding up "Xem tiếp".
      await Promise.all(Object.entries(merged).filter(([slug, movie]) => Object.entries(movie.episodes).some(([key, record]) => record.updatedAt > (cloud[slug]?.episodes?.[key]?.updatedAt || 0))).map(([slug, movie]) => set(ref(db, `users/${owner}/watchProgressV2/${slug}`), movie)))
    }
    void load().catch(show) // Local storage remains the offline write queue.
    return () => { cancelled = true; window.clearTimeout(timer) }
  }, [loading, owner])

  useEffect(() => {
    if (!owner || !database || !shareRecent) return
    const recent = Object.fromEntries(Object.values(store).map((movie) => movie.resume).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 12).map((item) => [item.movieSlug, {
      movieSlug: item.movieSlug,
      movieTitle: item.movieTitle,
      ...(item.poster ? { poster: item.poster } : {}),
      episodeName: item.episodeName,
      percentage: item.percentage,
      updatedAt: item.updatedAt,
    }]))
    void set(ref(database, `publicRecent/${owner}`), recent).catch(() => undefined)
  }, [owner, shareRecent, store])

  const saveProgress = useCallback(async (progress: WatchProgress) => {
    const existing = store[progress.movieSlug]
    const key = progress.episodeKey || makeEpisodeKey(progress.serverName, progress.episodeId)
    const item = normalize(progress, existing?.episodes[key])
    const nextMovie: WatchProgressMovieV2 = { resume: item, episodes: { ...(existing?.episodes || {}), [item.episodeKey!]: item } }
    const next = { ...store, [progress.movieSlug]: nextMovie }
    writeLocal(owner, next)
    setSaved((current) => ({ ...current, owner, store: next }))
    if (owner && database) await set(ref(database, `users/${owner}/watchProgressV2/${progress.movieSlug}`), nextMovie).catch(() => undefined)
  }, [owner, store])

  const deleteMovieProgress = useCallback(async (movieSlug: string) => {
    const next = { ...store }
    delete next[movieSlug]
    writeLocal(owner, next)
    setSaved((current) => ({ ...current, owner, store: next }))
    if (owner && database) await remove(ref(database, `users/${owner}/watchProgressV2/${movieSlug}`)).catch(() => undefined)
  }, [owner, store])

  /** Where this film was left on any device, asked right now. */
  const latestProgress = useCallback(async (movieSlug: string) => {
    const cloud = owner && database ? await get(ref(database, `users/${owner}/watchProgressV2/${movieSlug}`)).then((snapshot) => snapshot.val() as WatchProgressMovieV2 | null, () => null) : null
    const movie = mergeProgress(store[movieSlug], cloud || undefined)
    if (movie) { const next = { ...store, [movieSlug]: movie }; writeLocal(owner, next); setSaved((current) => ({ ...current, owner, store: next })) }
    return movie?.resume
  }, [owner, store])

  const records = useMemo(() => Object.fromEntries(Object.entries(store).map(([slug, movie]) => [slug, movie.resume])), [store])
  const episodeRecords = useMemo(() => Object.values(store).flatMap((movie) => Object.values(movie.episodes)), [store])
  return { ready, records, episodeRecords, saveProgress, deleteMovieProgress, latestProgress }
}
