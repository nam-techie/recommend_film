import { requireUser } from '@/lib/server/firebase-admin'
import { apiError } from '@/lib/server/api-response'
import { listJson, listRequestBody, limitListRequest } from '@/lib/server/movie-list-request'
export const dynamic = 'force-dynamic'
import { getOwnLists, saveOwnList } from '@/lib/server/movie-lists'
export async function GET(request: Request) {
  try { const { uid } = await requireUser(request); await limitListRequest(uid); return listJson(await getOwnLists(uid)) }
  catch (error) { return apiError(error, 'Chưa tải được danh sách.') }
}
export async function POST(request: Request) {
  try { const { uid } = await requireUser(request); await limitListRequest(uid); return listJson({ list: await saveOwnList(uid, await listRequestBody(request)) }) }
  catch (error) { return apiError(error, 'Chưa tạo được danh sách.') }
}
