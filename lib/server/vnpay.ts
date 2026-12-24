import 'server-only'

import { createHmac, timingSafeEqual } from 'node:crypto'
import type { PaymentOrder } from '@/lib/payment'
import { appBaseUrl, vnpayConfig } from '@/lib/server/payment-config'

type VnPayParams = Record<string, string>

function encode(value: string) {
  return encodeURIComponent(value).replace(/%20/g, '+')
}

function canonical(params: VnPayParams) {
  return Object.keys(params).sort().map((key) => `${encode(key)}=${encode(params[key])}`).join('&')
}

function sign(params: VnPayParams, secret: string) {
  return createHmac('sha512', secret).update(canonical(params)).digest('hex')
}

function vnTime(timestamp: number) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).formatToParts(timestamp)
  const value = Object.fromEntries(parts.map((part) => [part.type, part.value]))
  return `${value.year}${value.month}${value.day}${value.hour}${value.minute}${value.second}`
}

function safeIp(value: string) {
  const first = value.split(',')[0]?.trim() || ''
  return /^[0-9a-fA-F:.]{3,64}$/.test(first) ? first : '127.0.0.1'
}

export function createVnPayCheckout(order: PaymentOrder, clientIp: string) {
  const config = vnpayConfig()
  const baseUrl = appBaseUrl()
  const params: VnPayParams = {
    vnp_Version: '2.1.0',
    vnp_Command: 'pay',
    vnp_TmnCode: config.tmnCode,
    vnp_Amount: String(order.snapshot.finalAmount * 100),
    vnp_CurrCode: 'VND',
    vnp_TxnRef: order.invoiceNumber,
    vnp_OrderInfo: `${order.snapshot.planName} ${order.snapshot.billingCycle === 'annual' ? '1 nam' : '1 thang'}`,
    vnp_OrderType: 'other',
    vnp_Locale: 'vn',
    vnp_ReturnUrl: `${baseUrl}/payment/result?orderId=${encodeURIComponent(order.id)}`,
    vnp_IpAddr: safeIp(clientIp),
    vnp_CreateDate: vnTime(order.createdAt),
    vnp_ExpireDate: vnTime(order.expiresAt),
  }
  params.vnp_SecureHash = sign(params, config.hashSecret)
  return { action: `${config.paymentUrl}?${canonical(params)}`, method: 'GET' as const, fields: {} }
}

export function verifyVnPayParams(searchParams: URLSearchParams) {
  const config = vnpayConfig()
  const received = searchParams.get('vnp_SecureHash')?.toLowerCase() || ''
  const params: VnPayParams = {}
  searchParams.forEach((value, key) => {
    if (key !== 'vnp_SecureHash' && key !== 'vnp_SecureHashType') params[key] = value
  })
  const expected = sign(params, config.hashSecret)
  const left = Buffer.from(received)
  const right = Buffer.from(expected)
  return left.length === right.length && timingSafeEqual(left, right)
}

export function configuredVnPayTmnCode() {
  return vnpayConfig().tmnCode
}
