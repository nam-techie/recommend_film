import { NextResponse } from 'next/server'
import { requireUser } from '@/lib/server/firebase-admin'
import { apiError } from '@/lib/server/api-response'
import { getOwnViewingAnalytics } from '@/lib/server/viewing-analytics'

export const dynamic = 'force-dynamic'
export async function GET(request: Request) {
  try {
    const user = await requireUser(request)
    return NextResponse.json(await getOwnViewingAnalytics(user.uid), { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (error) { return apiError(error, 'Không thể tải thống kê xem. Hãy thử lại.') }
}
