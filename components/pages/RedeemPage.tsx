'use client'

import { type FormEvent, useCallback, useEffect, useState } from 'react'
import Image from 'next/image'
import { Clapperboard, Loader2, Mic2, Ticket } from 'lucide-react'
import Link from '@/components/AppLink'
import { ThemeSwatches } from '@/components/appearance/ThemeSwatches'
import { AuthDialog } from '@/components/auth/AuthDialog'
import { useAuth } from '@/components/auth/AuthProvider'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useAppearance } from '@/hooks/useAppearance'
import { useEntitlement } from '@/hooks/useEntitlement'
import { codeFromHash } from '@/lib/gift-link'
import { getPlanCapabilities, isDiscountCodeValid, normalizeDiscountCode, PLAN_DEFINITIONS, type AccountEntitlement, type DiscountQuote } from '@/lib/monetization'

const cycleLabel = { monthly: '1 tháng', annual: '1 năm' }
const formatDay = (time: number) => new Intl.DateTimeFormat('vi-VN', { dateStyle: 'long' }).format(time)
// The server words its answers for the checkout page; here nobody is buying anything.
const plainError = (message: string) => message.replace(/([Mm]ã) giảm giá/g, '$1')

function TicketCard({ title, detail, code, torn }: { title: string; detail: string; code: string; torn: boolean }) {
  return (
    <div className="gift-ticket" data-torn={torn}>
      <div className="gift-ticket-main">
        <Image src="/cinema/from-seat.webp" alt="" fill priority sizes="(max-width: 1024px) 100vw, 640px" className="object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-black/40" />
        <p className="absolute left-5 top-4 text-sm font-semibold text-white/85 sm:left-7 sm:top-6">Vé vào rạp CineMind</p>
        <div className="absolute inset-x-5 bottom-5 sm:inset-x-7 sm:bottom-7">
          <p className="font-display text-3xl font-black leading-tight text-white sm:text-5xl">{title}</p>
          <p className="mt-1 text-sm text-white/85 sm:text-base">{detail}</p>
        </div>
      </div>
      <div className="gift-ticket-stub">
        <span className="gift-ticket-bars" aria-hidden />
        <span className="min-w-0 text-center">
          <span className="block text-xs text-fg-muted">Mã vé</span>
          <span className="block max-w-full break-all font-mono text-sm font-bold text-fg">{code || '• • • • • •'}</span>
        </span>
      </div>
    </div>
  )
}

export function RedeemPage() {
  const { user, loading: authLoading } = useAuth()
  const { entitlement, refresh } = useEntitlement()
  const { prefs, update } = useAppearance()
  const member = user && !user.isAnonymous ? user : null
  const [code, setCode] = useState('')
  const [draft, setDraft] = useState('')
  const [quote, setQuote] = useState<DiscountQuote | null>(null)
  const [received, setReceived] = useState<AccountEntitlement | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const openCode = useCallback((next: string) => { setCode(next); setQuote(null); setReceived(null); setError(null) }, [])
  useEffect(() => {
    const read = () => openCode(codeFromHash(window.location.hash))
    read()
    window.addEventListener('hashchange', read)
    return () => window.removeEventListener('hashchange', read)
  }, [openCode])

  const call = useCallback(async (path: 'quote' | 'redeem', body: Record<string, string>) => {
    const token = await member!.getIdToken()
    const response = await fetch(`/api/discounts/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify(body) })
    const payload = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(plainError(payload.error || 'Chưa kiểm tra được mã. Hãy thử lại.'))
    return payload
  }, [member])

  // Signed in with a code in hand: look at the ticket right away, there is nothing to decide yet.
  useEffect(() => {
    if (!member || !code || received) return
    let current = true
    setBusy(true); setError(null)
    call('quote', { code })
      .then((payload) => { if (current) setQuote(payload.quote) })
      .catch((reason: Error) => { if (current) setError(reason.message) })
      .finally(() => { if (current) setBusy(false) })
    return () => { current = false }
  }, [call, code, member, received])

  const receive = async () => {
    if (!quote) return
    setBusy(true); setError(null)
    try {
      const payload = await call('redeem', { code, planVersionId: quote.planVersionId })
      setReceived(payload.entitlement)
      await refresh()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Chưa nhận được vé. Hãy thử lại.')
    } finally {
      setBusy(false)
    }
  }

  const submitCode = (event: FormEvent) => {
    event.preventDefault()
    const next = normalizeDiscountCode(draft)
    if (!isDiscountCodeValid(next)) { setError('Mã gồm 3 đến 32 chữ cái, số, gạch ngang hoặc gạch dưới.'); return }
    window.history.replaceState(null, '', `/redeem#${encodeURIComponent(next)}`)
    openCode(next)
  }

  const plan = quote ? PLAN_DEFINITIONS[quote.targetPlan].name : null
  const gift = quote?.canActivateWithoutPayment
  // Switching plan starts fresh today, so say what happens to the days that are left.
  const losesPlus = gift && quote.targetPlan === 'ultra' && entitlement?.plan === 'premium' && entitlement.expiresAt ? entitlement.expiresAt : null
  const extendsPlan = gift && entitlement?.plan === quote.targetPlan

  return (
    <div className="page-shell grid grid-cols-1 items-center gap-10 py-8 lg:min-h-[calc(100dvh-12rem)] lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-16 lg:py-12">
      <TicketCard title={plan || 'Vé mời'} detail={quote ? cycleLabel[quote.billingCycle] : 'Một buổi chiếu dành riêng cho bạn'} code={code} torn={Boolean(received)} />

      <div className="max-w-xl" aria-live="polite">
        {received ? (
          <>
            <h1 className="text-title-1 text-fg">Nhận vé xong, chúc bạn xem vui</h1>
            <p className="mt-3 text-base leading-7 text-fg-secondary">Tài khoản của bạn có {PLAN_DEFINITIONS[received.plan].name}{received.expiresAt ? <> đến <strong className="text-fg">{formatDay(received.expiresAt)}</strong></> : null}. Chọn màu cho trang của bạn, cả trang đổi theo ngay:</p>
            <div className="mt-5"><ThemeSwatches label="Màu của trang" allowed={getPlanCapabilities(received.plan).cinema.themes} value={prefs.theme} onPick={(theme) => update({ theme })} /></div>
            <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Link href="/watch-party/demo-3d" className="flex min-h-16 items-center gap-3 rounded-lg border border-border bg-surface-1 px-4 font-semibold text-fg transition-colors hover:border-accent/50"><Clapperboard className="h-5 w-5 text-accent-soft" aria-hidden />Vào rạp 3D</Link>
              <Link href="/karaoke" className="flex min-h-16 items-center gap-3 rounded-lg border border-border bg-surface-1 px-4 font-semibold text-fg transition-colors hover:border-accent/50"><Mic2 className="h-5 w-5 text-accent-soft" aria-hidden />Mở phòng karaoke</Link>
            </div>
            <Button asChild variant="play" className="mt-6 h-12 rounded-full px-7"><Link href="/">Xem phim thôi</Link></Button>
          </>
        ) : !code ? (
          <>
            <h1 className="text-title-1 text-fg">Nhập mã vé của bạn</h1>
            <p className="mt-3 text-base leading-7 text-fg-secondary">Mã do chủ CineMind gửi cho bạn, thường nằm trong tin nhắn hoặc dưới mã QR.</p>
            <form onSubmit={submitCode} className="mt-6 flex flex-col gap-3 sm:flex-row">
              <Input value={draft} onChange={(event) => setDraft(event.target.value)} aria-label="Mã vé" placeholder="Ví dụ: CINEAB12CD" autoCapitalize="characters" autoComplete="off" spellCheck={false} className="h-12 font-mono uppercase" />
              <Button type="submit" className="h-12 shrink-0 px-7">Xem vé</Button>
            </form>
          </>
        ) : (
          <>
            <h1 className="text-title-1 text-fg">{gift ? `Bạn được tặng ${plan}` : 'Bạn có một vé CineMind'}</h1>
            <p className="mt-3 text-base leading-7 text-fg-secondary">
              {!member ? 'Đăng nhập hoặc tạo tài khoản miễn phí, rồi bấm nhận vé. Không cần thẻ hay trả tiền.'
                : gift ? `Vé có giá trị ${cycleLabel[quote.billingCycle]} kể từ lúc bạn bấm nhận. Không cần trả tiền.`
                : quote ? `Mã này chỉ giảm ${quote.percent}% giá ${plan}, không phải vé tặng.`
                : busy ? 'Đang xem vé của bạn…' : 'Chưa mở được vé này.'}
            </p>
            {extendsPlan && <p className="mt-3 text-sm text-fg-secondary">Bạn đang dùng {plan} rồi, nên vé sẽ cộng thêm {cycleLabel[quote.billingCycle]} vào thời hạn hiện tại.</p>}
            {losesPlus && <p className="mt-3 rounded-lg border border-warn/30 bg-warn/10 p-3 text-sm text-fg-secondary">Bạn đang có CinePass Plus đến {formatDay(losesPlus)}. Nhận vé sẽ chuyển sang Ultra ngay, phần Plus còn lại không được cộng vào.</p>}
            <div className="mt-6 flex flex-wrap items-center gap-3">
              {!member
                ? <AuthDialog><Button variant="play" disabled={authLoading} className="h-12 rounded-full px-7">{authLoading ? <Loader2 className="animate-spin" aria-label="Đang tải" /> : <Ticket aria-hidden />}Đăng nhập để nhận vé</Button></AuthDialog>
                : gift
                  ? <Button variant="play" disabled={busy} onClick={() => void receive()} className="h-12 rounded-full px-7">{busy ? <Loader2 className="animate-spin" aria-label="Đang nhận vé" /> : <Ticket aria-hidden />}Nhận vé</Button>
                  : quote ? <Button asChild className="h-12 px-7"><Link href="/pricing">Xem các gói</Link></Button> : null}
              <button type="button" onClick={() => { window.history.replaceState(null, '', '/redeem'); setDraft(''); openCode('') }} className="min-h-11 px-2 text-sm font-semibold text-fg-secondary underline-offset-4 hover:text-fg hover:underline">Dùng mã khác</button>
            </div>
          </>
        )}
        {error && <p role="alert" className="mt-5 rounded-lg border border-bad/30 bg-bad/10 p-3 text-sm text-fg">{error}</p>}
      </div>
    </div>
  )
}
