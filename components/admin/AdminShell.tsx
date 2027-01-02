'use client'

import { FormEvent, ReactNode, useEffect, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import type { MultiFactorResolver } from 'firebase/auth'
import { BadgePercent, BarChart3, ChevronLeft, ChevronRight, Clapperboard, CreditCard, Eye, EyeOff, Film, Github, Inbox, LayoutDashboard, Loader2, LockKeyhole, LogOut, Menu, MessageCircleMore, PackageOpen, Radio, RefreshCw, ScrollText, ShieldAlert, ShieldCheck, Users, X, type LucideIcon } from 'lucide-react'
import Link from '@/components/AppLink'
import { AdminNotifications } from '@/components/admin/AdminNotifications'
import { useAuth } from '@/components/auth/AuthProvider'
import { TotpStep, totpResolver } from '@/components/auth/TotpStep'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAdminApi } from '@/hooks/useAdminApi'
import type { AttentionItem } from '@/lib/admin-dashboard'
import { cn } from '@/lib/utils'

const navigation: Array<{ label: string; items: Array<{ label: string; icon: LucideIcon; href: string }> }> = [
  { label: 'Theo dõi', items: [
    { label: 'Tổng quan', icon: LayoutDashboard, href: '/admin' },
    { label: 'Ai đang xem', icon: Radio, href: '/admin/live' },
    { label: 'Người dùng', icon: Users, href: '/admin/users' },
    { label: 'Thống kê phim', icon: BarChart3, href: '/admin/analytics' },
  ] },
  { label: 'Cần duyệt', items: [
    { label: 'Hòm thư góp ý', icon: Inbox, href: '/admin/feedback' },
    { label: 'Báo cáo cộng đồng', icon: MessageCircleMore, href: '/admin/community' },
    { label: 'GitHub Star', icon: Github, href: '/admin/github-stars' },
  ] },
  { label: 'Nội dung & bán gói', items: [
    { label: 'Phim trang chủ', icon: Film, href: '/admin/content' },
    { label: 'Gói & giá', icon: PackageOpen, href: '/admin/plans' },
    { label: 'Mã giảm giá', icon: BadgePercent, href: '/admin/discounts' },
    { label: 'Đơn hàng', icon: CreditCard, href: '/admin/orders' },
  ] },
  { label: 'Hệ thống', items: [
    { label: 'Bảo mật', icon: ShieldCheck, href: '/admin/security' },
    { label: 'Nhật ký', icon: ScrollText, href: '/admin/audit' },
  ] },
]

/** How many things wait behind each menu entry. */
function useAttention() {
  const { user, request } = useAdminApi()
  const [counts, setCounts] = useState<Record<string, number>>({})
  useEffect(() => {
    if (!user) return
    let active = true
    const load = () => void request<{ items: AttentionItem[] }>('/api/admin/attention').then(({ items }) => { if (active) setCounts(Object.fromEntries(items.map((item) => [item.href, item.count]))) }).catch(() => undefined)
    load()
    window.addEventListener('cinemind:admin-audit-changed', load)
    return () => { active = false; window.removeEventListener('cinemind:admin-audit-changed', load) }
  }, [request, user])
  return counts
}

export function AdminLogin() {
  const { configured, loading, signInWithEmail } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [totp, setTotp] = useState<MultiFactorResolver | null>(null)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setBusy(true); setError(null)
    try { await signInWithEmail(email, password) }
    catch (nextError) {
      const pending = totpResolver(nextError)
      if (pending) { setTotp(pending); return }
      setError(nextError instanceof Error ? nextError.message : 'Không thể đăng nhập.')
    }
    finally { setBusy(false) }
  }

  return <div className="relative flex min-h-screen overflow-hidden bg-bg">
    <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_15%_10%,hsl(var(--accent)/0.18),transparent_33%),radial-gradient(circle_at_88%_80%,hsl(var(--info)/0.10),transparent_30%)]" />
    <div className="pointer-events-none absolute inset-y-0 left-0 hidden w-[54%] overflow-hidden lg:block">
      <div className="absolute -left-20 top-24 h-72 w-72 rounded-full border border-accent/20" />
      <div className="absolute left-20 top-48 h-72 w-72 rounded-full border border-accent/10" />
      <div className="absolute bottom-16 left-12 grid grid-cols-6 gap-3 opacity-40" aria-hidden>
        {Array.from({ length: 24 }).map((_, index) => <span key={index} className="h-16 w-10 rounded-md border border-white/10 bg-surface-2" />)}
      </div>
    </div>

    <div className="relative mx-auto grid grid-cols-1 min-h-screen w-full max-w-shell lg:grid-cols-[1.1fr_0.9fr]">
      <section className="hidden flex-col justify-between p-12 lg:flex xl:p-16">
        <Link href="/" className="inline-flex w-fit items-center gap-3" aria-label="Về trang chủ CineMind">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-accent text-accent-fg shadow-accent"><Clapperboard className="h-5 w-5" /></span>
          <span className="font-display text-xl font-bold">CineMind</span>
        </Link>
        <div className="max-w-xl pb-16">
          <p className="text-eyebrow text-accent-soft">Trung tâm vận hành</p>
          <h1 className="mt-5 text-display">Ai đang xem, xem gì, và việc nào cần bạn.</h1>
          <p className="mt-6 max-w-lg text-base leading-7 text-fg-secondary">Đăng nhập cần mã Google Authenticator. Sau đó bạn xem thoải mái; chỉ khi thay đổi dữ liệu mới phải nhập mã lại.</p>
        </div>
      </section>

      <section className="flex items-center justify-center px-4 py-10 sm:px-8 lg:border-l lg:border-white/[0.08] lg:bg-surface-1/65 lg:backdrop-blur-xl">
        <div className="w-full max-w-md">
          <Link href="/" className="mb-10 inline-flex items-center gap-3 lg:hidden"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent text-accent-fg"><Clapperboard className="h-5 w-5" /></span><span className="font-display text-xl font-bold">CineMind</span></Link>
          <div className="mb-8">
            <span className="mb-5 flex h-12 w-12 items-center justify-center rounded-xl border border-accent/25 bg-accent/10 text-accent-soft"><ShieldCheck className="h-6 w-6" /></span>
            <p className="text-eyebrow text-fg-muted">Khu quản trị</p>
            <h2 className="mt-3 text-title-1">Đăng nhập quản trị</h2>
            <p className="mt-3 text-sm leading-6 text-fg-secondary">Dùng tài khoản đã được cấp quyền quản trị.</p>
          </div>
          {!totp ? <form onSubmit={(event) => void submit(event)} className="space-y-5">
            <div className="space-y-2"><Label htmlFor="admin-email">Email quản trị</Label><Input id="admin-email" type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="admin@example.com" className="h-12 border-white/10 bg-black/20" /></div>
            <div className="space-y-2"><Label htmlFor="admin-password">Mật khẩu</Label><div className="relative"><LockKeyhole className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-muted" /><Input id="admin-password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Nhập mật khẩu" className="h-12 border-white/10 bg-black/20 px-10" /><button type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'} className="absolute right-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-fg-muted hover:bg-white/5 hover:text-fg">{showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button></div></div>
            {!loading && !configured && <p role="alert" className="rounded-xl border border-bad/25 bg-bad/10 p-3 text-sm text-bad">Firebase Authentication chưa được cấu hình.</p>}
            {error && <p role="alert" className="rounded-xl border border-bad/25 bg-bad/10 p-3 text-sm text-bad">{error}</p>}
            <Button type="submit" disabled={busy || loading || !configured || !email || password.length < 6} className="h-12 w-full font-semibold">{busy || loading ? <Loader2 className="h-5 w-5 animate-spin" /> : <><ShieldCheck className="h-4 w-4" />Tiếp tục</>}</Button>
          </form> : <TotpStep resolver={totp} onBack={() => { setTotp(null); setPassword('') }} />}
          <p className="mt-8 flex items-center gap-2 text-xs leading-5 text-fg-muted"><LockKeyhole className="h-3.5 w-3.5 shrink-0" />CineMind không lưu mật khẩu quản trị trong mã nguồn.</p>
        </div>
      </section>
    </div>
  </div>
}

export function AdminShell({ children, viewer, refreshedAt, refreshing, onRefresh, onLogout }: { children: ReactNode; viewer: { uid: string; email: string | null }; refreshedAt: number; refreshing: boolean; onRefresh: () => void; onLogout: () => void }) {
  const pathname = usePathname()
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [displayRefreshedAt, setDisplayRefreshedAt] = useState(refreshedAt)
  const wasRefreshing = useRef(refreshing)
  const waiting = useAttention()
  useEffect(() => {
    if (wasRefreshing.current && !refreshing) setDisplayRefreshedAt(Date.now())
    wasRefreshing.current = refreshing
  }, [refreshing])

  const sidebar = <>
    <div className="flex h-20 items-center border-b border-white/[0.08] px-4">
      <Link href="/admin" className="flex min-w-0 items-center gap-3"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-fg shadow-accent"><Clapperboard className="h-5 w-5" /></span>{!collapsed && <span className="min-w-0"><span className="block truncate font-display text-lg font-bold">CineMind</span><span className="block text-xs text-fg-muted">Quản trị</span></span>}</Link>
      <button type="button" className="ml-auto hidden h-9 w-9 items-center justify-center rounded-lg text-fg-muted hover:bg-white/[0.06] hover:text-fg lg:flex" onClick={() => setCollapsed((value) => !value)} aria-label={collapsed ? 'Mở rộng menu' : 'Thu gọn menu'}>{collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}</button>
    </div>
    <nav className="flex-1 space-y-4 overflow-y-auto p-3" aria-label="Quản trị">
      {navigation.map((group) => <div key={group.label}>
        {!collapsed && <p className="px-3 pb-2 pt-1 text-xs font-bold uppercase tracking-[0.14em] text-fg-muted">{group.label}</p>}
        <div className="space-y-1">{group.items.map((item) => {
          const Icon = item.icon
          const active = item.href === pathname, count = waiting[item.href]
          return <Link key={item.label} href={item.href} aria-current={active ? 'page' : undefined} title={collapsed ? item.label : undefined} className={cn('group relative flex min-h-11 w-full items-center gap-3 rounded-md px-3 text-left text-sm font-medium transition', active ? 'bg-accent/12 text-accent-soft ring-1 ring-inset ring-accent/20' : 'text-fg-secondary hover:bg-white/[0.05] hover:text-fg')}><Icon className="h-[18px] w-[18px] shrink-0" />{!collapsed && <span className="min-w-0 flex-1 truncate">{item.label}</span>}{count > 0 && <span aria-label={`${count} việc chờ`} className={cn('rounded-full bg-accent px-1.5 text-xs font-bold leading-5 text-accent-fg', collapsed && 'absolute right-1 top-1')}>{count}</span>}</Link>
        })}</div>
      </div>)}
    </nav>
    <div className="border-t border-white/[0.08] p-3">
      <Link href="/" title="Về trang phim" className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-sm font-medium text-fg-secondary transition hover:bg-white/[0.05] hover:text-fg"><Film className="h-[18px] w-[18px] shrink-0" />{!collapsed && 'Về trang phim'}</Link>
      <button type="button" onClick={onLogout} className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-sm font-medium text-fg-secondary transition hover:bg-bad/10 hover:text-bad"><LogOut className="h-[18px] w-[18px] shrink-0" />{!collapsed && 'Đăng xuất'}</button>
    </div>
  </>

  return <div className="min-h-screen bg-bg">
    <aside className={cn('fixed inset-y-0 left-0 z-40 hidden border-r border-white/[0.08] bg-surface-1 transition-[width] duration-200 lg:flex lg:flex-col', collapsed ? 'w-[76px]' : 'w-64')}>{sidebar}</aside>
    {mobileOpen && <div className="fixed inset-0 z-50 lg:hidden"><button type="button" aria-label="Đóng menu" className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={() => setMobileOpen(false)} /><aside onClick={(event) => { if ((event.target as HTMLElement).closest('a')) setMobileOpen(false) }} className="relative flex h-full w-[min(84vw,320px)] flex-col border-r border-white/10 bg-surface-1 shadow-raised"><button type="button" onClick={() => setMobileOpen(false)} aria-label="Đóng menu" className="absolute right-3 top-5 z-10 flex h-10 w-10 items-center justify-center rounded-lg text-fg-secondary hover:bg-white/5"><X className="h-5 w-5" /></button>{sidebar}</aside></div>}
    <div className={cn('min-w-0 transition-[padding] duration-200', collapsed ? 'lg:pl-[76px]' : 'lg:pl-64')}>
      <header className="sticky top-0 z-30 flex h-20 items-center gap-3 border-b border-white/[0.08] bg-bg/85 px-4 backdrop-blur-xl sm:px-6 xl:px-8">
        <button type="button" onClick={() => setMobileOpen(true)} className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/10 text-fg-secondary lg:hidden" aria-label="Mở menu"><Menu className="h-5 w-5" /></button>
        <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{navigation.flatMap((group) => group.items).find((item) => item.href === pathname)?.label || 'Quản trị'}</p><p className="hidden text-xs text-fg-muted sm:block">Cập nhật lúc {new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit' }).format(displayRefreshedAt)}</p></div>
        <Button type="button" variant="ghost" size="icon" onClick={onRefresh} disabled={refreshing} aria-label="Làm mới" className="h-11 w-11 rounded-xl border border-white/[0.08] text-fg-secondary"><RefreshCw className={cn('h-4 w-4', refreshing && 'animate-spin')} /></Button>
        <AdminNotifications />
        <div className="flex items-center gap-3 rounded-xl border border-white/[0.08] bg-surface-1 p-1.5 pr-3"><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent/15 text-xs font-bold text-accent-soft">AD</span><span className="hidden max-w-40 sm:block"><span className="block truncate text-xs font-semibold">Quản trị viên</span><span className="block truncate text-xs text-fg-muted">{viewer.email || viewer.uid}</span></span></div>
      </header>
      {children}
    </div>
  </div>
}

/** Says what is actually missing: the right account, or only the authenticator code. */
export function AccessDenied({ message, onLogout }: { message: string; onLogout: () => void }) {
  const { user } = useAuth()
  const [needsCode, setNeedsCode] = useState(false)
  useEffect(() => {
    if (!user) return
    void user.getIdToken().then((token) => fetch('/api/admin/session', { headers: { Authorization: `Bearer ${token}` } })).then(async (response) => { if (response.ok) setNeedsCode((await response.json()).mfa === false) }).catch(() => undefined)
  }, [user])
  return <div className="flex min-h-screen items-center justify-center bg-bg px-4"><div className="w-full max-w-md rounded-xl border border-white/10 bg-surface-1 p-7 text-center shadow-raised">
    <span className={cn('mx-auto flex h-14 w-14 items-center justify-center rounded-xl', needsCode ? 'bg-accent/15 text-accent-soft' : 'bg-bad/10 text-bad')}>{needsCode ? <ShieldCheck className="h-7 w-7" /> : <ShieldAlert className="h-7 w-7" />}</span>
    <h1 className="mt-5 text-title-2">{needsCode ? 'Cần mã Google Authenticator' : 'Không có quyền truy cập'}</h1>
    <p className="mt-3 text-sm leading-6 text-fg-secondary">{needsCode ? 'Bạn đang đăng nhập mà chưa nhập mã. Đăng xuất rồi đăng nhập lại để vào khu quản trị.' : message}</p>
    <div className="mt-6 flex flex-wrap justify-center gap-3"><Button onClick={onLogout}><LogOut className="h-4 w-4" />{needsCode ? 'Đăng nhập lại' : 'Đăng xuất'}</Button>{needsCode ? <Button asChild variant="outline"><Link href="/admin/security">Thiết lập mã</Link></Button> : <Button asChild variant="outline"><Link href="/">Về trang phim</Link></Button>}</div>
  </div></div>
}
