import 'server-only'

import type { PaymentEnvironment } from '@/lib/payment'
import { MonetizationError } from '@/lib/server/monetization-error'

function required(name: string) {
  const value = process.env[name]?.trim()
  if (!value) throw new MonetizationError('PAYMENT_NOT_CONFIGURED', `Thiếu cấu hình máy chủ ${name}.`, 503)
  return value
}

export function appBaseUrl() {
  const raw = (process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL || '').trim().replace(/\/$/, '')
  if (!raw) throw new MonetizationError('PAYMENT_NOT_CONFIGURED', 'Thiếu APP_URL cho callback thanh toán.', 503)
  let url: URL
  try { url = new URL(raw) } catch { throw new MonetizationError('PAYMENT_NOT_CONFIGURED', 'APP_URL không hợp lệ.', 503) }
  return url.origin
}

export function paymentPilotUids() {
  return new Set((process.env.PAYMENT_PILOT_UIDS || '').split(',').map((value) => value.trim()).filter(Boolean))
}

export function sepayConfig() {
  const environment: PaymentEnvironment = process.env.SEPAY_ENV === 'production' ? 'production' : 'sandbox'
  if (environment === 'production' && process.env.PAYMENT_LIVE_ENABLED !== 'true') {
    throw new MonetizationError('LIVE_PAYMENT_DISABLED', 'Thanh toán thật đang được khóa an toàn.', 503)
  }
  return {
    environment,
    merchantId: required('SEPAY_MERCHANT_ID'),
    secretKey: required('SEPAY_SECRET_KEY'),
    ipnSecret: required('SEPAY_IPN_SECRET'),
  }
}

export function vnpayConfig() {
  const environment: PaymentEnvironment = process.env.VNPAY_ENV === 'production' ? 'production' : 'sandbox'
  if (environment === 'production' && process.env.VNPAY_LIVE_ENABLED !== 'true') {
    throw new MonetizationError('VNPAY_LIVE_DISABLED', 'VNPAY production chưa được phê duyệt để mở bán.', 503)
  }
  return {
    environment,
    tmnCode: required('VNPAY_TMN_CODE'),
    hashSecret: required('VNPAY_HASH_SECRET'),
    paymentUrl: environment === 'sandbox'
      ? 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html'
      : required('VNPAY_PAYMENT_URL'),
  }
}

export function assertPilotAccess(uid: string, environment: PaymentEnvironment) {
  if (environment !== 'production') return
  if (!paymentPilotUids().has(uid)) {
    throw new MonetizationError('PILOT_ACCESS_REQUIRED', 'Thanh toán thật hiện chỉ mở cho nhóm thử nghiệm kín.', 403)
  }
}
