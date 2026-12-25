import { describe, expect, it } from 'vitest'
import {
  canMovePaymentStatus,
  entitlementAfterPayment,
  parseProviderVndAmount,
  type PaymentOrder,
} from '@/lib/payment'
import type { AccountEntitlement } from '@/lib/monetization'

const paidAt = Date.UTC(2026, 7, 11, 10)

function order(plan: 'premium' | 'ultra', cycle: 'monthly' | 'annual' = 'monthly'): Pick<PaymentOrder, 'id' | 'snapshot'> {
  return {
    id: 'order-1',
    snapshot: {
      plan,
      planVersionId: 'v1',
      planName: plan === 'ultra' ? 'CinePass Ultra' : 'CinePass Plus',
      description: 'Plan',
      highlights: [],
      billingCycle: cycle,
      subtotal: 69_000,
      discountCode: null,
      discountPercent: 0,
      discountAmount: 0,
      finalAmount: 69_000,
      currency: 'VND',
      termsVersion: 'terms-v1',
    },
  }
}

function entitlement(plan: 'premium' | 'ultra', expiresAt: number): AccountEntitlement {
  return {
    uid: 'user-1', plan, billingCycle: 'monthly', status: 'active', startsAt: paidAt - 1_000,
    expiresAt, autoRenew: false, source: 'payment', sourceId: 'old-order', updatedAt: paidAt - 1_000,
  }
}

describe('payment money parsing', () => {
  it('accepts exact integer VND representations only', () => {
    expect(parseProviderVndAmount('69000')).toBe(69_000)
    expect(parseProviderVndAmount('69000.00')).toBe(69_000)
    expect(parseProviderVndAmount(69_000)).toBe(69_000)
    expect(parseProviderVndAmount('69000.50')).toBeNull()
    expect(parseProviderVndAmount('69,000')).toBeNull()
    expect(parseProviderVndAmount(-1)).toBeNull()
  })
})

describe('payment fulfillment policy', () => {
  it('extends the same plan from its current expiry', () => {
    const oldExpiry = Date.UTC(2026, 7, 20, 10)
    const result = entitlementAfterPayment('user-1', entitlement('premium', oldExpiry), order('premium'), paidAt)
    expect(result.expiresAt).toBe(Date.UTC(2026, 8, 20, 10))
    expect(result.sourceId).toBe('order-1')
    expect(result.autoRenew).toBe(false)
  })

  it('upgrades immediately while retaining remaining paid time', () => {
    const oldExpiry = Date.UTC(2026, 7, 20, 10)
    const result = entitlementAfterPayment('user-1', entitlement('premium', oldExpiry), order('ultra'), paidAt)
    expect(result.plan).toBe('ultra')
    expect(result.startsAt).toBe(paidAt)
    expect(result.expiresAt).toBe(Date.UTC(2026, 8, 20, 10))
  })

  it('blocks an active downgrade', () => {
    const oldExpiry = Date.UTC(2026, 7, 20, 10)
    expect(() => entitlementAfterPayment('user-1', entitlement('ultra', oldExpiry), order('premium'), paidAt)).toThrow('DOWNGRADE_NOT_ALLOWED')
  })
})

describe('payment state machine', () => {
  it('does not allow terminal orders to become paid', () => {
    expect(canMovePaymentStatus('pending', 'paid')).toBe(true)
    expect(canMovePaymentStatus('expired', 'paid')).toBe(false)
    expect(canMovePaymentStatus('refunded', 'paid')).toBe(false)
    expect(canMovePaymentStatus('paid', 'refund_pending')).toBe(true)
  })
})
