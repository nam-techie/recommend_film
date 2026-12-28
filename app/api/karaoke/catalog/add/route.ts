import { requireUser } from '@/lib/server/firebase-admin'
import { apiError } from '@/lib/server/api-response'
import { listJson, listRequestBody } from '@/lib/server/karaoke-request'
import { shareSong } from '@/lib/server/karaoke-catalog'
import { MonetizationError } from '@/lib/server/monetization-error'

export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  try {
    const { uid } = await requireUser(request), { videoId } = (await listRequestBody(request) || {}) as { videoId?: unknown }
    if (typeof videoId !== 'string' || !/^[\w-]{11}$/.test(videoId)) throw new MonetizationError('INVALID_SONG', 'Bài hát không hợp lệ.')
    return listJson({ song: await shareSong(uid, videoId) })
  } catch (error) { return apiError(error, 'Chưa thêm được bài vào kho.') }
}
