import 'server-only'

import { getAuth } from 'firebase-admin/auth'
import { getDatabase } from 'firebase-admin/database'
import type { PaymentEmailOutboxItem, PaymentOrder } from '@/lib/payment'
import { TRANSACTIONAL_EMAIL_RETRY_DELAYS, type TransactionalEmailOutboxItem } from '@/lib/transactional-email'
import { getFirebaseAdminApp } from '@/lib/server/firebase-admin'
import { MonetizationError } from '@/lib/server/monetization-error'
import { recordAuditEvent } from '@/lib/server/audit'

function database() { return getDatabase(getFirebaseAdminApp()) }

function escapeHtml(value: string) {
  return value.replace(/[&<>'"]/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[character]!)
}

function money(value: number) {
  return `${new Intl.NumberFormat('vi-VN').format(value)}đ`
}

function vnDate(value?: number) {
  if (!value) return '—'
  return new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'medium', timeStyle: 'medium' }).format(value)
}

async function sendResend(input: { to: string; subject: string; html: string; idempotencyKey: string }) {
  const apiKey = process.env.RESEND_API_KEY?.trim()
  const from = (process.env.PAYMENT_RECEIPT_FROM || process.env.RESEND_FROM || '').trim()
  if (!apiKey || !from) throw new MonetizationError('EMAIL_NOT_CONFIGURED', 'Thiếu RESEND_API_KEY hoặc PAYMENT_RECEIPT_FROM.', 503)
  const supportEmail = (process.env.PAYMENT_SUPPORT_EMAIL || process.env.RESEND_REPLY_TO || '').trim()
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json', 'Idempotency-Key': input.idempotencyKey },
    body: JSON.stringify({ from, to: [input.to], subject: input.subject, html: input.html, ...(supportEmail ? { reply_to: supportEmail } : {}) }),
  })
  if (!response.ok) throw new Error(`RESEND_${response.status}`)
}

async function sendReceipt(order: PaymentOrder) {
  const supportEmail = (process.env.PAYMENT_SUPPORT_EMAIL || process.env.RESEND_REPLY_TO || '').trim()
  const subject = `[CineMind] Biên nhận ${order.invoiceNumber} · ${money(order.snapshot.finalAmount)}`
  const html = `<!doctype html><html><body style="font-family:Arial,sans-serif;color:#171717;line-height:1.6"><div style="max-width:620px;margin:auto;padding:28px"><h1 style="font-size:24px">Thanh toán thành công</h1><p>Cảm ơn bạn. CineMind đã đối chiếu giao dịch và kích hoạt gói.</p><table style="width:100%;border-collapse:collapse"><tr><td style="padding:8px;border-bottom:1px solid #eee">Mã đơn</td><td style="padding:8px;border-bottom:1px solid #eee;text-align:right"><strong>${escapeHtml(order.invoiceNumber)}</strong></td></tr><tr><td style="padding:8px;border-bottom:1px solid #eee">Gói</td><td style="padding:8px;border-bottom:1px solid #eee;text-align:right">${escapeHtml(order.snapshot.planName)} · ${order.snapshot.billingCycle === 'annual' ? '1 năm' : '1 tháng'}</td></tr><tr><td style="padding:8px;border-bottom:1px solid #eee">Tạm tính</td><td style="padding:8px;border-bottom:1px solid #eee;text-align:right">${money(order.snapshot.subtotal)}</td></tr><tr><td style="padding:8px;border-bottom:1px solid #eee">Giảm giá</td><td style="padding:8px;border-bottom:1px solid #eee;text-align:right">−${money(order.snapshot.discountAmount)}</td></tr><tr><td style="padding:8px;border-bottom:1px solid #eee"><strong>Đã thanh toán</strong></td><td style="padding:8px;border-bottom:1px solid #eee;text-align:right"><strong>${money(order.snapshot.finalAmount)}</strong></td></tr><tr><td style="padding:8px;border-bottom:1px solid #eee">Nhà cung cấp</td><td style="padding:8px;border-bottom:1px solid #eee;text-align:right">${order.provider === 'sepay' ? 'SePay / VietQR' : 'VNPAY'} · ${escapeHtml(order.providerTransactionId || '—')}</td></tr><tr><td style="padding:8px;border-bottom:1px solid #eee">Thời gian</td><td style="padding:8px;border-bottom:1px solid #eee;text-align:right">${vnDate(order.paidAt)}</td></tr></table><p style="margin-top:22px"><strong>Không tự động gia hạn.</strong> Đây là gói trả trước một lần.</p>${supportEmail ? `<p>Cần hỗ trợ hoặc hoàn tiền do giao dịch lỗi/trùng? Liên hệ <a href="mailto:${escapeHtml(supportEmail)}">${escapeHtml(supportEmail)}</a> và cung cấp mã đơn.</p>` : ''}<p style="font-size:12px;color:#666">Email giao dịch được gửi tới địa chỉ đã xác minh. Không trả lời email này nếu địa chỉ gửi không hỗ trợ phản hồi.</p></div></body></html>`
  await sendResend({ to: order.customerEmail, subject, html, idempotencyKey: `payment-receipt-${order.id}` })
}

function transactionalCopy(item: TransactionalEmailOutboxItem) {
  const p = item.payload
  const reason = p.reason ? `<p><strong>Lý do:</strong> ${escapeHtml(String(p.reason))}</p>` : ''
  const expires = p.expiresAt ? `<p><strong>Hiệu lực đến:</strong> ${vnDate(Number(p.expiresAt))}</p>` : ''
  const plan = p.planName || p.plan ? `<p><strong>Gói:</strong> ${escapeHtml(String(p.planName || p.plan))}</p>` : ''
  const code = p.code ? `<p><strong>Mã:</strong> ${escapeHtml(String(p.code))}</p>` : ''
  const copies: Record<TransactionalEmailOutboxItem['kind'], { subject: string; heading: string; body: string }> = {
    discount_redeemed: { subject: '[CineMind] Kích hoạt gói bằng mã giảm giá thành công', heading: 'Mã giảm giá đã được áp dụng', body: 'CineMind đã kích hoạt quyền lợi gói cho tài khoản của bạn.' },
    entitlement_changed: { subject: '[CineMind] Gói tài khoản đã được cập nhật', heading: 'Thay đổi gói tài khoản', body: 'Quản trị viên đã cập nhật quyền lợi CinePass của bạn.' },
    account_disabled: { subject: '[CineMind] Tài khoản đã bị khóa', heading: 'Tài khoản bị khóa', body: 'Quyền đăng nhập của tài khoản đã bị tạm khóa. Nếu bạn cho rằng đây là nhầm lẫn, hãy liên hệ hỗ trợ.' },
    account_enabled: { subject: '[CineMind] Tài khoản đã được mở khóa', heading: 'Tài khoản được mở khóa', body: 'Bạn có thể đăng nhập và tiếp tục sử dụng CineMind.' },
    sessions_revoked: { subject: '[CineMind] Các phiên đăng nhập đã bị thu hồi', heading: 'Cảnh báo bảo mật', body: 'Tất cả refresh token và phiên đang hoạt động của tài khoản đã bị thu hồi.' },
    payment_requires_review: { subject: '[CineMind] Giao dịch đang được đối soát', heading: 'Thanh toán cần kiểm tra', body: 'CineMind đã nhận tín hiệu giao dịch nhưng chưa thể xác nhận kích hoạt gói. Không cần thanh toán lại cho tới khi có kết quả.' },
    payment_refund_pending: { subject: '[CineMind] Yêu cầu hoàn tiền đang xử lý', heading: 'Đang xử lý hoàn tiền', body: 'Yêu cầu hoàn tiền của bạn đã được ghi nhận.' },
    payment_refunded: { subject: '[CineMind] Hoàn tiền đã hoàn tất', heading: 'Đã hoàn tiền', body: 'CineMind đã hoàn tất xử lý hoàn tiền. Thời gian tiền về phụ thuộc ngân hàng.' },
  }
  const copy = copies[item.kind]
  const html = `<!doctype html><html><body style="font-family:Arial,sans-serif;color:#171717;line-height:1.6"><div style="max-width:620px;margin:auto;padding:28px"><h1 style="font-size:24px">${copy.heading}</h1><p>${copy.body}</p>${plan}${code}${expires}${reason}<p style="margin-top:24px;font-size:12px;color:#666">Đây là email giao dịch hoặc bảo mật bắt buộc gửi tới địa chỉ đã xác minh của tài khoản.</p></div></body></html>`
  return { subject: copy.subject, html }
}

export async function processPaymentEmailOutbox(limit = 20, onlyOrderId?: string) {
  const root = database().ref('monetization')
  const snapshot = onlyOrderId
    ? await root.child(`paymentEmailOutbox/${onlyOrderId}`).get()
    : await root.child('paymentEmailOutbox').orderByChild('status').equalTo('pending').limitToFirst(Math.min(Math.max(limit, 1), 50)).get()
  const items: PaymentEmailOutboxItem[] = onlyOrderId
    ? (snapshot.exists() ? [snapshot.val() as PaymentEmailOutboxItem] : [])
    : Object.values((snapshot.val() || {}) as Record<string, PaymentEmailOutboxItem>)
  let sent = 0
  let failed = 0
  for (const item of items) {
    if (item.status === 'sent' || item.attempts >= 5 || (item.nextAttemptAt || 0) > Date.now()) continue
    const itemRef = root.child(`paymentEmailOutbox/${item.id}`)
    const now = Date.now()
    const claim = await itemRef.transaction((current: PaymentEmailOutboxItem | null) => {
      if (!current || current.status === 'sent' || current.status === 'sending' || current.attempts >= 5) return
      return { ...current, status: 'sending', attempts: current.attempts + 1, updatedAt: now }
    }, undefined, false)
    if (!claim.committed) continue
    try {
      const orderSnapshot = await root.child(`paymentOrders/${item.orderId}`).get()
      if (!orderSnapshot.exists()) throw new Error('ORDER_NOT_FOUND')
      const order = orderSnapshot.val() as PaymentOrder
      if (order.status !== 'paid' || order.fulfillmentStatus !== 'fulfilled') throw new Error('ORDER_NOT_FULFILLED')
      await sendReceipt(order)
      await itemRef.update({ status: 'sent', sentAt: Date.now(), updatedAt: Date.now(), lastError: null })
      sent += 1
    } catch (error) {
      const attempts = item.attempts + 1
      const terminal = attempts >= 5
      await itemRef.update({ status: terminal ? 'failed' : 'pending', nextAttemptAt: terminal ? null : Date.now() + TRANSACTIONAL_EMAIL_RETRY_DELAYS[Math.min(attempts - 1, TRANSACTIONAL_EMAIL_RETRY_DELAYS.length - 1)], updatedAt: Date.now(), lastError: error instanceof Error ? error.message.slice(0, 120) : 'UNKNOWN' })
      if (terminal) await recordAuditEvent({ id: `email-failed:${item.id}`, action: 'transactional_email_failed', status: 'failed', actorUid: 'system', actorType: 'system', targetUid: item.uid, targetId: item.orderId, reason: 'Biên nhận thanh toán không gửi được sau 5 lần thử.', errorCode: error instanceof Error ? error.message.slice(0, 80) : 'UNKNOWN', completedAt: Date.now(), idempotencyKey: `email-failed:${item.id}` }).catch(() => undefined)
      failed += 1
    }
  }
  return { processed: sent + failed, sent, failed }
}

export async function processTransactionalEmailOutbox(limit = 20, onlyEventId?: string) {
  const root = database().ref('monetization/transactionalEmailOutbox')
  const snapshot = onlyEventId ? await root.child(onlyEventId).get() : await root.orderByChild('status').equalTo('pending').limitToFirst(Math.min(Math.max(limit, 1), 50)).get()
  const items = onlyEventId ? (snapshot.exists() ? [snapshot.val() as TransactionalEmailOutboxItem] : []) : Object.values((snapshot.val() || {}) as Record<string, TransactionalEmailOutboxItem>)
  let sent = 0
  let failed = 0
  for (const item of items) {
    if (item.status === 'sent' || item.status === 'skipped' || item.attempts >= 5 || item.nextAttemptAt > Date.now()) continue
    const ref = root.child(item.id)
    const now = Date.now()
    const claim = await ref.transaction((current: TransactionalEmailOutboxItem | null) => {
      if (!current) return current // cold cache
      if (current.status === 'sent' || current.status === 'sending' || current.status === 'skipped' || current.attempts >= 5 || current.nextAttemptAt > now) return
      return { ...current, status: 'sending', attempts: current.attempts + 1, updatedAt: now }
    }, undefined, false)
    if (!claim.committed || !claim.snapshot.exists()) continue
    const claimed = claim.snapshot.val() as TransactionalEmailOutboxItem
    try {
      let to = claimed.to
      if (!to) {
        const identity = await getAuth(getFirebaseAdminApp()).getUser(claimed.uid)
        if (!identity.email || !identity.emailVerified) {
          await ref.update({ status: 'skipped', skipReason: identity.email ? 'unverified' : 'no_email', updatedAt: Date.now() })
          continue
        }
        to = identity.email
        await ref.update({ to, updatedAt: Date.now() })
      }
      const copy = transactionalCopy(claimed)
      await sendResend({ to, ...copy, idempotencyKey: `cinemind-event-${claimed.eventId}-${claimed.kind}` })
      await ref.update({ status: 'sent', sentAt: Date.now(), updatedAt: Date.now(), lastError: null })
      sent += 1
    } catch (error) {
      const terminal = claimed.attempts >= 5
      await ref.update({
        status: terminal ? 'failed' : 'pending',
        nextAttemptAt: terminal ? claimed.nextAttemptAt : Date.now() + TRANSACTIONAL_EMAIL_RETRY_DELAYS[Math.min(claimed.attempts - 1, TRANSACTIONAL_EMAIL_RETRY_DELAYS.length - 1)],
        updatedAt: Date.now(),
        lastError: error instanceof Error ? error.message.slice(0, 120) : 'UNKNOWN',
      })
      if (terminal) await recordAuditEvent({ id: `email-failed:${claimed.eventId}`, action: 'transactional_email_failed', status: 'failed', actorUid: 'system', actorType: 'system', targetUid: claimed.uid, targetId: claimed.eventId, reason: 'Email giao dịch không gửi được sau 5 lần thử.', errorCode: error instanceof Error ? error.message.slice(0, 80) : 'UNKNOWN', completedAt: Date.now(), idempotencyKey: `email-failed:${claimed.eventId}` }).catch(() => undefined)
      failed += 1
    }
  }
  return { processed: sent + failed, sent, failed }
}

export async function retryTransactionalEmail(eventId: string) {
  const ref = database().ref(`monetization/transactionalEmailOutbox/${eventId}`)
  const snapshot = await ref.get()
  if (!snapshot.exists()) throw new MonetizationError('EMAIL_NOT_FOUND', 'Không tìm thấy email giao dịch.', 404)
  const item = snapshot.val() as TransactionalEmailOutboxItem
  if (item.status === 'sent' || item.status === 'skipped') return { processed: 0, sent: 0, failed: 0 }
  await ref.update({ status: 'pending', attempts: 0, nextAttemptAt: Date.now(), updatedAt: Date.now(), lastError: null })
  return processTransactionalEmailOutbox(1, eventId)
}

export async function retryPaymentReceipt(orderId: string) {
  const ref = database().ref(`monetization/paymentEmailOutbox/${orderId}`)
  const snapshot = await ref.get()
  if (!snapshot.exists()) throw new MonetizationError('RECEIPT_NOT_FOUND', 'Không tìm thấy email biên nhận.', 404)
  const item = snapshot.val() as PaymentEmailOutboxItem
  if (item.status === 'sent') return { processed: 0, sent: 0, failed: 0 }
  await ref.update({ status: 'pending', updatedAt: Date.now(), lastError: null })
  return processPaymentEmailOutbox(1, orderId)
}
