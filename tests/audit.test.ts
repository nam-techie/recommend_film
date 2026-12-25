import { describe, expect, it } from 'vitest'
import { auditPresentation, normalizeAuditEvent } from '@/lib/audit'
import { TRANSACTIONAL_EMAIL_RETRY_DELAYS } from '@/lib/transactional-email'

describe('audit event normalization and presentation', () => {
  it('fills safe defaults for legacy audit records', () => {
    const event = normalizeAuditEvent({ id: 'old-1', action: 'discount_code_created', actorUid: 'admin', createdAt: 123 })
    expect(event).toMatchObject({ id: 'old-1', category: 'discount', severity: 'success', status: 'succeeded', actorType: 'admin' })
    expect(event.reason).toBeTruthy()
  })

  it.each([
    ['payment_fulfilled', 'payment', 'success', '/admin/orders'],
    ['payment_requires_review', 'payment', 'warning', '/admin/orders'],
    ['user_disabled', 'security', 'warning', '/admin/users'],
    ['transactional_email_failed', 'email', 'error', '/admin/audit?category=email&status=failed'],
  ] as const)('maps %s to notification metadata', (action, category, severity, href) => {
    const event = normalizeAuditEvent({ action, status: 'succeeded' })
    expect(auditPresentation(event)).toMatchObject({ category, severity, href })
  })

  it('always promotes failed operations to error severity', () => {
    const event = normalizeAuditEvent({ action: 'plan_version_created', status: 'failed', severity: 'info' })
    expect(auditPresentation(event).severity).toBe('error')
  })
})

describe('transactional email retry policy', () => {
  it('uses the required five-attempt backoff schedule', () => {
    expect(TRANSACTIONAL_EMAIL_RETRY_DELAYS).toEqual([60_000, 300_000, 1_800_000, 7_200_000, 43_200_000])
  })
})
