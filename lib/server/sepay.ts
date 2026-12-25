import 'server-only'

import { timingSafeEqual } from 'node:crypto'
import { SePayPgClient } from 'sepay-pg-node'
import type { PaymentOrder } from '@/lib/payment'
import { appBaseUrl, sepayConfig } from '@/lib/server/payment-config'

function sameSecret(actual: string, expected: string) {
  const left = Buffer.from(actual)
  const right = Buffer.from(expected)
  return left.length === right.length && timingSafeEqual(left, right)
}

export function verifySePayIpnSecret(value: string | null) {
  const { ipnSecret } = sepayConfig()
  return !!value && sameSecret(value, ipnSecret)
}

export function createSePayCheckout(order: PaymentOrder) {
  const config = sepayConfig()
  const client = new SePayPgClient({
    env: config.environment,
    merchant_id: config.merchantId,
    secret_key: config.secretKey,
  })
  const baseUrl = appBaseUrl()
  const resultUrl = `${baseUrl}/payment/result?orderId=${encodeURIComponent(order.id)}`
  const fields = client.checkout.initOneTimePaymentFields({
    // Keep merchant first. SDK v1 signs in object insertion order.
    merchant: config.merchantId,
    operation: 'PURCHASE',
    payment_method: 'BANK_TRANSFER',
    order_invoice_number: order.invoiceNumber,
    order_amount: order.snapshot.finalAmount,
    currency: 'VND',
    order_description: `${order.snapshot.planName} ${order.snapshot.billingCycle === 'annual' ? '1 nam' : '1 thang'}`,
    customer_id: order.uid,
    success_url: `${resultUrl}&returnStatus=success`,
    error_url: `${resultUrl}&returnStatus=error`,
    cancel_url: `${resultUrl}&returnStatus=cancel`,
    custom_data: JSON.stringify({ orderId: order.id }),
  })
  return { action: client.checkout.initCheckoutUrl(), method: 'POST' as const, fields }
}
