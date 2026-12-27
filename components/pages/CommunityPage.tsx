'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from '@/components/AppLink'
import { Flag, Loader2, Users } from 'lucide-react'
import { AuthDialog } from '@/components/auth/AuthDialog'
import { useAuth } from '@/components/auth/AuthProvider'
import { AccountAvatar } from '@/components/account/AccountAvatar'
import { SocialReviewCard } from '@/components/account/SocialReviewCard'
import { Button } from '@/components/ui/button'
import { MovieImage } from '@/components/ui/MovieImage'
import { PageHeader } from '@/components/ui/PageHeader'
import { useAccount } from '@/hooks/useAccount'
import type { SocialActivity } from '@/lib/account-types'
import type { CommunityFeedItem, CommunityFeedResponse, CommunityFeedTab } from '@/lib/community'
import { cn } from '@/lib/utils'

const relative = new Intl.RelativeTimeFormat('vi', { numeric: 'auto' })
function timeAgo(time: number) {
  const minutes = Math.round((time - Date.now()) / 60_000)
  if (minutes > -1) return 'vừa xong'
  if (minutes > -60) return relative.format(minutes, 'minute')
  if (minutes > -1440) return relative.format(Math.round(minutes / 60), 'hour')
  return relative.format(Math.round(minutes / 1440), 'day')
}
const verbs: Record<SocialActivity['type'], string> = { completed: 'vừa xem xong', watchlist: 'vừa lưu', review: 'vừa đánh giá', follow: 'vừa theo dõi' }

export function CommunityPage() {
  const { user, loading: authLoading } = useAuth()
  const account = useAccount()
  const [tab, setTab] = useState<CommunityFeedTab>('trending')
  const [data, setData] = useState<CommunityFeedResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const load = useCallback(async () => {
    if (!user) return
    setLoading(true); setError(null)
    try {
      const token = await user.getIdToken()
      const response = await fetch(`/api/community/feed?tab=${tab}`, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' })
      const payload = await response.json()
      if (!response.ok) throw new Error(payload.error || 'Chưa tải được cộng đồng.')
      setData(payload)
    } catch (next) { setError(next instanceof Error ? next.message : 'Chưa tải được cộng đồng.') }
    finally { setLoading(false) }
  }, [tab, user])
  useEffect(() => { void load() }, [load])

  const report = async (item: CommunityFeedItem) => {
    if (!user) return
    const token = await user.getIdToken()
    const response = await fetch('/api/community/reports', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ targetType: item.kind, targetId: item.kind === 'review' ? item.review?.id : item.activity?.id, targetUid: item.kind === 'review' ? item.review?.authorUid : item.activity?.actorUid, movieSlug: item.kind === 'review' ? item.review?.movieSlug : item.activity?.movieSlug, reason: 'community_content', details: 'Người dùng báo cáo từ trang cộng đồng.' }) })
    if (response.ok) setNotice('Đã gửi báo cáo, admin sẽ xem lại.')
    else setError(((await response.json().catch(() => ({}))) as { error?: string }).error || 'Chưa gửi được báo cáo.')
  }

  const intro = 'Bạn bè đang xem gì, thấy phim đó ra sao, và ai có cùng gu với bạn.'
  if (authLoading) return <div className="flex min-h-[60vh] items-center justify-center"><Loader2 className="h-7 w-7 animate-spin text-accent" aria-label="Đang tải" /></div>
  if (!user) return (
    <div className="page-shell py-8 lg:py-12">
      <PageHeader title="Cộng đồng" description={intro} />
      <div className="rounded-lg border border-border bg-surface-1 px-6 py-16 text-center">
        <Users className="mx-auto h-9 w-9 text-accent-soft" aria-hidden />
        <h2 className="text-title-2 mt-4 text-fg">Vào xem mọi người đang bàn gì</h2>
        <p className="mt-2 text-sm text-fg-secondary">Lịch sử xem của bạn không hiện ở đây, chỉ có những gì bạn tự chia sẻ.</p>
        <div className="mt-6"><AuthDialog reason="Đăng nhập để xem cộng đồng."><Button variant="play" className="h-11 rounded-full px-6">Đăng nhập</Button></AuthDialog></div>
      </div>
    </div>
  )

  return (
    <div className="page-shell py-8 lg:py-12">
      <PageHeader title="Cộng đồng" description={intro} />
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <section aria-label="Bài mới">
          <div role="tablist" aria-label="Lọc bài" className="mb-6 flex flex-wrap gap-2">
            {([['trending', 'Đang được bàn'], ['following', 'Bạn bè']] as const).map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={cn('min-h-10 rounded-full border px-4 text-sm font-semibold transition-colors', tab === id ? 'border-accent bg-accent/15 text-fg' : 'border-border text-fg-secondary hover:border-accent/50 hover:text-fg')}>{label}</button>)}
          </div>
          {error && <p role="alert" className="mb-5 rounded-lg border border-warn/30 bg-warn/10 px-4 py-3 text-sm text-fg-secondary">{error}</p>}
          {notice && <p role="status" className="mb-5 rounded-lg border border-ok/30 bg-ok/10 px-4 py-3 text-sm text-fg-secondary">{notice}</p>}
          {loading && !data ? <div className="flex min-h-52 items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-accent" aria-label="Đang tải bài" /></div> : data?.items.length ? (
            <ul className="space-y-6">
              {data.items.map((item) => <li key={item.id}>{item.review ? <ReviewPost item={item} actor={account.degraded ? null : account.profile} onReport={() => void report(item)} /> : item.activity && <ActivityLine activity={item.activity} />}</li>)}
            </ul>
          ) : (
            <div className="rounded-lg border border-border bg-surface-1 px-6 py-14 text-center">
              <h2 className="text-title-2 text-fg">{tab === 'following' ? 'Bạn bè chưa đăng gì' : 'Chưa có bài nào'}</h2>
              <p className="mt-2 text-sm text-fg-secondary">Xem xong một phim, chấm điểm cho nó, bài của bạn sẽ nằm ở đây.</p>
              <Button asChild variant="play" className="mt-5 h-11 rounded-full px-6"><Link href="/history">Chấm điểm phim đã xem</Link></Button>
            </div>
          )}
        </section>

        <aside className="h-fit rounded-lg border border-border bg-surface-1 p-5 lg:sticky lg:top-28">
          <h2 className="font-semibold text-fg">Cùng gu với bạn</h2>
          {data?.tasteMatches.length ? (
            <ul className="mt-3 space-y-1">
              {data.tasteMatches.map((profile) => <li key={profile.uid}><Link href={`/u/${profile.username}`} className="-mx-2 flex items-center gap-3 rounded-md p-2 transition-colors hover:bg-surface-2"><AccountAvatar name={profile.displayName} src={profile.avatar} className="h-10 w-10 shrink-0 text-xs" /><span className="min-w-0"><span className="block truncate text-sm font-semibold text-fg">{profile.displayName}</span><span className="block truncate text-xs text-fg-muted">Cùng thích {profile.sharedGenres.join(', ')}</span></span></Link></li>)}
            </ul>
          ) : <p className="mt-2 text-sm leading-6 text-fg-muted">Chọn thể loại yêu thích trong <Link href="/account?tab=profile" className="underline underline-offset-4 hover:text-fg">hồ sơ</Link> và bật “Gợi ý người cùng gu” trong <Link href="/account?tab=privacy" className="underline underline-offset-4 hover:text-fg">quyền riêng tư</Link>.</p>}
        </aside>
      </div>
    </div>
  )
}

/** The film's poster beside the review; likes and replies work right here. */
function ReviewPost({ item, actor, onReport }: { item: CommunityFeedItem; actor: ReturnType<typeof useAccount>['profile']; onReport: () => void }) {
  const review = item.review!
  return (
    <article className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-4 sm:grid-cols-[6.5rem_minmax(0,1fr)] sm:gap-5">
      <Link href={`/movie/${review.movieSlug}`} aria-label={review.movieTitle} className="relative block aspect-[2/3] h-fit overflow-hidden rounded-lg bg-surface-2 ring-1 ring-white/[0.07] hover:ring-accent/50"><MovieImage src={review.poster} alt="" fallbackLabel={review.movieTitle} fill sizes="104px" className="object-cover" /></Link>
      <div className="min-w-0">
        <div className="mb-3 flex items-start justify-between gap-3">
          <div className="min-w-0"><Link href={`/movie/${review.movieSlug}`} className="block truncate font-display text-lg font-bold text-fg hover:text-accent-soft">{review.movieTitle}</Link><p className="text-sm text-fg-muted">{timeAgo(item.createdAt)}</p></div>
          <Button size="icon" variant="ghost" aria-label={`Báo cáo bài của ${review.authorName}`} title="Báo cáo" onClick={onReport} className="shrink-0 text-fg-muted hover:text-bad"><Flag className="h-4 w-4" aria-hidden /></Button>
        </div>
        <SocialReviewCard review={review} actor={actor} />
      </div>
    </article>
  )
}

function ActivityLine({ activity }: { activity: SocialActivity }) {
  return (
    <div className="flex items-center gap-3 rounded-lg border border-border bg-surface-1 p-3">
      <AccountAvatar name={activity.actorName} src={activity.actorAvatar} className="h-10 w-10 shrink-0 text-xs" />
      <p className="min-w-0 flex-1 text-sm leading-6 text-fg-secondary">
        <Link href={`/u/${activity.actorUsername}`} className="font-semibold text-fg hover:text-accent-soft">{activity.actorName}</Link> {verbs[activity.type]} {activity.movieTitle && activity.movieSlug ? <Link href={`/movie/${activity.movieSlug}`} className="font-semibold text-fg hover:text-accent-soft">{activity.movieTitle}</Link> : activity.targetName}
        <span className="block text-xs text-fg-muted">{timeAgo(activity.createdAt)}</span>
      </p>
      {activity.movieSlug && <Link href={`/movie/${activity.movieSlug}`} aria-hidden tabIndex={-1} className="relative h-16 w-11 shrink-0 overflow-hidden rounded-sm bg-surface-2"><MovieImage src={activity.poster} alt="" fill sizes="44px" className="object-cover" /></Link>}
    </div>
  )
}
