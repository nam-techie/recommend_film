import { NextResponse } from 'next/server'
import type { AuditCategory, AuditStatus } from '@/lib/audit'
import { apiError } from '@/lib/server/api-response'
import { listAdminAudit, type AuditCursor } from '@/lib/server/admin-audit'
import { requireAdmin } from '@/lib/server/firebase-admin'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  try {
    await requireAdmin(request)
    const search = new URL(request.url).searchParams
    let cursor: AuditCursor | null = null
    try { cursor = search.get('cursor') ? JSON.parse(Buffer.from(search.get('cursor')!, 'base64url').toString('utf8')) as AuditCursor : null } catch { cursor = null }
    const payload = await listAdminAudit({
      limit: Number(search.get('limit') || 50), cursor,
      category: search.get('category') as AuditCategory | null,
      status: search.get('status') as AuditStatus | null,
      action: search.get('action'), target: search.get('target'),
      from: search.get('from') ? Number(search.get('from')) : null,
      to: search.get('to') ? Number(search.get('to')) : null,
    })
    return NextResponse.json({ ...payload, nextCursor: payload.nextCursor ? Buffer.from(JSON.stringify(payload.nextCursor)).toString('base64url') : null }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) { return apiError(error, 'Không thể tải nhật ký audit.') }
}
