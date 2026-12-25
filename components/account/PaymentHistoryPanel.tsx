'use client'

import { useEffect, useState } from 'react'
import Link from '@/components/AppLink'
import { Loader2, ReceiptText } from 'lucide-react'
import { useAuth } from '@/components/auth/AuthProvider'
import type { PaymentOrder } from '@/lib/payment'

const money = (value: number) => `${new Intl.NumberFormat('vi-VN').format(value)}đ`

export function PaymentHistoryPanel() {
  const { user } = useAuth()
  const [orders, setOrders] = useState<PaymentOrder[]>([])
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    if (!user) return
    let active = true
    void user.getIdToken().then((token) => fetch('/api/me/payment-orders?limit=10', { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' }))
      .then(async (response) => response.ok ? response.json() : Promise.reject(new Error('PAYMENT_HISTORY_FAILED')))
      .then((payload) => { if (active) setOrders(payload.orders || []) })
      .catch(() => undefined)
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [user])

  return <section className="rounded-2xl border border-white/10 bg-white/[0.035] p-5"><div className="flex items-center gap-3"><ReceiptText className="h-5 w-5 text-accent-soft" /><div><h2 className="font-semibold">Lịch sử thanh toán</h2><p className="mt-1 text-xs text-fg-muted">Giá và gói được giữ theo snapshot tại lúc tạo đơn.</p></div></div>{loading ? <div className="flex min-h-28 items-center justify-center"><Loader2 className="h-5 w-5 animate-spin text-accent" /></div> : orders.length ? <div className="mt-4 divide-y divide-white/[0.08]">{orders.map((order) => <Link key={order.id} href={`/payment/result?orderId=${encodeURIComponent(order.id)}`} className="grid grid-cols-1 gap-2 py-3 text-sm transition hover:bg-white/[0.025] sm:grid-cols-[1fr_auto_auto] sm:items-center sm:px-2"><span><strong>{order.snapshot.planName}</strong><span className="mt-1 block font-mono text-xs text-fg-muted">{order.invoiceNumber}</span></span><span className="font-semibold">{money(order.snapshot.finalAmount)}</span><span className={order.status === 'paid' ? 'text-ok' : order.status === 'requires_review' ? 'text-warn' : 'text-fg-muted'}>{order.status === 'paid' ? 'Đã trả' : order.status === 'pending' ? 'Đang chờ' : order.status === 'requires_review' ? 'Đối soát' : order.status === 'expired' ? 'Hết hạn' : order.status === 'cancelled' ? 'Đã hủy' : order.status}</span></Link>)}</div> : <p className="mt-4 text-sm text-fg-muted">Chưa có đơn thanh toán.</p>}</section>
}
