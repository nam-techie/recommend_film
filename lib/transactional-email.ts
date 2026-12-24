export type TransactionalEmailKind =
  | 'discount_redeemed'
  | 'entitlement_changed'
  | 'account_disabled'
  | 'account_enabled'
  | 'sessions_revoked'
  | 'payment_requires_review'
  | 'payment_refund_pending'
  | 'payment_refunded'

export interface TransactionalEmailOutboxItem {
  id: string
  eventId: string
  kind: TransactionalEmailKind
  uid: string
  to: string | null
  status: 'pending' | 'sending' | 'sent' | 'failed' | 'skipped'
  attempts: number
  nextAttemptAt: number
  payload: Record<string, string | number | boolean | null | undefined>
  createdAt: number
  updatedAt: number
  sentAt?: number
  lastError?: string
  skipReason?: 'no_email' | 'unverified'
}

export const TRANSACTIONAL_EMAIL_RETRY_DELAYS = [60_000, 5 * 60_000, 30 * 60_000, 2 * 60 * 60_000, 12 * 60 * 60_000] as const
