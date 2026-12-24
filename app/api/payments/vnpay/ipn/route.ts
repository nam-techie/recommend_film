import { NextResponse } from 'next/server'
import { handleVnPayIpn, hashPaymentEventRawBody } from '@/lib/server/payments'
import { configuredVnPayTmnCode, verifyVnPayParams } from '@/lib/server/vnpay'

export const dynamic = 'force-dynamic'

function reply(RspCode: string, Message: string) {
  return NextResponse.json({ RspCode, Message }, { status: 200 })
}

export async function GET(request: Request) {
  const url = new URL(request.url)
  try {
    if (!verifyVnPayParams(url.searchParams)) return reply('97', 'Invalid Checksum')
    const invoice = url.searchParams.get('vnp_TxnRef')?.trim() || ''
    const transactionId = url.searchParams.get('vnp_TransactionNo')?.trim() || ''
    if (!invoice || !transactionId) return reply('01', 'Order not found')
    const responseCode = url.searchParams.get('vnp_ResponseCode')
    const transactionStatus = url.searchParams.get('vnp_TransactionStatus')
    if (responseCode !== '00' || transactionStatus !== '00') return reply('00', 'Payment not successful')
    const rawAmount = url.searchParams.get('vnp_Amount') || ''
    const amountNumber = /^\d+$/.test(rawAmount) ? Number(rawAmount) : NaN
    const amount = Number.isSafeInteger(amountNumber) && amountNumber % 100 === 0 ? amountNumber / 100 : null
    const result = await handleVnPayIpn({
      invoice,
      transactionId,
      amount,
      tmnCodeValid: url.searchParams.get('vnp_TmnCode') === configuredVnPayTmnCode(),
      responseCode,
      transactionStatus,
      bankCode: url.searchParams.get('vnp_BankCode'),
      rawBodyHash: hashPaymentEventRawBody(url.searchParams.toString()),
    })
    if (result.outcome === 'review') return reply('04', 'Invalid amount or order state')
    return reply('00', result.outcome === 'duplicate' ? 'Order already confirmed' : 'Confirm Success')
  } catch (error) {
    if ((error as { code?: string })?.code === 'ORDER_NOT_FOUND') return reply('01', 'Order not found')
    console.error('vnpay_ipn_failed', { message: error instanceof Error ? error.message : 'unknown' })
    return reply('99', 'Unknown error')
  }
}
