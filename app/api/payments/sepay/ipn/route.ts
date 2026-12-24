import { NextResponse } from 'next/server'
import { apiError } from '@/lib/server/api-response'
import { MonetizationError } from '@/lib/server/monetization-error'
import { handleSePayPaidIpn, hashPaymentEventRawBody, type SePayIpnPayload } from '@/lib/server/payments'
import { verifySePayIpnSecret } from '@/lib/server/sepay'

export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  try {
    if (!verifySePayIpnSecret(request.headers.get('x-secret-key'))) {
      throw new MonetizationError('INVALID_IPN_SECRET', 'IPN secret không hợp lệ.', 401)
    }
    const rawBody = await request.text()
    let payload: SePayIpnPayload
    try { payload = JSON.parse(rawBody) as SePayIpnPayload }
    catch { throw new MonetizationError('INVALID_IPN', 'IPN không phải JSON hợp lệ.', 400) }
    const result = await handleSePayPaidIpn(payload, hashPaymentEventRawBody(rawBody))
    return NextResponse.json({ success: true, ...result }, { status: 200 })
  } catch (error) {
    return apiError(error, 'Không thể xử lý thông báo thanh toán SePay.')
  }
}
