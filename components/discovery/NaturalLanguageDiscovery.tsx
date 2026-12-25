'use client'
import Link from '@/components/AppLink'
import { MonetizationLink } from '@/components/monetization/MonetizationLink'
import { useEffect, useRef, useState } from 'react'
import type { User } from 'firebase/auth'
import { useAuth } from '@/components/auth/AuthProvider'
import { useEntitlement } from '@/hooks/useEntitlement'
import { Button } from '@/components/ui/button'
import { DISCOVERY_GENRE_LABELS, DISCOVERY_SIGNALS, type DiscoveryResult } from '@/lib/discovery'
const examples = ['Phim lẻ khoảng 2 tiếng, hơi buồn, plot twist, không quá nặng, xem cùng bạn bè', 'Phim hài dưới 100 phút, không kinh dị', 'Viễn tưởng về du hành thời gian']
const laneNames = { closest: 'Gần yêu cầu nhất', different: 'Một lựa chọn khác', hidden: 'Đáng khám phá' }
export function NaturalLanguageDiscovery() {
  const { user } = useAuth()
  const { entitlement } = useEntitlement()
  const plan = entitlement?.uid === user?.uid ? entitlement?.plan || 'normal' : 'normal'
  return <section className="mx-auto max-w-5xl px-4 pb-10 pt-8 sm:px-6 sm:pt-12" aria-label="Tìm phim theo yêu cầu">
    <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Hôm nay bạn muốn xem gì?</h1>
    <p className="mt-4 max-w-2xl text-base leading-7 text-fg-secondary">Mô tả thể loại, thời lượng và cảm giác bạn muốn. CineMind phân tích theo quy tắc rồi đối chiếu metadata để đưa ra một vài lựa chọn có lý do — không phải model AI.</p>
    {user ? <DiscoveryForm key={user.uid + ':' + plan} user={user} paid={plan !== 'normal'} />
      : <div className="mt-6 space-y-3 text-sm text-fg-secondary"><p>Đăng nhập để tìm theo câu mô tả. Bộ lọc cơ bản phía dưới vẫn dùng miễn phí.</p><Link href="/login?returnUrl=/ai-recommender" className="inline-flex min-h-11 items-center text-accent-soft underline underline-offset-4">Đăng nhập để tìm phim</Link></div>}
  </section>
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
  return <div className="mt-7">
    <form onSubmit={submit} className="space-y-4">
      <label className="block text-sm font-medium">Yêu cầu của bạn<textarea value={prompt} required minLength={3} maxLength={600} rows={4} disabled={loading}
        onChange={event => { setPrompt(event.target.value); setResult(null) }} placeholder="Ví dụ: phim viễn tưởng dưới 120 phút, không kinh dị…"
        className="mt-3 block w-full resize-y rounded-xl border border-white/15 bg-surface-2 p-4 text-base leading-7 text-fg placeholder:text-fg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent" /></label>
      <p className="text-right text-xs tabular-nums text-fg-muted">{prompt.length}/600</p>
      <div className="flex flex-wrap gap-2" aria-label="Yêu cầu mẫu">{examples.map(example => <button key={example} type="button" disabled={loading} onClick={() => { setPrompt(example); setResult(null) }}
        className="min-h-11 rounded-lg border border-white/10 px-3 py-2 text-left text-sm leading-6 text-fg-secondary hover:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">{example}</button>)}</div>
      {paid ? <label className="flex min-h-11 items-center gap-3 text-sm text-fg-secondary"><input type="checkbox" className="h-4 w-4 accent-accent" checked={personalize} disabled={loading}
        onChange={event => { setPersonalize(event.target.checked); setResult(null) }} />Kết hợp gu và lịch sử của tôi khi quyền cá nhân hóa đang bật</label>
        : <p className="text-sm leading-6 text-fg-secondary">CinePass dùng nội dung yêu cầu. <MonetizationLink context="discovery" locked href="/pricing" className="text-accent-soft underline underline-offset-4">Plus/Ultra</MonetizationLink> có thể kết hợp gu phim nếu bạn cho phép.</p>}
      <div className="flex flex-wrap items-center gap-3"><Button className="min-h-11" disabled={loading || prompt.trim().length < 3} type="submit">{loading ? 'Đang tìm lựa chọn…' : error ? 'Thử tìm lại' : 'Tìm lựa chọn phù hợp'}</Button>
        {loading && <Button className="min-h-11" type="button" variant="outline" onClick={stop}>Ngừng chờ</Button>}
        <Link href="/account?tab=privacy" className="py-3 text-sm text-fg-secondary underline underline-offset-4">Quản lý cá nhân hóa</Link></div>
    </form>
    {loading && <p role="status" className="mt-5 text-sm text-fg-secondary">Đang đọc mô tả và thời lượng từ nguồn phim. Chỉ lấy một nhóm ứng viên giới hạn.</p>}
    {error && <p role="alert" className="mt-5 text-sm text-warn">{error}</p>}
    {result && <DiscoveryResults result={result} />}
  </div>
}
export function DiscoveryResults({ result }: { result: DiscoveryResult }) {
  const intent = result.intent
  const filters = [
    ...intent.genres.map(g => DISCOVERY_GENRE_LABELS[g] || g),
    ...intent.excludedGenres.map(g => 'Không ' + (DISCOVERY_GENRE_LABELS[g] || g)),
    ...(intent.runtime ? [intent.runtime.min + '–' + intent.runtime.max + ' phút (phim lẻ)'] : []),
    ...(intent.type ? [intent.type === 'single' ? 'Phim lẻ' : 'Phim bộ'] : []),
    ...(intent.year ? [intent.year.min === intent.year.max ? `Năm ${intent.year.min}` : `Năm ${intent.year.min}–${intent.year.max}`] : []),
    ...(intent.excludeRecent ? ['Loại tựa đã xem trong 30 ngày'] : []),
    ...(intent.similarTo ? ['Đối chiếu thể loại với: ' + intent.similarTo] : []),
    ...(intent.genres.length > 1 ? [intent.genreMode === 'any' ? 'Khớp ít nhất một thể loại' : 'Khớp tất cả thể loại'] : []),
    ...intent.signals.map(signal => DISCOVERY_SIGNALS[signal].label),
    ...(intent.keyword ? ['Tên phim: ' + intent.keyword] : []),
    ...(intent.context ? [({ friends: 'Xem cùng bạn bè', family: 'Xem cùng gia đình', couple: 'Xem cùng người yêu', solo: 'Xem một mình' })[intent.context]] : []),
  ]
  return <div className="mt-8 border-t border-white/10 pt-6" aria-live="polite">
    <h2 className="text-xl font-semibold">CineMind đã hiểu yêu cầu</h2>
    <p className="mt-3 break-words text-sm leading-6 text-fg-secondary">{filters.join(' · ') || 'Chưa nhận diện được bộ lọc cụ thể.'}</p>
    {intent.context && <p className="mt-2 text-sm leading-6 text-warn">Bối cảnh xem chỉ là gợi ý xếp hạng. Hãy kiểm tra nội dung/độ tuổi ở trang phim trước khi xem cùng trẻ em hoặc cả nhóm.</p>}
    <p className="mt-2 text-xs leading-5 text-fg-muted">{result.personalized ? 'Đã kết hợp gu được phép dùng.' : 'Chỉ dùng yêu cầu hiện tại, không dùng gu riêng.'} Đã đọc {result.scanned} phim.</p>
    {result.state !== 'ready' && <p className="mt-5 text-sm leading-6 text-fg-secondary">{result.state === 'unrecognized' ? 'Hãy viết rõ thể loại, thời lượng bằng số phút hoặc tên phim trong dấu ngoặc kép.' : 'Chưa có phim đủ điều kiện. Bạn có thể sửa yêu cầu phía trên; các điều kiện không được tự nới lỏng.'}</p>}
    <ol className="mt-6 divide-y divide-white/10">{result.picks.map(pick => <li key={pick.movie.slug} className="py-6 first:pt-0">
      <h3 className="text-lg font-semibold">{laneNames[pick.lane]} · <Link href={'/movie/' + pick.movie.slug} className="text-accent-soft underline underline-offset-4">{pick.movie.name}</Link></h3>
      <p className="mt-2 text-sm text-fg-secondary">{pick.movie.year || 'Chưa có năm'}{pick.movie.time ? ' · ' + pick.movie.time : ''}</p>
      {pick.lane === 'different' && <p className="mt-2 text-xs text-fg-muted">Có ít nhất một thể loại khác lựa chọn đầu, vẫn giữ điều kiện bắt buộc.</p>}
      {pick.lane === 'hidden' && <p className="mt-2 text-xs text-fg-muted">TMDB từ 7/10 với 20–500 lượt chấm; không khẳng định phim chưa nổi tiếng.</p>}
      <ul className="mt-3 space-y-2 text-sm text-fg-secondary">{pick.reasons.map(reason => <li key={reason}>{reason}</li>)}</ul>
      {pick.missing.length > 0 && <p className="mt-3 text-sm leading-6 text-fg-muted">{pick.missing.join(' · ')}.</p>}
      <Link href={'/movie/' + pick.movie.slug} className="mt-2 inline-flex min-h-11 items-center text-sm text-accent-soft underline underline-offset-4">Xem chi tiết phim</Link>
    </li>)}</ol>
    <details className="mt-5 border-t border-white/10 pt-4"><summary className="cursor-pointer py-2 text-sm font-medium">Cách chọn và giới hạn dữ liệu</summary><ul className="mt-3 space-y-2 text-sm leading-6 text-fg-secondary">{result.notes.map(note => <li key={note}>{note}</li>)}</ul></details>
  </div>
}
