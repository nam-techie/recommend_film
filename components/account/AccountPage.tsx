'use client'

import dynamic from 'next/dynamic'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import Link from '@/components/AppLink'
import { useRouter, useSearchParams } from 'next/navigation'
import { AlertTriangle, BarChart3, Bell, Bookmark, Check, ChevronRight, Eye, Film, Heart, History, KeyRound, MessageCircle, LayoutDashboard, Loader2, Lock, LogOut, RefreshCcw, Save, Settings, Ticket, Trash2, UserPlus, UserRound, Users, X } from 'lucide-react'
import { useAccount } from '@/hooks/useAccount'
import { useAuth } from '@/components/auth/AuthProvider'
import { AccountPlanCard } from '@/components/account/AccountPlanCard'
import { MembershipBadge } from '@/components/monetization/MembershipBadge'
import { useWatchProgress } from '@/hooks/useWatchProgress'
import { AccountAvatar } from '@/components/account/AccountAvatar'
import { EmailNotificationSetting } from '@/components/account/EmailNotificationSetting'
import { PresenceBadge } from '@/components/account/PresenceBadge'
import { PersonalizationSetting } from '@/components/account/PersonalizationSetting'
import { ProfileCoverPreview } from '@/components/account/ProfileCoverPreview'
import { ProfileMediaControls } from '@/components/account/ProfileMediaControls'
import { ResumeRow } from '@/components/sections/ContinueWatching'
import { SessionsPanel } from '@/components/account/SessionsPanel'
import { SectionHeading } from '@/components/sections/SectionHeading'
import { ConfirmButton } from '@/components/ui/ConfirmButton'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { MovieImage } from '@/components/ui/MovieImage'
import { PageHeader } from '@/components/ui/PageHeader'
import type { AccountNotification, AccountSettings, PublicProfile, WatchlistMovie } from '@/lib/account-types'
import { usernameAvailable } from '@/lib/account-service'
import { openFriendChat } from '@/lib/friend-chat'
import { auth } from '@/lib/firebase'
import { PLAN_DEFINITIONS } from '@/lib/monetization'
import { cn } from '@/lib/utils'
import { useEntitlement } from '@/hooks/useEntitlement'

const loading = () => <div aria-busy="true" className="h-24 animate-pulse rounded-lg bg-surface-1" />
const PaymentHistoryPanel = dynamic(() => import('@/components/account/PaymentHistoryPanel').then((module) => module.PaymentHistoryPanel), { ssr: false, loading })
const ViewingStats = dynamic(() => import('@/components/account/ViewingStats').then((module) => module.ViewingStats), { ssr: false, loading })
const MovieListsPanel = dynamic(() => import('@/components/account/MovieListsPanel').then((module) => module.MovieListsPanel), { ssr: false, loading })
const ShareCardBuilder = dynamic(() => import('@/components/account/ShareCardBuilder').then((module) => module.ShareCardBuilder), { ssr: false, loading })
const FriendSearchPanel = dynamic(() => import('@/components/account/FriendSearchPanel').then((module) => module.FriendSearchPanel), { ssr: false, loading })
const GithubStarClaimPanel = dynamic(() => import('@/components/account/GithubStarClaimPanel').then((module) => module.GithubStarClaimPanel), { ssr: false, loading })
const FeedbackHistoryPanel = dynamic(() => import('@/components/account/FeedbackHistoryPanel').then((module) => module.FeedbackHistoryPanel), { ssr: false, loading })

type Tab = 'overview' | 'movies' | 'stats' | 'friends' | 'notifications' | 'profile' | 'plan' | 'privacy' | 'security'
type MovieFilter = 'all' | 'watchLater' | 'favorite' | 'watching' | 'completed'
const tabLabels: Record<Tab, string> = { overview: 'Tổng quan', movies: 'Phim của tôi', stats: 'Thống kê', friends: 'Bạn bè', notifications: 'Thông báo', profile: 'Hồ sơ', plan: 'Gói và hỗ trợ', privacy: 'Riêng tư', security: 'Bảo mật' }
/** The menu. A section with several tabs opens on its first one and lists the rest above the page. */
const sections: Array<{ label: string; icon: typeof UserRound; tabs: Tab[] }> = [
  { label: 'Tổng quan', icon: LayoutDashboard, tabs: ['overview'] },
  { label: 'Phim của tôi', icon: Bookmark, tabs: ['movies'] },
  { label: 'Thống kê', icon: BarChart3, tabs: ['stats'] },
  { label: 'Bạn bè', icon: Users, tabs: ['friends', 'notifications'] },
  { label: 'Cài đặt', icon: Settings, tabs: ['profile', 'plan', 'privacy', 'security'] },
]
const movieFilters: Array<{ id: MovieFilter; label: string; keep: (item: WatchlistMovie) => boolean }> = [
  { id: 'all', label: 'Tất cả', keep: () => true },
  { id: 'watchLater', label: 'Xem sau', keep: (item) => Boolean(item.watchLater) },
  { id: 'favorite', label: 'Yêu thích', keep: (item) => Boolean(item.favorite) },
  { id: 'watching', label: 'Đang xem', keep: (item) => item.watchStatus === 'watching' },
  { id: 'completed', label: 'Đã xem', keep: (item) => item.watchStatus === 'completed' },
]
const favoriteGenres = ['Hành động', 'Tình cảm', 'Hài', 'Kinh dị', 'Khoa học viễn tưởng', 'Hoạt hình', 'Tâm lý', 'Hình sự', 'Phiêu lưu', 'Cổ trang', 'Tài liệu', 'Gia đình']
const privacyOptions = [
  { key: 'profilePublic', label: 'Hồ sơ công khai', text: 'Người khác mở được trang cá nhân của bạn.', icon: Eye },
  { key: 'showRecentMovies', label: 'Hiện phim xem gần đây', text: 'Chỉ hiện tên phim, không hiện xem tới đâu.', icon: History },
  { key: 'showWatchlist', label: 'Hiện danh sách phim', text: 'Mọi người xem được các phim bạn đã lưu.', icon: Bookmark },
  { key: 'showActivity', label: 'Hiện hoạt động', text: 'Hiện đánh giá và những phim bạn vừa lưu.', icon: Users },
  { key: 'allowWatchPartyInvites', label: 'Nhận lời mời xem chung', text: 'Người khác mời được bạn vào phòng.', icon: Film },
  { key: 'allowMessageRequests', label: 'Nhận tin nhắn từ người lạ', text: 'Người chưa là bạn bè gửi được tối đa 3 tin, nằm ở mục Tin nhắn chờ.', icon: MessageCircle },
  { key: 'allowTasteDiscovery', label: 'Gợi ý người cùng gu', text: 'Dựa vào thể loại bạn thích. Lịch sử xem không bị công khai.', icon: Users },
] as const
const formatDate = (time: number) => new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(time)
const box = 'rounded-lg border border-border bg-surface-1'

/** One saved film: poster, name and three buttons big enough for a thumb. */
function LibraryCard({ item, onChange, onRemove }: { item: WatchlistMovie; onChange: (change: { watchLater?: boolean; favorite?: boolean }) => void; onRemove: () => void }) {
  const toggle = 'flex h-11 w-11 items-center justify-center rounded-full transition-colors'
  return (
    <li className="min-w-0">
      <Link href={`/movie/${item.movieSlug}`} className="group block rounded-lg">
        <span className="relative block aspect-[2/3] overflow-hidden rounded-lg bg-surface-2 ring-1 ring-white/[0.07] group-hover:ring-accent/50"><MovieImage src={item.poster} alt="" fallbackLabel={item.title} fill sizes="(max-width: 640px) 44vw, (max-width: 1024px) 29vw, 200px" className="object-cover" /></span>
        <h3 className="mt-2 truncate text-sm font-semibold text-fg group-hover:text-accent-soft">{item.title}</h3>
      </Link>
      <div className="-ml-2 flex items-center">
        <button type="button" aria-pressed={Boolean(item.watchLater)} aria-label={`Xem sau ${item.title}`} title="Xem sau" onClick={() => onChange({ watchLater: !item.watchLater })} className={cn(toggle, item.watchLater ? 'text-accent-soft' : 'text-fg-muted hover:text-fg')}><Bookmark className={cn('h-5 w-5', item.watchLater && 'fill-current')} aria-hidden /></button>
        <button type="button" aria-pressed={Boolean(item.favorite)} aria-label={`Yêu thích ${item.title}`} title="Yêu thích" onClick={() => onChange({ favorite: !item.favorite })} className={cn(toggle, item.favorite ? 'text-bad' : 'text-fg-muted hover:text-fg')}><Heart className={cn('h-5 w-5', item.favorite && 'fill-current')} aria-hidden /></button>
        <span className="ml-auto"><ConfirmButton variant="ghost" size="icon-lg" iconSize="lg" aria-label={`Bỏ ${item.title} khỏi danh sách`} confirm="Bỏ?" onConfirm={onRemove} className="rounded-full text-fg-muted hover:text-bad"><Trash2 aria-hidden /></ConfirmButton></span>
      </div>
    </li>
  )
}

export function AccountPage() {
  const router = useRouter(); const searchParams = useSearchParams(); const { user, loading: authLoading, logout, sendVerification, updateIdentity, deleteCurrentAccount, resetPassword } = useAuth()
  const account = useAccount(); const { records, episodeRecords } = useWatchProgress()
  const { entitlement } = useEntitlement()
  const [tab, setTab] = useState<Tab>('overview'); const [draft, setDraft] = useState<PublicProfile | null>(null); const [usernameState, setUsernameState] = useState<'idle' | 'checking' | 'available' | 'taken'>('idle')
  const [settingsBusy, setSettingsBusy] = useState(false)
  const [saving, setSaving] = useState(false); const [message, setMessage] = useState<string | null>(null); const [deleteOpen, setDeleteOpen] = useState(false); const [deletePassword, setDeletePassword] = useState('')
  const [movieFilter, setMovieFilter] = useState<MovieFilter>('all')
  const [securityMessage, setSecurityMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)
  const [securityBusy, setSecurityBusy] = useState<'verification' | 'reset' | null>(null)
  const [watchHours, setWatchHours] = useState<number | null>(null)

  useEffect(() => { if (!authLoading && !user) router.replace('/login?returnUrl=/account') }, [authLoading, router, user])
  useEffect(() => {
    if (!user) return
    let active = true
    void user.getIdToken().then((token) => fetch('/api/me/analytics-summary?range=30d', { headers: { Authorization: `Bearer ${token}` } })).then(async (response) => {
      if (!response.ok) return
      const payload = await response.json() as { watchHours: number }
      if (active) setWatchHours(payload.watchHours)
    }).catch(() => undefined)
    return () => { active = false }
  }, [user])
  useEffect(() => {
    const requestedTab = searchParams.get('tab') || (searchParams.get('upgrade') ? 'plan' : null)
    // The old activity tab now lives under security.
    setTab(requestedTab === 'activity' ? 'security' : requestedTab && Object.hasOwn(tabLabels, requestedTab) ? requestedTab as Tab : 'overview')
  }, [searchParams])
  useEffect(() => {
    const notice = window.sessionStorage.getItem('cinemind:auth-notice')
    if (!notice) return
    window.sessionStorage.removeItem('cinemind:auth-notice')
    setTab('security')
    setSecurityMessage({ tone: 'error', text: notice })
    router.replace('/account?tab=security', { scroll: false })
  }, [router])
  useEffect(() => { if (account.profile) setDraft(account.profile) }, [account.profile])
  useEffect(() => {
    if (!draft || draft.username === account.profile?.username) { setUsernameState('idle'); return }
    setUsernameState('checking'); const timer = window.setTimeout(() => { void usernameAvailable(draft.username, user?.uid).then((available) => setUsernameState(available ? 'available' : 'taken')) }, 400)
    return () => window.clearTimeout(timer)
  }, [account.profile?.username, draft?.username, user?.uid])

  const recent = useMemo(() => Object.values(records).sort((a, b) => b.updatedAt - a.updatedAt), [records])
  const unfinished = useMemo(() => recent.filter((item) => !item.completed && item.duration > 0).slice(0, 12), [recent])
  const watchlistItems = useMemo(() => Object.values(account.watchlist).sort((a, b) => b.updatedAt - a.updatedAt), [account.watchlist])
  const profileDirty = useMemo(() => Boolean(draft && account.profile && JSON.stringify(draft) !== JSON.stringify(account.profile)), [account.profile, draft])
  useEffect(() => { const warn = (event: BeforeUnloadEvent) => { if (!profileDirty) return; event.preventDefault(); event.returnValue = '' }; window.addEventListener('beforeunload', warn); return () => window.removeEventListener('beforeunload', warn) }, [profileDirty])

  if (authLoading || account.loading || !user || !account.profile || !draft) return <div className="flex min-h-[70vh] items-center justify-center"><Loader2 className="h-9 w-9 animate-spin text-accent" aria-label="Đang tải tài khoản" /></div>
  const hasEmailIdentity = !user.isAnonymous && Boolean(user.email)

  const selectTab = (nextTab: Tab) => {
    setTab(nextTab); setMessage(null)
    router.replace(`/account?tab=${nextTab}`, { scroll: false })
  }

  const openNotification = async (item: AccountNotification) => {
    await account.markNotificationsRead(item.id).catch(() => undefined)
    if ('eventId' in item) {
      if (item.href) router.push(item.href)
      return
    }
    const expired = Boolean(item.expiresAt && item.expiresAt <= Date.now())
    if (item.type === 'watch_party_invite' && item.roomId && !expired) router.push(`/watch-party/${item.roomId}`)
    if (item.type === 'movie_invite' && item.movieSlug) router.push(`/movie/${item.movieSlug}`)
  }

  const runSecurityAction = async (kind: 'verification' | 'reset', action: () => Promise<void>, success: string) => {
    setSecurityBusy(kind)
    setSecurityMessage(null)
    try {
      await action()
      setSecurityMessage({ tone: 'success', text: success })
    } catch (error) {
      setSecurityMessage({ tone: 'error', text: error instanceof Error ? error.message : 'Không gửi được email. Hãy thử lại.' })
    } finally {
      setSecurityBusy(null)
    }
  }

  const saveProfile = async () => {
    if (account.degraded) { setMessage('Hãy khôi phục kết nối dữ liệu trước khi lưu hồ sơ.'); return }
    if (usernameState === 'taken' || usernameState === 'checking') return
    setSaving(true); setMessage(null)
    try {
      const token = await auth?.currentUser?.getIdToken()
      if (!token) throw new Error('Bạn cần đăng nhập lại.')
      const response = await fetch('/api/me/profile', { method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ expectedUpdatedAt: account.profile!.updatedAt, displayName: draft.displayName, username: draft.username, bio: draft.bio || '', favoriteGenres: draft.favoriteGenres }) })
      const payload = await response.json() as { profile?: PublicProfile; error?: string }
      if (!response.ok || !payload.profile) throw new Error(payload.error || 'Không lưu được hồ sơ.')
      await updateIdentity(payload.profile.displayName, payload.profile.avatar)
      setDraft(payload.profile); await account.retry(); setMessage('Đã lưu hồ sơ.')
    }
    catch (error) { setMessage(error instanceof Error ? error.message : 'Không lưu được hồ sơ.') }
    finally { setSaving(false) }
  }
  const changeSettings = async (change: Partial<AccountSettings>) => {
    if (account.degraded) { setMessage('Hãy khôi phục kết nối dữ liệu trước khi thay đổi quyền riêng tư.'); return }
    setSettingsBusy(true); setMessage(null)
    try { await account.updateSettings({ ...account.settings, ...change, updatedAt: Date.now() }); setMessage('Đã lưu.') }
    catch (error) { setMessage(`Chưa lưu được. ${error instanceof Error ? error.message : 'Hãy thử lại.'}`) }
    finally { setSettingsBusy(false) }
  }

  const plan = entitlement?.plan || 'normal'
  const planUntil = plan !== 'normal' && entitlement?.expiresAt ? ` đến ${formatDate(entitlement.expiresAt)}` : ''
  const watchedEpisodes = episodeRecords.filter((item) => item.completed).length
  const section = sections.find((item) => item.tabs.includes(tab))!
  const shownMovies = watchlistItems.filter(movieFilters.find((filter) => filter.id === movieFilter)!.keep)

  return (
    <div className="page-shell grid grid-cols-[minmax(0,1fr)] gap-6 py-6 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-10 lg:py-12">
      <aside className="lg:sticky lg:top-28 lg:h-fit">
        <div className={cn(box, 'mb-4 flex items-center gap-3 p-3')}>
          <AccountAvatar name={account.profile.displayName} src={account.profile.avatar} className="h-12 w-12 text-sm" />
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold text-fg">{account.profile.displayName}</p>
            <Link href={`/u/${account.profile.username}`} className="block truncate text-sm text-accent-soft hover:underline">@{account.profile.username}</Link>
          </div>
          <MembershipBadge plan={plan} compact className="md:mr-12 lg:hidden" />
        </div>
        <nav aria-label="Mục tài khoản" className="flex gap-1 lg:block lg:space-y-1">
          {sections.map(({ label, icon: Icon, tabs }) => (
            <button key={label} type="button" aria-current={section.label === label ? 'page' : undefined} onClick={() => selectTab(tabs[0])} className={cn('relative flex h-14 min-w-0 flex-auto flex-col items-center justify-center gap-1 whitespace-nowrap rounded-md text-xs font-medium transition-colors lg:h-11 lg:w-full lg:flex-row lg:justify-start lg:gap-3 lg:px-3 lg:text-sm', section.label === label ? 'bg-accent/15 text-accent-soft' : 'text-fg-secondary hover:bg-surface-2 hover:text-fg')}>
              <Icon className="h-4 w-4" aria-hidden />{label}
              {tabs.includes('notifications') && account.unreadCount > 0 && <span className="absolute -top-1 right-0 min-w-4 rounded-full bg-accent px-1 text-center text-xs font-bold leading-4 text-accent-fg lg:static lg:ml-auto lg:px-2 lg:py-0.5">{account.unreadCount}</span>}
            </button>
          ))}
        </nav>
      </aside>

      <div className="min-w-0">
        {account.error && (
          <div role="alert" className="mb-6 flex flex-col gap-3 rounded-lg border border-warn/30 bg-warn/10 p-4 text-sm sm:flex-row sm:items-center">
            <AlertTriangle className="h-5 w-5 shrink-0 text-warn" aria-hidden />
            <p className="min-w-0 flex-1 text-fg-secondary"><strong className="block font-semibold text-fg">Chưa kết nối được tài khoản</strong>{account.error} Phim và thông báo sẽ hiện lại khi có kết nối.</p>
            <Button type="button" variant="outline" onClick={account.retry} className="h-11 shrink-0"><RefreshCcw className="h-4 w-4" aria-hidden />Thử lại</Button>
          </div>
        )}

        {section.tabs.length > 1 && (
          <nav aria-label={section.label} className="mb-6 flex flex-wrap gap-2">
            {section.tabs.map((id) => <button key={id} type="button" aria-current={tab === id ? 'page' : undefined} onClick={() => selectTab(id)} className={cn('min-h-10 rounded-full border px-4 text-sm font-semibold transition-colors', tab === id ? 'border-accent bg-accent/15 text-fg' : 'border-border text-fg-secondary hover:border-accent/50 hover:text-fg')}>{tabLabels[id]}{id === 'notifications' && account.unreadCount > 0 && ` (${account.unreadCount})`}</button>)}
          </nav>
        )}

        {tab === 'overview' && (
          <>
            <PageHeader title={`Chào ${account.profile.displayName}`} description={`Bạn đang dùng ${PLAN_DEFINITIONS[plan].name}${planUntil}.`}>
              <Button asChild variant="glass" className="h-11 rounded-full px-5"><Link href="/redeem"><Ticket aria-hidden />Nhập mã vé</Link></Button>
            </PageHeader>
            <div className="space-y-10">
              {unfinished.length > 0
                ? <section><SectionHeading title="Xem tiếp" href="/history" /><ResumeRow items={unfinished} /></section>
                : <Empty icon={Film} title="Chưa có phim xem dở" text="Mở một phim, lần sau quay lại đây là xem tiếp đúng chỗ." action={<Button asChild variant="play" className="h-11 rounded-full px-6"><Link href="/top-rated">Chọn phim để xem</Link></Button>} />}
              <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {[['Giờ xem 30 ngày qua', watchHours === null ? '…' : watchHours.toLocaleString('vi-VN')], ['Phim đã mở', recent.length.toLocaleString('vi-VN')], ['Tập đã xem xong', watchedEpisodes.toLocaleString('vi-VN')]].map(([label, value]) => <div key={label} className={cn(box, 'p-4 sm:p-5')}><dt className="text-sm text-fg-muted">{label}</dt><dd className="mt-1 font-display text-2xl font-bold text-fg sm:text-3xl">{value}</dd></div>)}
              </dl>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {[
                  { href: '/account?tab=stats', icon: BarChart3, title: 'Thống kê', text: 'Bạn hay xem gì, xem lúc nào' },
                  { href: '/movie-nights', icon: Users, title: 'Nhóm phim', text: 'Rủ bạn bè cùng chọn phim' },
                  { href: '/account?tab=profile', icon: UserRound, title: 'Hồ sơ và thẻ chia sẻ', text: 'Đổi ảnh, tạo thẻ khoe gu phim' },
                ].map(({ href, icon: Icon, title, text }) => <Link key={href} href={href} className={cn(box, 'group flex items-center gap-4 p-4 transition-colors hover:border-accent/50')}><Icon className="h-5 w-5 shrink-0 text-accent-soft" aria-hidden /><span className="min-w-0 flex-1"><span className="block font-semibold text-fg">{title}</span><span className="block text-sm text-fg-muted">{text}</span></span><ChevronRight className="h-4 w-4 text-fg-muted" aria-hidden /></Link>)}
              </div>
            </div>
          </>
        )}

        {tab === 'movies' && (
          <>
            <PageHeader title="Phim của tôi" description={`${watchlistItems.length.toLocaleString('vi-VN')} phim đã lưu.`}><Button asChild variant="outline" className="h-11"><Link href="/history"><History aria-hidden />Lịch sử xem</Link></Button></PageHeader>
            <div role="group" aria-label="Lọc phim" className="mb-6 flex flex-wrap gap-2">
              {movieFilters.map((filter) => <button key={filter.id} type="button" aria-pressed={movieFilter === filter.id} onClick={() => setMovieFilter(filter.id)} className={cn('min-h-10 rounded-full border px-4 text-sm font-semibold transition-colors', movieFilter === filter.id ? 'border-accent bg-accent/15 text-fg' : 'border-border text-fg-secondary hover:border-accent/50 hover:text-fg')}>{filter.label} <span className="font-normal text-fg-muted">{watchlistItems.filter(filter.keep).length}</span></button>)}
            </div>
            {shownMovies.length
              ? <ul className="grid grid-cols-2 gap-x-3 gap-y-5 min-[520px]:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">{shownMovies.map((item) => <LibraryCard key={item.movieSlug} item={item} onChange={(change) => void account.updateMovieLibrary(item, change)} onRemove={() => void account.setMovieStatus(item, null)} />)}</ul>
              : <Empty icon={Bookmark} title={movieFilter === 'all' ? 'Bạn chưa lưu phim nào' : 'Mục này đang trống'} text="Bấm hình dấu trang ở một phim để lưu vào đây." action={<Button asChild variant="play" className="h-11 rounded-full px-6"><Link href="/search">Tìm phim</Link></Button>} />}
            <MovieListsPanel libraryVersion={Object.values(account.watchlist).map((item) => item.movieSlug + ':' + item.updatedAt).sort().join('|')} />
          </>
        )}

        {tab === 'stats' && <><PageHeader title="Thống kê" description="Bạn hay xem gì và xem lúc nào. Chỉ bạn thấy trang này." /><ViewingStats /></>}

        {tab === 'plan' && (
          <>
            <PageHeader title="Gói và hỗ trợ" description="Gói đang dùng, góp ý bạn đã gửi và các lần thanh toán." />
            <div className="space-y-4">
              <AccountPlanCard />
              {(plan === 'normal' || entitlement?.source === 'github_star') && <GithubStarClaimPanel />}
              <FeedbackHistoryPanel />
              <PaymentHistoryPanel />
            </div>
          </>
        )}

        {tab === 'profile' && (
          <>
            <PageHeader title="Hồ sơ" description="Hiện trên trang cá nhân và trong phòng xem chung."><ShareCardBuilder /></PageHeader>
            <div className={cn(box, 'max-w-3xl space-y-8 p-5 sm:p-6')}>
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-[auto_minmax(0,1fr)]">
                <AccountAvatar name={draft.displayName} src={draft.avatar} className="h-20 w-20 text-lg" />
                <div><p className="mb-3 font-medium text-fg">Ảnh đại diện</p><ProfileMediaControls kind="avatar" onChanged={(url, updatedAt) => { setDraft((current) => current ? { ...current, avatar: url || undefined, updatedAt: updatedAt || Date.now() } : current); void account.retry() }} /></div>
                <div className="sm:col-span-2"><p className="mb-3 font-medium text-fg">Ảnh bìa</p><ProfileCoverPreview src={draft.cover} /><ProfileMediaControls kind="cover" onChanged={(url, updatedAt) => { setDraft((current) => current ? { ...current, cover: url || undefined, updatedAt: updatedAt || Date.now() } : current); void account.retry() }} /></div>
              </div>
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <Field label="Tên hiển thị"><Input value={draft.displayName} maxLength={40} aria-label="Tên hiển thị" className="h-11" onChange={(event) => setDraft({ ...draft, displayName: event.target.value })} /></Field>
                <Field label="Tên người dùng"><Input value={draft.username} maxLength={24} aria-label="Tên người dùng" className="h-11" onChange={(event) => setDraft({ ...draft, username: event.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '') })} /><p className={cn('text-sm', usernameState === 'taken' ? 'text-bad' : usernameState === 'available' ? 'text-ok' : 'text-fg-muted')}>{usernameState === 'checking' ? 'Đang kiểm tra…' : usernameState === 'taken' ? 'Tên này đã có người dùng.' : usernameState === 'available' ? 'Tên này dùng được.' : '3–24 ký tự: chữ thường, số hoặc _.'}</p></Field>
                <div className="sm:col-span-2"><Field label="Giới thiệu"><textarea value={draft.bio || ''} aria-label="Giới thiệu" onChange={(event) => setDraft({ ...draft, bio: event.target.value.slice(0, 180) })} rows={3} className="w-full rounded-md border border-input bg-bg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-accent" /><p className="text-right text-sm text-fg-muted">{draft.bio?.length || 0}/180</p></Field></div>
              </div>
              <div>
                <p className="font-medium text-fg">Thể loại yêu thích</p>
                <p className="mt-1 text-sm text-fg-muted">Chọn tối đa 8 thể loại.</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {favoriteGenres.map((genre) => { const selected = draft.favoriteGenres.includes(genre); return <button key={genre} type="button" aria-pressed={selected} onClick={() => setDraft({ ...draft, favoriteGenres: selected ? draft.favoriteGenres.filter((item) => item !== genre) : draft.favoriteGenres.length < 8 ? [...draft.favoriteGenres, genre] : draft.favoriteGenres })} className={cn('inline-flex min-h-10 items-center gap-1.5 rounded-full border px-4 text-sm font-medium transition-colors', selected ? 'border-accent bg-accent/15 text-fg' : 'border-border text-fg-secondary hover:border-accent/50 hover:text-fg')}>{selected && <Check className="h-4 w-4" aria-hidden />}{genre}</button> })}
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border pt-5">{message && <p role="status" className="mr-auto text-sm text-fg-secondary">{message}</p>}<Button className="h-11 px-6" disabled={saving || usernameState === 'taken' || usernameState === 'checking' || !draft.displayName.trim()} onClick={() => void saveProfile()}><Save className="h-4 w-4" aria-hidden />{saving ? 'Đang lưu…' : 'Lưu hồ sơ'}</Button></div>
            </div>
          </>
        )}

        {tab === 'friends' && (
          <>
            <PageHeader title="Bạn bè" description="Kết bạn để nhắn tin, rủ nhau xem phim và hát karaoke." />
            <div className="space-y-8">
              <FriendSearchPanel />
              {Object.keys(account.friendRequests).length > 0 && (
                <section><h2 className="text-title-2 mb-4 text-fg">Lời mời kết bạn</h2><ul className="grid grid-cols-1 gap-3 md:grid-cols-2">{Object.values(account.friendRequests).map((request) => <li key={request.uid}><Person name={request.displayName} username={request.username} avatar={request.avatar}><Button size="icon" variant="ghost" aria-label={`Từ chối ${request.displayName}`} onClick={() => void account.answerFriend(request, false)}><X className="h-4 w-4" aria-hidden /></Button><Button size="sm" onClick={() => void account.answerFriend(request, true)}><Check className="h-4 w-4" aria-hidden />Đồng ý</Button></Person></li>)}</ul></section>
              )}
              <section>
                <h2 className="text-title-2 mb-4 text-fg">Danh sách bạn bè</h2>
                {Object.keys(account.friends).length
                  ? <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">{Object.values(account.friends).map((friend) => <li key={friend.uid}><Person name={friend.displayName} username={friend.username} avatar={friend.avatar} status={<PresenceBadge presence={account.friendPresence[friend.uid]} className="mt-1" />}><Button size="icon" variant="ghost" aria-label={`Nhắn tin cho ${friend.displayName}`} onClick={() => openFriendChat(friend)}><MessageCircle className="h-4 w-4" aria-hidden /></Button><ConfirmButton size="sm" variant="ghost" className="text-fg-muted" confirm="Chắc chắn hủy?" onConfirm={() => void account.unfriend(friend.uid)}>Hủy kết bạn</ConfirmButton></Person></li>)}</ul>
                  : <Empty icon={UserPlus} title="Chưa có bạn bè" text="Tìm bằng tên người dùng hoặc email ở ô phía trên." />}
              </section>
            </div>
          </>
        )}

        {tab === 'notifications' && (
          <>
            <PageHeader title="Thông báo" description="Lời mời, bình luận và tin về tài khoản.">{account.unreadCount > 0 && <Button variant="outline" className="h-11" onClick={() => void account.markNotificationsRead()}><Check className="h-4 w-4" aria-hidden />Đánh dấu đã đọc</Button>}</PageHeader>
            {account.notifications.length ? <div className={cn(box, 'overflow-hidden')}>{account.notifications.map((item) => <NotificationRow key={item.id} item={item} onOpen={() => void openNotification(item)} />)}</div> : <Empty icon={Bell} title="Chưa có thông báo" text="Khi bạn bè mời xem chung hoặc trả lời đánh giá, bạn sẽ thấy ở đây." />}
          </>
        )}

        {tab === 'privacy' && (
          <>
            <PageHeader title="Quyền riêng tư" description="Bạn chọn người khác được thấy gì." />
            <div className="max-w-3xl space-y-5">
              {message && <p role="status" className={cn(box, 'sticky top-20 z-10 p-3 text-sm text-fg shadow-lg')}>{message}</p>}
              <div className={cn(box, 'divide-y divide-border')}>
                {privacyOptions.map(({ key, label, text, icon: Icon }) => <label key={key} className="flex cursor-pointer items-center gap-4 p-4"><Icon className="h-5 w-5 shrink-0 text-accent-soft" aria-hidden /><span className="min-w-0 flex-1"><span className="block font-medium text-fg">{label}</span><span className="block text-sm text-fg-muted">{text}</span></span><input type="checkbox" checked={account.settings.privacy[key]} disabled={settingsBusy} onChange={(event) => void changeSettings({ privacy: { ...account.settings.privacy, [key]: event.target.checked } })} className="h-5 w-5 shrink-0" /></label>)}
              </div>
              <PersonalizationSetting enabled={account.settings.personalizationEnabled} />
              <EmailNotificationSetting enabled={account.settings.emailNotifications} disabled={settingsBusy} onChange={(emailNotifications) => void changeSettings({ emailNotifications })} />
            </div>
          </>
        )}

        {tab === 'security' && (
          <>
            <PageHeader title="Bảo mật" description="Email, mật khẩu, thiết bị và đăng xuất." />
            <div className="max-w-3xl space-y-5">
              {securityMessage && <p role={securityMessage.tone === 'error' ? 'alert' : 'status'} className={cn('rounded-lg border p-3 text-sm text-fg', securityMessage.tone === 'error' ? 'border-bad/30 bg-bad/10' : 'border-ok/30 bg-ok/10')}>{securityMessage.text}</p>}
              <div className={cn(box, 'divide-y divide-border')}>
                <SettingRow icon={KeyRound} title="Cách đăng nhập" text={user.providerData.map((provider) => provider.providerId === 'google.com' ? 'Google' : 'Email và mật khẩu').join(', ') || 'Khách'} />
                <SettingRow icon={hasEmailIdentity && user.emailVerified ? Check : Settings} title={user.email || 'Tài khoản khách'} text={!hasEmailIdentity ? 'Tài khoản khách không có email.' : user.emailVerified ? 'Email đã xác minh.' : 'Email chưa xác minh.'}>
                  {hasEmailIdentity && !user.emailVerified && <Button variant="outline" className="h-11" disabled={securityBusy !== null} onClick={() => void runSecurityAction('verification', sendVerification, 'Đã gửi email xác minh.')}>{securityBusy === 'verification' ? <Loader2 className="h-4 w-4 animate-spin" aria-label="Đang gửi" /> : 'Gửi email xác minh'}</Button>}
                </SettingRow>
                <SettingRow icon={Lock} title="Đặt lại mật khẩu" text={hasEmailIdentity ? 'Bạn sẽ nhận một đường dẫn qua email.' : 'Chỉ dành cho tài khoản có email.'}>
                  <Button variant="outline" className="h-11" disabled={!hasEmailIdentity || securityBusy !== null} onClick={() => user.email && void runSecurityAction('reset', () => resetPassword(user.email!), 'Đã gửi email đặt lại mật khẩu.')}>{securityBusy === 'reset' ? <Loader2 className="h-4 w-4 animate-spin" aria-label="Đang gửi" /> : 'Gửi email'}</Button>
                </SettingRow>
              </div>
              <SessionsPanel sessions={account.sessions} />
              <Button variant="outline" className="h-11" onClick={() => void logout().then(() => router.replace('/'))}><LogOut className="h-4 w-4" aria-hidden />Đăng xuất</Button>
              <div className="rounded-lg border border-bad/30 bg-bad/[0.06] p-5">
                <h2 className="font-semibold text-fg">Xóa tài khoản</h2>
                <p className="mt-1 text-sm text-fg-secondary">Xóa rồi không lấy lại được. Bạn sẽ cần đăng nhập lại để xác nhận.</p>
                {deleteOpen
                  ? <div className="mt-4 flex flex-col gap-3 sm:flex-row"><Input value={deletePassword} onChange={(event) => setDeletePassword(event.target.value)} type="password" aria-label="Mật khẩu hiện tại" placeholder="Mật khẩu hiện tại (nếu có)" className="h-11" /><Button variant="destructive" className="h-11" onClick={() => void deleteCurrentAccount(deletePassword).then(() => router.replace('/')).catch((error) => setSecurityMessage({ tone: 'error', text: error instanceof Error ? error.message : 'Chưa xóa được tài khoản.' }))}>Xác nhận xóa</Button><Button variant="ghost" className="h-11" onClick={() => setDeleteOpen(false)}>Hủy</Button></div>
                  : <Button variant="outline" className="mt-4 h-11 border-bad/40 text-bad hover:border-bad hover:bg-bad/10 hover:text-bad" onClick={() => setDeleteOpen(true)}><Trash2 className="h-4 w-4" aria-hidden />Xóa tài khoản</Button>}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

function Person({ name, username, avatar, status, children }: { name: string; username: string; avatar?: string; status?: ReactNode; children: ReactNode }) {
  return <div className={cn(box, 'flex items-center gap-3 p-3')}><AccountAvatar name={name} src={avatar} className="h-11 w-11 text-sm" /><div className="min-w-0 flex-1"><Link href={`/u/${username}`} className="block truncate font-semibold text-fg hover:text-accent-soft">{name}</Link><p className="truncate text-sm text-fg-muted">@{username}</p>{status}</div>{children}</div>
}

function SettingRow({ icon: Icon, title, text, children }: { icon: typeof UserRound; title: string; text: string; children?: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-x-4 gap-y-3 p-4"><Icon className="h-5 w-5 shrink-0 text-accent-soft" aria-hidden /><div className="min-w-48 flex-1"><p className="break-words font-medium text-fg">{title}</p><p className="text-sm text-fg-muted">{text}</p></div>{children}</div>
}

function Empty({ icon: Icon, title, text, action }: { icon: typeof UserRound; title: string; text: string; action?: ReactNode }) {
  return <div className={cn(box, 'px-6 py-14 text-center')}><Icon className="mx-auto h-8 w-8 text-fg-muted" aria-hidden /><h2 className="text-title-2 mt-3 text-fg">{title}</h2><p className="mt-1 text-sm text-fg-secondary">{text}</p>{action && <div className="mt-5">{action}</div>}</div>
}

function Field({ label, children }: { label: string; children: ReactNode }) { return <div className="space-y-2"><Label>{label}</Label>{children}</div> }

function NotificationRow({ item, onOpen }: { item: AccountNotification; onOpen: () => void }) {
  const system = 'eventId' in item
  const expired = Boolean(item.expiresAt && item.expiresAt <= Date.now())
  const socialText = item.type === 'follow' ? 'đã theo dõi bạn' : item.type === 'friend_request' ? 'đã gửi lời mời kết bạn' : item.type === 'friend_accepted' ? 'đã chấp nhận lời mời kết bạn' : item.type === 'review_like' ? 'đã thích đánh giá của bạn' : item.type === 'review_reply' ? 'đã phản hồi đánh giá của bạn' : item.type === 'movie_invite' ? `đã mời bạn xem ${item.movieTitle || 'một phim'}` : 'đã mời bạn xem chung'
  return <button onClick={onOpen} className={cn('flex w-full items-center gap-3 border-b border-white/10 p-4 text-left last:border-b-0', !item.read && 'bg-accent/[0.07]')}>
    {system ? <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-full', item.severity === 'error' ? 'bg-bad/10 text-bad' : item.severity === 'warning' ? 'bg-warn/10 text-warn' : 'bg-accent/10 text-accent-soft')}><Bell className="h-5 w-5" /></span> : <AccountAvatar name={item.actorName} src={item.actorAvatar} className="h-10 w-10 text-xs" />}
    <div className="min-w-0 flex-1">{system ? <><p className="text-sm font-semibold">{item.title}</p><p className="mt-1 text-xs leading-5 text-fg-secondary">{item.body}</p></> : <p className="text-sm"><strong>{item.actorName}</strong> {socialText}</p>}{item.type === 'watch_party_invite' && <p className={cn('mt-1 text-xs', expired ? 'text-fg-muted' : 'text-accent-soft')}>{item.movieTitle || `Phòng ${item.roomId}`}{expired ? ' · Đã hết hạn' : ' · Nhấn để tham gia'}</p>}<p className="mt-1 text-xs text-fg-muted">{formatDate(item.createdAt)}</p></div>
    {(system && item.href) || (item.type === 'watch_party_invite' && !expired) ? <ChevronRight className="h-4 w-4 text-accent-soft" /> : !item.read && <span className="h-2 w-2 rounded-full bg-accent-strong" />}
  </button>
}
