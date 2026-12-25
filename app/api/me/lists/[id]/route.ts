import { requireUser } from '@/lib/server/firebase-admin'
import { apiError } from '@/lib/server/api-response'
import { listJson, listRequestBody, limitListRequest } from '@/lib/server/movie-list-request'
export const dynamic = 'force-dynamic'
import { deleteOwnList, getOwnListPage, saveOwnList } from '@/lib/server/movie-lists'
type Context = { params: { id: string } }
export async function GET(request: Request, { params }: Context) {
  try { const { uid } = await requireUser(request); await limitListRequest(uid); return listJson(await getOwnListPage(uid, params.id, new URL(request.url).searchParams.get('after') || undefined)) }
  catch (error) { return apiError(error, 'Chưa tải được phim trong danh sách.') }
}
export async function PATCH(request: Request, { params }: Context) {
  try { const { uid } = await requireUser(request); await limitListRequest(uid); return listJson({ list: await saveOwnList(uid, await listRequestBody(request), params.id) }) }
  catch (error) { return apiError(error, 'Chưa lưu được danh sách.') }
}
export async function DELETE(request: Request, { params }: Context) {
  try {
    const { uid } = await requireUser(request); await limitListRequest(uid)
    const body = await listRequestBody(request) as { revision?: number } | null
    await deleteOwnList(uid, params.id, body?.revision ?? 0)
    return listJson({ deleted: true })
  } catch (error) { return apiError(error, 'Chưa xóa được danh sách.') }
}
