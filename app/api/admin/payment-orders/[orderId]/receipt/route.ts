import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/server/firebase-admin'
import { apiError } from '@/lib/server/api-response'
import { consumeAdminApproval, parseAdminMutationJson } from '@/lib/server/admin-approval'
import { retryPaymentReceipt } from '@/lib/server/payment-email'
import { createPendingAudit, finishAudit, validateAuditReason } from '@/lib/server/audit'

export const dynamic = 'force-dynamic'

export async function POST(request: Request, context: { params: { orderId: string } }) {
  try {
    const admin = await requireAdmin(request)
    const payloadJson = await request.text()
    const body = parseAdminMutationJson<{ reason?: string; confirmed?: boolean }>(payloadJson)
    if (body.confirmed !== true) return NextResponse.json({ error: 'Cần xác nhận thao tác.' }, { status: 400 })
    const reason = validateAuditReason(body.reason || '')
    await consumeAdminApproval(request, admin, 'payment_receipt_retry', context.params.orderId, payloadJson)
    const audit = await createPendingAudit({ action: 'payment_receipt_retried', actorUid: admin.uid, targetId: context.params.orderId, reason })
    try {
      const result = await retryPaymentReceipt(context.params.orderId)
      await finishAudit(audit.id, 'succeeded', { after: result })
      return NextResponse.json(result)
    } catch (error) {
      await finishAudit(audit.id, 'failed', { errorCode: error instanceof Error ? error.message.slice(0, 80) : 'UNKNOWN' }).catch(() => undefined)
      throw error
    }
  } catch (error) {
    return apiError(error, 'Không thể gửi lại biên nhận.')
  }
}
