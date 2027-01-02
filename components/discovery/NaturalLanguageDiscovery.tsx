'use client'

import dynamic from 'next/dynamic'
import { useRouter } from 'next/navigation'
import Link from '@/components/AppLink'
import { useEffect, useRef, useState, type MouseEvent } from 'react'
import type { User } from 'firebase/auth'
import { Baby, Ghost, HeartCrack, HeartHandshake, Laugh, Loader2, Mountain, Rocket, Search, Siren } from 'lucide-react'
import { AuthDialog } from '@/components/auth/AuthDialog'
import { useAuth } from '@/components/auth/AuthProvider'
import { MonetizationLink } from '@/components/monetization/MonetizationLink'
import { Button } from '@/components/ui/button'
import { MovieImage } from '@/components/ui/MovieImage'
import { PageHeader } from '@/components/ui/PageHeader'
import { useEntitlement } from '@/hooks/useEntitlement'
import { getImageUrl } from '@/lib/api'
import { DISCOVERY_GENRE_LABELS, DISCOVERY_SIGNALS, type DiscoveryResult } from '@/lib/discovery'

const GlassIcons = dynamic(() => import('@/components/effects/GlassIcons'), { ssr: false })

const examples = ['Phim lẻ khoảng 2 tiếng, hơi buồn, có cú lật bất ngờ, xem cùng bạn bè', 'Phim hài dưới 100 phút, không kinh dị', 'Viễn tưởng về du hành thời gian']
const laneNames = { closest: 'Gần ý bạn nhất', different: 'Một hướng khác', hidden: 'Ít người biết mà hay' }
const moods = [
  { label: 'Cười cho đỡ mệt', genre: 'hai-huoc', icon: Laugh, color: 'orange' },
  { label: 'Muốn khóc một trận', genre: 'tam-ly', icon: HeartCrack, color: 'blue' },
  { label: 'Tim đập nhanh', genre: 'hanh-dong', icon: Siren, color: 'red' },
  { label: 'Sợ mà vẫn xem', genre: 'kinh-di', icon: Ghost, color: 'graphite' },
  { label: 'Đang yêu', genre: 'tinh-cam', icon: HeartHandshake, color: 'pink' },
  { label: 'Muốn đi xa', genre: 'phieu-luu', icon: Mountain, color: 'green' },
  { label: 'Bay ra vũ trụ', genre: 'vien-tuong', icon: Rocket, color: 'indigo' },
  { label: 'Xem với gia đình', genre: 'gia-dinh', icon: Baby, color: 'teal' },
]

function MoodButtons() {
  const router = useRouter()
  const items = moods.map(({ label, genre, icon: Icon, color }) => ({
    label, color, href: `/genre/${genre}`, icon: <Icon aria-hidden />,
    onClick: (event: MouseEvent) => { if (event.ctrlKey || event.metaKey || event.shiftKey) return; event.preventDefault(); router.push(`/genre/${genre}`) },
  }))
  // Room for the labels under each row, and for two or four columns before the icons arrive.
  return <div className="min-h-[36rem] overflow-hidden pb-10 pt-6 sm:min-h-[21rem] xl:min-h-[11rem]"><GlassIcons items={items} columns={4} size={84} gap={60} labels="always" className="!max-w-[18rem] sm:!max-w-[36rem] xl:!max-w-none" /></div>
}

export function NaturalLanguageDiscovery() {
  const { user } = useAuth()
  const { entitlement } = useEntitlement()
  const plan = entitlement?.uid === user?.uid ? entitlement?.plan || 'normal' : 'normal'
  return (
    <div className="page-shell py-8 lg:py-12">
      <PageHeader title="Hôm nay bạn muốn xem gì?" description="Bấm một tâm trạng, hoặc tả bộ phim bằng một câu để CineMind tìm giúp." />
      <MoodButtons />
      <section aria-labelledby="describe-heading" className="mt-10">
        <h2 id="describe-heading" className="text-title-2 text-fg">Hoặc tả phim bạn muốn</h2>
        {user ? <DiscoveryForm key={user.uid + ':' + plan} user={user} paid={plan !== 'normal'} /> : (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-lg border border-border bg-surface-1 p-5">
            <p className="text-sm leading-6 text-fg-secondary">Ví dụ: “{examples[1]}”.</p>
            <AuthDialog reason="Đăng nhập để tìm phim bằng câu mô tả."><Button variant="play" className="h-11 rounded-full px-6">Đăng nhập để tả phim</Button></AuthDialog>
          </div>
        )}
      </section>
    </div>
  )
}

function DiscoveryForm({ user, paid }: { user: Pick<User, 'uid' | 'getIdToken'>; paid: boolean }) {
  const [prompt, setPrompt] = useState('')
  const [personalize, setPersonalize] = useState(false)
  const [result, setResult] = useState<DiscoveryResult | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const request = useRef<AbortController | null>(null)
  const stop = () => { request.current?.abort(); request.current = null; setLoading(false) }
  useEffect(() => {
    const clearPrivate = () => { request.current?.abort(); request.current = null; setLoading(false); setResult(null); setPersonalize(false) }
    window.addEventListener('cinemind:personalization-changed', clearPrivate)
    return () => { request.current?.abort(); window.removeEventListener('cinemind:personalization-changed', clearPrivate) }
  }, [])
  async function submit(event: React.FormEvent) {
    event.preventDefault(); request.current?.abort()
    const controller = new AbortController(); request.current = controller
    setLoading(true); setError(''); setResult(null)
    const timer = window.setTimeout(() => { if (request.current === controller) { controller.abort(); request.current = null; setLoading(false); setError('Nguồn phim phản hồi chậm. Hãy thử lại yêu cầu này.') } }, 35000)
    try {
      const token = await user.getIdToken()
      controller.signal.throwIfAborted()
      const response = await fetch('/api/me/discovery', { method: 'POST', cache: 'no-store', signal: controller.signal,
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify({ prompt, personalize }) })
      const payload = await response.json()
      if (!response.ok) throw new Error(payload.error || 'Chưa tìm được phim. Hãy thử lại.')
      if (payload.version !== 'discovery-rules-v1' || !Array.isArray(payload.picks)) throw new Error('Dữ liệu gợi ý chưa đầy đủ. Hãy thử lại.')
      if (request.current === controller && !controller.signal.aborted) setResult(payload)
    } catch (reason) {
      if (request.current === controller && !controller.signal.aborted) setError(reason instanceof Error ? reason.message : 'Chưa kết nối được nguồn phim.')
    } finally {
      window.clearTimeout(timer)
      if (request.current === controller) { request.current = null; setLoading(false) }
    }
  }
  return (
    <div className="mt-4">
      <form onSubmit={submit} className="space-y-4">
        <textarea value={prompt} required minLength={3} maxLength={600} rows={3} disabled={loading} aria-label="Tả phim bạn muốn xem"
          onChange={(event) => { setPrompt(event.target.value); setResult(null) }} placeholder="Thể loại, dài bao lâu, cảm giác thế nào, xem với ai…"
          className="block w-full resize-y rounded-lg border border-border bg-surface-1 p-4 text-base leading-7 text-fg placeholder:text-fg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent" />
        <div className="flex flex-wrap gap-2" aria-label="Câu mẫu">{examples.map((example) => <button key={example} type="button" disabled={loading} onClick={() => { setPrompt(example); setResult(null) }} className="min-h-10 rounded-full border border-border px-4 py-2 text-left text-sm text-fg-secondary transition-colors hover:border-accent/50 hover:text-fg">{example}</button>)}</div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <Button className="h-12 rounded-full px-7" disabled={loading || prompt.trim().length < 3} type="submit">{loading ? <Loader2 className="animate-spin" aria-hidden /> : <Search aria-hidden />}{loading ? 'Đang tìm…' : 'Tìm phim'}</Button>
          {loading && <Button className="h-11" type="button" variant="ghost" onClick={stop}>Dừng</Button>}
          {paid
            ? <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm text-fg-secondary"><input type="checkbox" className="h-4 w-4" checked={personalize} disabled={loading} onChange={(event) => { setPersonalize(event.target.checked); setResult(null) }} />Tính cả gu phim của tôi</label>
            : <p className="text-sm text-fg-muted"><MonetizationLink context="discovery" locked href="/pricing" className="text-accent-soft underline underline-offset-4">Plus và Ultra</MonetizationLink> tìm theo cả gu phim của bạn.</p>}
        </div>
      </form>
      {loading && <p role="status" className="mt-5 text-sm text-fg-secondary">Đang đọc nội dung các phim trong kho, thường mất vài giây.</p>}
      {error && <p role="alert" className="mt-5 rounded-lg border border-warn/30 bg-warn/10 px-4 py-3 text-sm text-fg-secondary">{error}</p>}
      {result && <DiscoveryResults result={result} />}
    </div>
  )
}

export function DiscoveryResults({ result }: { result: DiscoveryResult }) {
  const intent = result.intent
  const filters = [
    ...intent.genres.map(g => DISCOVERY_GENRE_LABELS[g] || g),
    ...intent.excludedGenres.map(g => 'Không ' + (DISCOVERY_GENRE_LABELS[g] || g)),
    ...(intent.runtime ? [intent.runtime.min + '–' + intent.runtime.max + ' phút (phim lẻ)'] : []),
    ...(intent.type ? [intent.type === 'single' ? 'Phim lẻ' : 'Phim bộ'] : []),
    ...(intent.year ? [intent.year.min === intent.year.max ? `Năm ${intent.year.min}` : `Năm ${intent.year.min}–${intent.year.max}`] : []),
    ...(intent.excludeRecent ? ['Bỏ phim đã xem trong 30 ngày'] : []),
    ...(intent.similarTo ? ['Giống phim ' + intent.similarTo] : []),
    ...(intent.genres.length > 1 ? [intent.genreMode === 'any' ? 'Một trong các thể loại' : 'Đủ các thể loại'] : []),
    ...intent.signals.map(signal => DISCOVERY_SIGNALS[signal].label),
    ...(intent.keyword ? ['Tên phim: ' + intent.keyword] : []),
    ...(intent.context ? [({ friends: 'Xem cùng bạn bè', family: 'Xem cùng gia đình', couple: 'Xem cùng người yêu', solo: 'Xem một mình' })[intent.context]] : []),
  ]
  return (
    <div className="mt-10" aria-live="polite">
      {filters.length > 0 && <p className="text-sm leading-6 text-fg-secondary">CineMind hiểu là: <strong className="font-semibold text-fg">{filters.join(', ')}</strong>.</p>}
      {result.state !== 'ready' && <p className="mt-4 rounded-lg border border-border bg-surface-1 px-5 py-8 text-center text-sm leading-6 text-fg-secondary">{result.state === 'unrecognized' ? 'Mình chưa hiểu ý bạn. Thử viết rõ thể loại, số phút, hoặc để tên phim trong dấu ngoặc kép.' : 'Chưa có phim nào đúng hết các điều kiện. Bạn thử bỏ bớt một điều kiện nhé.'}</p>}
      <ol className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-3">
        {result.picks.map((pick) => (
          <li key={pick.movie.slug}>
            <Link href={'/movie/' + pick.movie.slug} className="group flex h-full gap-4 rounded-lg border border-border bg-surface-1 p-4 transition-colors hover:border-accent/50">
              <span className="relative block aspect-[2/3] h-fit w-28 shrink-0 overflow-hidden rounded-md bg-surface-2"><MovieImage src={getImageUrl(pick.movie.poster_url)} alt="" fallbackLabel={pick.movie.name} fill sizes="112px" className="object-cover" /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-accent-soft">{laneNames[pick.lane]}</span>
                <span className="mt-1 block font-display text-lg font-bold leading-snug text-fg group-hover:text-accent-soft">{pick.movie.name}</span>
                <span className="mt-1 block text-sm text-fg-muted">{[pick.movie.year, pick.movie.time].filter(Boolean).join(', ')}</span>
                <span className="mt-3 block space-y-1 text-sm leading-6 text-fg-secondary">{pick.reasons.slice(0, 4).map((reason) => <span key={reason} className="block">{reason}</span>)}</span>
                {pick.missing.length > 0 && <span className="mt-2 block text-sm text-fg-muted">{pick.missing.join(', ')}</span>}
              </span>
            </Link>
          </li>
        ))}
      </ol>
      {result.state === 'ready' && <p className="mt-5 text-sm text-fg-muted">Tìm trong {result.scanned} phim gần ý bạn nhất, dựa vào thể loại và phần giới thiệu phim nên đôi khi chưa sát.{result.unavailable > 0 && ' Vài phim chưa tải được nên có thể còn sót.'}</p>}
    </div>
  )
}
