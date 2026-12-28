import 'server-only'
import { getDatabase } from 'firebase-admin/database'
import { plainTitle, type KaraokeSong } from '@/lib/karaoke-search'
import { getFirebaseAdminApp } from './firebase-admin'
import { MonetizationError } from './monetization-error'

type Saved = { title: string; channel: string; at: number }
const DAY = 86_400_000, DAILY_ADDS = 40, KEEP = 10_000
const songs = () => getDatabase(getFirebaseAdminApp()).ref('karaokeCatalog')

/** Public facts about up to 50 videos for 1 of the 10,000 daily units. Leaves out private, blocked and non-music ones. */
async function lookUp(ids: string[], key: string): Promise<KaraokeSong[]> {
  const query = new URLSearchParams({ part: 'snippet,status', id: ids.join(',') })
  const response = await fetch(`https://www.googleapis.com/youtube/v3/videos?${query}`, { headers: { 'X-Goog-Api-Key': key }, cache: 'no-store', signal: AbortSignal.timeout(6000) })
  if (!response.ok) throw new MonetizationError('YOUTUBE_FAILED', 'YouTube chưa trả lời.', 502)
  const data = await response.json() as { items?: Array<{ id: string; snippet: { title: string; channelTitle: string; categoryId: string }; status: { embeddable: boolean; privacyStatus: string } }> }
  return (data.items || []).filter(({ snippet, status }) => status.embeddable && status.privacyStatus === 'public' && (snippet.categoryId === '10' || /karaoke|beat|tone/i.test(snippet.title)))
    .map(({ id, snippet }) => ({ videoId: id, title: plainTitle(snippet.title).slice(0, 100), channel: plainTitle(snippet.channelTitle).slice(0, 80) }))
}

/** Keeps a song a member picked, so the next one finds it without a search. The title comes from YouTube, never from the member. */
export async function shareSong(uid: string, videoId: string): Promise<KaraokeSong | null> {
  const key = process.env.YOUTUBE_API_KEY?.trim()
  if (!key || (await songs().child(videoId).get()).exists()) return null
  const today = Math.floor(Date.now() / DAY)
  const adds = await getDatabase(getFirebaseAdminApp()).ref(`karaokeCatalogAdds/${uid}`).transaction((now: { day: number; count: number } | null) => now?.day !== today ? { day: today, count: 1 } : now.count < DAILY_ADDS ? { day: today, count: now.count + 1 } : undefined)
  if (!adds.committed) return null
  const [song] = await lookUp([videoId], key)
  if (!song) return null
  await songs().child(videoId).set({ title: song.title, channel: song.channel, at: Date.now() } satisfies Saved)
  return song
}

/** Everything members added. YouTube wants copies checked at least every 30 days, so older ones are looked up again and the gone ones dropped. */
export async function sharedSongs(key: string): Promise<KaraokeSong[]> {
  const saved = (await songs().orderByChild('at').limitToLast(KEEP).get()).val() as Record<string, Saved> | null
  if (!saved) return []
  const old = Object.keys(saved).filter((id) => saved[id].at < Date.now() - 20 * DAY), changes: Record<string, Saved | null> = {}
  for (let start = 0; start < old.length; start += 50) {
    const ids = old.slice(start, start + 50), alive = new Map((await lookUp(ids, key)).map((song) => [song.videoId, song]))
    for (const id of ids) { const song = alive.get(id); changes[id] = song ? { title: song.title, channel: song.channel, at: Date.now() } : null }
  }
  if (old.length) await songs().update(changes)
  return Object.entries({ ...saved, ...changes }).flatMap(([videoId, song]) => song ? [{ videoId, title: song.title, channel: song.channel }] : [])
}
