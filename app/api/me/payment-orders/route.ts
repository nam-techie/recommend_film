import { NextResponse } from 'next/server'
import { requireUser } from '@/lib/server/firebase-admin'
import { apiError } from '@/lib/server/api-response'
import { listUserPaymentOrders } from '@/lib/server/payments'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  try {
    const user = await requireUser(request)
    const url = new URL(request.url)
    const limit = Number(url.searchParams.get('limit') || 20)
    return NextResponse.json({ orders: await listUserPaymentOrders(user.uid, limit) }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    return apiError(error, 'Không thể tải lịch sử thanh toán.')
  }
}
