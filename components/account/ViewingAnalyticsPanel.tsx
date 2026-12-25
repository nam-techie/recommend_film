'use client'

import { useEffect, useState } from 'react'
import type { User } from 'firebase/auth'
import { RefreshCw } from 'lucide-react'
import { useAuth } from '@/components/auth/AuthProvider'
import { useEntitlement } from '@/hooks/useEntitlement'
import type { ViewingAnalytics } from '@/lib/viewing-analytics'

export function ViewingAnalyticsPanel() {
  const { user } = useAuth()
  const { entitlement } = useEntitlement()
  if (!user) return null
  const plan = entitlement?.uid === user.uid ? entitlement.plan : 'normal'
  return <AnalyticsRequest key={`${user.uid}:${plan}`} user={user} />
}

function AnalyticsRequest({ user }: { user: Pick<User, 'uid' | 'getIdToken'> }) {
  const [data, setData] = useState<ViewingAnalytics | null>(null)
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  const refresh = () => { setData(null); setError(''); setRevision(value => value + 1) }
  useEffect(() => {
    window.addEventListener('focus', refresh)
    window.addEventListener('cinemind:personalization-changed', refresh)
    return () => { window.removeEventListener('focus', refresh); window.removeEventListener('cinemind:personalization-changed', refresh) }
  }, [])
  useEffect(() => {
    const controller = new AbortController()
    void (async () => {
      try {
        const token = await user.getIdToken()
        if (controller.signal.aborted) return
        const response = await fetch('/api/me/viewing-analytics', { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store', signal: controller.signal })
        const payload = await response.json()
        if (!response.ok) throw new Error(payload.error || 'Chưa tải được thống kê xem.')
        if (!payload.basic || !['disabled', 'empty', 'ready'].includes(payload.state)) throw new Error('Dữ liệu thống kê chưa đầy đủ.')
        if (!controller.signal.aborted) setData(payload)
      } catch (failure) {
        if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : 'Chưa tải được thống kê xem.')
      }
    })()
    return () => controller.abort()
  }, [user, revision])
  return <section aria-label="Thống kê xem" aria-busy={!data && !error} className="mb-6 border-y border-white/10 py-6">
    <header className="flex items-center justify-between gap-4"><h2 className="text-xl font-semibold">Thống kê xem · 180 ngày</h2><button type="button" onClick={refresh} disabled={!data && !error} title="Làm mới thống kê" aria-label="Làm mới thống kê" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-white/10 disabled:opacity-40"><RefreshCw className="h-4 w-4" /></button></header>
    {error ? <p role="alert" className="mt-4 text-sm text-warn">{error}</p> : !data ? <p role="status" className="mt-4 text-sm text-fg-muted">Đang tải thống kê…</p>
      : data.state === 'disabled' ? <p className="mt-4 text-sm text-fg-secondary">Cá nhân hóa đang tắt. Không đọc lịch sử để tạo thống kê này.</p>
      : data.state === 'empty' ? <p className="mt-4 text-sm text-fg-secondary">Chưa có phiên xem hợp lệ đã kết thúc trong khoảng này.</p>
      : <AnalyticsDetails data={data} />}
  </section>
}

function Distribution({ title, rows }: { title: string; rows: { name: string; percent: number }[] }) {
  return <div><h3 className="font-semibold">{title}</h3>{rows.length ? <dl className="mt-3 space-y-2">{rows.map(row => <div key={row.name} className="flex justify-between gap-4 text-sm"><dt className="min-w-0 break-words text-fg-secondary">{row.name}</dt><dd className="shrink-0 tabular-nums">{row.percent}%</dd></div>)}</dl> : <p className="mt-3 text-sm text-fg-muted">Chưa có metadata phù hợp.</p>}</div>
}

function AnalyticsDetails({ data }: { data: ViewingAnalytics }) {
  return <div className="mt-5 space-y-6">
    <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">{[['Tựa phim', data.basic.titles], ['Tập có khóa nhận diện', data.basic.episodes], ['Phiên xem', data.basic.sessions], ['Phút xem hợp lệ', data.basic.minutes]].map(([label, value]) => <div key={label}><dt className="text-xs text-fg-muted">{label}</dt><dd className="mt-1 text-xl font-semibold tabular-nums">{value}</dd></div>)}</dl>
    {data.full && <>
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2"><Distribution title="Phân bổ thể loại" rows={data.full.genres} /><Distribution title="Khung giờ Việt Nam" rows={data.full.timeBands} /></div>
      <p className="text-sm leading-6 text-fg-secondary">{data.full.completionPercent ?? 0}% phiên hoàn tất · {data.full.returnSessions} phiên quay lại cùng khóa tập. Không đồng nghĩa đã xem xong phim bộ hoặc xem lại trọn tập.</p>
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">{[{ title: '8 tuần gần đây', rows: data.full.weeks }, { title: '5 tháng đã kết thúc', rows: data.full.months }].map(group => <div key={group.title}><h3 className="font-semibold">{group.title}</h3><dl className="mt-3 space-y-2">{group.rows.map(row => <div key={row.label} className="flex flex-wrap justify-between gap-x-4 gap-y-1 text-sm"><dt className="text-fg-secondary">{row.label}</dt><dd className="tabular-nums">{row.minutes} phút · {row.sessions} phiên</dd></div>)}</dl></div>)}</div>
    </>}
    {data.advanced && <div className="border-t border-white/10 pt-5"><h3 className="font-semibold">Thay đổi phân bổ thể loại</h3>{data.advanced.state === 'insufficient' ? <p className="mt-3 text-sm text-fg-secondary">Cần ít nhất 3 tựa, 60 phút và metadata thể loại ở cả 30 ngày gần nhất lẫn 150 ngày trước đó.</p> : <>
      <dl className="mt-3 space-y-2">{data.advanced.shifts.map(row => <div key={row.name} className="flex flex-wrap justify-between gap-x-4 gap-y-1 text-sm"><dt className="min-w-0 break-words text-fg-secondary">{row.name}</dt><dd className="tabular-nums">{row.previousPercent}% → {row.recentPercent}% ({row.change > 0 ? '+' : ''}{row.change} điểm %)</dd></div>)}</dl>
      <p className="mt-3 text-sm leading-6 text-fg-secondary">Thể loại chỉ xuất hiện trong mẫu gần đây: {data.advanced.newGenres.join(', ') || 'Chưa ghi nhận'}. Không khẳng định đây là lần đầu bạn xem thể loại đó.</p>
    </>}</div>}
    <p className="text-xs leading-5 text-fg-muted">Chỉ bạn thấy. Không tính phiên nhúng ước tính. Thời gian phim đa thể loại được chia đều; phần trăm có thể lệch do làm tròn. Chưa có metadata chuẩn để tách phim lẻ/phim bộ. Xu hướng tháng chỉ phản ánh dữ liệu còn trong cửa sổ 180 ngày.</p>
  </div>
}
