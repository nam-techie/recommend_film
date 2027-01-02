import 'server-only'

import { createHash, randomUUID } from 'node:crypto'
import { getDatabase } from 'firebase-admin/database'
import {
  PAYMENT_ORDER_TTL_MS,
  CURRENT_PAYMENT_TERMS_VERSION,
  entitlementAfterPayment,
  parseProviderVndAmount,
  type PaymentEmailOutboxItem,
  type PaymentEnvironment,
  type PaymentOrder,
  type PaymentPlanSnapshot,
  type PaymentProvider,
  type PaymentTransaction,
} from '@/lib/payment'
import {
  discountAvailability,
  normalizeDiscountCode,
  PLAN_RANK,
  resolveEntitlement,
  type AccountEntitlement,
  type BillingCycle,
  type DiscountCode,
  type DiscountRedemption,
  type PaidPlan,
} from '@/lib/monetization'
import { getFirebaseAdminApp } from '@/lib/server/firebase-admin'
import { MonetizationError } from '@/lib/server/monetization-error'
import { quoteDiscount } from '@/lib/server/monetization'
import { assertPilotAccess, sepayConfig, vnpayConfig } from '@/lib/server/payment-config'
import { getPaidPlanPrice } from '@/lib/server/plan-catalog'
import { createSePayCheckout } from '@/lib/server/sepay'
import { createVnPayCheckout } from '@/lib/server/vnpay'
import { queueUserOperationalDelivery } from '@/lib/server/operational-delivery'

function database() { return getDatabase(getFirebaseAdminApp()) }

export interface CreatePaymentOrderInput {
  plan: PaidPlan
  billingCycle: BillingCycle
  method: PaymentProvider
  discountCode?: string
  idempotencyKey: string
  termsVersion: string
}

interface PaymentIdentity {
  uid: string
  email?: string
  email_verified?: boolean
}

export interface SePayIpnPayload {
  timestamp?: number
  notification_type?: string
  order?: {
    id?: string
    order_id?: string
    order_status?: string
    order_currency?: string
    order_amount?: string | number
    order_invoice_number?: string
  }
  transaction?: {
    id?: string
    payment_method?: string
    transaction_id?: string
    transaction_type?: string
    transaction_date?: string
    transaction_status?: string
    transaction_amount?: string | number
    transaction_currency?: string
  }
}

function cleanIdempotencyKey(value: string) {
  const key = value.trim()
  if (!/^[A-Za-z0-9_-]{16,100}$/.test(key)) {
    throw new MonetizationError('INVALID_IDEMPOTENCY_KEY', 'Mã chống gửi lặp không hợp lệ.')
  }
  return createHash('sha256').update(key).digest('hex')
}

function validateSelection(input: CreatePaymentOrderInput) {
  if (input.plan !== 'premium' && input.plan !== 'ultra') throw new MonetizationError('INVALID_PLAN', 'Gói thanh toán không hợp lệ.')
  if (input.billingCycle !== 'monthly' && input.billingCycle !== 'annual') throw new MonetizationError('INVALID_CYCLE', 'Chu kỳ thanh toán không hợp lệ.')
  if (input.method !== 'sepay' && input.method !== 'vnpay') throw new MonetizationError('METHOD_UNAVAILABLE', 'Phương thức thanh toán không hợp lệ.', 409)
  if (input.termsVersion !== CURRENT_PAYMENT_TERMS_VERSION) throw new MonetizationError('TERMS_CHANGED', 'Điều khoản thanh toán đã thay đổi. Vui lòng đọc và xác nhận lại.', 409)
}

async function releaseDiscountReservation(code: string, orderId: string) {
  const root = database().ref('monetization')
  const reservation = await root.child(`discountReservations/${code}/${orderId}`).get()
  if (!reservation.exists()) return
  await root.child(`discountCodes/${code}`).transaction((current: DiscountCode | null) => current ? {
    ...current,
    reservedCount: Math.max(0, (current.reservedCount || 0) - 1),
    updatedAt: Date.now(),
  } : current, undefined, false)
  await root.child(`discountReservations/${code}/${orderId}`).remove()
}

async function reserveDiscount(code: string, uid: string, orderId: string, now: number) {
  const root = database().ref('monetization')
  const discountRef = root.child(`discountCodes/${code}`)
  const redeemed = await root.child(`discountRedemptions/${code}/${uid}`).get()
  let failure = 'Mã giảm giá không còn khả dụng.'
  const result = await discountRef.transaction((current: DiscountCode | null) => {
    if (!current) { failure = 'Mã giảm giá không tồn tại.'; return }
    const unavailable = discountAvailability(current, uid, redeemed.exists(), now)
    if (unavailable) { failure = unavailable; return }
    return { ...current, reservedCount: (current.reservedCount || 0) + 1, updatedAt: now }
  }, undefined, false)
  if (!result.committed) throw new MonetizationError('CODE_UNAVAILABLE', failure, 409)
  try {
    await root.child(`discountReservations/${code}/${orderId}`).set({ orderId, uid, code, status: 'reserved', createdAt: now, expiresAt: now + PAYMENT_ORDER_TTL_MS })
  } catch (error) {
    await discountRef.transaction((current: DiscountCode | null) => current ? { ...current, reservedCount: Math.max(0, (current.reservedCount || 0) - 1), updatedAt: Date.now() } : current, undefined, false).catch(() => undefined)
    throw error
  }
}

async function expireOrderIfNeeded(order: PaymentOrder, now = Date.now()) {
  if (order.status !== 'pending' || order.expiresAt > now) return order
  const ref = database().ref(`monetization/paymentOrders/${order.id}`)
  const result = await ref.transaction((current: PaymentOrder | null) => {
    if (!current || current.status !== 'pending' || current.expiresAt > now) return current
    return { ...current, status: 'expired', updatedAt: now }
  }, undefined, false)
  const expired = (result.snapshot.val() || order) as PaymentOrder
  if (expired.status === 'expired') {
    await database().ref(`monetization/pendingPaymentOrdersByUid/${order.uid}`).transaction((current) => current === order.id ? null : current)
    if (order.snapshot.discountCode) await releaseDiscountReservation(order.snapshot.discountCode, order.id).catch(() => undefined)
  }
  return expired
}

function createProviderCheckout(order: PaymentOrder, clientIp: string) {
  return order.provider === 'vnpay' ? createVnPayCheckout(order, clientIp) : createSePayCheckout(order)
}

export async function createPaymentOrder(input: CreatePaymentOrderInput, identity: PaymentIdentity, clientIp = '127.0.0.1') {
  validateSelection(input)
  if (!identity.email || identity.email_verified !== true) {
    throw new MonetizationError('VERIFIED_EMAIL_REQUIRED', 'Hãy xác minh email trước khi thanh toán.', 403)
  }
  const providerConfig = input.method === 'vnpay' ? vnpayConfig() : sepayConfig()
  assertPilotAccess(identity.uid, providerConfig.environment)
  const idempotencyHash = cleanIdempotencyKey(input.idempotencyKey)
  const root = database().ref('monetization')
  const idempotencyRef = root.child(`paymentIdempotency/${identity.uid}/${idempotencyHash}`)
  const existingIdempotency = await idempotencyRef.get()
  if (existingIdempotency.exists()) {
    const existing = await root.child(`paymentOrders/${existingIdempotency.val()}`).get()
    if (existing.exists()) {
      const order = await expireOrderIfNeeded(existing.val() as PaymentOrder)
      return { order, checkout: createProviderCheckout(order, clientIp) }
    }
  }

  const now = Date.now()
  const entitlementSnapshot = await root.child(`entitlements/${identity.uid}`).get()
  const entitlement = resolveEntitlement(identity.uid, entitlementSnapshot.exists() ? entitlementSnapshot.val() as AccountEntitlement : null, now)
  if (PLAN_RANK[entitlement.plan] > PLAN_RANK[input.plan]) throw new MonetizationError('DOWNGRADE_NOT_ALLOWED', 'Không thể hạ gói khi gói hiện tại còn hiệu lực.', 409)

  const pendingRef = root.child(`pendingPaymentOrdersByUid/${identity.uid}`)
  const existingPendingId = (await pendingRef.get()).val() as string | null
  if (existingPendingId) {
    const snapshot = await root.child(`paymentOrders/${existingPendingId}`).get()
    if (snapshot.exists()) {
      const pending = await expireOrderIfNeeded(snapshot.val() as PaymentOrder, now)
      if (pending.status === 'pending') throw new MonetizationError('PENDING_ORDER_EXISTS', 'Bạn đang có một đơn chờ thanh toán.', 409, { orderId: pending.id })
    }
  }

  const orderId = randomUUID()
  const invoiceNumber = `CM${now.toString(36).toUpperCase()}${orderId.replace(/-/g, '').slice(0, 12).toUpperCase()}`
  const price = await getPaidPlanPrice(input.plan, input.billingCycle)
  let snapshot: PaymentPlanSnapshot = {
    plan: input.plan,
    planVersionId: price.versionId,
    planName: price.plan.name,
    description: price.plan.description,
    highlights: [...price.plan.highlights],
    billingCycle: input.billingCycle,
    subtotal: price.amount,
    discountCode: null,
    discountPercent: 0,
    discountAmount: 0,
    finalAmount: price.amount,
    currency: 'VND',
    termsVersion: CURRENT_PAYMENT_TERMS_VERSION,
  }

  let reservedCode: string | null = null
  if (input.discountCode?.trim()) {
    const code = normalizeDiscountCode(input.discountCode)
    const quote = await quoteDiscount(code, identity.uid, input.plan, input.billingCycle)
    if (quote.planVersionId !== price.versionId) throw new MonetizationError('PRICE_CHANGED', 'Bảng giá vừa thay đổi. Vui lòng kiểm tra lại.', 409)
    if (quote.finalAmount === 0) throw new MonetizationError('ZERO_AMOUNT_USE_REDEEM', 'Mã giảm 100% cần được kích hoạt bằng nút miễn phí.', 409)
    await reserveDiscount(code, identity.uid, orderId, now)
    reservedCode = code
    snapshot = { ...snapshot, discountCode: code, discountPercent: quote.percent, discountAmount: quote.discountAmount, finalAmount: quote.finalAmount }
  }

  const order: PaymentOrder = {
    id: orderId,
    invoiceNumber,
    uid: identity.uid,
    customerEmail: identity.email,
    provider: input.method,
    environment: providerConfig.environment,
    status: 'pending',
    fulfillmentStatus: 'not_started',
    snapshot,
    createdAt: now,
    expiresAt: now + PAYMENT_ORDER_TTL_MS,
    updatedAt: now,
  }
  const checkout = createProviderCheckout(order, clientIp)

  const claim = await pendingRef.transaction((current) => current || orderId, undefined, false)
  if (!claim.committed || claim.snapshot.val() !== orderId) {
    if (reservedCode) await releaseDiscountReservation(reservedCode, orderId).catch(() => undefined)
    throw new MonetizationError('PENDING_ORDER_EXISTS', 'Bạn đang có một đơn chờ thanh toán.', 409, { orderId: claim.snapshot.val() })
  }

  const idemClaim = await idempotencyRef.transaction((current) => current || orderId, undefined, false)
  if (!idemClaim.committed || idemClaim.snapshot.val() !== orderId) {
    await pendingRef.transaction((current) => current === orderId ? null : current)
    if (reservedCode) await releaseDiscountReservation(reservedCode, orderId).catch(() => undefined)
    const existing = await root.child(`paymentOrders/${idemClaim.snapshot.val()}`).get()
    if (existing.exists()) return { order: existing.val() as PaymentOrder, checkout: createProviderCheckout(existing.val() as PaymentOrder, clientIp) }
    throw new MonetizationError('ORDER_CREATE_FAILED', 'Không thể tạo đơn thanh toán.', 409)
  }

  try {
    await root.update({
      [`paymentOrders/${orderId}`]: order,
      [`paymentOrdersByUid/${identity.uid}/${orderId}`]: now,
      [`paymentOrdersByInvoice/${invoiceNumber}`]: orderId,
    })
    return { order, checkout }
  } catch (error) {
    await Promise.allSettled([
      pendingRef.transaction((current) => current === orderId ? null : current),
      idempotencyRef.transaction((current) => current === orderId ? null : current),
      reservedCode ? releaseDiscountReservation(reservedCode, orderId) : Promise.resolve(),
    ])
    throw error
  }
}

export async function getPaymentOrder(uid: string, orderId: string) {
  const snapshot = await database().ref(`monetization/paymentOrders/${orderId}`).get()
  if (!snapshot.exists()) throw new MonetizationError('ORDER_NOT_FOUND', 'Không tìm thấy đơn thanh toán.', 404)
  const order = snapshot.val() as PaymentOrder
  if (order.uid !== uid) throw new MonetizationError('ORDER_NOT_FOUND', 'Không tìm thấy đơn thanh toán.', 404)
  return expireOrderIfNeeded(order)
}

export async function listUserPaymentOrders(uid: string, limit = 20) {
  const index = await database().ref(`monetization/paymentOrdersByUid/${uid}`).orderByValue().limitToLast(Math.min(Math.max(limit, 1), 50)).get()
  const ids = Object.keys(index.val() || {}).reverse()
  const orders = await Promise.all(ids.map((id) => getPaymentOrder(uid, id)))
  return orders.sort((a, b) => b.createdAt - a.createdAt)
}

export async function cancelPaymentOrder(uid: string, orderId: string) {
  const order = await getPaymentOrder(uid, orderId)
  if (order.status !== 'pending') return order
  const now = Date.now()
  const result = await database().ref(`monetization/paymentOrders/${orderId}`).transaction((current: PaymentOrder | null) => {
    if (!current || current.uid !== uid || current.status !== 'pending') return current
    return { ...current, status: 'cancelled', cancelledAt: now, updatedAt: now }
  }, undefined, false)
  const cancelled = result.snapshot.val() as PaymentOrder
  await database().ref(`monetization/pendingPaymentOrdersByUid/${uid}`).transaction((current) => current === orderId ? null : current)
  if (order.snapshot.discountCode) await releaseDiscountReservation(order.snapshot.discountCode, order.id).catch(() => undefined)
  return cancelled
}

interface VerifiedPaymentNotification {
  provider: PaymentProvider
  invoice: string
  transactionId: string
  providerOrderId?: string
  amount: number | null
  currency: string | null
  paymentMethod: string
  valid: boolean
  rawBodyHash: string
  notificationType: string
}

async function applyPaymentNotification(input: VerifiedPaymentNotification) {
  const { invoice, transactionId } = input
  const rootRef = database().ref('monetization')
  const orderIdSnapshot = await rootRef.child(`paymentOrdersByInvoice/${invoice}`).get()
  if (!orderIdSnapshot.exists()) throw new MonetizationError('ORDER_NOT_FOUND', 'Không tìm thấy invoice trong IPN.', 404)
  const orderId = orderIdSnapshot.val() as string
  const now = Date.now()
  const eventId = rootRef.child('paymentEvents').push().key!
  const fulfilledAuditId = `payment:${orderId}:fulfilled`
  const reviewAuditId = `payment:${orderId}:review`
  let outcome: 'fulfilled' | 'duplicate' | 'review' | 'invalid' = 'invalid'

  const result = await rootRef.transaction((root: Record<string, any> | null) => {
    if (!root?.paymentOrders?.[orderId]) return
    const order = root.paymentOrders[orderId] as PaymentOrder
    const putAudit = (id: string, action: 'payment_fulfilled' | 'payment_requires_review', severity: 'success' | 'warning', reason: string, after: Record<string, unknown>) => {
      root.auditLogs ||= {}
      root.auditLogs[id] ||= {
        id, action, category: 'payment', severity, status: 'succeeded', actorUid: 'system', actorType: 'system',
        targetUid: order.uid, targetId: orderId, reason, after, createdAt: now, completedAt: now, idempotencyKey: id,
      }
    }
    const valid = input.valid && order.provider === input.provider
      && input.amount === order.snapshot.finalAmount && input.currency === 'VND'

    root.paymentEvents ||= {}
    root.paymentEvents[eventId] = {
      id: eventId, provider: input.provider, environment: order.environment, invoiceNumber: invoice,
      orderId, providerTransactionId: transactionId, notificationType: input.notificationType,
      rawBodyHash: input.rawBodyHash, valid, receivedAt: now,
    }

    if (!valid) {
      if (order.status === 'pending') root.paymentOrders[orderId] = { ...order, status: 'requires_review', updatedAt: now }
      putAudit(reviewAuditId, 'payment_requires_review', 'warning', 'Thông báo thanh toán không khớp snapshot đơn hàng.', { provider: input.provider, invoice, notificationType: input.notificationType })
      outcome = 'review'
      return root
    }
    if (order.status === 'paid' && order.fulfillmentStatus === 'fulfilled') { outcome = 'duplicate'; return root }
    if (order.status !== 'pending' || order.expiresAt <= now) {
      root.paymentOrders[orderId] = { ...order, status: 'requires_review', updatedAt: now }
      putAudit(reviewAuditId, 'payment_requires_review', 'warning', 'Đơn không còn ở trạng thái có thể tự động fulfillment.', { provider: input.provider, invoice, previousStatus: order.status })
      outcome = 'review'
      return root
    }

    root.providerTransactionClaims ||= {}
    root.providerTransactionClaims[input.provider] ||= {}
    root.providerTransactionClaims[input.provider][order.environment] ||= {}
    const existingClaim = root.providerTransactionClaims[input.provider][order.environment][transactionId]
    if (existingClaim && existingClaim !== orderId) {
      root.paymentOrders[orderId] = { ...order, status: 'requires_review', updatedAt: now }
      putAudit(reviewAuditId, 'payment_requires_review', 'warning', 'Mã giao dịch đã được nhận cho một đơn khác.', { provider: input.provider, invoice })
      outcome = 'review'
      return root
    }
    root.providerTransactionClaims[input.provider][order.environment][transactionId] = orderId

    try {
      const entitlement = entitlementAfterPayment(order.uid, root.entitlements?.[order.uid], order, now)
      root.entitlements ||= {}
      root.entitlements[order.uid] = entitlement
      root.paymentTransactions ||= {}
      const transaction: PaymentTransaction = {
        id: eventId, orderId, provider: input.provider, environment: order.environment,
        providerTransactionId: transactionId, amount: order.snapshot.finalAmount, currency: 'VND',
        paymentMethod: input.paymentMethod, occurredAt: now, recordedAt: now,
      }
      root.paymentTransactions[eventId] = transaction
      root.paymentOrders[orderId] = {
        ...order, status: 'paid', fulfillmentStatus: 'fulfilled', providerOrderId: input.providerOrderId,
        providerTransactionId: transactionId, paidAt: now, fulfilledAt: now, updatedAt: now,
      }
      if (root.pendingPaymentOrdersByUid?.[order.uid] === orderId) delete root.pendingPaymentOrdersByUid[order.uid]

      const code = order.snapshot.discountCode
      if (code) {
        const discount = root.discountCodes?.[code] as DiscountCode | undefined
        if (discount) root.discountCodes[code] = {
          ...discount, reservedCount: Math.max(0, (discount.reservedCount || 0) - 1),
          redemptionCount: discount.redemptionCount + 1, updatedAt: now,
        }
        if (root.discountReservations?.[code]) delete root.discountReservations[code][orderId]
        root.discountRedemptions ||= {}; root.discountRedemptions[code] ||= {}
        const redemption: DiscountRedemption = {
          uid: order.uid, code, plan: order.snapshot.plan, billingCycle: order.snapshot.billingCycle,
          percent: order.snapshot.discountPercent, originalAmount: order.snapshot.subtotal,
          discountAmount: order.snapshot.discountAmount, finalAmount: order.snapshot.finalAmount,
          redeemedAt: now, entitlementExpiresAt: entitlement.expiresAt!, planVersionId: order.snapshot.planVersionId,
        }
        root.discountRedemptions[code][order.uid] = redemption
      }

      root.paymentEmailOutbox ||= {}
      const outbox: PaymentEmailOutboxItem = {
        id: orderId, kind: 'payment_receipt', orderId, uid: order.uid, to: order.customerEmail,
        status: 'pending', attempts: 0, createdAt: now, updatedAt: now,
      }
      root.paymentEmailOutbox[orderId] ||= outbox
      putAudit(fulfilledAuditId, 'payment_fulfilled', 'success', 'Nhà cung cấp xác nhận thanh toán và entitlement đã được kích hoạt.', { invoiceNumber: order.invoiceNumber, provider: input.provider, plan: order.snapshot.plan, billingCycle: order.snapshot.billingCycle, amount: order.snapshot.finalAmount })
      outcome = 'fulfilled'
      return root
    } catch {
      root.paymentOrders[orderId] = { ...order, status: 'requires_review', fulfillmentStatus: 'failed', updatedAt: now }
      putAudit(reviewAuditId, 'payment_requires_review', 'warning', 'Thanh toán hợp lệ nhưng fulfillment entitlement thất bại.', { provider: input.provider, invoice })
      outcome = 'review'
      return root
    }
  }, undefined, false)

  if (!result.committed) throw new MonetizationError('IPN_PROCESSING_FAILED', 'Không thể xử lý IPN.', 500)
  const finalOutcome = outcome as 'fulfilled' | 'duplicate' | 'review' | 'invalid'
  const storedOrder = (result.snapshot.val() as Record<string, any>)?.paymentOrders?.[orderId] as PaymentOrder | undefined
  if (storedOrder && finalOutcome === 'fulfilled') {
    const planName = storedOrder.snapshot.plan === 'ultra' ? 'CinePass Ultra' : 'CinePass Plus'
    await queueUserOperationalDelivery({
      eventId: fulfilledAuditId, uid: storedOrder.uid, createdAt: now,
      notification: { type: 'plan_activated', title: 'Gói đã được kích hoạt', body: `${planName} đã được kích hoạt sau khi thanh toán thành công.`, href: '/account', severity: 'success', plan: storedOrder.snapshot.plan },
    }).catch(() => undefined)
  } else if (storedOrder && finalOutcome === 'review') {
    await queueUserOperationalDelivery({
      eventId: reviewAuditId, uid: storedOrder.uid, createdAt: now,
      notification: { type: 'payment_requires_review', title: 'Giao dịch đang được đối soát', body: 'CineMind chưa thể xác nhận kích hoạt gói. Vui lòng không thanh toán lại cho tới khi có kết quả.', href: `/payment/result?orderId=${encodeURIComponent(orderId)}`, severity: 'warning' },
      email: { kind: 'payment_requires_review', payload: { invoiceNumber: storedOrder.invoiceNumber, orderId } },
    }).catch(() => undefined)
  }
  return { acknowledged: true, changed: finalOutcome === 'fulfilled', outcome: finalOutcome, orderId }
}

export async function handleSePayPaidIpn(payload: SePayIpnPayload, rawBodyHash: string) {
  if (payload.notification_type !== 'ORDER_PAID') return { acknowledged: true, changed: false }
  const invoice = payload.order?.order_invoice_number?.trim()
  const transactionId = payload.transaction?.transaction_id?.trim() || payload.transaction?.id?.trim()
  if (!invoice || !transactionId) throw new MonetizationError('INVALID_IPN', 'IPN thiếu mã đơn hoặc mã giao dịch.', 400)
  const amount = parseProviderVndAmount(payload.transaction?.transaction_amount)
  const orderAmount = parseProviderVndAmount(payload.order?.order_amount)
  return applyPaymentNotification({
    provider: 'sepay', invoice, transactionId, providerOrderId: payload.order?.id,
    amount, currency: payload.transaction?.transaction_currency || null,
    paymentMethod: payload.transaction?.payment_method || 'BANK_TRANSFER', rawBodyHash,
    notificationType: payload.notification_type,
    valid: amount !== null && amount === orderAmount
      && payload.order?.order_currency === 'VND'
      && payload.order?.order_status === 'CAPTURED'
      && payload.transaction?.transaction_status === 'APPROVED'
      && payload.transaction?.transaction_type === 'PAYMENT',
  })
}

export async function handleVnPayIpn(input: {
  invoice: string
  transactionId: string
  amount: number | null
  tmnCodeValid: boolean
  responseCode: string | null
  transactionStatus: string | null
  bankCode: string | null
  rawBodyHash: string
}) {
  return applyPaymentNotification({
    provider: 'vnpay', invoice: input.invoice, transactionId: input.transactionId,
    amount: input.amount, currency: 'VND', paymentMethod: input.bankCode || 'VNPAY',
    rawBodyHash: input.rawBodyHash, notificationType: 'VNPAY_IPN',
    valid: input.tmnCodeValid && input.responseCode === '00' && input.transactionStatus === '00',
  })
}

// shortcut: reads every order, add a createdAt index to the database rules once there are thousands.
export async function listAdminPaymentOrders(limit = 100) {
  const snapshot = await database().ref('monetization/paymentOrders').get()
  return Object.values((snapshot.val() || {}) as Record<string, PaymentOrder>).sort((a, b) => b.createdAt - a.createdAt).slice(0, Math.min(Math.max(limit, 1), 250))
}

export function hashPaymentEventRawBody(rawBody: string) {
  return createHash('sha256').update(rawBody).digest('hex')
}

export function currentSePayEnvironment(): PaymentEnvironment {
  return sepayConfig().environment
}
