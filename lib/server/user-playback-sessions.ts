import 'server-only'
import { getDatabase } from 'firebase-admin/database'
import { getFirebaseAdminApp } from '@/lib/server/firebase-admin'
import { MonetizationError } from '@/lib/server/monetization-error'

export async function readUserPlaybackSessions(uid: string) {
  try {
    return await getDatabase(getFirebaseAdminApp()).ref('analytics/playbackSessions').orderByChild('uid').equalTo(uid).get()
  } catch (error) {
    if (/index not defined/i.test(error instanceof Error ? error.message : String(error))) {
      throw new MonetizationError('ANALYTICS_UID_INDEX_MISSING', 'Thiếu Firebase index uid tại analytics/playbackSessions. Hãy deploy Firebase Database Rules.', 503)
    }
    throw error
  }
}
