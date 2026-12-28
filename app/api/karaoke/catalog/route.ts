import { NextResponse } from 'next/server'
import { plainTitle } from '@/lib/karaoke-search'
import type { CatalogFile } from '@/lib/karaoke-catalog'

export const revalidate = 86400
export const maxDuration = 60

/** Karaoke channels that allow playing on other sites. The first ones win when titles tie. */
const CHANNELS: Array<[name: string, id: string]> = [
  ['ACV Karaoke', 'UCNLL7oTcn3dOG6J5d9nmCrg'], ['1 9 6 7 Beat', 'UCWgDAiYvMwjif62ewf1Np9A'], ['G5R Karaoke', 'UCtfygEJaD_vxGn8xHvZgUXw'],
  ['Karaoke Rạng Đông', 'UCRLadMtoDuhwe-KnavBYbGg'], ['Anh Trường Guitar', 'UCayzV5kLjy5AYh7N6Es07HA'], ['Karaoke 8x-9x', 'UCxY0UMsuwNbL04z5VBo6G6g'],
  ['Hiếu Organ', 'UCWEYgC77_ZlbDxStQyzOwfA'], ['Karaoke Tuấn Cò', 'UCL2dcc_OrhQhnHLCynoSDwg'], ['gia huy beat', 'UCix9RqsouoE9RXf90XYXX4A'],
  ['Karaoke Huỳnh Lê', 'UCG6nTGFxbG_9WLvuYM6VtKw'], ['Hoài Phong Organ', 'UCio3oxf8xkBnmdOhf7sp4sg'], ['Nhạc sống Nguyễn Linh', 'UCjHmG2W8VcqVBK6xMWvw2dA'],
  ['Karaoke Nhật Nguyễn', 'UCAHBMfOYOBJb7zCbK1bd-QA'], ['LÂM ORGAN', 'UCPxDmJBnF04qaN_Jt5Qew_g'], ['KIM QUY KARAOKE', 'UCSClP_dIulBJIl5nXRWKzMQ'],
  ['Minh Đức Karaoke', 'UCJWs_83R-fFUMHpt95tYdRg'],
]
const PAGES = 15

/** Newest 750 karaoke videos of a channel. One page costs 1 of the 10,000 daily units, not one of the 100 searches. */
async function uploads(id: string, key: string) {
  const songs: Array<[string, string]> = []
  let pageToken = ''
  for (let page = 0; page < PAGES; page++) {
    const query = new URLSearchParams({ part: 'snippet', maxResults: '50', playlistId: `UU${id.slice(2)}`, ...(pageToken && { pageToken }) })
    const response = await fetch(`https://www.googleapis.com/youtube/v3/playlistItems?${query}`, { headers: { 'X-Goog-Api-Key': key }, next: { revalidate }, signal: AbortSignal.timeout(8000) })
    if (!response.ok) break
    const data = await response.json() as { nextPageToken?: string; items?: Array<{ snippet: { title: string; resourceId: { videoId: string } } }> }
    for (const { snippet } of data.items || []) if (/karaoke|beat/i.test(snippet.title)) songs.push([snippet.resourceId.videoId, plainTitle(snippet.title).slice(0, 100)])
    if (!(pageToken = data.nextPageToken || '')) break
  }
  return songs
}

export async function GET() {
  const key = process.env.YOUTUBE_API_KEY?.trim()
  const lists = key ? await Promise.all(CHANNELS.map(([, id]) => uploads(id, key).catch(() => []))) : []
  const file: CatalogFile = { channels: CHANNELS.map(([name]) => name), songs: lists.flatMap((list, channel) => list.map(([id, title]): [string, number, string] => [id, channel, title])) }
  // Failing a refresh keeps yesterday's list; failing a build would stop the whole deployment.
  if (key && !file.songs.length && process.env.NEXT_PHASE !== 'phase-production-build') throw Error('YouTube karaoke catalog is empty')
  return NextResponse.json(file)
}
