'use client'

import { useEffect, useState } from 'react'
import type { AdminUserPreferences, PreferenceSources } from '@/lib/admin-user-preferences'
import { Button } from '@/components/ui/button'

type Request = <T>(path: string, init?: RequestInit) => Promise<T>
const bands: Record<string, string> = { morning: 'Buổi sáng', afternoon: 'Buổi chiều', evening: 'Buổi tối', night: 'Đêm khuya' }
const sourceNames: Record<keyof PreferenceSources, string> = { favoriteGenres: 'Thể loại tự chọn', library: 'Thư viện', enabled: 'Cài đặt cá nhân hóa', sessions: 'Playback sessions', cached: 'Bản tổng hợp đã lưu', events: 'Tương tác đề xuất', legacy: 'Resume cũ' }

function Genres({ items }: { items: Array<{ genre: string; score: number }> }) {
  return items.length ? <div className="mt-3 flex flex-wrap gap-2">{items.map(item => <span key={item.genre} className="rounded-full border border-white/10 px-3 py-2 text-xs">{item.genre} · {Math.round(item.score * 100)}%</span>)}</div> : <p className="mt-2 text-sm text-fg-muted">Chưa có dữ liệu thể loại.</p>
}

export function UserPreferencesPanel({ uid, request }: { uid: string; request: Request }) {
  const [data, setData] = useState<AdminUserPreferences | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [reload, setReload] = useState(0)
  useEffect(() => {
    let cancelled = false
    setData(null); setError(null)
    void request<AdminUserPreferences>(`/api/admin/users/${encodeURIComponent(uid)}/preferences`)
      .then(value => { if (!cancelled) setData(value) })
      .catch(value => { if (!cancelled) setError(value instanceof Error ? value.message : 'Không thể tải sở thích.') })
    return () => { cancelled = true }
  }, [uid, request, reload])
  if (!data) return <section className="mt-6"><p role={error ? 'alert' : 'status'} className="text-sm text-fg-muted">{error || 'Đang đọc dữ liệu sở thích…'}</p>{error && <Button className="mt-3" onClick={() => setReload(value => value + 1)}>Thử lại</Button>}</section>
  return <div className="mt-6 space-y-5">
    <div className="flex items-center justify-between gap-3"><h3 className="font-semibold">Sở thích & cá nhân hóa</h3><Button variant="outline" onClick={() => setReload(value => value + 1)}>Làm mới</Button></div>
    <p className="text-xs text-fg-muted">Tổng hợp dữ liệu hiện có, không giới hạn theo khoảng KPI 30 ngày. Mở trang này không tính lại hay ghi đè hồ sơ cá nhân hóa.</p>
    {Object.entries(data.errors).map(([key, message]) => <p role="alert" key={key} className="rounded-lg border border-warn/25 bg-warn/10 p-3 text-sm text-warn">{sourceNames[key as keyof PreferenceSources]}: {message}</p>)}
    <section className="rounded-lg border border-white/10 p-4"><h4 className="text-sm font-semibold">Cá nhân hóa</h4><p className="mt-2 text-sm">{data.personalizationEnabled === null ? 'Chưa xác định được cài đặt.' : data.personalizationEnabled ? 'Đang bật' : 'Đã tắt'}</p></section>
    <section className="rounded-lg border border-white/10 p-4"><h4 className="text-sm font-semibold">Sở thích người dùng chọn</h4><p className="mt-2 text-sm text-fg-secondary">{data.errors.favoriteGenres ? 'Nguồn dữ liệu chưa tải được.' : data.favoriteGenres.length ? data.favoriteGenres.join(', ') : 'Người dùng chưa chọn thể loại yêu thích.'}</p></section>
    <section className="rounded-lg border border-white/10 p-4"><h4 className="text-sm font-semibold">Thư viện phim</h4>{data.errors.library ? <p className="mt-2 text-sm text-fg-muted">Nguồn dữ liệu chưa tải được.</p> : <>
      <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">{([['favorite', 'Yêu thích'], ['watchLater', 'Muốn xem'], ['watching', 'Đang xem'], ['completed', 'Đã xem']] as const).map(([key, label]) => <div key={key}><dt className="text-fg-muted">{label}</dt><dd className="mt-1 font-semibold">{data.counts[key]}</dd></div>)}</dl>
      <p className="mt-3 text-xs text-fg-muted">Một phim có thể thuộc nhiều nhóm.</p>
      {data.library.length ? <details className="mt-3"><summary className="cursor-pointer text-sm">Danh sách {data.library.length} phim</summary><ul className="mt-2 max-h-72 space-y-2 overflow-auto text-sm">{data.library.map(item => <li key={item.movieSlug}><span className="font-medium">{item.title}</span><span className="block text-xs text-fg-muted">{[item.favorite && 'Yêu thích', item.watchLater && 'Muốn xem', item.watchStatus === 'watching' && 'Đang xem', item.watchStatus === 'completed' && 'Đã xem'].filter(Boolean).join(' · ') || 'Chưa phân loại'}</span></li>)}</ul></details> : <p className="mt-3 text-sm text-fg-muted">Chưa có dữ liệu thư viện.</p>}
    </>}</section>
    <section className="rounded-lg border border-white/10 p-4"><h4 className="text-sm font-semibold">Sở thích suy ra từ hành vi đã xác minh</h4>{data.errors.sessions ? <p className="mt-2 text-sm text-fg-muted">Nguồn dữ liệu chưa tải được.</p> : <><p className="mt-2 text-xs text-fg-muted">{data.behavioral.sessions} phiên · {data.behavioral.titles} phim · {Math.round(data.behavioral.activeSeconds / 60)} phút hoạt động. Bao gồm phiên đang ghi nhận; không phải KPI lượt xem hợp lệ.</p><Genres items={data.behavioral.topGenres} /><p className="mt-3 text-xs text-fg-muted">Điểm tương đối theo thời gian xem, không phải xác suất yêu thích.</p><h5 className="mt-4 text-sm font-semibold">Thói quen xem</h5><p className="mt-2 text-sm">{data.behavioral.preferredTimeBand ? bands[data.behavioral.preferredTimeBand] : 'Chưa có dữ liệu khung giờ.'} · Giờ Việt Nam</p></>}</section>
    <section className="rounded-lg border border-white/10 p-4"><h4 className="text-sm font-semibold">Player nhúng · ước tính</h4>{data.errors.sessions ? <p className="mt-2 text-sm text-fg-muted">Nguồn dữ liệu chưa tải được.</p> : <><p className="mt-2 text-xs text-fg-muted">{data.estimated.sessions} phiên · {data.estimated.titles} phim · khoảng {Math.round(data.estimated.activeSeconds / 60)} phút. Chỉ phản ánh thời gian trang hiển thị, không cộng vào KPI đã xác minh.</p><Genres items={data.estimated.topGenres} /></>}</section>
    <section className="rounded-lg border border-white/10 p-4"><h4 className="text-sm font-semibold">Bản tổng hợp cá nhân hóa đã lưu</h4>{data.errors.cached ? <p className="mt-2 text-sm text-fg-muted">Nguồn dữ liệu chưa tải được.</p> : data.cached ? <><p className="mt-2 text-xs text-fg-muted">Tính lúc {new Date(data.cached.computedAt).toLocaleString('vi-VN')} · {data.cached.qualifiedTitles} phim hợp lệ · {Math.round(data.cached.activeSeconds / 60)} phút · cửa sổ {data.cached.windowDays} ngày. Bản lưu có thể cũ hơn dữ liệu hiện tại.</p><Genres items={Object.entries(data.cached.genreAffinity || {}).sort((a, b) => b[1] - a[1]).map(([genre, score]) => ({ genre, score }))} /><p className="mt-3 text-xs text-fg-muted">Recommendation engine tại lần tính đó: {data.cached.eligible ? 'đủ dữ liệu' : 'chưa đủ dữ liệu hoặc đã tắt'}.</p></> : <p className="mt-2 text-sm text-fg-muted">Chưa có dữ liệu đã lưu.</p>}</section>
    {data.cached && <section className="rounded-lg border border-white/10 p-4"><h4 className="text-sm font-semibold">Khung giờ trong bản tổng hợp đã lưu</h4><dl className="mt-3 grid grid-cols-2 gap-3 text-sm">{Object.entries(data.cached.preferredTimeBands || {}).map(([key, seconds]) => <div key={key}><dt className="text-fg-muted">{bands[key] || key}</dt><dd>{Math.round(seconds / 60)} phút</dd></div>)}</dl></section>}
    <section className="rounded-lg border border-white/10 p-4"><h4 className="text-sm font-semibold">Tương tác đề xuất</h4>{data.errors.events ? <p className="mt-2 text-sm text-fg-muted">Nguồn dữ liệu chưa tải được.</p> : <><dl className="mt-3 grid grid-cols-2 gap-3 text-sm">{Object.entries(data.interactions).map(([key, value]) => <div key={key}><dt className="text-fg-muted">{key}</dt><dd className="mt-1">{value}</dd></div>)}</dl>{!Object.values(data.interactions).some(Boolean) && <p className="mt-3 text-sm text-fg-muted">Chưa có dữ liệu tương tác.</p>}</>}</section>
    <section className="rounded-lg border border-white/10 p-4"><h4 className="text-sm font-semibold">Resume cũ · dữ liệu client</h4><p className="mt-2 text-sm text-fg-secondary">{data.errors.legacy ? 'Nguồn dữ liệu chưa tải được.' : data.legacy.titles ? `${data.legacy.titles} phim · ${data.legacy.episodes} tập · khoảng ${Math.round(data.legacy.estimatedSeconds / 60)} phút ước tính. Không cộng KPI đã xác minh.` : 'Chưa có dữ liệu resume.'}</p></section>
  </div>
}
