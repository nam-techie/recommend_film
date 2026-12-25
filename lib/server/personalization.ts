import 'server-only'

import { randomUUID } from 'crypto'
import { getDatabase } from 'firebase-admin/database'
import { getFirebaseAdminApp } from '@/lib/server/firebase-admin'
import { fetchFeaturedMovies } from '@/lib/api'
import { getPublicHomeContent } from '@/lib/server/content'
import { loadRecommendationHistory, emptyFeatures, personalizationEnabled } from '@/lib/server/personalization-features'
import { readRecommendationSignals } from '@/lib/server/personalization-signals'
import { retrieveEditorialCandidates, retrieveRecommendationCandidates } from '@/lib/server/recommendation-candidates'
import { getUserEntitlement } from '@/lib/server/monetization'
import { getPlanCapabilities } from '@/lib/plan-capabilities.mjs'
import { emptyRecommendationSignals, rankRecommendations } from '@/lib/recommendation-ranking'
import type { RecommendationEventInput, RecommendationEventType, RecommendationReasonCode, UserPersonalizationFeatures } from '@/lib/personalization'

export async function computeUserFeatures(uid: string): Promise<UserPersonalizationFeatures> {
  return (await loadRecommendationHistory(uid)).features
}

export async function getPersonalizedRecommendations(uid: string, limit = 12) {
  // The API passes only the authenticated UID. Client plan/level is never input.
  const entitlement = await getUserEntitlement(uid)
  let policy = getPlanCapabilities(entitlement.plan).personalization
  const [history, editorial, fallback] = await Promise.all([
    loadRecommendationHistory(uid, { context: policy.recentBehavior }),
    getPublicHomeContent().catch(() => ({ collections: [] })),
    fetchFeaturedMovies(1).catch(() => ({ items: [] })),
  ])
  let features = history.features
  let signals = features.enabled ? await readRecommendationSignals(uid, policy) : emptyRecommendationSignals()
  const editorialSlugs = editorial.collections.flatMap(collection => collection.movies.map(movie => movie.slug))
  const editorialMovies = await retrieveEditorialCandidates(editorialSlugs, fallback.items || [])
  const baseline = [...editorialMovies, ...(fallback.items || [])]
  const candidates = await retrieveRecommendationCandidates(baseline, features.enabled && policy.level !== 'basic')
  policy = getPlanCapabilities((await getUserEntitlement(uid)).plan).personalization
  if (!policy.profilePreferences) signals.favoriteGenres = []
  if (!policy.librarySignals) {
    signals.librarySlugs.clear()
    signals.completedSlugs.clear()
  }
  // Consent may have changed while catalog and history requests were in flight.
  if (features.enabled && !(await personalizationEnabled(uid))) {
    features = emptyFeatures(uid, false); signals = emptyRecommendationSignals()
  } else if (features.enabled) {
    if (policy.recentBehavior) {
      signals.recent = history.recent
      signals.contextGenres = history.contextGenres
      signals.recentlyViewed = history.recentlyViewed
    }
    if (policy.librarySignals) signals.completedGenres = history.completedGenres
  }
  const result = rankRecommendations({
    candidates: features.enabled && policy.level !== 'basic' ? candidates : baseline,
    editorialSlugs: new Set(editorialSlugs), features, policy, signals, limit,
  })
  return { features, ...result }
}

export async function resetPersonalization(uid: string, enabled: boolean) {
  const database = getDatabase(getFirebaseAdminApp())
  await database.ref().update({
    [`users/${uid}/settings/personalizationEnabled`]: enabled,
    [`personalization/userFeatures/${uid}`]: null,
    [`personalization/dismissedMovies/${uid}`]: null,
    [`personalization/recommendationEvents/${uid}`]: null,
    [`analytics/monetizationSignals/${uid}`]: null,
  })
  return { enabled, resetAt: Date.now() }
}

export async function recordRecommendationEvents(uid: string, inputs: RecommendationEventInput[]) {
  if (!(await personalizationEnabled(uid))) return { accepted: 0 }
  const database = getDatabase(getFirebaseAdminApp())
  const allowedTypes = new Set<RecommendationEventType>(['impression', 'click', 'qualified_play', 'completion', 'dismiss'])
  const allowedReasons = new Set<RecommendationReasonCode>(['because_genre_affinity', 'because_completed_similar', 'because_watchlist', 'trending_fallback', 'editorial_pick', 'because_favorite_genre', 'because_recent_viewing'])
  const now = Date.now(), updates: Record<string, unknown> = {}
  let accepted = 0
  for (const input of inputs.slice(0, 24)) {
    if (!input || typeof input !== 'object' || !allowedTypes.has(input.type) || !allowedReasons.has(input.reasonCode)) continue
    if (typeof input.movieSlug !== 'string' || !/^[a-z0-9][a-z0-9_-]{0,159}$/.test(input.movieSlug)) continue
    const id = randomUUID(), movieSlug = input.movieSlug
    updates[`personalization/recommendationEvents/${uid}/${id}`] = { id, uid, type: input.type, movieSlug, reasonCode: input.reasonCode, createdAt: now }
    // Projection of the existing event, not a second analytics event stream.
    if (input.type === 'dismiss') updates[`personalization/dismissedMovies/${uid}/${movieSlug}`] = now
    accepted++
  }
  if (accepted && await personalizationEnabled(uid)) await database.ref().update(updates)
  else return { accepted: 0 }
  return { accepted }
}
