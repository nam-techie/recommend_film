import { requireUser } from '@/lib/server/firebase-admin'
import { apiError } from '@/lib/server/api-response'
import { getNightIndex, nightRate } from '@/lib/server/movie-night-access'
import { createNight } from '@/lib/server/movie-nights'
import { nightJson, nightBody } from '@/lib/server/movie-night-request'
export const dynamic = 'force-dynamic'
export async function GET(request: Request) {
  try { const { uid } = await requireUser(request); await nightRate(uid); return nightJson(await getNightIndex(uid)) }
  catch (error) { return apiError(error, 'Chưa tải được các nhóm phim.') }
}
export async function POST(request: Request) {
  try { const { uid } = await requireUser(request); await nightRate(uid); return nightJson({ night: await createNight(uid, await nightBody(request)) }) }
  catch (error) { return apiError(error, 'Chưa tạo được nhóm phim.') }
}
