'use client'

import { useMemo, useState } from 'react'
import Link from '@/components/AppLink'
import { Search, UserPlus, X } from 'lucide-react'
import { AccountAvatar } from '@/components/account/AccountAvatar'
import { FriendSearchPanel } from '@/components/account/FriendSearchPanel'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useAccount } from '@/hooks/useAccount'
import { inviteNotice } from '@/lib/social-api'
import { cn } from '@/lib/utils'

export function WatchPartyFriendInviteDialog({
  open,
  roomId,
  movieSlug,
  onClose,
}: {
  open: boolean
  roomId: string
  movieSlug: string
  onClose: () => void
}) {
  const account = useAccount()
  const [query, setQuery] = useState('')
  const [showFindNew, setShowFindNew] = useState(false)
  const [sendingUid, setSendingUid] = useState<string | null>(null)
  const [notice, setNotice] = useState<{ tone: 'success' | 'warning' | 'error'; text: string } | null>(null)
  const normalizedQuery = query.trim().replace(/^@/, '').toLocaleLowerCase('vi')
  const friends = useMemo(() => Object.values(account.friends)
    .filter((friend) => !normalizedQuery
      || friend.displayName.toLocaleLowerCase('vi').includes(normalizedQuery)
      || friend.username.toLocaleLowerCase('vi').includes(normalizedQuery))
    .sort((a, b) => a.displayName.localeCompare(b.displayName, 'vi')), [account.friends, normalizedQuery])

  if (!open) return null

  const invite = async (friend: (typeof friends)[number]) => {
    setSendingUid(friend.uid)
    setNotice(null)
    try {
      const result = await account.inviteFriend(friend, roomId, movieSlug)
      setNotice(inviteNotice(friend.displayName, result))
    } catch (error) {
      setNotice({ tone: 'error', text: error instanceof Error ? error.message : 'Không gửi được lời mời.' })
    } finally {
      setSendingUid(null)
    }
  }

  return <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/85 px-3 py-5 backdrop-blur-lg" role="dialog" aria-modal="true" aria-labelledby="invite-friends-title" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
    <div className="flex max-h-[calc(100dvh-2.5rem)] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-white/10 bg-surface-1 shadow-2xl">
      <div className="flex items-start justify-between gap-3 border-b border-white/10 px-5 py-4">
        <div><h2 id="invite-friends-title" className="text-lg font-semibold">Mời bạn bè xem chung</h2><p className="mt-1 text-sm text-fg-secondary">Tìm trong danh sách bạn bè hoặc kết bạn ngay tại đây. Phòng: {roomId}.</p></div>
        <Button size="icon" variant="ghost" aria-label="Đóng" onClick={onClose} className="shrink-0"><X className="h-4 w-4" /></Button>
      </div>

      <div className="overflow-y-auto p-4 sm:p-5">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-muted" />
          <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Tìm bạn theo tên" className="pl-10" autoFocus />
        </div>

        <div className="mt-4 max-h-64 space-y-2 overflow-y-auto pr-1">
          {friends.length ? friends.map((friend) => <div key={friend.uid} className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.025] p-3">
            <AccountAvatar name={friend.displayName} src={friend.avatar} className="h-10 w-10 text-xs" />
            <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{friend.displayName}</p><Link href={`/u/${friend.username}`} className="text-xs text-accent-soft hover:underline">@{friend.username} · Xem hồ sơ</Link></div>
            <Button size="sm" disabled={sendingUid === friend.uid} onClick={() => void invite(friend)}>{sendingUid === friend.uid ? 'Đang gửi…' : 'Mời'}</Button>
          </div>) : <div className="rounded-xl border border-dashed border-white/10 px-4 py-8 text-center text-sm text-fg-secondary">
            {Object.keys(account.friends).length ? 'Không tìm thấy người bạn này.' : 'Bạn chưa có bạn bè để mời.'}
          </div>}
        </div>

        {notice && <p role={notice.tone === 'error' ? 'alert' : 'status'} className={cn('mt-3 rounded-xl border px-3 py-2 text-xs', notice.tone === 'success' ? 'border-ok/25 bg-ok/10 text-ok' : notice.tone === 'warning' ? 'border-rating/25 bg-rating/10 text-rating' : 'border-bad/25 bg-bad/10 text-bad')}>{notice.text}</p>}

        <div className="my-4 flex items-center gap-3 text-xs text-fg-muted"><span className="h-px flex-1 bg-white/10" />Chưa có trong danh sách?<span className="h-px flex-1 bg-white/10" /></div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" onClick={() => setShowFindNew((value) => !value)}><UserPlus className="h-4 w-4" />{showFindNew ? 'Ẩn tìm bạn mới' : 'Tìm và kết bạn ngay'}</Button>
          <Button asChild type="button" variant="ghost"><Link href="/account?tab=friends">Mở trang Bạn bè</Link></Button>
        </div>
        {showFindNew && <div className="mt-4"><FriendSearchPanel /></div>}
      </div>
    </div>
  </div>
}
