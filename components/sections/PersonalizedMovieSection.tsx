'use client'

import Link from '@/components/AppLink'
import { useEffect, useRef, useState } from 'react'
import { useAuth } from '@/components/auth/AuthProvider'
import { useEntitlement } from '@/hooks/useEntitlement'
import { MovieSection } from '@/components/sections/MovieSection'
import { Button } from '@/components/ui/button'
import type { PersonalizedRecommendation, RecommendationResponse } from '@/lib/personalization'

export function PersonalizedMovieSection() {
  const { user } = useAuth()
  const { entitlement } = useEntitlement()
  const plan = entitlement?.uid === user?.uid ? entitlement?.plan : 'normal'
  const key = `${user?.uid || ''}:${plan}`
  const [result, setResult] = useState<{ key: string; data: RecommendationResponse } | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [feedbackError, setFeedbackError] = useState('')
  const [pendingSlug, setPendingSlug] = useState<string | null>(null)
  const [retry, setRetry] = useState(0)
  const logged = useRef(new Set<string>())
  const requests = useRef(new Set<AbortController>())
  const currentKey = useRef(key)
  currentKey.current = key
  const data = result?.key === key ? result.data : null

  useEffect(() => {
    const refresh = () => setRetry(value => value + 1)
    window.addEventListener('focus', refresh)
    window.addEventListener('cinemind:personalization-changed', refresh)
    return () => { window.removeEventListener('focus', refresh); window.removeEventListener('cinemind:personalization-changed', refresh) }
  }, [])

  useEffect(() => {
    setResult(null); setError(''); setFeedbackError(''); setPendingSlug(null)
    for (const request of requests.current) request.abort()
    requests.current.clear()
    if (!user) { setLoading(false); logged.current.clear(); return }
    const controller = new AbortController()
    setLoading(true)
    void (async () => {
      try {
        const token = await user.getIdToken()
        if (controller.signal.aborted) return
        const response = await fetch('/api/me/recommendations?limit=12', { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store', signal: controller.signal })
        const payload = await response.json()
        if (!response.ok) throw new Error(payload.error || 'Chưa tải được gợi ý. Bạn có thể thử lại.')
        if (!payload.features || !Array.isArray(payload.items)) throw new Error('Dữ liệu gợi ý chưa đầy đủ. Hãy thử lại.')
        if (!controller.signal.aborted) setResult({ key, data: payload })
      } catch (failure) {
        if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : 'Chưa tải được gợi ý.')
      } finally { if (!controller.signal.aborted) setLoading(false) }
    })()
    return () => { controller.abort(); for (const request of requests.current) request.abort() }
  }, [user, key, retry])

  useEffect(() => {
    if (!user || !data?.features.enabled || !data.items.length) return
    const items = data.items.filter(item => !logged.current.has(`${key}:${item.movie.slug}:${item.reasonCode}`))
    if (!items.length) return
    const controller = new AbortController()
    requests.current.add(controller)
    for (const item of items) logged.current.add(`${key}:${item.movie.slug}:${item.reasonCode}`)
    void user.getIdToken().then(token => {
      if (controller.signal.aborted) return
      return fetch('/api/me/recommendations/events', { method: 'POST', signal: controller.signal,
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ events: items.map(item => ({ type: 'impression', movieSlug: item.movie.slug, reasonCode: item.reasonCode })) }),
      })
    }).catch(() => undefined).finally(() => requests.current.delete(controller))
  }, [data, key, user])

  const sendFeedback = async (item: PersonalizedRecommendation, type: 'click' | 'dismiss') => {
    if (!user || !data?.features.enabled || (type === 'dismiss' && pendingSlug)) return
    const ownerKey = key, controller = new AbortController()
    requests.current.add(controller)
    if (type === 'dismiss') { setPendingSlug(item.movie.slug); setFeedbackError('') }
    try {
      const token = await user.getIdToken()
      if (controller.signal.aborted) return
      const response = await fetch('/api/me/recommendations/events', { method: 'POST', signal: controller.signal,
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ events: [{ type, movieSlug: item.movie.slug, reasonCode: item.reasonCode }] }),
      })
      const payload = await response.json()
      if (!response.ok || payload.accepted !== 1) throw new Error(payload.error || 'Chưa lưu được lựa chọn. Hãy thử lại hoặc kiểm tra cài đặt cá nhân hóa.')
      if (!controller.signal.aborted && currentKey.current === ownerKey && type === 'dismiss') {
        setResult(current => current?.key === ownerKey ? { ...current, data: { ...current.data, items: current.data.items.filter(candidate => candidate.movie.slug !== item.movie.slug) } } : current)
      }
    } catch (failure) {
      if (!controller.signal.aborted && currentKey.current === ownerKey && type === 'dismiss') setFeedbackError(failure instanceof Error ? failure.message : 'Chưa ẩn được phim. Hãy thử lại.')
    } finally {
      requests.current.delete(controller)
      if (!controller.signal.aborted && currentKey.current === ownerKey && type === 'dismiss') setPendingSlug(null)
    }
  }

  if (!user) return null
  if (loading || (!data && !error)) return <section aria-busy="true" aria-label="Gợi ý phim" className="py-4"><h2 className="text-2xl font-bold">Dành cho bạn</h2><p role="status" className="mt-2 text-sm text-fg-secondary">Đang chọn gợi ý phim…</p></section>
  if (error) return <section className="py-4"><h2 className="text-2xl font-bold">Dành cho bạn</h2><p role="alert" className="mt-2 text-sm text-fg-secondary">{error}</p><Button variant="outline" className="mt-3" onClick={() => setRetry(value => value + 1)}>Thử tải lại gợi ý</Button></section>
  if (!data) return null
  const strategy = data.strategy || { level: 'basic', mode: data.features.enabled ? data.features.eligible ? 'personalized' : 'cold_start' : 'disabled' }
  const subtitle = strategy.mode === 'disabled' ? 'Cá nhân hóa đang tắt. Danh sách này không dùng lịch sử hay sở thích của bạn.'
    : strategy.mode === 'cold_start' ? strategy.level === 'basic'
      ? 'Bắt đầu với lựa chọn biên tập. Gợi ý theo gu sẽ mở khi bạn có ít nhất 3 phim và 60 phút xem hợp lệ.'
      : 'Chưa đủ tín hiệu về gu phim. Bắt đầu với lựa chọn biên tập; gợi ý sẽ cập nhật khi bạn xem hoặc lưu sở thích.'
    : strategy.level === 'advanced' ? 'Kết hợp gu phim, thư viện và hành vi gần đây; cân bằng các thể loại để bạn khám phá thêm.'
    : strategy.level === 'personalized' ? 'Kết hợp lịch sử xem, thể loại yêu thích và thư viện phim của bạn.'
    : 'Dựa trên lịch sử xem hợp lệ của bạn; CinePass vẫn giữ gợi ý cơ bản.'
  return <div>
    {data.items.length ? <MovieSection title={strategy.mode === 'disabled' ? 'Gợi ý chung' : 'Dành cho bạn'} subtitle={subtitle} href="/search"
      movies={data.items.map(item => item.movie)} onMovieClick={movie => { const item = data.items.find(value => value.movie.slug === movie.slug); if (item) void sendFeedback(item, 'click') }}
      renderMovieMeta={movie => {
        const item = data.items.find(value => value.movie.slug === movie.slug)!
        return <div className="mt-2 space-y-2"><p className="text-sm leading-5 text-fg-secondary">{item.reason}{item.exploration ? ' · Khám phá thêm' : ''}</p>
          {data.features.enabled && <button type="button" disabled={pendingSlug !== null} aria-label={`Ẩn gợi ý ${movie.name}`} onClick={() => void sendFeedback(item, 'dismiss')} className="min-h-11 text-sm text-fg-muted underline underline-offset-4 hover:text-fg focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-50">{pendingSlug === movie.slug ? 'Đang lưu…' : 'Không gợi ý phim này'}</button>}
        </div>
      }} /> : <section className="py-4"><h2 className="text-2xl font-bold">Chưa có gợi ý phù hợp</h2><p className="mt-2 text-sm text-fg-secondary">Không còn phim phù hợp trong danh sách hiện tại. Bạn vẫn có thể tìm phim trong catalog.</p><Link href="/search" className="mt-3 inline-block text-sm underline underline-offset-4">Khám phá phim</Link></section>}
    {feedbackError && <p role="alert" className="mt-3 text-sm text-warn">{feedbackError}</p>}
    <p className="mt-4 text-sm text-fg-muted"><Link href="/account?tab=privacy" className="underline underline-offset-4">Quản lý cá nhân hóa</Link>
      {strategy.level === 'basic' && data.features.enabled && <> · Plus bổ sung gu yêu thích và thư viện. <Link href="/pricing" className="underline underline-offset-4">Xem quyền lợi</Link></>}
    </p>
  </div>
}
