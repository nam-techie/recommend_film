'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { AlertTriangle, CreditCard, Loader2, MailCheck, RefreshCw, Search } from 'lucide-react'
import { AccessDenied, AdminLogin, AdminShell } from '@/components/admin/AdminShell'
import { useAdminStepUp } from '@/components/admin/AdminStepUpDialog'
import { useAdminReasonDialog } from '@/components/admin/AdminReasonDialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useAdminApi } from '@/hooks/useAdminApi'
import type { PaymentOrder, PaymentStatus } from '@/lib/payment'
import { cn } from '@/lib/utils'

const money = (value: number) => `${new Intl.NumberFormat('vi-VN').format(value)}đ`
const date = (value: number) => new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'medium' }).format(value)

function Status({ value }: { value: PaymentStatus }) {
  const label: Record<PaymentStatus, string> = { pending: 'Chờ thanh toán', paid: 'Đã thanh toán', failed: 'Thất bại', expired: 'Hết hạn', cancelled: 'Đã hủy', requires_review: 'Cần đối soát', refund_pending: 'Chờ hoàn', refunded: 'Đã hoàn' }
  const tone = value === 'paid' ? 'bg-ok/10 text-ok' : value === 'pending' ? 'bg-accent/10 text-accent-soft' : value === 'requires_review' ? 'bg-warn/10 text-warn' : 'bg-white/[0.06] text-fg-muted'
  return <span className={cn('rounded-full px-2.5 py-1 text-xs font-semibold', tone)}>{label[value]}</span>
}

export function OrdersAdminPage() {
  const { user, loading: authLoading, logout, request, denied } = useAdminApi()
  const { approve, dialog } = useAdminStepUp()
  const { askReason, reasonDialog } = useAdminReasonDialog()
  const [orders, setOrders] = useState<PaymentOrder[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState<'all' | PaymentStatus>('all')
  const [sending, setSending] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!user) return
    setLoading(true); setError(null)
    try { const data = await request<{ orders: PaymentOrder[] }>('/api/admin/payment-orders?limit=200'); setOrders(data.orders || []) }
    catch (nextError) { if (!denied) setError(nextError instanceof Error ? nextError.message : 'Không thể tải đơn.') }
    finally { setLoading(false) }
  }, [denied, request, user])
  useEffect(() => { if (user) void load() }, [load, user])

  const filtered = useMemo(() => orders.filter((order) => {
    const needle = query.trim().toLowerCase()
    return (status === 'all' || order.status === status) && (!needle || `${order.invoiceNumber} ${order.uid} ${order.customerEmail} ${order.providerTransactionId || ''}`.toLowerCase().includes(needle))
  }), [orders, query, status])
  const liveRevenue = useMemo(() => orders.filter((order) => order.environment === 'production' && order.status === 'paid' && order.fulfillmentStatus === 'fulfilled').reduce((sum, order) => sum + order.snapshot.finalAmount, 0), [orders])

  const resend = async (order: PaymentOrder) => {
    const reason = await askReason('Gửi lại biên nhận', `Đơn ${order.invoiceNumber}; thao tác được ghi audit.`, 'Khách hàng yêu cầu gửi lại biên nhận')
    if (!reason) return
    const body = { reason, confirmed: true }
    const approval = await approve({ action: 'payment_receipt_retry', targetId: order.id, payload: body, title: 'Gửi lại biên nhận', summary: `${order.invoiceNumber} · ${order.customerEmail} · ${reason}` })
    if (!approval) return
    setSending(order.id); setError(null)
    try { await request(`/api/admin/payment-orders/${encodeURIComponent(order.id)}/receipt`, { method: 'POST', headers: { 'X-Admin-Approval': approval.token }, body: approval.payloadJson }) }
    catch (nextError) { setError(nextError instanceof Error ? nextError.message : 'Không thể gửi lại email.') }
    finally { setSending(null) }
  }

  const handleLogout = () => { void logout().catch(() => undefined) }
  if (authLoading) return <div className="flex min-h-screen items-center justify-center bg-bg"><Loader2 className="h-7 w-7 animate-spin text-accent" /></div>
  if (!user) return <AdminLogin />
  if (denied) return <AccessDenied message="Tài khoản này không có quyền xem sổ thanh toán." onLogout={handleLogout} />

  return <AdminShell viewer={{ uid: user.uid, email: user.email }} refreshedAt={Date.now()} refreshing={loading} onRefresh={() => void load()} onLogout={handleLogout}><div className="px-4 py-7 sm:px-6 xl:px-8 xl:py-9"><div className="mx-auto max-w-shell">
    <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end"><div><div className="mb-3 flex items-center gap-2 text-eyebrow text-accent-soft"><CreditCard className="h-4 w-4" />Payment ledger</div><h1 className="text-title-1">Đơn hàng & thanh toán</h1><p className="mt-2 max-w-3xl text-sm leading-6 text-fg-secondary">Sổ chỉ đọc theo mặc định. Không có nút “đánh dấu đã trả”; giao dịch cần IPN hợp lệ hoặc quy trình đối soát riêng có MFA và audit.</p></div><Button variant="outline" onClick={() => void load()} disabled={loading}><RefreshCw className={cn('h-4 w-4', loading && 'animate-spin')} />Làm mới</Button></div>
    <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3"><div className="rounded-xl border border-white/[0.08] bg-surface-1 p-5"><p className="text-xs text-fg-muted">Doanh thu production đã xác nhận</p><p className="mt-2 font-display text-2xl font-bold">{money(liveRevenue)}</p></div><div className="rounded-xl border border-white/[0.08] bg-surface-1 p-5"><p className="text-xs text-fg-muted">Đơn cần đối soát</p><p className="mt-2 font-display text-2xl font-bold text-warn">{orders.filter((order) => order.status === 'requires_review').length}</p></div><div className="rounded-xl border border-white/[0.08] bg-surface-1 p-5"><p className="text-xs text-fg-muted">Sandbox (không tính doanh thu)</p><p className="mt-2 font-display text-2xl font-bold">{orders.filter((order) => order.environment === 'sandbox').length}</p></div></div>
    {error && <p role="alert" className="mt-5 rounded-xl border border-bad/25 bg-bad/10 p-3 text-sm text-bad">{error}</p>}
    <div className="mt-5 flex flex-col gap-3 rounded-xl border border-white/[0.08] bg-surface-1 p-4 sm:flex-row"><label className="relative flex-1"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-muted" /><Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Invoice, UID, email, mã giao dịch" className="pl-9" /></label><Select value={status} onValueChange={(value) => setStatus(value as typeof status)}><SelectTrigger aria-label="Trạng thái đơn hàng" className="sm:w-52"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">Tất cả trạng thái</SelectItem><SelectItem value="pending">Chờ thanh toán</SelectItem><SelectItem value="paid">Đã thanh toán</SelectItem><SelectItem value="requires_review">Cần đối soát</SelectItem><SelectItem value="expired">Hết hạn</SelectItem><SelectItem value="cancelled">Đã hủy</SelectItem><SelectItem value="refunded">Đã hoàn</SelectItem></SelectContent></Select></div>
    <div className="mt-4 overflow-hidden rounded-xl border border-white/[0.08] bg-surface-1"><div className="overflow-x-auto"><table className="min-w-full text-left text-sm"><thead className="border-b border-white/[0.08] text-xs text-fg-muted"><tr><th className="p-4">Đơn / khách</th><th className="p-4">Gói / tiền</th><th className="p-4">Provider</th><th className="p-4">Trạng thái</th><th className="p-4">Thời gian</th><th className="p-4">Biên nhận</th></tr></thead><tbody className="divide-y divide-white/[0.06]">{filtered.map((order) => <tr key={order.id} className={order.status === 'requires_review' ? 'bg-warn/[0.04]' : ''}><td className="p-4"><p className="font-mono font-semibold">{order.invoiceNumber}</p><p className="mt-1 max-w-56 truncate text-xs text-fg-muted">{order.customerEmail}</p><p className="mt-1 max-w-56 truncate font-mono text-xs text-fg-muted">{order.uid}</p></td><td className="p-4"><p className="font-semibold">{order.snapshot.planName}</p><p className="mt-1">{money(order.snapshot.finalAmount)}</p>{order.snapshot.discountCode && <p className="mt-1 text-xs text-ok">{order.snapshot.discountCode}: −{money(order.snapshot.discountAmount)}</p>}</td><td className="p-4"><p>{order.provider.toUpperCase()}</p><p className={cn('mt-1 text-xs', order.environment === 'sandbox' ? 'text-warn' : 'text-ok')}>{order.environment}</p><p className="mt-1 max-w-40 truncate font-mono text-xs text-fg-muted">{order.providerTransactionId || '—'}</p></td><td className="p-4"><Status value={order.status} />{order.status === 'requires_review' && <AlertTriangle className="mt-2 h-4 w-4 text-warn" />}</td><td className="p-4 text-xs text-fg-secondary">{date(order.createdAt)}{order.paidAt && <span className="mt-1 block text-ok">Trả: {date(order.paidAt)}</span>}</td><td className="p-4"><Button size="sm" variant="outline" disabled={order.status !== 'paid' || sending === order.id} onClick={() => void resend(order)}>{sending === order.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <MailCheck className="h-4 w-4" />}Gửi lại</Button></td></tr>)}</tbody></table></div>{!loading && !filtered.length && <div className="p-10 text-center text-sm text-fg-muted">Không có đơn phù hợp.</div>}</div>
  </div></div>{dialog}{reasonDialog}</AdminShell>
}

