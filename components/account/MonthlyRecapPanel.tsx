'use client'

import { useEffect, useState } from 'react'
import { useAuth } from '@/components/auth/AuthProvider'
import { useEntitlement } from '@/hooks/useEntitlement'
import { Button } from '@/components/ui/button'
import type { MonthlyRecap } from '@/lib/monthly-recap'

export function MonthlyRecapPanel() {
  const { user } = useAuth()
  const { entitlement } = useEntitlement()
  const key = `${user?.uid || ''}:${entitlement?.uid === user?.uid ? entitlement?.plan : 'normal'}`
  const [result, setResult] = useState<{ key: string; data: MonthlyRecap } | null>(null)
  const [error, setError] = useState<{ key: string; message: string } | null>(null)
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    const refresh = () => { setResult(null); setError(null); setRevision(value => value + 1) }
    window.addEventListener('focus', refresh)
    window.addEventListener('cinemind:personalization-changed', refresh)
    return () => { window.removeEventListener('focus', refresh); window.removeEventListener('cinemind:personalization-changed', refresh) }
  }, [])
  useEffect(() => {
    const controller = new AbortController()
    if (user) void (async () => {
      try {
        const token = await user.getIdToken()
        if (controller.signal.aborted) return
        const response = await fetch('/api/me/monthly-recap', { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store', signal: controller.signal })
        const data = await response.json()
        if (!response.ok) throw new Error(data.error || 'Chưa tải được tổng kết tháng.')
        if (!controller.signal.aborted) setResult({ key, data })
      } catch (failure) {
        if (!controller.signal.aborted) setError({ key, message: failure instanceof Error ? failure.message : 'Chưa tải được tổng kết tháng.' })
      }
    })()
    return () => controller.abort()
  }, [user, key, revision])
  if (!user) return null
  const data = result?.key === key ? result.data : null
  const failure = error?.key === key ? error.message : null
  return <section className="mb-6 border-t border-white/10 py-6" aria-label="Tổng kết tháng">
    <h2 className="text-xl font-semibold">Tháng phim của bạn{data ? ` · ${data.month}` : ''}</h2>
    <p className="mt-2 text-sm text-fg-muted">Tháng dương lịch vừa kết thúc theo giờ Việt Nam. Chỉ bạn thấy.</p>
    {failure ? <div className="mt-3"><p role="alert" className="text-sm text-warn">{failure}</p><Button variant="outline" className="mt-3" onClick={() => { setError(null); setRevision(value => value + 1) }}>Thử lại</Button></div>
      : !data ? <p role="status" className="mt-3 text-sm text-fg-secondary">Đang tổng hợp…</p>
      : data.state === 'disabled' ? <p className="mt-3 text-sm text-fg-secondary">Tổng kết đang tắt theo cài đặt cá nhân hóa.</p>
      : data.state === 'empty' ? <p className="mt-3 text-sm text-fg-secondary">Chưa có phiên xem hợp lệ đã kết thúc trong tháng này.</p>
      : <div className="mt-4 space-y-3 text-sm leading-6 text-fg-secondary">
        <p>{data.titles} tựa phim · {data.sessions} phiên xem · {data.minutes} phút. Phiên xem không tương đương số tập đã hoàn tất.</p>
        {data.full && <><p>Thể loại nổi bật: {data.full.genres.join(' · ') || 'Chưa đủ metadata thể loại'}.</p><p>{data.full.completionPercent}% phiên hợp lệ được ghi nhận xem đến cuối.</p></>}
        {data.advanced ? <p>So với tháng trước: {data.advanced.changeMinutes >= 0 ? 'tăng' : 'giảm'} {Math.abs(data.advanced.changeMinutes)} phút xem hợp lệ. Hai tháng có thể khác số ngày.</p>
          : data.advanced === null ? <p>Chưa đủ dữ liệu ở cả hai tháng để đối chiếu xu hướng.</p> : null}
      </div>}
  </section>
}
