import { NextResponse } from 'next/server'
import { requireUser } from '@/lib/server/firebase-admin'
import { apiError } from '@/lib/server/api-response'
import { cancelPaymentOrder, getPaymentOrder } from '@/lib/server/payments'

export const dynamic = 'force-dynamic'

export async function GET(request: Request, context: { params: { orderId: string } }) {
  try {
    const user = await requireUser(request)
    const order = await getPaymentOrder(user.uid, context.params.orderId)
    return NextResponse.json({ order, serverNow: Date.now() }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    return apiError(error, 'Không thể tải đơn thanh toán.')
  }
}

export async function DELETE(request: Request, context: { params: { orderId: string } }) {
  try {
    const user = await requireUser(request)
    return NextResponse.json({ order: await cancelPaymentOrder(user.uid, context.params.orderId) }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    return apiError(error, 'Không thể hủy đơn thanh toán.')
  }
}
