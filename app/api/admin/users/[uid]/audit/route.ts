import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/server/firebase-admin'
import { apiError } from '@/lib/server/api-response'
import { listAdminUserAudit } from '@/lib/server/admin-user-audit'
import { MonetizationError } from '@/lib/server/monetization-error'

export const dynamic = 'force-dynamic'
export async function GET(request: Request, { params }: { params: { uid: string } }) {
  try {
    await requireAdmin(request)
    const search = new URL(request.url).searchParams
    const status = search.get('status') || null
    if (status !== null && status !== 'pending' && status !== 'succeeded' && status !== 'failed') throw new MonetizationError('INVALID_AUDIT_STATUS', 'Trạng thái audit không hợp lệ.')
    const payload = await listAdminUserAudit(params.uid, { limit: Number(search.get('limit') || 20), cursor: search.get('cursor'), status: status || null })
    return NextResponse.json(payload, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (error) { return apiError(error, 'Không thể tải audit người dùng.') }
}
