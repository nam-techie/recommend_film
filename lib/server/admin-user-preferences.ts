import 'server-only'
import { getDatabase } from 'firebase-admin/database'
import { getFirebaseAdminApp } from '@/lib/server/firebase-admin'
import { readUserPlaybackSessions } from '@/lib/server/user-playback-sessions'
import { aggregateAdminPreferences, type PreferenceSources } from '@/lib/admin-user-preferences'
import { MonetizationError } from '@/lib/server/monetization-error'

export async function getAdminUserPreferences(uid: string) {
  const db = getDatabase(getFirebaseAdminApp())
  const sources: PreferenceSources = { favoriteGenres: null, library: null, enabled: null, sessions: null, cached: null, events: null, legacy: null }
  const errors: Partial<Record<keyof PreferenceSources, string>> = {}
  const reads = {
    favoriteGenres: () => db.ref(`publicProfiles/${uid}/favoriteGenres`).get(),
    library: () => db.ref(`watchlists/${uid}`).get(),
    enabled: () => db.ref(`users/${uid}/settings/personalizationEnabled`).get(),
    sessions: () => readUserPlaybackSessions(uid),
    cached: () => db.ref(`personalization/userFeatures/${uid}`).get(),
    events: () => db.ref(`personalization/recommendationEvents/${uid}`).get(),
    legacy: () => db.ref(`users/${uid}/watchProgressV2`).get(),
  }
  await Promise.all((Object.keys(reads) as Array<keyof PreferenceSources>).map(async key => {
    try { Object.assign(sources, { [key]: (await reads[key]()).val() }) }
    catch (error) { errors[key] = error instanceof MonetizationError ? error.message : 'Không thể tải nguồn dữ liệu này. Vui lòng thử lại.' }
  }))
  return aggregateAdminPreferences(uid, sources, errors)
}
