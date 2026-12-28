'use client'

import { FormEvent, memo, useEffect, useState } from 'react'
import { MessageCircle, Send, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { WatchPartyMember, WatchPartyMessage } from '@/lib/watch-party-types'
import { cn } from '@/lib/utils'

export const formatTime = (value = 0) => `${Math.floor(value / 60)}:${Math.floor(value % 60).toString().padStart(2, '0')}`
const formatMessageTime = (timestamp: number) => new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit' }).format(timestamp)
export const initials = (name = '?') => name.trim().split(/\s+/).slice(-2).map((part) => part[0]).join('').toUpperCase() || '?'

export function MemberAvatar({ member, size = 'md' }: { member: Pick<WatchPartyMember, 'displayName' | 'avatar' | 'connected'>; size?: 'sm' | 'md' }) {
  const [imageFailed, setImageFailed] = useState(false)
  useEffect(() => setImageFailed(false), [member.avatar])
  const dimensions = size === 'sm' ? 'h-8 w-8 text-xs' : 'h-10 w-10 text-xs'
  return <span className={cn('relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-accent/20 font-semibold text-accent-soft ring-1 ring-white/10', dimensions)}>
    {member.avatar && !imageFailed ? <img src={member.avatar} alt="" referrerPolicy="no-referrer" onError={() => setImageFailed(true)} className="h-full w-full object-cover" /> : initials(member.displayName)}
    <span className={cn('absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-surface-1', member.connected ? 'bg-ok' : 'bg-fg-faint')} />
  </span>
}

const ChatMessageRow = memo(function ChatMessageRow({ item, own, grouped, onSeekTo }: { item: WatchPartyMessage; own: boolean; grouped?: boolean; onSeekTo?: (time: number) => void }) {
  if (item.type === 'system') return <div className="px-4 py-1 text-center text-xs text-fg-muted">{item.text}</div>
  const member = { displayName: item.displayName || 'Khách', connected: true }
  return <div className={cn('flex items-start gap-2.5', own && 'flex-row-reverse', grouped && 'mt-1')}>
    {/* Tin nhắn liên tiếp của cùng một người không lặp lại avatar và tên. */}
    {grouped ? <span className="h-8 w-8 shrink-0" aria-hidden /> : <MemberAvatar member={member} size="sm" />}
    <div className={cn('min-w-0 max-w-[82%]', own && 'text-right')}>
      {!grouped && <div className={cn('mb-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-fg-muted', own && 'justify-end')}>
        <span className="font-medium text-fg-secondary">{own ? 'Bạn' : item.displayName || 'Khách'}</span>
        <span>{formatMessageTime(item.timestamp)}</span>
        {item.videoTime !== undefined && (onSeekTo
          ? <button type="button" onClick={() => onSeekTo(item.videoTime!)} title="Nhảy tới mốc này" className="rounded bg-fg/5 px-1.5 py-0.5 font-mono text-accent-soft transition-colors hover:bg-accent/20 hover:text-fg">{formatTime(item.videoTime)}</button>
          : <span className="rounded bg-fg/5 px-1.5 py-0.5 font-mono text-accent-soft">{formatTime(item.videoTime)}</span>)}
      </div>}
      <div className={cn('inline-block rounded-2xl px-3 py-2 text-left text-sm leading-relaxed text-fg', own ? 'rounded-tr-md bg-accent-strong/45' : 'rounded-tl-md bg-white/[0.07]')}>
        <p className="break-words">{item.text}</p>
      </div>
    </div>
  </div>
})

interface ChatPanelProps {
  messages: WatchPartyMessage[]
  currentMemberId: string
  userCount: number
  isConnected: boolean
  canChat: boolean
  lockedHint?: string
  sending: boolean
  message: string
  messageError: string | null
  nearChatEnd: boolean
  chatListRef: React.RefObject<HTMLDivElement>
  endRef: React.RefObject<HTMLDivElement>
  /** Left out where the panel already sits under its own tab. */
  onClose?: () => void
  onMessageChange: (value: string) => void
  onSubmit: (event: FormEvent) => void
  onNearEndChange: (value: boolean) => void
  onSeekTo?: (time: number) => void
}

export const ChatPanel = memo(function ChatPanel({
  messages,
  currentMemberId,
  userCount,
  isConnected,
  canChat,
  lockedHint = 'Cần CinePass Plus để chat',
  sending,
  message,
  messageError,
  nearChatEnd,
  chatListRef,
  endRef,
  onClose,
  onMessageChange,
  onSubmit,
  onNearEndChange,
  onSeekTo,
}: ChatPanelProps) {
  return <div className="relative flex h-full min-h-0 flex-col bg-surface-1 text-fg">
    {onClose && <div className="flex h-16 shrink-0 items-center justify-between border-b border-white/10 px-4">
      <div>
        <h2 className="font-semibold">Trò chuyện</h2>
        <p className="mt-0.5 flex items-center gap-1.5 text-xs text-fg-secondary"><span className="h-1.5 w-1.5 rounded-full bg-ok" />{userCount} người đang xem</p>
      </div>
      <Button size="icon" variant="ghost" aria-label="Ẩn chat" title="Ẩn chat" onClick={onClose} className="h-10 w-10 rounded-full text-fg-secondary hover:bg-white/10 hover:text-fg"><X className="h-5 w-5" /></Button>
    </div>}
    <div ref={chatListRef} onScroll={(event) => { const element = event.currentTarget; onNearEndChange(element.scrollHeight - element.scrollTop - element.clientHeight < 80) }} role="log" aria-live="polite" aria-label="Tin nhắn trong phòng" className="messages-scroll-area flex-1 space-y-4 overflow-y-auto px-4 py-4">
      {messages.length === 0 && <div className="flex min-h-52 flex-col items-center justify-center px-6 text-center"><MessageCircle className="mb-3 h-9 w-9 text-fg-muted" /><p className="text-sm font-medium text-fg-secondary">Chưa có tin nhắn</p><p className="mt-1 text-xs text-fg-muted">Bắt đầu trò chuyện cùng mọi người nhé.</p></div>}
      {messages.map((item, index) => {
        const previous = messages[index - 1]
        const grouped = Boolean(previous && previous.type === 'user' && item.type === 'user' && previous.memberId === item.memberId && item.timestamp - previous.timestamp < 5 * 60_000)
        return <ChatMessageRow key={item.id} item={item} own={item.memberId === currentMemberId} grouped={grouped} onSeekTo={onSeekTo} />
      })}
      <div ref={endRef} />
    </div>
    {!nearChatEnd && <Button size="sm" onClick={() => { onNearEndChange(true); endRef.current?.scrollIntoView({ block: 'end', behavior: 'smooth' }) }} className="absolute bottom-20 left-1/2 z-10 h-8 -translate-x-1/2 rounded-full px-3 text-xs shadow-lg">Tin nhắn mới</Button>}
    <form onSubmit={onSubmit} className="shrink-0 border-t border-white/10 bg-surface-1 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-bg p-1.5 focus-within:border-accent/70">
        <Input value={message} onChange={(event) => onMessageChange(event.target.value)} maxLength={200} disabled={!canChat || !isConnected || sending} placeholder={canChat ? 'Nhắn gì đó…' : lockedHint} aria-label="Tin nhắn" className="h-10 border-0 bg-transparent shadow-none focus-visible:ring-0" />
        <Button size="icon" type="submit" aria-label="Gửi tin nhắn" title="Gửi tin nhắn" disabled={!canChat || !message.trim() || !isConnected || sending} className="h-10 w-10 shrink-0 rounded-lg"><Send className="h-4 w-4" /></Button>
      </div>
      {messageError && <p className="mt-2 text-xs text-bad">{messageError}</p>}
    </form>
  </div>
})
