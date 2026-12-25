'use client'

import Link from '@/components/AppLink'
import { MonetizationLink } from '@/components/monetization/MonetizationLink'
import { useEffect, useState } from 'react'
import type { User } from 'firebase/auth'
import { useAuth } from '@/components/auth/AuthProvider'
import { useEntitlement } from '@/hooks/useEntitlement'
import { Button } from '@/components/ui/button'
import { DNA_TIME_LABELS, MOVIE_DNA_LABELS, type DnaGenre, type MovieDnaResponse } from '@/lib/movie-dna'

export function MovieDnaPanel() {
  const { user } = useAuth()
  const { entitlement } = useEntitlement()
  if (!user) return null
  const plan = entitlement?.uid === user.uid ? entitlement.plan : 'normal'
  // Remount on identity/tier change: never paint the previous account's details.
  return <MovieDnaRequest key={user.uid + ':' + plan} user={user} />
}

function MovieDnaRequest({ user }: { user: Pick<User, 'uid' | 'getIdToken'> }) {
  const [data, setData] = useState<MovieDnaResponse | null>(null)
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
        const response = await fetch('/api/me/movie-dna', { headers: { Authorization: 'Bearer ' + token }, cache: 'no-store', signal: controller.signal })
        const payload = await response.json()
        if (!response.ok) throw new Error(payload.error || 'Chưa tải được Movie DNA. Hãy thử lại.')
        if (payload.version !== 'movie-dna-v1' || !Array.isArray(payload.genres)) throw new Error('Dữ liệu Movie DNA chưa đầy đủ. Hãy thử lại.')
        if (!controller.signal.aborted) setData(payload)
      } catch (failure) {
        if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : 'Chưa tải được Movie DNA.')
      }
    })()
    return () => controller.abort()
  }, [user, revision])
  return <section aria-label="Movie DNA" aria-busy={!data && !error} className="mb-6 rounded-2xl border border-white/10 bg-white/[0.035] p-5 sm:p-6">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><h2 className="text-xl font-semibold">Movie DNA</h2><p className="mt-1 text-sm text-fg-secondary">Gu phim từ những gì bạn thực sự xem. Chỉ bạn thấy.</p></div>
      <Button variant="outline" onClick={refresh} disabled={!data && !error}>Làm mới Movie DNA</Button>
    </div>
    {error ? <p role="alert" className="mt-5 text-sm text-warn">{error}</p>
      : !data ? <p role="status" className="mt-5 text-sm text-fg-secondary">Đang tổng hợp gu phim…</p>
      : <MovieDnaDetails data={data} />}
    <p className="mt-6 text-sm text-fg-muted"><Link href="/account?tab=privacy" className="underline underline-offset-4">Quản lý cá nhân hóa</Link></p>
  </section>
}

function GenreList({ genres }: { genres: DnaGenre[] }) {
  if (!genres.length) return <p className="mt-3 text-sm text-fg-muted">Chưa có metadata thể loại phù hợp trong các lượt xem này.</p>
  return <ol className="mt-4 space-y-4">{genres.map(genre => <li key={genre.name}>
    <div className="mb-2 flex items-baseline justify-between gap-4 text-sm"><span className="min-w-0 break-words">{genre.name}</span><span className="shrink-0 tabular-nums text-fg-secondary">{genre.affinity}/100</span></div>
    <div aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-accent" style={{ width: Math.max(0, Math.min(100, genre.affinity)) + '%' }} /></div>
  </li>)}</ol>
}

export function MovieDnaDetails({ data }: { data: MovieDnaResponse }) {
  if (data.state === 'disabled') return <div className="mt-5"><h3 className="font-semibold">Movie DNA đang tắt</h3><p className="mt-2 max-w-2xl text-sm leading-6 text-fg-secondary">Bạn đã tắt cá nhân hóa. Movie DNA không đọc lịch sử hoặc sở thích phim. Bạn có thể bật lại trong phần quyền riêng tư.</p></div>
  if (data.state === 'collecting') return <div className="mt-5"><h3 className="font-semibold">Gu phim cần thêm thời gian</h3><p className="mt-2 text-sm leading-6 text-fg-secondary">Cần ít nhất 3 phim khác nhau và 60 phút xem hợp lệ trong 180 ngày để tránh kết luận từ quá ít dữ liệu.</p><p className="mt-2 text-sm text-fg-secondary">Hiện có {data.sample.titles} phim · {data.sample.minutes} phút.</p><Link href="/search" className="mt-3 inline-block py-2 text-sm text-accent-soft underline underline-offset-4">Khám phá phim</Link></div>
  return <div className="mt-6 space-y-6">
    <p className="text-sm text-fg-secondary">{MOVIE_DNA_LABELS[data.level]} · {data.sample.titles} phim · {data.sample.minutes} phút xem hợp lệ / 180 ngày</p>
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
      <div><h3 className="font-semibold">Thể loại nổi bật</h3><GenreList genres={data.genres} /><p className="mt-3 text-xs leading-5 text-fg-muted">Điểm tương đối theo thời gian xem; thể loại cao nhất là 100. Không phải xác suất thích phim.</p></div>
      {data.full && <div className="space-y-6">
        <div><h3 className="font-semibold">Khung giờ thường xem</h3><dl className="mt-3 space-y-2">{data.full.timeBands.map(band => <div key={band.name} className="flex justify-between gap-3 text-sm"><dt className="text-fg-secondary">{DNA_TIME_LABELS[band.name]}</dt><dd className="tabular-nums">{band.percent}%</dd></div>)}</dl><p className="mt-2 text-xs leading-5 text-fg-muted">Theo giờ bắt đầu phiên tại Việt Nam, tính tỷ trọng thời gian xem; số làm tròn có thể lệch 100%.</p></div>
        <div><h3 className="font-semibold">Mức hoàn tất phiên xem</h3><p className="mt-2 text-sm text-fg-secondary"><span className="font-semibold tabular-nums text-fg">{data.full.completionPercent}%</span> phiên hợp lệ được ghi nhận xem đến cuối. Một tập hoàn tất không có nghĩa là đã xem xong cả phim bộ.</p></div>
        <div><h3 className="font-semibold">Thể loại bạn tự chọn</h3><p className="mt-2 break-words text-sm text-fg-secondary">{data.full.favoriteGenres.join(' · ') || 'Bạn chưa chọn thể loại yêu thích.'}</p><Link href="/account?tab=profile" className="mt-2 inline-block py-2 text-sm underline underline-offset-4">Chỉnh sở thích phim</Link></div>
      </div>}
    </div>
    {data.advanced && <div className="border-t border-white/10 pt-6"><h3 className="font-semibold">Gu gần đây · 30 ngày</h3><p className="mt-2 text-sm leading-6 text-fg-secondary">Ưu tiên các phiên mới hơn, trọng số giảm một nửa sau 7 ngày. Thứ hạng 180 ngày giúp đối chiếu, không phải kết luận bạn đã đổi gu.</p>
      <GenreList genres={data.advanced.recentGenres} />
      {data.advanced.recentState === 'collecting' && <p className="mt-3 text-sm leading-6 text-fg-secondary">Chưa đủ dữ liệu gần đây. Cần ít nhất 3 phim và 60 phút xem hợp lệ trong 30 ngày để đối chiếu gu.</p>}
      {data.advanced.insights?.map(insight => <p key={insight} className="mt-3 text-sm leading-6 text-fg-secondary">{insight}</p>)}
      <ul className="mt-4 space-y-2 text-sm text-fg-secondary">{data.advanced.recentGenres.map((genre, i) => <li key={genre.name} className="break-words">{genre.name}: hạng {i + 1} gần đây · {genre.longTermRank ? 'hạng ' + genre.longTermRank + ' trong 180 ngày' : 'chưa có hạng dài hạn'}</li>)}</ul>
    </div>}
    {data.advanced?.viewing && <div className="border-t border-white/10 pt-6">
      <h3 className="font-semibold">Phân bổ thể loại và quay lại tựa phim</h3>
      <p className="mt-3 text-sm leading-6 text-fg-secondary">{data.advanced.viewing.returningTitles}/{data.advanced.viewing.titles} tựa xuất hiện trong nhiều phiên xem hợp lệ. Có thể là xem tiếp tập hoặc tiếp tục phiên trước, không đồng nghĩa xem lại phim.</p>
      <p className="mt-3 text-sm leading-6 text-fg-secondary">{data.advanced.viewing.genreBalancePercent === null
        ? 'Chưa đủ phiên có metadata để tính độ phân bổ thể loại.'
        : `Độ phân bổ thể loại: ${data.advanced.viewing.genreBalancePercent}/100 trên ${data.advanced.viewing.genreCount} thể loại được ghi nhận. Điểm cao nghĩa là thời gian phân bổ đều hơn, không phải đánh giá gu tốt hơn.`}</p>
      <p className="mt-2 text-xs leading-5 text-fg-muted">{data.advanced.viewing.taggedSessionPercent}% phiên có metadata thể loại. Mỗi phiên chia đều số phút cho các thể loại của phim; không dùng phiên nhúng ước tính. Chỉ mô tả 180 ngày đã ghi nhận, không xác nhận việc khám phá thể loại mới.</p>
    </div>}
    {data.level === 'preview' && <p className="text-sm leading-6 text-fg-secondary">CinePass xem trước 2 thể loại. Plus mở thêm thể loại, khung giờ và mức hoàn tất; Ultra thêm gu gần đây. <MonetizationLink context="movie_dna" locked href="/pricing" className="text-accent-soft underline underline-offset-4">So sánh quyền lợi</MonetizationLink></p>}
    {Boolean(data.full?.weekly?.length) && <div className="border-t border-white/10 pt-6"><h3 className="font-semibold">Nhịp xem · 4 tuần gần đây</h3>
      <dl className="mt-3 space-y-3">{data.full!.weekly!.map((week, index) => <div key={week.from} className="flex flex-wrap justify-between gap-x-4 gap-y-1 text-sm"><dt className="text-fg-secondary">{index === 0 ? '7 ngày gần nhất' : `${index * 7 + 1}–${(index + 1) * 7} ngày trước`}</dt><dd className="tabular-nums">{week.minutes} phút · {week.sessions} phiên · {week.completionPercent}% hoàn tất</dd></div>)}</dl>
      <p className="mt-3 text-xs leading-5 text-fg-muted">Các khoảng 7 ngày tính lùi từ thời điểm tổng hợp; chỉ tính phiên xem hợp lệ đã kết thúc, không phải số phim hoặc tập khác nhau.</p>
    </div>}
    <details className="border-t border-white/10 pt-4"><summary className="cursor-pointer py-2 text-sm font-medium">Dữ liệu và giới hạn</summary><p className="mt-2 max-w-2xl text-sm leading-6 text-fg-secondary">Chỉ dùng phiên xem hợp lệ trong 180 ngày và sở thích thể loại bạn chọn. Phiên xem hoàn tất tăng trọng số thể loại 25%. Không suy diễn tính cách, sức khỏe hay thuộc tính nhạy cảm. Chưa có metadata chuẩn hóa để phân tích chủ đề hoặc thời lượng phim ưa thích. Không lấy số phút đã xem làm thời lượng phim.</p></details>
  </div>
}
