import { createHmac } from 'node:crypto'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import type { PaymentOrder } from '@/lib/payment'

vi.mock('server-only', () => ({}))

const order: PaymentOrder = {
  id: '9bd0173e-1251-4b02-985f-f39c124212df',
  invoiceNumber: 'CMTEST123456',
  uid: 'firebase-user-1',
  customerEmail: 'customer@example.com',
  provider: 'sepay',
  environment: 'sandbox',
  status: 'pending',
  fulfillmentStatus: 'not_started',
  snapshot: {
    plan: 'ultra', planVersionId: 'v1', planName: 'CinePass Ultra', description: 'Plan', highlights: [],
    billingCycle: 'monthly', subtotal: 69_000, discountCode: null, discountPercent: 0,
    discountAmount: 0, finalAmount: 69_000, currency: 'VND', termsVersion: 'terms-v1',
  },
  createdAt: Date.UTC(2026, 7, 11, 10),
  expiresAt: Date.UTC(2026, 7, 11, 10, 15),
  updatedAt: Date.UTC(2026, 7, 11, 10),
}

beforeAll(() => {
  process.env.APP_URL = 'https://cinemind.example'
  process.env.SEPAY_ENV = 'sandbox'
  process.env.SEPAY_MERCHANT_ID = 'SP-TEST'
  process.env.SEPAY_SECRET_KEY = 'sepay-test-secret'
  process.env.SEPAY_IPN_SECRET = 'sepay-ipn-test-secret'
  process.env.VNPAY_ENV = 'sandbox'
  process.env.VNPAY_TMN_CODE = 'VNPAYTEST'
  process.env.VNPAY_HASH_SECRET = 'vnpay-test-secret'
})

describe('SePay checkout signing', () => {
  it('keeps merchant first and signs the official ordered fields', async () => {
    const { createSePayCheckout } = await import('@/lib/server/sepay')
    const checkout = createSePayCheckout(order)
    expect(checkout.action).toBe('https://pay-sandbox.sepay.vn/v1/checkout/init')
    expect(Object.keys(checkout.fields)[0]).toBe('merchant')
    const signedFields = Object.entries(checkout.fields)
      .filter(([key]) => ['merchant', 'operation', 'payment_method', 'order_amount', 'currency', 'order_invoice_number', 'order_description', 'customer_id', 'success_url', 'error_url', 'cancel_url'].includes(key))
      .map(([key, value]) => `${key}=${value}`)
      .join(',')
    expect(checkout.fields.signature).toBe(createHmac('sha256', 'sepay-test-secret').update(signedFields).digest('base64'))
  })
})

describe('VNPAY checkout signing', () => {
  it('uses VND x100, expiry and a verifiable HMAC-SHA512 signature', async () => {
    const { createVnPayCheckout, verifyVnPayParams } = await import('@/lib/server/vnpay')
    const checkout = createVnPayCheckout({ ...order, provider: 'vnpay' }, '203.0.113.8')
    const url = new URL(checkout.action)
    expect(url.origin + url.pathname).toBe('https://sandbox.vnpayment.vn/paymentv2/vpcpay.html')
    expect(url.searchParams.get('vnp_Amount')).toBe('6900000')
    expect(url.searchParams.get('vnp_ExpireDate')).toMatch(/^\d{14}$/)
    expect(url.searchParams.get('vnp_IpAddr')).toBe('203.0.113.8')
    expect(verifyVnPayParams(url.searchParams)).toBe(true)
    url.searchParams.set('vnp_Amount', '6900001')
    expect(verifyVnPayParams(url.searchParams)).toBe(false)
  })
})
