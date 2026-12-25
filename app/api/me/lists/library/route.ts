import { requireUser } from '@/lib/server/firebase-admin'
import { apiError } from '@/lib/server/api-response'
import { listJson, limitListRequest } from '@/lib/server/movie-list-request'
import { getLibraryPage } from '@/lib/server/movie-lists'
export const dynamic = 'force-dynamic'
export async function GET(request: Request) {
  try { const { uid } = await requireUser(request); await limitListRequest(uid); return listJson(await getLibraryPage(uid, new URL(request.url).searchParams.get('after') || undefined)) }
  catch (error) { return apiError(error, 'Chưa tải được thư viện để chọn phim.') }
}
