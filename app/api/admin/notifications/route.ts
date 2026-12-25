import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/server/firebase-admin'
import { apiError } from '@/lib/server/api-response'
import { listAdminNotifications } from '@/lib/server/admin-audit'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  try {
    const admin = await requireAdmin(request)
    const limit = Number(new URL(request.url).searchParams.get('limit') || 20)
    return NextResponse.json(await listAdminNotifications(admin.uid, limit), { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) { return apiError(error, 'Không thể tải thông báo quản trị.') }
}
