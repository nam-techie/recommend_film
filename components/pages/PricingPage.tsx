'use client'

import { useEffect, useState } from 'react'
import Image from 'next/image'
import { Armchair, Check, ChevronDown, Crown, Sparkles, Ticket, Zap } from 'lucide-react'
import Link from '@/components/AppLink'
import { ThemeSwatches } from '@/components/appearance/ThemeSwatches'
import { MonetizationLink } from '@/components/monetization/MonetizationLink'
import PixelCard from '@/components/effects/PixelCard'
import { Button } from '@/components/ui/button'
import { useAppearance } from '@/hooks/useAppearance'
import { useMonetizationSignal } from '@/hooks/useMonetizationSignal'
import { usePlanCatalog } from '@/hooks/usePlanCatalog'
import { paintTheme } from '@/lib/appearance'
import { CINEMA_THEME_IDS, type CinemaThemeId } from '@/lib/cinema-themes'
import type { AccountPlan, BillingCycle } from '@/lib/monetization'
import { getPlanHighlights, PLAN_POSITIONING } from '@/lib/plan-presentation'
import { cn } from '@/lib/utils'

const formatCurrency = (value: number) => value === 0 ? 'Miễn phí' : `${new Intl.NumberFormat('vi-VN').format(value)}đ`
const planIcons = { normal: Sparkles, premium: Zap, ultra: Crown }
const planIds: AccountPlan[] = ['normal', 'premium', 'ultra']
const SHOWN = 5
// Canvas cannot read CSS variables: silver, the accent family, and gold for Ultra.
const pixels: Record<AccountPlan, string[]> = { normal: ['#3b4358', '#56607a', '#8b96b3'], premium: ['#5b2d86', '#8b3fc4', '#d948ef'], ultra: ['#6b4a12', '#b07a1c', '#fbbf24'] }

export function PricingPage() {
  const signal = useMonetizationSignal()
  useEffect(() => {
    const viewed = () => signal('pricing_viewed', 'pricing')
    viewed()
    document.addEventListener('visibilitychange', viewed)
    return () => document.removeEventListener('visibilitychange', viewed)
  }, [signal])
  const [cycle, setCycle] = useState<BillingCycle>('monthly')
  const { plans, loading, error } = usePlanCatalog()

  // Anyone may try the colours here; leaving the page puts their own back.
  const { theme } = useAppearance()
  const [tried, setTried] = useState<CinemaThemeId | null>(null)
  useEffect(() => { if (!tried) return; paintTheme(tried); return () => paintTheme(theme) }, [theme, tried])

  return (
    <div className="page-shell py-8 lg:py-12">
      <section className="relative grid min-h-[30rem] short:min-h-0 overflow-hidden rounded-xl bg-black">
        <Image src="/cinema/from-seat.webp" alt="Rạp 3D của CineMind nhìn từ ghế VIP" fill priority sizes="(max-width: 1600px) 100vw, 1536px" className="object-cover" />
        <div className="absolute inset-0 bg-black/65 lg:bg-transparent lg:bg-gradient-to-r lg:from-black/90 lg:via-black/50 lg:to-transparent" />
        <div className="relative flex max-w-2xl flex-col justify-end gap-6 p-5 sm:p-8 lg:justify-center lg:p-12">
          <div>
            <h1 className="text-display text-white">CinePass Ultra</h1>
            <p className="mt-4 max-w-lg text-base leading-7 text-white/85 sm:text-lg">Ngồi ghế VIP trong rạp 3D, nói chuyện qua mic, mở phòng cho cả nhóm và đổi cả trang sang màu bạn thích.</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button asChild variant="play" className="h-12 rounded-full px-7"><Link href="/watch-party/demo-3d"><Armchair aria-hidden />Vào thử rạp 3D</Link></Button>
            <Button asChild variant="glass" className="h-12 rounded-full px-7"><Link href="/redeem"><Ticket aria-hidden />Nhập mã vé</Link></Button>
          </div>
        </div>
      </section>

      <section className="mt-12 grid grid-cols-1 items-center gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] lg:gap-12">
        <div>
          <h2 className="text-title-1 text-fg">Đổi màu cả trang</h2>
          <p className="mt-2 max-w-md text-base leading-7 text-fg-secondary">Bấm một màu để thử ngay, cả trang đổi theo, trên điện thoại cũng vậy. Plus có 3 bộ màu, Ultra có đủ 6. Rời trang này là về màu cũ.</p>
        </div>
        <ThemeSwatches label="Thử màu của trang" allowed={CINEMA_THEME_IDS} value={tried || theme} onPick={setTried} />
      </section>

      <section className="mt-16">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <h2 className="text-title-1 text-fg">So sánh các gói</h2>
          <div role="group" aria-label="Thời hạn" className="flex rounded-full border border-border bg-surface-1 p-1">
            {([['monthly', 'Theo tháng'], ['annual', 'Theo năm']] as const).map(([value, label]) => <button key={value} type="button" aria-pressed={cycle === value} onClick={() => setCycle(value)} className={cn('min-h-10 rounded-full px-5 text-sm font-semibold transition-colors', cycle === value ? 'bg-accent text-accent-fg' : 'text-fg-secondary hover:text-fg')}>{label}</button>)}
          </div>
        </div>
        {error && <p role="alert" className="mb-5 rounded-lg border border-warn/30 bg-warn/10 p-3 text-sm text-fg-secondary">Chưa tải được bảng giá mới nhất nên đang hiện giá tham khảo. Tạm thời chưa đăng ký được.</p>}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {planIds.map((planId) => {
            const plan = plans[planId], Icon = planIcons[planId], ultra = planId === 'ultra'
            const price = cycle === 'annual' ? plan.annualPrice : plan.monthlyPrice
            const unavailable = planId !== 'normal' && !plan.saleEnabled
            const benefits = getPlanHighlights(planId)
            return (
              <PixelCard key={planId} colors={pixels[planId]} glowColor={pixels[planId][2]} gap={7} opacity={0.55} radius={24} noFocus className={cn('block h-auto w-full select-text border', ultra ? 'border-rating/50' : 'border-border')}>
              <article className="flex h-full w-full flex-col p-6">
                <div className="flex items-center gap-3"><Icon className={cn('h-6 w-6', ultra ? 'text-rating' : 'text-accent-soft')} aria-hidden /><h3 className="font-display text-xl font-bold text-fg">{plan.name}</h3></div>
                <p className="mt-2 text-sm text-fg-secondary">{PLAN_POSITIONING[planId]}</p>
                <p className="mt-5"><span className="font-display text-3xl font-bold text-fg">{formatCurrency(price)}</span>{price > 0 && <span className="ml-1 text-sm text-fg-muted">/{cycle === 'annual' ? 'năm' : 'tháng'}</span>}</p>
                {unavailable && <p className="mt-2 text-sm font-semibold text-warn">Tạm dừng đăng ký</p>}
                <Benefits items={benefits.slice(0, SHOWN)} className="mt-6" />
                <details className="group mt-3 flex-1"><summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 text-sm font-semibold text-fg-secondary hover:text-fg [&::-webkit-details-marker]:hidden">Và {benefits.length - SHOWN} thứ khác<ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" aria-hidden /></summary><Benefits items={benefits.slice(SHOWN)} className="mt-1" /></details>
                {planId === 'normal'
                  ? <Button asChild variant="outline" className="mt-5 h-12"><Link href="/">Tiếp tục miễn phí</Link></Button>
                  : unavailable ? <Button disabled className="mt-5 h-12">{loading ? 'Đang tải giá…' : 'Tạm dừng bán'}</Button>
                  : <Button asChild variant={ultra ? 'default' : 'outline'} className="mt-5 h-12 font-semibold"><MonetizationLink context="pricing" href={`/checkout?plan=${planId}&cycle=${cycle}`}>Chọn {plan.name}</MonetizationLink></Button>}
              </article>
              </PixelCard>
            )
          })}
        </div>
        <p className="mt-6 text-sm text-fg-muted">Được bạn bè tặng mã? <Link href="/redeem" className="font-semibold text-accent-soft underline underline-offset-4">Nhập mã vé ở đây</Link>, không cần thanh toán.</p>
      </section>
    </div>
  )
}

function Benefits({ items, className }: { items: string[]; className?: string }) {
  return <ul className={cn('space-y-3', className)}>{items.map((item) => <li key={item} className="flex gap-3 text-sm leading-6 text-fg-secondary"><Check className="mt-1 h-4 w-4 shrink-0 text-ok" aria-hidden />{item}</li>)}</ul>
}
