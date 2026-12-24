import 'server-only'
import { getDatabase } from 'firebase-admin/database'
import { getFirebaseAdminApp } from './firebase-admin'
import { getUserEntitlement } from './monetization'
import { personalizationEnabled } from './personalization-features'
import { MonetizationError } from './monetization-error'
import { CLIENT_MONETIZATION_EVENTS, MONETIZATION_CONTEXTS, type MonetizationSignal } from '@/lib/monetization-events'
import type { PaymentOrder } from '@/lib/payment'
import type { AccountPlan } from '@/lib/plan-capability-types'

export async function recordMonetizationSignal(uid: string, raw: unknown) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new MonetizationError('EVENT_INPUT', 'Sự kiện không hợp lệ.')
  const value = raw as MonetizationSignal
  if (Object.keys(value).some(key => !['id', 'event', 'context'].includes(key)) || typeof value.id !== 'string' || !/^[a-f0-9-]{36}$/.test(value.id)
    || !CLIENT_MONETIZATION_EVENTS.includes(value.event) || !MONETIZATION_CONTEXTS.includes(value.context)) throw new MonetizationError('EVENT_INPUT', 'Sự kiện không hợp lệ.')
  if (!(await personalizationEnabled(uid))) return { accepted: false }
  const plan = (await getUserEntitlement(uid)).plan
  const now = Date.now(), dayStart = Math.floor(now / 86400000) * 86400000
  if (!(await personalizationEnabled(uid))) return { accepted: false }
  const ref = getDatabase(getFirebaseAdminApp()).ref(`analytics/monetizationSignals/${uid}`)
  type Stored = { event: MonetizationSignal['event']; context: MonetizationSignal['context']; plan: AccountPlan; createdAt: number }
  const result = await ref.transaction((stored: Record<string, Stored> | null) => {
    const rows = Object.fromEntries(Object.entries(stored || {}).filter(([, row]) => row && Number.isFinite(row.createdAt) && row.createdAt >= now - 30 * 86400000 && row.createdAt <= now))
    if (rows[value.id]) return rows
    if (Object.values(rows).filter(row => row.createdAt >= dayStart).length >= 200) return
    return { ...rows, [value.id]: { event: value.event, context: value.context, plan, createdAt: now } }
  }, undefined, false)
  return { accepted: result.committed }
}

// Read-model projections of authoritative records, not new payment event writes.
// These functions must only receive records loaded by a trusted server reader.
export function paymentFunnelEvents(order: PaymentOrder) {
  const events = [{ id: `checkout_started:${order.id}`, event: 'checkout_started' as 'checkout_started' | 'checkout_completed', plan: order.snapshot.plan, createdAt: order.createdAt }]
  if (order.environment === 'production' && order.status === 'paid' && order.fulfillmentStatus === 'fulfilled' && Number.isFinite(order.fulfilledAt)) {
    events.push({ id: `checkout_completed:${order.id}`, event: 'checkout_completed', plan: order.snapshot.plan, createdAt: order.fulfilledAt! })
  }
  return order.environment === 'production' ? events : []
}
export function planTransitionEvent(receiptId: string, before: AccountPlan, after: AccountPlan, createdAt: number) {
  const ranks = { normal: 0, premium: 1, ultra: 2 }
  if (before === after || !Number.isFinite(createdAt)) return null
  return { id: `plan_transition:${receiptId}`, event: ranks[after] > ranks[before] ? 'plan_upgraded' as const : 'plan_downgraded' as const, before, after, createdAt }
}
