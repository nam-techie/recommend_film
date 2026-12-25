import { requireUser } from '@/lib/server/firebase-admin'
import { apiError } from '@/lib/server/api-response'
import { getNightView, nightRate } from '@/lib/server/movie-night-access'
import { mutateNight } from '@/lib/server/movie-nights'
import { nightJson, nightBody } from '@/lib/server/movie-night-request'
export const dynamic = 'force-dynamic'
type Context = { params: { ownerUid: string; id: string } }
export async function GET(request: Request, { params }: Context) {
  try { const { uid } = await requireUser(request); await nightRate(uid); return nightJson({ night: await getNightView(uid, params.ownerUid, params.id) }) }
  catch (error) { return apiError(error, 'Chưa tải được nhóm phim.') }
}
export async function POST(request: Request, { params }: Context) {
  try { const { uid } = await requireUser(request); await nightRate(uid); return nightJson(await mutateNight(uid, params.ownerUid, params.id, await nightBody(request))) }
  catch (error) { return apiError(error, 'Chưa lưu được thao tác trong nhóm.') }
}
