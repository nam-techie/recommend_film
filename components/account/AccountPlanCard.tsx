'use client'

import Link from '@/components/AppLink'
import { useState } from 'react'
import { Check, Crown, Loader2, RefreshCw, Sparkles, Zap } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useEntitlement } from '@/hooks/useEntitlement'
import { PLAN_DEFINITIONS } from '@/lib/monetization'
import { getPlanHighlights } from '@/lib/plan-presentation'
import { cn } from '@/lib/utils'

const icons = { normal: Sparkles, premium: Zap, ultra: Crown }
const sourceLabels = { default: '', discount: 'Nhận bằng mã vé', payment: 'Đã thanh toán', admin_gift: 'Được admin tặng', github_star: 'Quà gắn sao GitHub' }

export function AccountPlanCard() {
  const { entitlement, loading, error, refresh } = useEntitlement()
  const [refreshing, setRefreshing] = useState(false)
  if (loading && !entitlement) return <div className="flex min-h-28 items-center justify-center rounded-lg border border-border bg-surface-1"><Loader2 className="h-5 w-5 animate-spin text-accent" aria-label="Đang tải gói" /></div>
  const plan = entitlement?.plan || 'normal'
  const Icon = icons[plan]
  const expiry = entitlement?.expiresAt && plan !== 'normal'
    ? `Dùng đến ${new Intl.DateTimeFormat('vi-VN', { dateStyle: 'long' }).format(entitlement.expiresAt)}`
    : entitlement?.status === 'expired' ? 'Gói cũ đã hết hạn, bạn đang dùng bản miễn phí' : entitlement?.status === 'cancelled' ? 'Gói cũ đã hủy, bạn đang dùng bản miễn phí' : 'Miễn phí'

  return (
    <section aria-label="Gói đang dùng" className={cn('rounded-lg border bg-surface-1 p-5 sm:p-6', plan === 'ultra' ? 'border-rating/40' : 'border-border')}>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
        <Icon className={cn('h-8 w-8 shrink-0', plan === 'ultra' ? 'text-rating' : 'text-accent-soft')} aria-hidden />
        <div className="min-w-48 flex-1">
          <h2 className="font-display text-xl font-bold text-fg">{PLAN_DEFINITIONS[plan].name}</h2>
          <p className="mt-0.5 text-sm text-fg-secondary">{[expiry, sourceLabels[entitlement?.source || 'default']].filter(Boolean).join('. ')}.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="icon" variant="ghost" aria-label="Tải lại gói" title="Tải lại" onClick={() => { setRefreshing(true); void refresh().finally(() => setRefreshing(false)) }} disabled={refreshing} className="h-11 w-11"><RefreshCw className={cn('h-4 w-4', refreshing && 'animate-spin')} aria-hidden /></Button>
          <Button asChild variant="outline" className="h-11"><Link href="/redeem">Nhập mã vé</Link></Button>
          <Button asChild variant={plan === 'ultra' ? 'outline' : 'default'} className="h-11"><Link href="/pricing">{plan === 'ultra' ? 'So sánh các gói' : 'Xem Ultra'}</Link></Button>
        </div>
      </div>
      <ul className="mt-5 grid grid-cols-1 gap-x-8 gap-y-2 border-t border-border pt-5 text-sm text-fg-secondary sm:grid-cols-2">
        {getPlanHighlights(plan).map((benefit) => <li key={benefit} className="flex gap-2.5"><Check className="mt-0.5 h-4 w-4 shrink-0 text-ok" aria-hidden />{benefit}</li>)}
      </ul>
      {error && <p role="alert" className="mt-4 text-sm text-bad">{error}</p>}
    </section>
  )
}
