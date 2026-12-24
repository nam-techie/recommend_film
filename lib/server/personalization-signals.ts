import 'server-only'
import { getDatabase } from 'firebase-admin/database'
import { getFirebaseAdminApp } from '@/lib/server/firebase-admin'
import { emptyRecommendationSignals } from '@/lib/recommendation-ranking'
import type { PlanCapabilities } from '@/lib/plan-capability-types'

export async function readRecommendationSignals(uid: string, policy: PlanCapabilities['personalization']) {
  const db = getDatabase(getFirebaseAdminApp())
  const [profile, library, dismissed] = await Promise.all([
    policy.profilePreferences ? db.ref(`publicProfiles/${uid}/favoriteGenres`).get() : null,
    policy.librarySignals ? db.ref(`watchlists/${uid}`).get() : null,
    db.ref(`personalization/dismissedMovies/${uid}`).get(),
  ])
  const signals = emptyRecommendationSignals()
  const genres: unknown = profile?.val()
  signals.favoriteGenres = Array.isArray(genres) ? genres.filter((value): value is string => typeof value === 'string' && value.length <= 100).slice(0, 20) : []
  const entries: unknown = library?.val()
  if (entries && typeof entries === 'object' && !Array.isArray(entries)) {
    for (const [key, raw] of Object.entries(entries)) {
      if (!raw || typeof raw !== 'object') continue
      const value = raw as Record<string, unknown>, slug = typeof value.movieSlug === 'string' ? value.movieSlug : key
      if (value.status === 'completed' || value.watchStatus === 'completed') signals.completedSlugs.add(slug)
      else if (value.favorite === true || value.watchLater === true || ['favorite', 'planned', 'watching'].includes(String(value.status))) signals.librarySlugs.add(slug)
    }
  }
  const hidden: unknown = dismissed.val()
  if (hidden && typeof hidden === 'object' && !Array.isArray(hidden)) {
    for (const [slug, at] of Object.entries(hidden)) if (typeof at === 'number' && at <= Date.now() && at >= Date.now() - 180 * 86400000) signals.dismissedSlugs.add(slug)
  }
  return signals
}
