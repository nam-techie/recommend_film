import { NextResponse } from 'next/server'
import { requireUser } from '@/lib/server/firebase-admin'
import { apiError } from '@/lib/server/api-response'
import { MonetizationError } from '@/lib/server/monetization-error'
import { karaokeQuery, parseSongs } from '@/lib/karaoke-search'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  try {
    await requireUser(request)
    const q = karaokeQuery(new URL(request.url).searchParams.get('q') || ''), key = process.env.YOUTUBE_API_KEY?.trim()
    if (!q) throw new MonetizationError('INVALID_QUERY', 'Nhập ít nhất 2 chữ cái.')
    if (!key) throw new MonetizationError('SEARCH_OFF', 'Web chưa bật tìm bài. Bạn dán link YouTube vào ô này nhé.', 503)
    const url = new URL('https://www.googleapis.com/youtube/v3/search')
    url.search = new URLSearchParams({ part: 'snippet', type: 'video', videoEmbeddable: 'true', videoSyndicated: 'true', maxResults: '50', regionCode: 'VN', relevanceLanguage: 'vi', safeSearch: 'moderate', q }).toString()
    // shortcut: 100 searches a day for the whole site, shared through a 7-day cache; ask YouTube for more quota or limit each member when it runs out.
    const response = await fetch(url, { headers: { 'X-Goog-Api-Key': key }, next: { revalidate: 604800 }, signal: AbortSignal.timeout(6000) })
    if (response.status === 403 || response.status === 429) throw new MonetizationError('SEARCH_LIMIT', 'Hôm nay web đã hết lượt tìm bài. Bạn dán link YouTube vào ô này nhé.', 503)
    if (!response.ok) throw new MonetizationError('SEARCH_FAILED', 'YouTube chưa trả lời. Bạn thử lại nhé.', 502)
    return NextResponse.json({ songs: parseSongs(await response.json()) }, { headers: { 'Cache-Control': 'private, max-age=3600' } })
  } catch (error) { return apiError(error, 'Chưa tìm được bài. Bạn thử lại nhé.') }
}
