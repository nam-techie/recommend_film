import { requireUser } from '@/lib/server/firebase-admin'
import { apiError } from '@/lib/server/api-response'
import { getNightFriends, nightRate } from '@/lib/server/movie-night-access'
import { nightJson } from '@/lib/server/movie-night-request'
export const dynamic = 'force-dynamic'
export async function GET(request: Request) {
  try { const { uid } = await requireUser(request); await nightRate(uid); return nightJson(await getNightFriends(uid)) }
  catch (error) { return apiError(error, 'Chưa tải được danh sách bạn bè.') }
}
