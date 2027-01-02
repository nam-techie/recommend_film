import { NextResponse } from 'next/server'
import { requireAdminPermission } from '@/lib/server/firebase-admin'
import { getAdminSensitiveTimeline, getLegacyWatchHistory } from '@/lib/server/admin-user-insights'
import { apiError } from '@/lib/server/api-response'
import { recordAuditEvent } from '@/lib/server/audit'

export const dynamic = 'force-dynamic'

/** Looking does not take a code, but every look at somebody's films is still written to the audit log. */
export async function GET(request: Request, { params }: { params: { uid: string } }) {
  try {
    const identity = await requireAdminPermission(request, 'analytics.read_sensitive')
    const [sessions, films] = await Promise.all([getAdminSensitiveTimeline(params.uid, 30), getLegacyWatchHistory(params.uid, 90)])
    await recordAuditEvent({ actorUid: identity.uid, targetUid: params.uid, action: 'user_behavior_viewed', reason: 'Xem hoạt động của người dùng', status: 'succeeded', after: { sessions: sessions.length, films: films.length }, category: 'security' })
    return NextResponse.json({ sessions, films }, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (error) { return apiError(error, 'Không tải được hoạt động.') }
}
