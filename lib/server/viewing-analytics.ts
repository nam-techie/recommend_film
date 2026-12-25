import 'server-only'
import type { PlaybackSessionRecord } from '@/lib/analytics'
import { buildViewingAnalytics } from '@/lib/viewing-analytics'
import { getUserEntitlement } from '@/lib/server/monetization'
import { getPlanCapabilities } from '@/lib/plan-capabilities.mjs'
import { personalizationEnabled } from '@/lib/server/personalization-features'
import { readUserPlaybackSessions } from '@/lib/server/user-playback-sessions'

export async function getOwnViewingAnalytics(uid: string) {
  const entitlement = await getUserEntitlement(uid)
  const level = getPlanCapabilities(entitlement.plan).personalization.movieDna
  if (!(await personalizationEnabled(uid))) return buildViewingAnalytics(uid, level, [], false)
  const snapshot = await readUserPlaybackSessions(uid)
  const records = Object.values((snapshot.val() || {}) as Record<string, PlaybackSessionRecord>)
  // Recheck both grants after the read; never serialize a stale paid projection.
  const freshLevel = getPlanCapabilities((await getUserEntitlement(uid)).plan).personalization.movieDna
  return buildViewingAnalytics(uid, freshLevel, records, await personalizationEnabled(uid))
}
