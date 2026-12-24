import 'server-only'
import { getDatabase } from 'firebase-admin/database'
import { getFirebaseAdminApp } from '@/lib/server/firebase-admin'
import { getUserEntitlement } from '@/lib/server/monetization'
import { getPlanCapabilities } from '@/lib/plan-capabilities.mjs'
import { loadRecommendationHistory, personalizationEnabled, emptyFeatures } from '@/lib/server/personalization-features'
import { buildMovieDna } from '@/lib/movie-dna'

export async function getOwnMovieDna(uid: string) {
  const entitlement = await getUserEntitlement(uid)
  let level = getPlanCapabilities(entitlement.plan).personalization.movieDna
  const history = await loadRecommendationHistory(uid)
  // Preview needs no profile read; disabled users need no history/profile reads.
  const favoriteGenres = history.features.enabled && history.features.eligible && level !== 'preview'
    ? (await getDatabase(getFirebaseAdminApp()).ref(`publicProfiles/${uid}/favoriteGenres`).get()).val()
    : undefined
  level = getPlanCapabilities((await getUserEntitlement(uid)).plan).personalization.movieDna
  if (history.features.enabled && !(await personalizationEnabled(uid))) {
    return buildMovieDna({ level, features: emptyFeatures(uid, false), recent: {} })
  }
  return buildMovieDna({ level, features: history.features, recent: history.recent, favoriteGenres, recentSample: history.recentSample, weekly: history.weekly, viewingInsights: history.viewingInsights })
}
