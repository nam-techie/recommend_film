'use client'

import { useEffect, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { onValue, ref } from 'firebase/database'
import { useAccount } from '@/hooks/useAccount'
import { useAuth } from '@/components/auth/AuthProvider'
import { AuthDialog } from '@/components/auth/AuthDialog'
import { SocialReviewCard } from '@/components/account/SocialReviewCard'
import { Button } from '@/components/ui/button'
import { SocialReview } from '@/lib/account-types'
import { saveReview, writeActivity } from '@/lib/account-service'
import { database } from '@/lib/firebase'
import { cn } from '@/lib/utils'

const MIN_REVIEW_LENGTH = 3

export function MovieSocialPanel({ movie }: { movie: { slug: string; title: string; poster?: string; year?: number } }) {
  const { user } = useAuth()
  const account = useAccount()
  const [reviews, setReviews] = useState<SocialReview[]>([])
  const [rating, setRating] = useState(8)
  const [content, setContent] = useState('')
  const [spoiler, setSpoiler] = useState(false)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [noticeError, setNoticeError] = useState(false)
  const trimmedLength = content.trim().length

  useEffect(() => {
    if (!database) return
    return onValue(
      ref(database, `reviews/${movie.slug}`),
      (snapshot) => setReviews(Object.values((snapshot.val() || {}) as Record<string, SocialReview>).sort((a, b) => b.updatedAt - a.updatedAt)),
      () => { setReviews([]); setNoticeError(true); setNotice('Chưa tải được đánh giá. Hãy thử lại sau.') },
    )
  }, [movie.slug])

  useEffect(() => {
    const own = reviews.find((item) => item.authorUid === user?.uid)
    if (own) { setRating(own.rating); setContent(own.content); setSpoiler(Boolean(own.spoiler)) }
  }, [reviews, user?.uid])

  const save = async () => {
    if (!account.profile || account.degraded || trimmedLength < MIN_REVIEW_LENGTH || rating < 1 || rating > 10) return
    setSaving(true); setNotice(null); setNoticeError(false)
    try {
      await saveReview(account.profile, { movieSlug: movie.slug, movieTitle: movie.title, poster: movie.poster, rating, content: content.trim(), spoiler })
      await writeActivity(account.profile.uid, { actorUid: account.profile.uid, actorName: account.profile.displayName, actorUsername: account.profile.username, actorAvatar: account.profile.avatar, type: 'review', movieSlug: movie.slug, movieTitle: movie.title, poster: movie.poster }).catch(() => undefined)
      setNotice('Đã lưu đánh giá.')
    } catch (error) {
      setNoticeError(true)
      setNotice(error instanceof Error && /permission/i.test(error.message) ? 'Chưa gửi được đánh giá. Hãy thử lại sau.' : error instanceof Error ? error.message : 'Chưa lưu được đánh giá.')
    } finally { setSaving(false) }
  }

  const own = reviews.some((item) => item.authorUid === user?.uid)
  const average = reviews.length ? reviews.reduce((sum, item) => sum + item.rating, 0) / reviews.length : 0

  return (
    <section aria-labelledby="reviews-heading" className="space-y-5">
      <h2 id="reviews-heading" className="text-title-2 text-fg">Đánh giá{reviews.length > 0 && <span className="ml-3 text-base font-medium text-fg-muted">{average.toFixed(1)}/10 từ {reviews.length} người</span>}</h2>

      {user && account.profile && !account.degraded ? (
        <div className="rounded-lg border border-border bg-surface-1 p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
            <h3 className="font-semibold text-fg">{own ? 'Sửa đánh giá của bạn' : 'Bạn chấm phim này mấy điểm?'}</h3>
            <div role="radiogroup" aria-label="Điểm" className="grid w-full max-w-md grid-cols-10 gap-1 sm:w-auto">
              {Array.from({ length: 10 }, (_, index) => index + 1).map((value) => <button key={value} type="button" role="radio" aria-checked={value === rating} aria-label={`${value} điểm`} onClick={() => setRating(value)} className={cn('flex h-10 min-w-0 items-center justify-center rounded-md text-sm font-semibold transition-colors sm:w-10', value <= rating ? 'bg-rating/20 text-rating' : 'bg-surface-2 text-fg-muted hover:text-fg')}>{value}</button>)}
            </div>
          </div>
          <textarea value={content} onChange={(event) => { setContent(event.target.value.slice(0, 1200)); setNotice(null) }} rows={3} aria-label="Nội dung đánh giá" placeholder="Phim hay ở đâu, dở ở đâu?" className="mt-4 w-full rounded-md border border-border bg-bg px-3 py-3 text-sm text-fg outline-none focus:ring-2 focus:ring-accent" />
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-3">
            <label className="flex min-h-10 cursor-pointer items-center gap-2 text-sm text-fg-secondary"><input type="checkbox" checked={spoiler} onChange={(event) => setSpoiler(event.target.checked)} className="h-4 w-4" />Có tiết lộ nội dung</label>
            {trimmedLength > 0 && trimmedLength < MIN_REVIEW_LENGTH && <span className="text-sm text-fg-muted">Viết thêm một chút nữa nhé.</span>}
            {notice && <span role="status" className={cn('text-sm', noticeError ? 'text-bad' : 'text-ok')}>{notice}</span>}
            <Button disabled={saving || trimmedLength < MIN_REVIEW_LENGTH} onClick={() => void save()} className="ml-auto h-11 px-6">{saving ? <Loader2 className="h-4 w-4 animate-spin" aria-label="Đang lưu" /> : own ? 'Lưu lại' : 'Gửi đánh giá'}</Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-border bg-surface-1 p-4 sm:p-6">
          <p className="text-sm text-fg-secondary">{user ? 'Chưa tải được tài khoản của bạn. Hãy tải lại trang.' : 'Bạn thấy phim này thế nào?'}</p>
          {!user && <AuthDialog reason="Đăng nhập để chấm điểm và bình luận."><Button variant="outline" className="h-11 px-6">Đăng nhập để đánh giá</Button></AuthDialog>}
        </div>
      )}

      {reviews.length > 0
        ? <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">{reviews.map((review) => <SocialReviewCard key={review.id} review={review} actor={account.degraded ? null : account.profile} onReviewDeleted={(deleted) => { if (deleted.authorUid === user?.uid) { setContent(''); setRating(8); setSpoiler(false); setNotice('Đã xóa đánh giá.'); setNoticeError(false) } }} />)}</div>
        : <p className="text-sm text-fg-muted">Chưa ai đánh giá. Bạn có thể là người đầu tiên.</p>}
    </section>
  )
}
