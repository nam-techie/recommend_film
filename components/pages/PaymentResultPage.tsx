'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from '@/components/AppLink'
import { useRouter, useSearchParams } from 'next/navigation'
import { AlertTriangle, CheckCircle2, Clock3, Loader2, ReceiptText, XCircle } from 'lucide-react'
import { useAuth } from '@/components/auth/AuthProvider'
import { Button } from '@/components/ui/button'
import type { PaymentOrder } from '@/lib/payment'

const money = (value: number) => `${new Intl.NumberFormat('vi-VN').format(value)}đ`

export function PaymentResultPage() {
  const router = useRouter()
  const params = useSearchParams()
  const orderId = params.get('orderId') || ''
  const returnStatus = params.get('returnStatus')
  const { user, loading: authLoading } = useAuth()
  const [order, setOrder] = useState<PaymentOrder | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    if (!user || !orderId) return
    try {
      const token = await user.getIdToken()
      const response = await fetch(`/api/payments/orders/${encodeURIComponent(orderId)}`, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' })
      const payload = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(payload.error || 'Không thể kiểm tra đơn thanh toán.')
      setOrder(payload.order)
      setError(null)
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : 'Không thể kiểm tra đơn thanh toán.')
    } finally { setLoading(false) }
  }, [orderId, user])

  useEffect(() => { void load() }, [load])
  useEffect(() => {
    if (!order || order.status !== 'pending') return
    const timer = window.setInterval(() => void load(), 3_000)
    return () => window.clearInterval(timer)
  }, [load, order])
  useEffect(() => {
    if (!order || order.status !== 'paid' || order.fulfillmentStatus !== 'fulfilled') return
    const timer = window.setTimeout(() => {
      router.replace(`/account?upgrade=success&orderId=${encodeURIComponent(order.id)}`)
    }, 2_000)
    return () => window.clearTimeout(timer)
  }, [order, router])

  if (authLoading || loading) return <main className="flex min-h-screen items-center justify-center bg-bg"><Loader2 className="h-7 w-7 animate-spin text-accent" /></main>
  if (!user) return <main className="flex min-h-screen items-center justify-center bg-bg px-4"><div className="max-w-md rounded-2xl border border-white/[0.08] bg-surface-1 p-7 text-center"><h1 className="text-title-2">Đăng nhập để xem kết quả</h1><Button asChild className="mt-5"><Link href={`/login?returnUrl=${encodeURIComponent(`/payment/result?orderId=${orderId}`)}`}>Đăng nhập</Link></Button></div></main>
  if (error || !order) return <main className="flex min-h-screen items-center justify-center bg-bg px-4"><div className="max-w-md rounded-2xl border border-bad/25 bg-surface-1 p-7 text-center"><XCircle className="mx-auto h-9 w-9 text-bad" /><h1 className="mt-4 text-title-2">Chưa đọc được đơn</h1><p className="mt-3 text-sm text-fg-secondary">{error || 'Mã đơn không hợp lệ.'}</p><Button onClick={() => void load()} className="mt-5">Thử lại</Button></div></main>

  const paid = order.status === 'paid' && order.fulfillmentStatus === 'fulfilled'
  const pending = order.status === 'pending'
  const review = order.status === 'requires_review'
  const Icon = paid ? CheckCircle2 : pending ? Clock3 : review ? AlertTriangle : XCircle
  const tone = paid ? 'text-ok' : pending ? 'text-accent-soft' : review ? 'text-warn' : 'text-bad'
  return <main className="min-h-screen bg-bg px-4 py-12"><div className="mx-auto max-w-2xl rounded-2xl border border-white/[0.08] bg-surface-1 p-6 shadow-card sm:p-9">
    <Icon className={`h-11 w-11 ${tone} ${pending ? 'animate-pulse' : ''}`} />
    <h1 className="mt-5 font-display text-3xl font-bold">{paid ? 'Thanh toán thành công' : pending ? 'Đang chờ ngân hàng xác nhận' : review ? 'Đơn cần được đối soát' : 'Thanh toán chưa hoàn tất'}</h1>
    <p className="mt-3 text-sm leading-6 text-fg-secondary">{paid ? 'Gói đã được kích hoạt. Biên nhận sẽ được gửi tới email đã xác minh. Đang chuyển bạn về trang tài khoản…' : pending ? 'Trang này tự kiểm tra mỗi 3 giây. Việc SePay chuyển bạn về đây không tự động đồng nghĩa đã trả tiền.' : review ? 'Chúng tôi đã giữ bằng chứng giao dịch để quản trị viên kiểm tra; không cần thanh toán lại.' : 'Đơn đã hết hạn, bị hủy hoặc thất bại. Tài khoản chưa bị trừ quyền lợi.'}</p>
    {returnStatus && pending && <p className="mt-3 rounded-lg border border-warn/20 bg-warn/10 p-3 text-xs text-warn">Trình duyệt báo “{returnStatus}”, nhưng hệ thống vẫn chờ IPN đã xác thực từ SePay.</p>}
    <dl className="mt-7 divide-y divide-white/[0.08] rounded-xl border border-white/[0.08] bg-bg/40 px-4 text-sm">
      <div className="flex justify-between gap-4 py-3"><dt className="text-fg-muted">Mã đơn</dt><dd className="font-mono text-right">{order.invoiceNumber}</dd></div>
      <div className="flex justify-between gap-4 py-3"><dt className="text-fg-muted">Gói</dt><dd className="text-right font-semibold">{order.snapshot.planName} · {order.snapshot.billingCycle === 'annual' ? '1 năm' : '1 tháng'}</dd></div>
      <div className="flex justify-between gap-4 py-3"><dt className="text-fg-muted">Tạm tính</dt><dd>{money(order.snapshot.subtotal)}</dd></div>
      {order.snapshot.discountCode && <div className="flex justify-between gap-4 py-3 text-ok"><dt>Mã {order.snapshot.discountCode}</dt><dd>−{money(order.snapshot.discountAmount)}</dd></div>}
      <div className="flex justify-between gap-4 py-3 text-base font-bold"><dt>Đã yêu cầu thanh toán</dt><dd>{money(order.snapshot.finalAmount)}</dd></div>
      <div className="flex justify-between gap-4 py-3"><dt className="text-fg-muted">Phương thức</dt><dd>{order.provider === 'sepay' ? 'SePay · VietQR' : 'VNPAY'} · {order.environment === 'sandbox' ? 'Sandbox' : 'Thật'}</dd></div>
      <div className="flex justify-between gap-4 py-3"><dt className="text-fg-muted">Gia hạn</dt><dd>Không tự động gia hạn</dd></div>
    </dl>
    <div className="mt-7 flex flex-col gap-3 sm:flex-row"><Button asChild className="flex-1"><Link href="/account"><ReceiptText className="h-4 w-4" />Mở tài khoản</Link></Button><Button asChild variant="outline" className="flex-1"><Link href="/pricing">Xem bảng giá</Link></Button></div>
  </div></main>
}
