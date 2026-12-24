import { NextResponse } from 'next/server'
import { processPaymentEmailOutbox, processTransactionalEmailOutbox } from '@/lib/server/payment-email'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const expected = process.env.CRON_SECRET?.trim()
  if (!expected || request.headers.get('authorization') !== `Bearer ${expected}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  try {
    const [receipts, transactional] = await Promise.all([processPaymentEmailOutbox(), processTransactionalEmailOutbox()])
    return NextResponse.json({ receipts, transactional })
  } catch (error) {
    console.error('payment_receipt_cron_failed', { message: error instanceof Error ? error.message : 'unknown' })
    return NextResponse.json({ error: 'Receipt job failed' }, { status: 500 })
  }
}
