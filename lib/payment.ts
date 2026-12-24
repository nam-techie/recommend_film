import {
  addBillingCycle,
  PLAN_RANK,
  resolveEntitlement,
  type AccountEntitlement,
  type BillingCycle,
  type PaidPlan,
} from '@/lib/monetization'

export type PaymentProvider = 'sepay' | 'vnpay'
export type PaymentEnvironment = 'sandbox' | 'production'
export type PaymentStatus =
  | 'pending'
  | 'paid'
  | 'failed'
  | 'expired'
  | 'cancelled'
  | 'requires_review'
  | 'refund_pending'
  | 'refunded'
export type FulfillmentStatus = 'not_started' | 'processing' | 'fulfilled' | 'failed' | 'reverted'

export interface PaymentPlanSnapshot {
  plan: PaidPlan
  planVersionId: string
  planName: string
  description: string
  highlights: string[]
  billingCycle: BillingCycle
  subtotal: number
  discountCode: string | null
  discountPercent: number
  discountAmount: number
  finalAmount: number
  currency: 'VND'
  termsVersion: string
}

export interface PaymentOrder {
  id: string
  invoiceNumber: string
  uid: string
  customerEmail: string
  provider: PaymentProvider
  environment: PaymentEnvironment
  status: PaymentStatus
  fulfillmentStatus: FulfillmentStatus
  snapshot: PaymentPlanSnapshot
  providerOrderId?: string
  providerTransactionId?: string
  createdAt: number
  expiresAt: number
  paidAt?: number
  fulfilledAt?: number
  cancelledAt?: number
  updatedAt: number
}

export interface PaymentTransaction {
  id: string
  orderId: string
  provider: PaymentProvider
  environment: PaymentEnvironment
  providerTransactionId: string
  amount: number
  currency: 'VND'
  paymentMethod: string
  occurredAt: number
  recordedAt: number
}

export interface PaymentEmailOutboxItem {
  id: string
  kind: 'payment_receipt'
  orderId: string
  uid: string
  to: string
  status: 'pending' | 'sending' | 'sent' | 'failed'
  attempts: number
  createdAt: number
  updatedAt: number
  nextAttemptAt?: number
  sentAt?: number
  lastError?: string
}

export const PAYMENT_ORDER_TTL_MS = 15 * 60_000
export const CURRENT_PAYMENT_TERMS_VERSION = 'payment-terms-2026-08-11'

export function isVndAmount(value: number) {
  return Number.isSafeInteger(value) && value >= 0 && value <= 100_000_000
}

export function assertPurchasableTransition(
  stored: Partial<AccountEntitlement> | null | undefined,
  uid: string,
  targetPlan: PaidPlan,
  now = Date.now(),
) {
  const current = resolveEntitlement(uid, stored, now)
  if (PLAN_RANK[current.plan] > PLAN_RANK[targetPlan]) {
    throw new Error('DOWNGRADE_NOT_ALLOWED')
  }
  return current
}

export function entitlementAfterPayment(
  uid: string,
  stored: Partial<AccountEntitlement> | null | undefined,
  order: Pick<PaymentOrder, 'id' | 'snapshot'>,
  paidAt: number,
): AccountEntitlement {
  const current = assertPurchasableTransition(stored, uid, order.snapshot.plan, paidAt)
  const keepsRemainingTime = current.expiresAt && current.expiresAt > paidAt
    && PLAN_RANK[current.plan] <= PLAN_RANK[order.snapshot.plan]
  const baseTime = keepsRemainingTime ? current.expiresAt! : paidAt

  return {
    uid,
    plan: order.snapshot.plan,
    billingCycle: order.snapshot.billingCycle,
    status: 'active',
    startsAt: paidAt,
    expiresAt: addBillingCycle(baseTime, order.snapshot.billingCycle),
    autoRenew: false,
    source: 'payment',
    sourceId: order.id,
    updatedAt: paidAt,
  }
}

export function parseProviderVndAmount(value: unknown): number | null {
  if (typeof value !== 'string' && typeof value !== 'number') return null
  const normalized = String(value).trim()
  if (!/^\d+(?:\.0{1,2})?$/.test(normalized)) return null
  const amount = Number(normalized)
  return isVndAmount(amount) ? amount : null
}

export function canMovePaymentStatus(from: PaymentStatus, to: PaymentStatus) {
  if (from === to) return true
  const allowed: Record<PaymentStatus, PaymentStatus[]> = {
    pending: ['paid', 'failed', 'expired', 'cancelled', 'requires_review'],
    requires_review: ['paid', 'failed', 'refunded'],
    paid: ['refund_pending'],
    refund_pending: ['paid', 'refunded'],
    refunded: [],
    failed: [],
    expired: ['requires_review'],
    cancelled: ['requires_review'],
  }
  return allowed[from].includes(to)
}
