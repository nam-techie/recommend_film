import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/server/firebase-admin'
import { apiError } from '@/lib/server/api-response'
import { markAdminNotificationsRead, type AuditCursor } from '@/lib/server/admin-audit'

export async function POST(request: Request) {
  try {
    const admin = await requireAdmin(request)
    const body = await request.json().catch(() => ({})) as { cursor?: AuditCursor }
    const cursor = body.cursor && Number.isFinite(body.cursor.createdAt) && typeof body.cursor.id === 'string' ? body.cursor : null
    return NextResponse.json(await markAdminNotificationsRead(admin.uid, cursor))
  } catch (error) { return apiError(error, 'Không thể đánh dấu thông báo đã đọc.') }
}
