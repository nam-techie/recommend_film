'use client'

import { useEffect, useRef, useState } from 'react'
import Link from '@/components/AppLink'
import type { User } from 'firebase/auth'
import { Bell, Bookmark, History, LayoutDashboard, LogOut, MessageSquarePlus, Radio, Settings, UserRound } from 'lucide-react'
import dynamic from 'next/dynamic'
import { AccountAvatar } from '@/components/account/AccountAvatar'
import { FriendChat } from '@/components/account/FriendChat'
import { GithubStarButton } from '@/components/GithubStarButton'
import { MembershipBadge } from '@/components/monetization/MembershipBadge'
import { Button } from '@/components/ui/button'
import { useAccount } from '@/hooks/useAccount'
import { useEntitlement } from '@/hooks/useEntitlement'

const OwnerLive = dynamic(() => import('@/components/account/OwnerLive'), { ssr: false })

export default function AccountControls({ user, logout }: { user: User; logout: () => Promise<void> }) {
  const [open, setOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  const account = useAccount()
  const { entitlement } = useEntitlement()

  useEffect(() => {
    const close = (event: PointerEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [])

  const name = account.profile?.displayName || user.displayName || user.email || 'Tài khoản'
  return (
    <div className="flex items-center gap-1.5">
    {account.isOwner && <OwnerLive />}
    <FriendChat uid={user.uid} account={account} />
    <div ref={menuRef} className="relative">
      <Button variant="outline" size="sm" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((value) => !value)} className="h-10 gap-2 rounded-full border-white/10 bg-white/[0.035] px-2 text-fg hover:bg-white/[0.07] sm:px-3">
        <AccountAvatar name={name} src={account.profile?.avatar || user.photoURL} className="h-7 w-7 text-xs" />
        <span className="hidden max-w-24 truncate 2xl:inline">{name}</span>
        {account.unreadCount > 0 && <span className="absolute -right-0.5 -top-0.5 flex min-h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1 text-xs font-bold text-accent-fg">{Math.min(99, account.unreadCount)}</span>}
      </Button>
      {open && (
        <div role="menu" className="absolute right-0 top-[calc(100%+0.6rem)] z-50 w-64 overflow-hidden rounded-2xl border border-white/10 bg-surface-1 p-2 text-fg shadow-2xl">
          <div className="flex items-center gap-3 border-b border-white/10 px-2 pb-3 pt-1">
            <AccountAvatar name={name} src={account.profile?.avatar || user.photoURL} className="h-10 w-10 text-xs" />
            <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{name}</p><p className="truncate text-xs text-fg-muted">{account.profile ? `@${account.profile.username}` : user.email}</p><MembershipBadge plan={entitlement?.plan || 'normal'} compact className="mt-2" /></div>
          </div>
          <div className="py-2">
            {[
              { href: account.profile && !account.degraded ? `/u/${account.profile.username}` : '/account', label: 'Xem hồ sơ', icon: UserRound },
              { href: '/account', label: 'Tài khoản', icon: Settings },
              { href: '/history', label: 'Lịch sử xem', icon: History },
              { href: '/account?tab=movies', label: 'Danh sách phim', icon: Bookmark },
              ...(account.isOwner ? [{ href: '/admin/live', label: 'Ai đang xem', icon: Radio }, { href: '/admin', label: 'Quản trị', icon: LayoutDashboard }] : []),
            ].map((item) => <Link key={`${item.href}:${item.label}`} href={item.href} role="menuitem" className="flex min-h-10 items-center gap-3 rounded-xl px-3 text-sm text-fg-secondary hover:bg-white/[0.06] hover:text-fg"><item.icon className="h-4 w-4" />{item.label}</Link>)}
          </div>
          <button type="button" role="menuitem" onClick={() => { setOpen(false); window.dispatchEvent(new Event('cinemind:open-feedback')) }} className="flex min-h-10 w-full items-center gap-3 rounded-xl border-t border-white/10 px-3 pt-2 text-sm text-fg-secondary hover:text-fg"><MessageSquarePlus className="h-4 w-4" />Góp ý</button>
          <GithubStarButton className="flex min-h-10 w-full items-center gap-3 rounded-xl px-3 text-sm text-fg-secondary hover:bg-white/[0.06] hover:text-fg" />
          <Link href="/account?tab=notifications" className="flex min-h-10 items-center gap-3 rounded-xl border-t border-white/10 px-3 pt-2 text-sm text-fg-secondary hover:text-fg"><Bell className="h-4 w-4" />Thông báo{account.unreadCount > 0 && <span className="ml-auto rounded-full bg-accent px-2 py-0.5 text-xs font-bold">{account.unreadCount}</span>}</Link>
          <button type="button" role="menuitem" onClick={() => void logout()} className="mt-1 flex min-h-10 w-full items-center gap-3 rounded-xl px-3 text-sm text-bad hover:bg-bad/10"><LogOut className="h-4 w-4" />Đăng xuất</button>
        </div>
      )}
    </div>
    </div>
  )
}
