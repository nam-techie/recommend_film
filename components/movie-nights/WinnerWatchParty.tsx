'use client'
import { useEffect, useRef, useState } from 'react'
import { fetchMovieDetail, getImageUrl, movieScore, type MovieDetail } from '@/lib/api'
import { buildWatchPartyEpisodes } from '@/hooks/useWatchParty'
import { CreateWatchPartyDialog } from '@/components/ui/CreateWatchPartyDialog'
import { Button } from '@/components/ui/button'

export function WinnerWatchParty({ slug, locked }: { slug: string; locked: boolean }) {
  return <WinnerRequest key={slug} slug={slug} locked={locked} />
}
function WinnerRequest({ slug, locked }: { slug: string; locked: boolean }) {
  const [detail, setDetail] = useState<MovieDetail | null>(null), [error, setError] = useState(''), [busy, setBusy] = useState(false)
  const controller = useRef<AbortController | null>(null)
  useEffect(() => () => controller.current?.abort(), [])
  const prepare = async () => {
    if (controller.current || locked) return
    const request = new AbortController(); controller.current = request
    const timer = window.setTimeout(() => request.abort(), 10000)
    setBusy(true); setError('')
    try {
      const result = await fetchMovieDetail(slug, { signal: request.signal })
      if (request.signal.aborted) return
      if (!result.status || result.movie?.slug !== slug) throw new Error('Phim không còn trong catalog. Chủ nhóm có thể mở lại vòng chọn phim.')
      setDetail(result)
    } catch (reason) {
      setError(request.signal.aborted ? 'Tải nguồn phim quá lâu. Bạn có thể thử lại.' : reason instanceof Error ? reason.message : 'Chưa tải được nguồn phim.')
    } finally { window.clearTimeout(timer); controller.current = null; setBusy(false) }
  }
  const movie = detail?.movie
  return <section className="space-y-3 border-t border-white/10 pt-6">
    <h2 className="text-xl font-semibold">Cùng xem phim đã chốt</h2>
    <p className="text-sm leading-6 text-fg-secondary">Chủ nhóm tạo phòng xem chung từ phim đã chọn, sau đó mời bạn bè bằng chức năng mời trong phòng. Thành viên không tự động vào phòng; mỗi người vẫn cần quyền truy cập và giới hạn xem hiện hành. Trong phòng có thể chuyển sang Cinema.</p>
    {error && <p role="alert" className="text-sm text-warn">{error}</p>}
    {!movie ? <Button className="min-h-11" disabled={locked || busy} onClick={() => void prepare()}>{busy ? 'Đang lấy nguồn phim…' : 'Chuẩn bị phòng xem chung'}</Button>
      : <CreateWatchPartyDialog movieSlug={movie.slug} movieTitle={movie.name} movieOriginalTitle={movie.origin_name} moviePoster={getImageUrl(movie.poster_url)}
        movieYear={movie.year} movieDuration={movie.time} movieType={movie.type} movieGenres={movie.category?.map(genre => genre.name)}
        movieQuality={movie.quality} movieLanguage={movie.lang} movieRating={movieScore(movie)?.value} episodes={buildWatchPartyEpisodes(detail?.episodes)}>
        <Button className="min-h-11" disabled={locked}>Tạo phòng xem cho nhóm</Button>
      </CreateWatchPartyDialog>}
  </section>
}
