import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/server/firebase-admin'
import { apiError } from '@/lib/server/api-response'
import { listAdminPaymentOrders } from '@/lib/server/payments'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  try {
    await requireAdmin(request)
    const url = new URL(request.url)
    const limit = Number(url.searchParams.get('limit') || 100)
    return NextResponse.json({ orders: await listAdminPaymentOrders(limit), generatedAt: Date.now() }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    return apiError(error, 'Không thể tải đơn thanh toán.')
  }
}
