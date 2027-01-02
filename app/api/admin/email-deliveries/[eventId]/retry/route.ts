import { NextResponse } from 'next/server'
import { apiError } from '@/lib/server/api-response'
import { consumeAdminApproval } from '@/lib/server/admin-approval'
import { createPendingAudit, finishAudit } from '@/lib/server/audit'
import { requireAdmin } from '@/lib/server/firebase-admin'
import { retryTransactionalEmail } from '@/lib/server/payment-email'

export async function POST(request: Request, context: { params: { eventId: string } }) {
  try {
    const admin = await requireAdmin(request)
    await consumeAdminApproval(request, admin, 'email_retry', context.params.eventId, await request.text())
    const audit = await createPendingAudit({ action: 'payment_receipt_retried', actorUid: admin.uid, targetId: context.params.eventId, reason: 'Admin yêu cầu gửi lại email giao dịch.' })
    try {
      const result = await retryTransactionalEmail(context.params.eventId)
      await finishAudit(audit.id, 'succeeded', { after: result })
      return NextResponse.json(result)
    } catch (error) {
      await finishAudit(audit.id, 'failed', { errorCode: error instanceof Error ? error.message.slice(0, 80) : 'UNKNOWN' }).catch(() => undefined)
      throw error
    }
  } catch (error) { return apiError(error, 'Không thể gửi lại email giao dịch.') }
}
