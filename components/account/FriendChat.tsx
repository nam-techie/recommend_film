'use client'

import { FormEvent, type ReactNode, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { ArrowLeft, Film, MessageCircle, Send, Users, X } from 'lucide-react'
import Link from '@/components/AppLink'
import { AccountAvatar } from '@/components/account/AccountAvatar'
import { PresenceBadge } from '@/components/account/PresenceBadge'
import { useAuth } from '@/components/auth/AuthProvider'
import { Button } from '@/components/ui/button'
import { ConfirmButton } from '@/components/ui/ConfirmButton'
import { Input } from '@/components/ui/input'
import type { useAccount } from '@/hooks/useAccount'
import { MESSAGE_LIMIT, STRANGER_MESSAGES, type ChatPeer, type DirectMessage } from '@/lib/friend-chat-types'
import { answerMessageRequest, EMPTY_CHAT, getChatMovie, markConversationRead, onChatMovie, onOpenFriendChat, sendDirectMessage, sendStrangerMessage, watchConversation, watchInbox } from '@/lib/friend-chat'
import { inviteFriendToMovie, inviteNotice } from '@/lib/social-api'
import { cn } from '@/lib/utils'

const clock = (at: number) => new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit', ...(Date.now() - at > 86_400_000 ? { day: '2-digit', month: '2-digit' } : {}) }).format(at)

/** How far two people are: friends and answered strangers write freely, the rest goes through message requests. */
type Relation = { kind: 'friend' | 'open' | 'asking' | 'stranger'; left: number }

/** Chat between friends, and message requests from everybody else: a button for the header and a panel that leaves the page usable, so a film can keep playing. */
export function FriendChat({ uid, account }: { uid: string; account: ReturnType<typeof useAccount> }) {
  const [open, setOpen] = useState(false)
  const [selected, setSelected] = useState<ChatPeer | null>(null)
  const [showRequests, setShowRequests] = useState(false)
  const [{ inbox, readAt, peers, requests: allRequests }, setChat] = useState(EMPTY_CHAT)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLElement>(null)
  useEffect(() => { if (open) panelRef.current?.focus() }, [open])

  useEffect(() => watchInbox(uid, setChat), [uid])
  useEffect(() => onOpenFriendChat((next) => { setOpen(true); if (next) setSelected(next) }), [])

  const isUnread = (id: string) => Boolean(inbox[id] && inbox[id].from !== uid && inbox[id].at > (readAt[id] || 0))
  const people = useMemo(() => {
    const known: Record<string, ChatPeer> = { ...Object.fromEntries(Object.entries(peers).filter(([id]) => inbox[id])), ...account.friends }
    return Object.values(known).sort((a, b) => (inbox[b.uid]?.at || 0) - (inbox[a.uid]?.at || 0) || a.displayName.localeCompare(b.displayName, 'vi'))
  }, [account.friends, inbox, peers])
  const requests = Object.values(allRequests).filter((item) => !item.hidden && !account.friends[item.uid]).sort((a, b) => b.at - a.at)
  const unread = people.filter((item) => isUnread(item.uid)).length + requests.filter((item) => item.at > (readAt[item.uid] || 0)).length
  const peer = selected && (account.friends[selected.uid] || peers[selected.uid] || selected)
  const isFriend = Boolean(peer && account.friends[peer.uid])
  const relation: Relation = !peer || isFriend ? { kind: 'friend', left: 0 }
    : peers[peer.uid]?.open ? { kind: 'open', left: 0 }
      : allRequests[peer.uid] ? { kind: 'asking', left: 0 }
        : { kind: 'stranger', left: STRANGER_MESSAGES - (inbox[peer.uid]?.pending || 0) }

  // Seen while the conversation is open and the page is really in front of the reader. Only this account knows it.
  const last = peer ? inbox[peer.uid] || (allRequests[peer.uid] && { from: peer.uid, at: allRequests[peer.uid].at }) : undefined
  const peerUid = peer?.uid, lastFrom = last?.from, lastAt = last?.at || 0, seenAt = (peerUid && readAt[peerUid]) || 0
  useEffect(() => {
    if (!open || !peerUid || lastFrom === uid || lastAt <= seenAt) return
    const seen = () => { if (document.visibilityState === 'visible') void markConversationRead(uid, peerUid, lastAt) }
    seen()
    document.addEventListener('visibilitychange', seen)
    return () => document.removeEventListener('visibilitychange', seen)
  }, [lastAt, lastFrom, open, peerUid, seenAt, uid])

  const close = () => { setOpen(false); buttonRef.current?.focus() }

  return <>
    <button ref={buttonRef} type="button" aria-label={unread ? `Tin nhắn bạn bè, ${unread} chưa đọc` : 'Tin nhắn bạn bè'} aria-expanded={open} onClick={() => setOpen((value) => !value)} className="touch-target relative flex items-center justify-center rounded-full text-fg-secondary hover:bg-white/10 hover:text-fg">
      <MessageCircle className="h-5 w-5" aria-hidden />
      {unread > 0 && <span className="absolute right-0 top-0 flex min-h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1 text-xs font-bold text-accent-fg">{Math.min(99, unread)}</span>}
    </button>
    {/* In the page body: the header's blur would otherwise trap a fixed panel inside it. */}
    {open && createPortal(
      <section ref={panelRef} data-feedback-redact tabIndex={-1} role="dialog" aria-label="Tin nhắn bạn bè" onKeyDown={(event) => { event.stopPropagation(); if (event.key === 'Escape') close() }} className="fixed inset-0 z-[80] flex flex-col bg-surface-1 text-fg shadow-2xl outline-none sm:inset-auto sm:bottom-4 sm:right-4 sm:h-[min(34rem,calc(100dvh-6rem))] sm:w-[23rem] sm:overflow-hidden sm:rounded-2xl sm:border sm:border-white/10">
        <div className="flex h-16 shrink-0 items-center gap-2 border-b border-white/10 px-3">
          {(peer || showRequests) && <Button size="icon" variant="ghost" aria-label="Quay lại" onClick={() => peer ? setSelected(null) : setShowRequests(false)}><ArrowLeft className="h-5 w-5" /></Button>}
          {peer ? <>
            <AccountAvatar name={peer.displayName} src={peer.avatar} className="h-9 w-9 text-xs" />
            <div className="min-w-0 flex-1"><Link href={`/u/${peer.username}`} className="block truncate text-sm font-semibold hover:text-accent-soft">{peer.displayName}</Link>{isFriend ? <PresenceBadge presence={account.friendPresence[peer.uid]} /> : <p className="truncate text-xs text-fg-muted">@{peer.username} · chưa là bạn bè</p>}</div>
          </> : <h2 className="min-w-0 flex-1 px-2 font-semibold">{showRequests ? 'Tin nhắn chờ' : 'Tin nhắn'}</h2>}
          <Button size="icon" variant="ghost" aria-label="Đóng tin nhắn" onClick={close}><X className="h-5 w-5" /></Button>
        </div>
        {peer
          ? <Conversation key={peer.uid} uid={uid} peer={peer} relation={relation} onLeave={() => setOpen(false)} onDone={() => { setSelected(null); setShowRequests(false) }} />
          : showRequests
            ? <ul className="flex-1 overflow-y-auto p-2">{requests.map((item) => <PersonRow key={item.uid} person={item} unread={item.at > (readAt[item.uid] || 0)} onOpen={() => setSelected(item)}>{item.text}</PersonRow>)}{!requests.length && <li className="py-12 text-center text-sm text-fg-muted">Không có tin nhắn chờ.</li>}</ul>
            : <>
              {requests.length > 0 && <button type="button" onClick={() => setShowRequests(true)} className="flex min-h-12 shrink-0 items-center justify-between gap-3 border-b border-white/10 px-5 text-left text-sm font-semibold hover:bg-white/[0.06]">Tin nhắn chờ<span className="rounded-full bg-accent px-2 py-0.5 text-xs font-bold text-accent-fg">{requests.length}</span></button>}
              {people.length
                ? <ul className="flex-1 overflow-y-auto p-2">{people.map((item) => <PersonRow key={item.uid} person={item} unread={isUnread(item.uid)} onOpen={() => setSelected(item)}>{inbox[item.uid] ? `${inbox[item.uid].from === uid ? 'Bạn: ' : ''}${inbox[item.uid].text}` : <PresenceBadge presence={account.friendPresence[item.uid]} />}</PersonRow>)}</ul>
                : <div className="flex flex-1 flex-col items-center justify-center gap-3 px-8 text-center"><Users className="h-9 w-9 text-fg-muted" aria-hidden /><p className="text-sm text-fg-secondary">Tìm một người để nhắn tin và rủ xem phim nhé.</p><Button asChild><Link href="/account?tab=friends" onClick={() => setOpen(false)}>Tìm bạn bè</Link></Button></div>}
            </>}
      </section>, document.body)}
  </>
}

function PersonRow({ person, unread, onOpen, children }: { person: ChatPeer; unread: boolean; onOpen: () => void; children: ReactNode }) {
  return <li><button type="button" onClick={onOpen} className="flex w-full items-center gap-3 rounded-xl p-2.5 text-left hover:bg-white/[0.06]">
    <AccountAvatar name={person.displayName} src={person.avatar} className="h-11 w-11 text-sm" />
    <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{person.displayName}</span><span className={cn('block truncate text-xs', unread ? 'font-semibold text-fg' : 'text-fg-muted')}>{children}</span></span>
    {unread && <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-accent" aria-label="Chưa đọc" />}
  </button></li>
}

function Conversation({ uid, peer: friend, relation, onLeave, onDone }: { uid: string; peer: ChatPeer; relation: Relation; onLeave: () => void; onDone: () => void }) {
  const { getIdToken } = useAuth()
  const movie = useSyncExternalStore(onChatMovie, getChatMovie, () => null)
  const [messages, setMessages] = useState<DirectMessage[] | null>(null)
  const [text, setText] = useState('')
  const [inviting, setInviting] = useState(false)
  const [sending, setSending] = useState(false)
  const waiting = relation.kind === 'stranger' && relation.left <= 0
  const [notice, setNotice] = useState('')
  const listRef = useRef<HTMLDivElement>(null)

  useEffect(() => watchConversation(uid, friend.uid, setMessages, () => { setMessages([]); setNotice('Chưa mở được cuộc trò chuyện. Hãy thử lại sau.') }), [friend.uid, uid])
  useEffect(() => { const list = listRef.current; if (list) list.scrollTop = list.scrollHeight }, [messages])

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const value = text.trim()
    if (!value || sending || waiting) return
    setText(''); setNotice('')
    setSending(true)
    try {
      if (relation.kind === 'friend' || relation.kind === 'open') await sendDirectMessage(uid, friend.uid, value)
      else await sendStrangerMessage(friend.uid, value)
    } catch (error) {
      setText(value)
      setNotice(relation.kind === 'friend' || relation.kind === 'open' ? 'Chưa gửi được. Có thể hai bạn không còn nhắn cho nhau được.' : error instanceof Error ? error.message : 'Chưa gửi được tin nhắn.')
    } finally { setSending(false) }
  }
  const answer = async (action: 'accept' | 'delete' | 'block') => {
    setNotice('')
    try { await answerMessageRequest(friend.uid, action); if (action !== 'accept') onDone() } catch (error) { setNotice(error instanceof Error ? error.message : 'Chưa cập nhật được.') }
  }
  const invite = async () => {
    if (!movie || inviting) return
    setInviting(true); setNotice('')
    try {
      const token = await getIdToken()
      if (!token) throw new Error('Bạn cần đăng nhập để mời bạn bè.')
      setNotice(inviteNotice(friend.displayName, await inviteFriendToMovie(friend.uid, { slug: movie.slug, title: movie.title, poster: movie.poster }, token)).text)
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Không gửi được lời mời.') } finally { setInviting(false) }
  }

  return <>
    <div ref={listRef} role="log" aria-live="polite" aria-label={`Tin nhắn với ${friend.displayName}`} className="messages-scroll-area flex-1 space-y-2 overflow-y-auto p-3">
      {messages?.length === 0 && <p className="py-12 text-center text-sm text-fg-muted">Chưa có tin nhắn. Gửi lời chào tới {friend.displayName} đi.</p>}
      {messages?.map((item) => <div key={item.id} className={cn('flex', item.from === uid && 'justify-end')}>
        <div className={cn('max-w-[82%] rounded-2xl px-3 py-2 text-sm leading-relaxed', item.from === uid ? 'rounded-br-md bg-accent-strong/45' : 'rounded-bl-md bg-white/[0.07]')}>
          <p className="whitespace-pre-wrap break-words">{item.text}</p>
          {item.movie && <InviteCard message={item} />}
          <p className="mt-0.5 text-right text-xs text-fg-muted">{clock(item.at)}</p>
        </div>
      </div>)}
    </div>
    <div className="shrink-0 border-t border-white/10 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      {relation.kind === 'asking' && <div className="mb-3"><p className="mb-2 text-xs leading-5 text-fg-secondary">{friend.displayName} chưa là bạn bè của bạn và không biết bạn đã xem. Trả lời là đồng ý nhắn tin.</p><div className="grid grid-cols-3 gap-2"><Button type="button" size="sm" onClick={() => void answer('accept')}>Chấp nhận</Button><Button type="button" size="sm" variant="outline" onClick={() => void answer('delete')}>Xóa</Button><ConfirmButton size="sm" variant="outline" confirm="Chặn?" onConfirm={() => void answer('block')}>Chặn</ConfirmButton></div></div>}
      {relation.kind === 'stranger' && <p role="status" className="mb-2 text-xs leading-5 text-fg-muted">{waiting ? `Đã gửi đủ ${STRANGER_MESSAGES} tin. Chờ ${friend.displayName} trả lời để nhắn tiếp.` : `Chưa là bạn bè: còn ${relation.left} tin cho tới khi ${friend.displayName} trả lời.`}</p>}
      {notice && <p role="status" className="mb-2 text-xs text-fg-secondary">{notice}</p>}
      {relation.kind === 'friend' && (movie
        ? <div className="mb-2 flex gap-2">
          <Button type="button" size="sm" variant="outline" className="min-w-0 flex-1" disabled={inviting} onClick={() => void invite()} title={`Gửi ${movie.title} cho ${friend.displayName}, kèm email`}><Film className="h-4 w-4" aria-hidden />{inviting ? 'Đang gửi…' : 'Mời xem phim này'}</Button>
          {movie.watchTogether && <Button type="button" size="sm" variant="outline" className="min-w-0 flex-1" onClick={() => { onLeave(); movie.watchTogether?.(friend) }}><Users className="h-4 w-4" aria-hidden />Rủ xem chung</Button>}
        </div>
        : <p className="mb-2 text-xs text-fg-muted">Mở một phim để mời {friend.displayName} xem.</p>)}
      <form onSubmit={submit} className="flex items-center gap-2 rounded-xl border border-white/10 bg-bg p-1.5 focus-within:border-accent/70">
        <Input value={text} onChange={(event) => setText(event.target.value)} maxLength={MESSAGE_LIMIT} placeholder="Nhắn gì đó…" aria-label="Tin nhắn" autoComplete="off" disabled={waiting} className="h-10 border-0 bg-transparent shadow-none focus-visible:ring-0" />
        <Button size="icon" type="submit" aria-label="Gửi tin nhắn" disabled={!text.trim() || sending || waiting} className="h-10 w-10 shrink-0 rounded-lg"><Send className="h-4 w-4" /></Button>
      </form>
    </div>
  </>
}

function InviteCard({ message }: { message: DirectMessage }) {
  const movie = message.movie!
  const over = Boolean(message.expiresAt && message.expiresAt <= Date.now())
  return <div className="mt-2 flex items-center gap-3 rounded-lg bg-black/30 p-2">
    {movie.poster && <img src={movie.poster} alt="" referrerPolicy="no-referrer" className="h-16 w-11 shrink-0 rounded object-cover" />}
    <div className="min-w-0"><p className="line-clamp-2 font-semibold">{movie.title}</p>
      <Link href={message.roomId && !over ? `/watch-party/${message.roomId}` : `/movie/${movie.slug}`} className="inline-flex min-h-9 items-center text-sm font-semibold text-accent-soft hover:underline">{message.roomId && !over ? 'Vào phòng' : 'Xem phim'}</Link>
      {over && <span className="ml-2 text-xs text-fg-muted">Phòng đã hết hạn</span>}
    </div>
  </div>
}
