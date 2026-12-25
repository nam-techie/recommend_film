
'use client'

import dynamic from 'next/dynamic'
import { useEffect, useMemo, useState } from 'react'
import Link from '@/components/AppLink'
import { useRouter, useSearchParams } from 'next/navigation'
import { Activity, AlertTriangle, Bell, Bookmark, Check, ChevronRight, Clock3, Eye, Film, Heart, History, KeyRound, LayoutDashboard, Loader2, Lock, LogOut, RefreshCcw, Save, Settings, Shield, Star, Trash2, UserPlus, UserRound, Users, X } from 'lucide-react'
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
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { MovieImage } from '@/components/ui/MovieImage'
import { WatchProgressBar } from '@/components/ui/WatchProgressBar'
import { AccountNotification, AccountSettings, PublicProfile } from '@/lib/account-types'
import { usernameAvailable } from '@/lib/account-service'
import { auth } from '@/lib/firebase'
import { cn } from '@/lib/utils'
import { useEntitlement } from '@/hooks/useEntitlement'

const MovieDnaPanel = dynamic(() => import('@/components/account/MovieDnaPanel').then((module) => module.MovieDnaPanel), { ssr: false, loading: () => <div aria-busy="true" className="h-24 animate-pulse rounded-xl bg-surface-1" /> })
const MonthlyRecapPanel = dynamic(() => import('@/components/account/MonthlyRecapPanel').then((module) => module.MonthlyRecapPanel), { ssr: false, loading: () => <div aria-busy="true" className="h-24 animate-pulse rounded-xl bg-surface-1" /> })
const ViewingAnalyticsPanel = dynamic(() => import('@/components/account/ViewingAnalyticsPanel').then((module) => module.ViewingAnalyticsPanel), { ssr: false, loading: () => <div aria-busy="true" className="h-24 animate-pulse rounded-xl bg-surface-1" /> })
const MovieListsPanel = dynamic(() => import('@/components/account/MovieListsPanel').then((module) => module.MovieListsPanel), { ssr: false, loading: () => <div aria-busy="true" className="h-24 animate-pulse rounded-xl bg-surface-1" /> })
const PaymentHistoryPanel = dynamic(() => import('@/components/account/PaymentHistoryPanel').then((module) => module.PaymentHistoryPanel), { ssr: false, loading: () => <div aria-busy="true" className="h-24 animate-pulse rounded-xl bg-surface-1" /> })
const ShareCardBuilder = dynamic(() => import('@/components/account/ShareCardBuilder').then((module) => module.ShareCardBuilder), { ssr: false, loading: () => <div aria-busy="true" className="h-24 animate-pulse rounded-xl bg-surface-1" /> })
const FriendSearchPanel = dynamic(() => import('@/components/account/FriendSearchPanel').then((module) => module.FriendSearchPanel), { ssr: false, loading: () => <div aria-busy="true" className="h-24 animate-pulse rounded-xl bg-surface-1" /> })
const AccountActivityPanel = dynamic(() => import('@/components/account/AccountActivityPanel').then((module) => module.AccountActivityPanel), { ssr: false, loading: () => <div aria-busy="true" className="h-24 animate-pulse rounded-xl bg-surface-1" /> })
const GithubStarClaimPanel = dynamic(() => import('@/components/account/GithubStarClaimPanel').then((module) => module.GithubStarClaimPanel), { ssr: false, loading: () => <div aria-busy="true" className="h-24 animate-pulse rounded-xl bg-surface-1" /> })
const FeedbackHistoryPanel = dynamic(() => import('@/components/account/FeedbackHistoryPanel').then((module) => module.FeedbackHistoryPanel), { ssr: false, loading: () => <div aria-busy="true" className="h-24 animate-pulse rounded-xl bg-surface-1" /> })

type Tab = 'overview' | 'profile' | 'movies' | 'activity' | 'friends' | 'notifications' | 'privacy' | 'security'
type MovieFilter = 'all' | 'watchLater' | 'favorite' | 'watching' | 'completed'
const tabs: Array<{ id: Tab; label: string; icon: typeof UserRound }> = [
  { id: 'overview', label: 'Tổng quan', icon: LayoutDashboard },
  { id: 'profile', label: 'Hồ sơ', icon: UserRound },
  { id: 'movies', label: 'Phim của tôi', icon: Bookmark },
  { id: 'activity', label: 'Hoạt động', icon: Activity },
  { id: 'friends', label: 'Bạn bè', icon: Users },
  { id: 'notifications', label: 'Thông báo', icon: Bell },
  { id: 'privacy', label: 'Quyền riêng tư', icon: Shield },
  { id: 'security', label: 'Bảo mật', icon: Lock },
]
const formatDate = (time: number) => new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(time)
const formatDuration = (seconds: number) => `${Math.floor(seconds / 3600)} giờ ${Math.floor(seconds % 3600 / 60)} phút`

function MovieTile({ item, children }: { item: { movieSlug: string; movieTitle?: string; title?: string; poster?: string; percentage?: number }; children?: React.ReactNode }) {
  const title = item.movieTitle || item.title || ''
  return (
    <div className="group relative overflow-hidden rounded-lg border border-border bg-surface-1 transition-colors hover:border-accent/40">
      <Link href={`/movie/${item.movieSlug}`} className="flex gap-3 p-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
        <span className="relative h-24 w-16 shrink-0 overflow-hidden rounded-md bg-surface-2">
          <MovieImage src={item.poster} alt="" fallbackLabel={title} fill sizes="64px" className="object-cover" />
        </span>
        <span className="min-w-0 flex-1 py-1">
          <h3 className="line-clamp-2 text-sm font-semibold text-fg">{title}</h3>
          {item.percentage !== undefined && (
            <WatchProgressBar percentage={item.percentage} size="sm" label={`Đã xem ${Math.round(item.percentage)}%`} className="mt-2" />
          )}
        </span>
      </Link>
      {children}
    </div>
  )
}

export function AccountPage() {
  const router = useRouter(); const searchParams = useSearchParams(); const { user, loading: authLoading, logout, sendVerification, updateIdentity, deleteCurrentAccount, resetPassword } = useAuth()
  const account = useAccount(); const { records, episodeRecords } = useWatchProgress()
  const { entitlement } = useEntitlement()
  const [tab, setTab] = useState<Tab>('overview'); const [draft, setDraft] = useState<PublicProfile | null>(null); const [usernameState, setUsernameState] = useState<'idle' | 'checking' | 'available' | 'taken'>('idle')
  const [saving, setSaving] = useState(false); const [message, setMessage] = useState<string | null>(null); const [deleteOpen, setDeleteOpen] = useState(false); const [deletePassword, setDeletePassword] = useState('')
  const [movieFilter, setMovieFilter] = useState<MovieFilter>('all')
  const [securityMessage, setSecurityMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)
  const [securityBusy, setSecurityBusy] = useState<'verification' | 'reset' | null>(null)
  const [verifiedAnalytics, setVerifiedAnalytics] = useState<{ watchHours: number; collectionStartedAt: number | null; collectionState: string } | null>(null)

  useEffect(() => { if (!authLoading && !user) router.replace('/login?returnUrl=/account') }, [authLoading, router, user])
  useEffect(() => {
    if (!user) return
    let active = true
    void user.getIdToken().then((token) => fetch('/api/me/analytics-summary?range=30d', { headers: { Authorization: `Bearer ${token}` } })).then(async (response) => {
      if (!response.ok) return
      const payload = await response.json() as { watchHours: number; collectionStartedAt: number | null; collectionState: string }
      if (active) setVerifiedAnalytics(payload)
    }).catch(() => undefined)
    return () => { active = false }
  }, [user])
  useEffect(() => {
    const requestedTab = searchParams.get('tab')
    if (tabs.some((item) => item.id === requestedTab)) setTab(requestedTab as Tab)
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
  const watchedSeconds = useMemo(() => episodeRecords.reduce((sum, item) => sum + (item.secondsWatched || 0), 0), [episodeRecords])
  const watchlistItems = useMemo(() => Object.values(account.watchlist).sort((a, b) => b.updatedAt - a.updatedAt), [account.watchlist])
  const filteredWatchlistItems = useMemo(() => watchlistItems.filter((item) => movieFilter === 'all' || movieFilter === 'watchLater' ? movieFilter === 'all' || Boolean(item.watchLater) : movieFilter === 'favorite' ? Boolean(item.favorite) : item.watchStatus === movieFilter), [movieFilter, watchlistItems])
  const profileDirty = useMemo(() => Boolean(draft && account.profile && JSON.stringify(draft) !== JSON.stringify(account.profile)), [account.profile, draft])
  useEffect(() => { const warn = (event: BeforeUnloadEvent) => { if (!profileDirty) return; event.preventDefault(); event.returnValue = '' }; window.addEventListener('beforeunload', warn); return () => window.removeEventListener('beforeunload', warn) }, [profileDirty])

  if (authLoading || account.loading || !user || !account.profile || !draft) return <main className="flex min-h-[70vh] items-center justify-center bg-[#070912]"><Loader2 className="h-9 w-9 animate-spin text-accent-strong" /></main>
  const hasEmailIdentity = !user.isAnonymous && Boolean(user.email)

  const selectTab = (nextTab: Tab) => {
    setTab(nextTab)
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
      if (!token) throw new Error('Phiên đăng nhập không hợp lệ.')
      const response = await fetch('/api/me/profile', { method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ expectedUpdatedAt: account.profile!.updatedAt, displayName: draft.displayName, username: draft.username, bio: draft.bio || '', favoriteGenres: draft.favoriteGenres }) })
      const payload = await response.json() as { profile?: PublicProfile; error?: string }
      if (!response.ok || !payload.profile) throw new Error(payload.error || 'Không lưu được hồ sơ.')
      await updateIdentity(payload.profile.displayName, payload.profile.avatar)
      setDraft(payload.profile); await account.retry(); setMessage('Đã lưu hồ sơ.')
    }
    catch (error) { setMessage(error instanceof Error ? error.message : 'Không lưu được hồ sơ.') }
    finally { setSaving(false) }
  }
  const updatePrivacy = (key: keyof AccountSettings['privacy'], value: boolean) => {
    if (account.degraded) { setMessage('Hãy khôi phục kết nối dữ liệu trước khi thay đổi quyền riêng tư.'); return }
    void account.updateSettings({ ...account.settings, privacy: { ...account.settings.privacy, [key]: value }, updatedAt: Date.now() })
  }

  return <main className="min-h-screen bg-[#070912] text-fg">
    <div className="mx-auto grid w-full max-w-shell grid-cols-[minmax(0,1fr)] gap-6 px-3 py-6 md:px-5 lg:grid-cols-[240px_minmax(0,1fr)] lg:py-10">
      <aside className="lg:sticky lg:top-24 lg:h-fit"><div className="mb-4 flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.035] p-3"><AccountAvatar name={account.profile.displayName} src={account.profile.avatar} className="h-11 w-11 text-xs" /><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{account.profile.displayName}</p><Link href={`/u/${account.profile.username}`} className="block truncate text-xs text-accent-soft hover:underline">@{account.profile.username}</Link><MembershipBadge plan={entitlement?.plan || 'normal'} compact className="mt-2" /></div></div><nav className="flex gap-2 overflow-x-auto pb-2 lg:block lg:space-y-1 lg:overflow-visible">{tabs.map((item) => { const Icon = item.icon; return <button key={item.id} type="button" onClick={() => selectTab(item.id)} className={cn('flex h-11 shrink-0 items-center gap-3 rounded-xl px-3 text-sm transition lg:w-full', tab === item.id ? 'bg-accent/15 text-accent-soft' : 'text-fg-secondary hover:bg-white/[0.05] hover:text-fg')}><Icon className="h-4 w-4" />{item.label}{item.id === 'notifications' && account.unreadCount > 0 && <span className="ml-auto rounded-full bg-accent px-2 py-0.5 text-xs font-bold text-fg">{account.unreadCount}</span>}</button> })}</nav></aside>

      <section className="min-w-0">
        {tab === 'privacy' && <PersonalizationSetting enabled={account.settings.personalizationEnabled} />}
        {tab === 'movies' && <MovieDnaPanel />}
        {tab === 'movies' && <ViewingAnalyticsPanel />}
        {tab === 'movies' && <MonthlyRecapPanel />}
        {tab === 'movies' && <MovieListsPanel libraryVersion={Object.values(account.watchlist).map(item => item.movieSlug + ':' + item.updatedAt).sort().join('|')} />}
        {tab === 'movies' && <section className="mb-7 space-y-3 border-y border-white/10 py-5"><h2 className="text-lg font-semibold">Chọn phim cho lần xem tiếp theo</h2><p className="text-sm leading-6 text-fg-secondary">Tìm phim theo yêu cầu của bạn hoặc rủ bạn bè cùng đề xuất và bình chọn.</p><div className="flex flex-wrap gap-3"><Button asChild variant="outline" className="min-h-11"><Link href="/ai-recommender">Tìm phim theo yêu cầu</Link></Button><Button asChild className="min-h-11"><Link href="/movie-nights">Mở nhóm phim và lời mời</Link></Button></div></section>}
        {tab === 'overview' && <div className="mb-6 space-y-4"><AccountPlanCard /><PaymentHistoryPanel /><GithubStarClaimPanel /><FeedbackHistoryPanel /></div>}
        {account.error && <div role="alert" className="mb-5 flex flex-col gap-3 rounded-2xl border border-rating/20 bg-rating/[0.07] p-4 text-sm text-rating sm:flex-row sm:items-center"><span className="flex min-w-0 flex-1 items-start gap-3"><AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rating" /><span><strong className="block font-semibold">Đang hiển thị hồ sơ từ tài khoản Google</strong><span className="mt-1 block text-xs leading-5 text-rating/70">{account.error} Dữ liệu phim và thông báo sẽ đồng bộ lại khi kết nối được khôi phục.</span></span></span><Button type="button" size="sm" variant="outline" onClick={account.retry} className="shrink-0 border-rating/30 bg-transparent hover:bg-rating/10"><RefreshCcw className="mr-2 h-4 w-4" />Thử lại</Button></div>}
        {tab === 'security' && <div className="mb-5 max-w-3xl rounded-2xl border border-white/10 bg-white/[0.035] p-5"><h2 className="font-semibold">Phương thức đăng nhập</h2><div className="mt-3 flex flex-wrap gap-2">{user.providerData.map((provider) => <span key={provider.providerId} className="inline-flex items-center gap-2 rounded-full border border-white/10 px-3 py-2 text-xs text-fg-secondary">{provider.providerId === 'google.com' ? <span className="font-black text-info">G</span> : <KeyRound className="h-3.5 w-3.5 text-accent-soft" />}{provider.providerId === 'google.com' ? 'Google' : 'Email và mật khẩu'}</span>)}</div></div>}
        {tab === 'profile' && <div className="mb-5 max-w-3xl rounded-2xl border border-white/10 bg-white/[0.035] p-5 sm:p-6"><h2 className="font-semibold">Thể loại yêu thích</h2><p className="mt-1 text-xs text-fg-muted">Chọn tối đa 8 thể loại để thể hiện gu phim trên hồ sơ.</p><div className="mt-4 flex flex-wrap gap-2">{['Hành động', 'Tình cảm', 'Hài', 'Kinh dị', 'Khoa học viễn tưởng', 'Hoạt hình', 'Tâm lý', 'Hình sự', 'Phiêu lưu', 'Cổ trang', 'Tài liệu', 'Gia đình'].map((genre) => { const selected = draft.favoriteGenres.includes(genre); return <button key={genre} type="button" onClick={() => setDraft({ ...draft, favoriteGenres: selected ? draft.favoriteGenres.filter((item) => item !== genre) : draft.favoriteGenres.length < 8 ? [...draft.favoriteGenres, genre] : draft.favoriteGenres })} className={cn('rounded-full border px-3 py-2 text-xs transition', selected ? 'border-accent-strong bg-accent/15 text-accent-soft' : 'border-white/10 text-fg-secondary hover:border-white/25 hover:text-fg')}>{selected && <Check className="mr-1 inline h-3 w-3" />}{genre}</button> })}</div></div>}
        {tab === 'overview' && <div className="space-y-6"><header><p className="text-sm text-accent-soft">Không gian của bạn</p><h1 className="mt-1 text-3xl font-bold">Chào {account.profile.displayName}</h1><p className="mt-2 text-sm text-fg-secondary">Tiếp tục phim đang xem và quản lý hoạt động của bạn.</p>{verifiedAnalytics?.collectionStartedAt && <p className="mt-1 text-xs text-fg-muted">Analytics xác minh được thu thập từ {new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium' }).format(verifiedAnalytics.collectionStartedAt)}.</p>}</header><div className="grid grid-cols-2 gap-3 xl:grid-cols-5">{[{ label: 'Phim đã mở', value: recent.length, icon: Film }, { label: 'Tập đã xem', value: episodeRecords.length, icon: History }, { label: 'Giờ xem đã xác minh · 30 ngày', value: verifiedAnalytics ? `${verifiedAnalytics.watchHours} giờ` : '—', icon: Clock3 }, { label: 'Ước tính từ tiến độ tiếp tục xem', value: formatDuration(watchedSeconds), icon: History }, { label: 'Danh sách phim', value: watchlistItems.length, icon: Bookmark }].map((stat) => <div key={stat.label} className="rounded-2xl border border-white/10 bg-white/[0.035] p-4"><stat.icon className="mb-3 h-5 w-5 text-accent-soft" /><p className="text-xl font-bold">{stat.value}</p><p className="mt-1 text-xs text-fg-muted">{stat.label}</p></div>)}</div><div><div className="mb-3 flex items-center justify-between"><h2 className="text-lg font-semibold">Xem gần đây</h2><button onClick={() => selectTab('movies')} className="text-xs text-accent-soft">Xem tất cả</button></div>{recent.length ? <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{recent.slice(0, 6).map((item) => <MovieTile key={item.movieSlug} item={item} />)}</div> : <Empty icon={History} title="Chưa có lịch sử xem" text="Phim bạn xem sẽ xuất hiện ở đây." />}</div></div>}

        {tab === 'profile' && <div className="max-w-3xl space-y-6"><div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><Header title="Hồ sơ cá nhân" text="Thông tin này xuất hiện trên trang công khai và trong phòng xem chung." /><ShareCardBuilder /></div><div className="rounded-2xl border border-white/10 bg-white/[0.035] p-5 sm:p-6"><div className="mb-6 grid gap-5 rounded-xl border border-white/10 bg-black/10 p-4 sm:grid-cols-[auto_1fr]"><AccountAvatar name={draft.displayName} src={draft.avatar} className="h-20 w-20 text-lg" /><div><p className="mb-3 font-medium">Ảnh đại diện</p><ProfileMediaControls kind="avatar" onChanged={(url, updatedAt) => { setDraft((current) => current ? { ...current, avatar: url || undefined, updatedAt: updatedAt || Date.now() } : current); void account.retry() }} /></div><div className="sm:col-span-2"><p className="mb-3 font-medium">Ảnh bìa</p><ProfileCoverPreview src={draft.cover} /><ProfileMediaControls kind="cover" onChanged={(url, updatedAt) => { setDraft((current) => current ? { ...current, cover: url || undefined, updatedAt: updatedAt || Date.now() } : current); void account.retry() }} /></div></div><div className="grid gap-5 sm:grid-cols-2"><Field label="Tên hiển thị"><Input value={draft.displayName} maxLength={40} onChange={(event) => setDraft({ ...draft, displayName: event.target.value })} /></Field><Field label="Username"><div><Input value={draft.username} maxLength={24} onChange={(event) => setDraft({ ...draft, username: event.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '') })} /><p className={cn('mt-1 text-xs', usernameState === 'taken' ? 'text-bad' : usernameState === 'available' ? 'text-ok' : 'text-fg-muted')}>{usernameState === 'checking' ? 'Đang kiểm tra…' : usernameState === 'taken' ? 'Username đã được sử dụng.' : usernameState === 'available' ? 'Username có thể sử dụng.' : '3–24 ký tự, chữ thường, số hoặc _.'}</p></div></Field><div className="sm:col-span-2"><Field label="Giới thiệu"><textarea value={draft.bio || ''} onChange={(event) => setDraft({ ...draft, bio: event.target.value.slice(0, 180) })} rows={4} className="w-full rounded-xl border border-input bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-accent" /><p className="mt-1 text-right text-xs text-fg-muted">{draft.bio?.length || 0}/180</p></Field></div></div><div className="mt-6 flex items-center justify-end gap-3">{message && <p className="mr-auto text-sm text-fg-secondary">{message}</p>}<Button disabled={saving || usernameState === 'taken' || usernameState === 'checking' || !draft.displayName.trim()} onClick={() => void saveProfile()}><Save className="mr-2 h-4 w-4" />{saving ? 'Đang lưu…' : 'Lưu hồ sơ'}</Button></div></div></div>}

        {tab === 'movies' && <div className="space-y-7"><Header title="Phim của tôi" text="Lịch sử, phim đang xem và danh sách đã lưu." /><div><div className="mb-3 flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-semibold">Thư viện phim</h2><div className="flex max-w-full gap-2 overflow-x-auto">{([{ id: 'all', label: 'Tất cả' }, { id: 'watchLater', label: 'Xem sau' }, { id: 'favorite', label: 'Yêu thích' }, { id: 'watching', label: 'Đang xem' }, { id: 'completed', label: 'Đã xem' }] as Array<{ id: MovieFilter; label: string }>).map((filter) => <button key={filter.id} type="button" onClick={() => setMovieFilter(filter.id)} className={cn('shrink-0 rounded-full border px-3 py-2 text-xs transition', movieFilter === filter.id ? 'border-accent-strong bg-accent/20 text-accent-soft' : 'border-white/10 text-fg-secondary hover:text-fg')}>{filter.label}</button>)}</div></div>{filteredWatchlistItems.length ? <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{filteredWatchlistItems.map((item) => <MovieTile key={item.movieSlug} item={item}><div className="flex flex-wrap items-center gap-2 border-t border-white/10 p-2"><button onClick={() => void account.updateMovieLibrary(item, { watchLater: !item.watchLater })} className={cn('rounded-lg px-2 py-1.5 text-xs', item.watchLater ? 'bg-accent/20 text-accent-soft' : 'bg-white/5 text-fg-secondary')}>Xem sau</button><button onClick={() => void account.updateMovieLibrary(item, { favorite: !item.favorite })} className={cn('rounded-lg px-2 py-1.5 text-xs', item.favorite ? 'bg-bad/20 text-bad' : 'bg-white/5 text-fg-secondary')}>Yêu thích</button><Button size="icon" variant="ghost" aria-label="Xóa khỏi danh sách" onClick={() => void account.setMovieStatus(item, null)} className="ml-auto h-9 w-9"><Trash2 className="h-4 w-4" /></Button></div></MovieTile>)}</div> : <Empty icon={Bookmark} title="Danh sách đang trống" text="Chưa có phim phù hợp với bộ lọc này." />}</div><div><h2 className="mb-3 text-lg font-semibold">Toàn bộ lịch sử</h2>{recent.length ? <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{recent.map((item) => <MovieTile key={item.movieSlug} item={item} />)}</div> : <Empty icon={History} title="Chưa có lịch sử" text="Hãy bắt đầu một bộ phim." />}</div></div>}

        {tab === 'activity' && <AccountActivityPanel sessions={account.sessions} activities={account.activities} presence={account.selfPresence} />}

        {tab === 'friends' && <div className="space-y-7"><Header title="Bạn bè" text="Kết nối với người bạn muốn mời xem phim cùng." />{Object.keys(account.friendRequests).length > 0 && <section><h2 className="mb-3 text-lg font-semibold">Lời mời kết bạn</h2><div className="space-y-2">{Object.values(account.friendRequests).map((request) => <div key={request.uid} className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.035] p-3"><AccountAvatar name={request.displayName} src={request.avatar} className="h-11 w-11 text-xs" /><div className="min-w-0 flex-1"><Link href={`/u/${request.username}`} className="block truncate text-sm font-semibold hover:text-accent-soft">{request.displayName}</Link><p className="text-xs text-fg-muted">@{request.username}</p></div><Button size="icon" variant="ghost" aria-label="Từ chối" onClick={() => void account.answerFriend(request, false)}><X className="h-4 w-4" /></Button><Button size="sm" onClick={() => void account.answerFriend(request, true)}><Check className="h-4 w-4" />Chấp nhận</Button></div>)}</div></section>}<section><h2 className="mb-3 text-lg font-semibold">Danh sách bạn bè</h2>{Object.keys(account.friends).length ? <div className="grid gap-3 sm:grid-cols-2">{Object.values(account.friends).map((friend) => <div key={friend.uid} className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.035] p-3"><AccountAvatar name={friend.displayName} src={friend.avatar} className="h-11 w-11 text-xs" /><div className="min-w-0 flex-1"><Link href={`/u/${friend.username}`} className="block truncate text-sm font-semibold hover:text-accent-soft">{friend.displayName}</Link><p className="text-xs text-fg-muted">@{friend.username}</p><PresenceBadge presence={account.friendPresence[friend.uid]} className="mt-1" /></div><Button size="sm" variant="ghost" onClick={() => void account.unfriend(friend.uid)}>Hủy kết bạn</Button></div>)}</div> : <Empty icon={UserPlus} title="Chưa có bạn bè" text="Mở hồ sơ một người dùng để gửi lời mời kết bạn." />}</section></div>}
        {tab === 'notifications' && <div className="space-y-5"><div className="flex items-end justify-between gap-3"><Header title="Thông báo" text="Cập nhật tài khoản, gói dịch vụ và tương tác cộng đồng." />{account.unreadCount > 0 && <Button size="sm" variant="outline" onClick={() => void account.markNotificationsRead()}>Đánh dấu đã đọc</Button>}</div>{account.notifications.length ? <div className="overflow-hidden rounded-2xl border border-white/10">{account.notifications.map((item) => <NotificationRow key={item.id} item={item} onOpen={() => void openNotification(item)} />)}</div> : <Empty icon={Bell} title="Chưa có thông báo" text="Cập nhật mới sẽ xuất hiện tại đây." />}</div>}

        {tab === 'privacy' && <div className="max-w-3xl space-y-5"><Header title="Quyền riêng tư" text="Bạn kiểm soát những gì người khác nhìn thấy." /><div className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.035]">{([{ key: 'profilePublic', label: 'Hồ sơ công khai', text: 'Cho phép người khác mở trang cá nhân của bạn.', icon: Eye }, { key: 'showRecentMovies', label: 'Hiển thị phim gần đây', text: 'Chỉ hiển thị tên phim, không hiện tiến độ chính xác.', icon: History }, { key: 'showWatchlist', label: 'Hiển thị danh sách phim', text: 'Cho phép mọi người xem các phim bạn đã lưu.', icon: Bookmark }, { key: 'showActivity', label: 'Hiển thị hoạt động', text: 'Hiển thị review và cập nhật danh sách.', icon: Users }, { key: 'allowWatchPartyInvites', label: 'Cho phép lời mời xem chung', text: 'Người khác có thể gửi lời mời phòng công khai.', icon: Film }, { key: 'allowTasteDiscovery', label: 'Khám phá người cùng gu', text: 'Cho phép hệ thống gợi ý hồ sơ từ thể loại yêu thích; không công khai lịch sử xem.', icon: Users }] as const).map((item) => <label key={item.key} className="flex cursor-pointer items-center gap-4 border-b border-white/10 p-4 last:border-b-0"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/5"><item.icon className="h-5 w-5 text-accent-soft" /></span><span className="min-w-0 flex-1"><span className="block text-sm font-medium">{item.label}</span><span className="mt-1 block text-xs text-fg-muted">{item.text}</span></span><input type="checkbox" checked={account.settings.privacy[item.key]} onChange={(event) => updatePrivacy(item.key, event.target.checked)} className="h-5 w-5 accent-accent" /></label>)}</div></div>}

        {tab === 'security' && <div className="max-w-3xl space-y-5"><Header title="Bảo mật" text="Xác minh email và quản lý quyền truy cập tài khoản." /><div className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.035] p-5"><div className="flex items-center gap-3"><MailStatus verified={hasEmailIdentity && user.emailVerified} /><div className="min-w-0 flex-1"><p className="text-sm font-medium">{user.email || 'Tài khoản khách ẩn danh'}</p><p className="text-xs text-fg-muted">{!hasEmailIdentity ? 'Tài khoản khách không có email để xác minh.' : user.emailVerified ? 'Email đã được xác minh.' : 'Email chưa được xác minh.'}</p></div>{hasEmailIdentity && !user.emailVerified && <Button size="sm" variant="outline" disabled={securityBusy !== null} onClick={() => void runSecurityAction('verification', sendVerification, 'Đã gửi email xác minh.')} >{securityBusy === 'verification' ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Gửi xác minh'}</Button>}</div><div className="flex items-center gap-3 border-t border-white/10 pt-4"><KeyRound className="h-5 w-5 text-accent-soft" /><div className="min-w-0 flex-1"><p className="text-sm font-medium">Đặt lại mật khẩu</p><p className="text-xs text-fg-muted">{hasEmailIdentity ? 'Nhận liên kết an toàn qua email.' : 'Chỉ khả dụng cho tài khoản có email.'}</p></div><Button size="sm" variant="outline" disabled={!hasEmailIdentity || securityBusy !== null} onClick={() => user.email && void runSecurityAction('reset', () => resetPassword(user.email!), 'Đã gửi email đặt lại mật khẩu.')}>{securityBusy === 'reset' ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Gửi email'}</Button></div></div>{securityMessage && <p role={securityMessage.tone === 'error' ? 'alert' : 'status'} className={cn('rounded-xl border px-3 py-2 text-sm', securityMessage.tone === 'error' ? 'border-bad/25 bg-bad/10 text-bad' : 'border-ok/25 bg-ok/10 text-ok')}>{securityMessage.text}</p>}<div className="rounded-2xl border border-bad/20 bg-bad/[0.05] p-5"><h2 className="font-semibold text-bad">Xóa tài khoản</h2><p className="mt-1 text-sm text-fg-secondary">Thao tác này không thể hoàn tác. Bạn sẽ cần xác thực lại.</p>{deleteOpen ? <div className="mt-4 flex flex-col gap-3 sm:flex-row"><Input value={deletePassword} onChange={(event) => setDeletePassword(event.target.value)} type="password" placeholder="Mật khẩu hiện tại (nếu có)" /><Button variant="destructive" onClick={() => void deleteCurrentAccount(deletePassword).then(() => router.replace('/'))}>Xác nhận xóa</Button><Button variant="ghost" onClick={() => setDeleteOpen(false)}>Hủy</Button></div> : <Button variant="destructive" className="mt-4" onClick={() => setDeleteOpen(true)}><Trash2 className="mr-2 h-4 w-4" />Xóa tài khoản</Button>}</div><Button variant="outline" onClick={() => void logout().then(() => router.replace('/'))}><LogOut className="mr-2 h-4 w-4" />Đăng xuất</Button></div>}
      </section>
    </div>
  </main>
}

function Header({ title, text }: { title: string; text: string }) { return <><header><h1 className="text-2xl font-bold sm:text-3xl">{title}</h1><p className="mt-2 text-sm text-fg-secondary">{text}</p></header>{title === 'Bạn bè' && <FriendSearchPanel />}{title === 'Quyền riêng tư' && <EmailNotificationSetting />}</> }
function Field({ label, children }: { label: string; children: React.ReactNode }) { return <div className="space-y-2"><Label>{label}</Label>{children}</div> }
function Empty({ icon: Icon, title, text }: { icon: typeof UserRound; title: string; text: string }) { return <div className="rounded-2xl border border-dashed border-white/10 bg-white/[0.02] px-6 py-12 text-center"><Icon className="mx-auto h-8 w-8 text-fg-muted" /><p className="mt-3 text-sm font-medium text-fg-secondary">{title}</p><p className="mt-1 text-xs text-fg-muted">{text}</p></div> }
function MailStatus({ verified }: { verified: boolean }) { return <span className={cn('flex h-10 w-10 items-center justify-center rounded-xl', verified ? 'bg-ok/10 text-ok' : 'bg-rating/10 text-rating')}>{verified ? <Check className="h-5 w-5" /> : <Settings className="h-5 w-5" />}</span> }

function NotificationRow({ item, onOpen }: { item: AccountNotification; onOpen: () => void }) {
  const system = 'eventId' in item
  const expired = Boolean(item.expiresAt && item.expiresAt <= Date.now())
  const socialText = item.type === 'follow' ? 'đã theo dõi bạn' : item.type === 'friend_request' ? 'đã gửi lời mời kết bạn' : item.type === 'friend_accepted' ? 'đã chấp nhận lời mời kết bạn' : item.type === 'review_like' ? 'đã thích đánh giá của bạn' : item.type === 'review_reply' ? 'đã phản hồi đánh giá của bạn' : 'đã mời bạn xem chung'
  return <button onClick={onOpen} className={cn('flex w-full items-center gap-3 border-b border-white/10 p-4 text-left last:border-b-0', !item.read && 'bg-accent/[0.07]')}>
    {system ? <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-full', item.severity === 'error' ? 'bg-bad/10 text-bad' : item.severity === 'warning' ? 'bg-warn/10 text-warn' : 'bg-accent/10 text-accent-soft')}><Bell className="h-5 w-5" /></span> : <AccountAvatar name={item.actorName} src={item.actorAvatar} className="h-10 w-10 text-xs" />}
    <div className="min-w-0 flex-1">{system ? <><p className="text-sm font-semibold">{item.title}</p><p className="mt-1 text-xs leading-5 text-fg-secondary">{item.body}</p></> : <p className="text-sm"><strong>{item.actorName}</strong> {socialText}</p>}{item.type === 'watch_party_invite' && <p className={cn('mt-1 text-xs', expired ? 'text-fg-muted' : 'text-accent-soft')}>{item.movieTitle || `Phòng ${item.roomId}`}{expired ? ' · Đã hết hạn' : ' · Nhấn để tham gia'}</p>}<p className="mt-1 text-xs text-fg-muted">{formatDate(item.createdAt)}</p></div>
    {(system && item.href) || (item.type === 'watch_party_invite' && !expired) ? <ChevronRight className="h-4 w-4 text-accent-soft" /> : !item.read && <span className="h-2 w-2 rounded-full bg-accent-strong" />}
  </button>
}
