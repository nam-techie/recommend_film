import 'server-only'
import { buildMonthlyRecap } from '@/lib/monthly-recap'
import type { PlaybackSessionRecord } from '@/lib/analytics'
import { readUserPlaybackSessions } from './user-playback-sessions'
import { getUserEntitlement } from './monetization'
import { personalizationEnabled } from './personalization-features'

export async function getOwnMonthlyRecap(uid: string) {
  const disabled = () => ({ ...buildMonthlyRecap([], 'normal'), state: 'disabled' as const })
  if (!(await personalizationEnabled(uid))) return disabled()
  const snapshot = await readUserPlaybackSessions(uid)
  const sessions = Object.values((snapshot.val() || {}) as Record<string, PlaybackSessionRecord>).filter(session => session && session.uid === uid)
  const entitlement = await getUserEntitlement(uid)
  if (!(await personalizationEnabled(uid))) return disabled()
  return buildMonthlyRecap(sessions, entitlement.plan)
}
