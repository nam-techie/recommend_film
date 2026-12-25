'use client'

import { FormEvent, memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Image from 'next/image'
import Link from '@/components/AppLink'
import dynamic from 'next/dynamic'
import { isVipSeat } from '@/lib/cinema-layout'

import { useRouter } from 'next/navigation'
import { Armchair, AudioLines, ChevronDown, Copy, Dices, Film, Headphones, LockKeyhole, Lightbulb, LightbulbOff, LogOut, Mic, MicOff, MessageCircle, MoreHorizontal, Play, Radio, RefreshCw, Send, UserRound, Users, VolumeX, WifiOff, X } from 'lucide-react'
import { useAuth } from '@/components/auth/AuthProvider'

import { Badge } from '@/components/ui/badge'
import { MembershipBadge } from '@/components/monetization/MembershipBadge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { PageHeader } from '@/components/ui/PageHeader'
import {
  clearWatchPartySession,
  closeOwnedWatchParty,
  getActiveWatchParty,
  getWatchPartyPreview,
  joinWatchParty,
  listWatchParties,
  loadWatchPartySession,
  useWatchParty,
} from '@/hooks/useWatchParty'
import { useWatchProgress } from '@/hooks/useWatchProgress'
import { usePlaybackAnalytics } from '@/hooks/usePlaybackAnalytics'
import { useAccount } from '@/hooks/useAccount'
import { useWatchPartyVoice } from '@/hooks/useWatchPartyVoice'
import { useEntitlement } from '@/hooks/useEntitlement'
import { PLAN_CAPABILITIES } from '@/lib/monetization'
import { createAnonymousName } from '@/lib/anonymous-name'
import {
  WatchPartyEpisode,
  WatchPartyMember,
  WatchPartyMessage,
  WatchPartyRoomPreview,
  WatchPartySession,
  WatchProgress,
} from '@/lib/watch-party-types'
import { cn } from '@/lib/utils'
import type { PlaybackGrantDescriptor } from '@/lib/analytics'
import type { WatchAccessResponse } from '@/lib/monetization'

// Only needed inside a room: keeps hls.js and the room panels out of the lobby bundle.
const SyncedHlsPlayer = dynamic(() => import('@/components/ui/SyncedHlsPlayer').then((module) => module.SyncedHlsPlayer), { ssr: false, loading: () => <div className="aspect-video w-full animate-pulse bg-surface-2" /> })
const CinemaLiveOverlay = dynamic(() => import('@/components/cinema/CinemaLiveOverlay'), { ssr: false })
const CinemaPartyTools = dynamic(() => import('@/components/cinema/CinemaPartyTools'), { ssr: false })
const CinemaThemePicker = dynamic(() => import('@/components/cinema/CinemaThemePicker'), { ssr: false })
const RoomManagementPanel = dynamic(() => import('@/components/cinema/RoomManagementPanel'), { ssr: false })
const RemotePairingPanel = dynamic(() => import('@/components/remote/RemotePairingPanel').then((module) => module.RemotePairingPanel), { ssr: false })
const WatchPartyFriendInviteDialog = dynamic(() => import('@/components/account/WatchPartyFriendInviteDialog').then((module) => module.WatchPartyFriendInviteDialog), { ssr: false })

const normalizeRoom = (value: string) => {
  const trimmed = value.trim()
  try { return (new URL(trimmed).pathname.split('/').filter(Boolean).at(-1) || '').toUpperCase() }
  catch { return (trimmed.split('/').filter(Boolean).at(-1) || '').toUpperCase() }
}
const formatTime = (value = 0) => `${Math.floor(value / 60)}:${Math.floor(value % 60).toString().padStart(2, '0')}`
const formatMessageTime = (timestamp: number) => new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit' }).format(timestamp)
const initials = (name = '?') => name.trim().split(/\s+/).slice(-2).map((part) => part[0]).join('').toUpperCase() || '?'

function MemberAvatar({ member, size = 'md' }: { member: Pick<WatchPartyMember, 'displayName' | 'avatar' | 'connected'>; size?: 'sm' | 'md' }) {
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
  sending: boolean
  message: string
  messageError: string | null
  nearChatEnd: boolean
  chatListRef: React.RefObject<HTMLDivElement>
  endRef: React.RefObject<HTMLDivElement>
  onClose: () => void
  onMessageChange: (value: string) => void
  onSubmit: (event: FormEvent) => void
  onNearEndChange: (value: boolean) => void
  onSeekTo?: (time: number) => void
}

const ChatPanel = memo(function ChatPanel({
  messages,
  currentMemberId,
  userCount,
  isConnected,
  canChat,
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
    <div className="flex h-16 shrink-0 items-center justify-between border-b border-white/10 px-4">
      <div>
        <h2 className="font-semibold">Trò chuyện</h2>
        <p className="mt-0.5 flex items-center gap-1.5 text-xs text-fg-secondary"><span className="h-1.5 w-1.5 rounded-full bg-ok" />{userCount} người đang xem</p>
      </div>
      <Button size="icon" variant="ghost" aria-label="Ẩn chat" title="Ẩn chat" onClick={onClose} className="h-10 w-10 rounded-full text-fg-secondary hover:bg-white/10 hover:text-fg"><X className="h-5 w-5" /></Button>
    </div>
    <div ref={chatListRef} onScroll={(event) => { const element = event.currentTarget; onNearEndChange(element.scrollHeight - element.scrollTop - element.clientHeight < 80) }} role="log" aria-live="polite" aria-label="Tin nhắn trong phòng" className="messages-scroll-area flex-1 space-y-4 overflow-y-auto px-4 py-4">
      {messages.length === 0 && <div className="flex min-h-52 flex-col items-center justify-center px-6 text-center"><MessageCircle className="mb-3 h-9 w-9 text-fg-muted" /><p className="text-sm font-medium text-fg-secondary">Chưa có tin nhắn</p><p className="mt-1 text-xs text-fg-muted">Bắt đầu trò chuyện cùng mọi người nhé.</p></div>}
      {messages.map((item, index) => {
        const previous = messages[index - 1]
        const grouped = Boolean(previous && previous.type === 'user' && item.type === 'user' && previous.memberId === item.memberId && item.timestamp - previous.timestamp < 5 * 60_000)
        return <ChatMessageRow key={item.id} item={item} own={item.memberId === currentMemberId} grouped={grouped} onSeekTo={onSeekTo} />
      })}
      <div ref={endRef} />
    </div>
    {!nearChatEnd && <Button size="sm" onClick={() => { onNearEndChange(true); endRef.current?.scrollIntoView({ block: 'end', behavior: 'smooth' }) }} className="absolute bottom-20 left-1/2 z-10 h-8 -translate-x-1/2 rounded-full bg-accent-strong px-3 text-xs shadow-lg hover:bg-accent">Tin nhắn mới</Button>}
    <form onSubmit={onSubmit} className="shrink-0 border-t border-white/10 bg-surface-1 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-bg p-1.5 focus-within:border-accent/70">
        <Input value={message} onChange={(event) => onMessageChange(event.target.value)} maxLength={200} disabled={!canChat || !isConnected || sending} placeholder={canChat ? 'Nhắn gì đó…' : 'Cần CinePass Plus để chat'} aria-label="Tin nhắn" className="h-10 border-0 bg-transparent shadow-none focus-visible:ring-0" />
        <Button size="icon" type="submit" aria-label="Gửi tin nhắn" title="Gửi tin nhắn" disabled={!canChat || !message.trim() || !isConnected || sending} className="h-10 w-10 shrink-0 rounded-lg bg-accent-strong hover:bg-accent"><Send className="h-4 w-4" /></Button>
      </div>
      {messageError && <p className="mt-2 text-xs text-bad">{messageError}</p>}
    </form>
  </div>
})

const CinemaRoom = dynamic(() => import('@/components/cinema/CinemaRoom'), { ssr: false })

export default function WatchPartyPage({ roomId }: { movieSlug?: string; roomId?: string }) {
  const router = useRouter()
  const { user, loading: authLoading , signInAsGuest } = useAuth()
  const { entitlement } = useEntitlement()
  const accountPlan = entitlement?.plan || 'normal'
  const capabilities = PLAN_CAPABILITIES[accountPlan]
  const reactions = [...capabilities.reactions]
  const account = useAccount()
  const { saveProgress } = useWatchProgress()
  const endRef = useRef<HTMLDivElement>(null)
  const chatListRef = useRef<HTMLDivElement>(null)
  const theaterRef = useRef<HTMLDivElement>(null)
  const episodePanelRef = useRef<HTMLDivElement>(null)
  const lastSavedAtRef = useRef(0)
  const latestProgressRef = useRef<WatchProgress | null>(null)
  const lastMessageIdRef = useRef<string | undefined>(undefined)
  const reactionErrorTimerRef = useRef<number | null>(null)
  const normalizedRoomId = roomId?.toUpperCase() || ''
  const [joinInput, setJoinInput] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [joinAnonymous, setJoinAnonymous] = useState(false)
  const [anonymousName, setAnonymousName] = useState(() => createAnonymousName())
  const [password, setPassword] = useState('')
  const [session, setSession] = useState<WatchPartySession | null>(null)
  const [showCinema, setShowCinema] = useState(true)
  const [cinemaChatOpen, setCinemaChatOpen] = useState(false)

  const [preview, setPreview] = useState<WatchPartyRoomPreview | null>(null)
  const [previewError, setPreviewError] = useState<string | null>(null)
  const [joining, setJoining] = useState(false)
  const [message, setMessage] = useState('')
  const [messageError, setMessageError] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const [showChat, setShowChat] = useState(false)
  const [showRoomControls, setShowRoomControls] = useState(false)
  const [showLeaveDialog, setShowLeaveDialog] = useState(false)
  const [showFriendInvite, setShowFriendInvite] = useState(false)
  const [showEpisodes, setShowEpisodes] = useState(false)
  const [showMembers, setShowMembers] = useState(false)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [isPseudoFullscreen, setIsPseudoFullscreen] = useState(false)
  const [isTheater, setIsTheater] = useState(false)
  const [unreadCount, setUnreadCount] = useState(0)
  const [reactionError, setReactionError] = useState<string | null>(null)
  const [voiceControlError, setVoiceControlError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [nearChatEnd, setNearChatEnd] = useState(true)
  const [expandedServer, setExpandedServer] = useState('')
  const [publicRooms, setPublicRooms] = useState<WatchPartyRoomPreview[]>([])
  const [roomsLoading, setRoomsLoading] = useState(!roomId)
  const [roomsError, setRoomsError] = useState<string | null>(null)
  const [roomsUpdatedAt, setRoomsUpdatedAt] = useState<number | null>(null)
  const [activeOwnedRoom, setActiveOwnedRoom] = useState<WatchPartyRoomPreview | null>(null)
  const [analyticsGrant, setAnalyticsGrant] = useState<PlaybackGrantDescriptor | null>(null)

  // Không còn redirect sang /login. Khách mở link phòng phải xem được phòng có gì
  // rồi mới quyết định vào — trước đây họ bị đá thẳng ra form đăng nhập và bỏ đi.
  useEffect(() => {
    if (!normalizedRoomId || authLoading) return undefined
    let active = true
    setSession(loadWatchPartySession(normalizedRoomId))
    void getWatchPartyPreview(normalizedRoomId).then((value) => { if (active) setPreview(value) }).catch((error) => { if (active) setPreviewError(error instanceof Error ? error.message : 'Không thể tải phòng.') })
    return () => { active = false }
  }, [authLoading, normalizedRoomId])

  const refreshPublicRooms = useCallback(async (showLoading = false) => {
    if (roomId || document.visibilityState === 'hidden') return
    if (showLoading) setRoomsLoading(true)
    try {
      const result = await listWatchParties()
      setPublicRooms(result.rooms)
      setRoomsError(null)
      setRoomsUpdatedAt(Date.now())
    } catch {
      setRoomsError('Chưa thể cập nhật danh sách phòng. CineMind sẽ tự thử lại.')
    } finally { setRoomsLoading(false) }
  }, [roomId])

  useEffect(() => {
    if (roomId || authLoading) return undefined
    void refreshPublicRooms(true)
    const timer = window.setInterval(() => void refreshPublicRooms(), 15_000)
    const onFocus = () => void refreshPublicRooms()
    const onVisibility = () => { if (document.visibilityState === 'visible') void refreshPublicRooms() }
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onVisibility)
    return () => { window.clearInterval(timer); window.removeEventListener('focus', onFocus); document.removeEventListener('visibilitychange', onVisibility) }
  }, [authLoading, refreshPublicRooms, roomId])

  useEffect(() => {
    if (roomId || authLoading || !user) return
    let active = true
    void user.getIdToken().then(getActiveWatchParty).then((result) => { if (active) setActiveOwnedRoom(result.room) }).catch(() => undefined)
    return () => { active = false }
  }, [authLoading, roomId, user])

  const party = useWatchParty(normalizedRoomId, session)
  const ownCinemaSeat = Object.entries(party.cinema?.seats || {}).find(([, owner]) => owner === session?.member.memberId)?.[0]
  const canUseVip = capabilities.cinema.vipSeats || Boolean(party.governance?.ownGuestExpiresAt && party.governance.ownGuestExpiresAt > Date.now())
  const micAllowed = capabilities.canUseVoice && isVipSeat(ownCinemaSeat) && !party.governance?.ownMicRevoked
  const micUnavailableReason = !canUseVip ? 'Cần CinePass Ultra' : !micAllowed ? 'Vào Room 3D và xác nhận ghế VIP để mở mic' : !party.room?.voiceEnabled ? 'Chủ phòng chưa mở mic' : ''
  const voice = useWatchPartyVoice({ memberId: session?.member.memberId, voiceEnabled: Boolean(party.room?.voiceEnabled), canPublish: micAllowed, authorizeMicrophone: party.authorizeMicrophone, getVoiceCredentials: party.getVoiceCredentials })
  const chatVisible = showCinema ? cinemaChatOpen : showChat
  const activeEpisode = useMemo(() => party.room?.movie.episodes.find((item) => item.id === party.room?.playback.episodeId) || party.room?.movie.episodes[0], [party.room])
  const analyticsRoomId = party.room?.id || ''
  const analyticsMovieSlug = party.room?.movie.slug || ''
  const analyticsMovieTitle = party.room?.movie.title || ''
  const analyticsEpisodeKey = activeEpisode?.episodeKey || activeEpisode?.slug || activeEpisode?.id || ''
  const analyticsEpisodeName = activeEpisode?.name
  const analyticsGenresKey = (party.room?.movie.genres || []).join('|')
  const analyticsMetadata = useMemo(() => ({ movieSlug: analyticsMovieSlug, movieTitle: analyticsMovieTitle, episodeKey: analyticsEpisodeKey, episodeName: analyticsEpisodeName, genres: analyticsGenresKey ? analyticsGenresKey.split('|') : [], mode: 'verified' as const }), [analyticsEpisodeKey, analyticsEpisodeName, analyticsGenresKey, analyticsMovieSlug, analyticsMovieTitle])
  const { signal: trackPartyPlayback, finalize: finalizePartyPlayback } = usePlaybackAnalytics(analyticsMetadata, analyticsGrant)

  useEffect(() => {
    if (!user || !session || !analyticsRoomId || !analyticsMovieSlug || !analyticsEpisodeKey || !party.isConnected) { setAnalyticsGrant(null); return }
    let active = true
    void finalizePartyPlayback()
    const requestId = crypto.randomUUID()
    void user.getIdToken().then((token) => fetch('/api/me/watch-access', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: JSON.stringify({ movieSlug: analyticsMovieSlug, episodeKey: analyticsEpisodeKey, requestId, context: 'watch_party', roomId: analyticsRoomId }) })).then(async (response) => {
      const payload = await response.json().catch(() => ({})) as Partial<WatchAccessResponse>
      if (active && response.ok) setAnalyticsGrant(payload.playbackGrant || null)
    }).catch(() => { if (active) setAnalyticsGrant(null) })
    return () => { active = false }
  }, [analyticsEpisodeKey, analyticsMovieSlug, analyticsRoomId, finalizePartyPlayback, party.isConnected, session?.member.memberId, user])
  const episodeGroups = useMemo(() => Object.entries((party.room?.movie.episodes || []).reduce<Record<string, WatchPartyEpisode[]>>((groups, episode) => {
    groups[episode.serverName] = [...(groups[episode.serverName] || []), episode]
    return groups
  }, {})), [party.room?.movie.episodes])
  const members = useMemo(() => Object.values(party.room?.members || {}).sort((a, b) => Number(b.connected) - Number(a.connected) || Number(a.memberId !== party.room?.hostMemberId) - Number(b.memberId !== party.room?.hostMemberId) || a.displayName.localeCompare(b.displayName, 'vi')), [party.room?.hostMemberId, party.room?.members])
  const speakingMembers = useMemo(() => members.filter((member) => voice.speakingMemberIds.has(member.memberId)), [members, voice.speakingMemberIds])
  const adjacentEpisodes = useMemo(() => {
    const all = party.room?.movie.episodes || []
    if (!activeEpisode) return { previous: undefined, next: undefined }
    const findAt = (episodeIndex: number) => all.find((item) => item.serverIndex === activeEpisode.serverIndex && item.episodeIndex === episodeIndex && item.linkM3u8)
      || all.find((item) => item.episodeIndex === episodeIndex && item.slug === all.find((candidate) => candidate.serverIndex === activeEpisode.serverIndex && candidate.episodeIndex === episodeIndex)?.slug && item.linkM3u8)
    return { previous: activeEpisode.episodeIndex > 0 ? findAt(activeEpisode.episodeIndex - 1) : undefined, next: findAt(activeEpisode.episodeIndex + 1) }
  }, [activeEpisode, party.room?.movie.episodes])

  useEffect(() => {
    const query = window.matchMedia('(min-width: 1280px)')
    const apply = () => setShowChat(query.matches)
    apply()
    query.addEventListener?.('change', apply)
    return () => query.removeEventListener?.('change', apply)
  }, [])

  useEffect(() => {
    if (!nearChatEnd || !chatVisible) return
    endRef.current?.scrollIntoView({ block: 'end' })
    setUnreadCount(0)
  }, [nearChatEnd, party.room?.messages.length, chatVisible, showCinema])

  useEffect(() => {
    const latest = party.room?.messages.at(-1)
    if (!latest) return
    if (lastMessageIdRef.current === undefined) { lastMessageIdRef.current = latest.id; return }
    if (latest.id === lastMessageIdRef.current) return
    lastMessageIdRef.current = latest.id
    if (chatVisible && nearChatEnd) setUnreadCount(0)
    else if (latest.memberId !== session?.member.memberId && latest.type !== 'system') setUnreadCount((value) => value + 1)
  }, [nearChatEnd, party.room?.messages, session?.member.memberId, chatVisible])

  useEffect(() => {
    const onFullscreenChange = () => { if (!isPseudoFullscreen) setIsFullscreen(document.fullscreenElement === theaterRef.current) }
    document.addEventListener('fullscreenchange', onFullscreenChange)
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange)
  }, [isPseudoFullscreen])

  useEffect(() => {
    if (!isFullscreen && !isPseudoFullscreen && !isTheater) return
    setShowChat(false)
    setShowRoomControls(false)
  }, [isFullscreen, isPseudoFullscreen, isTheater])

  useEffect(() => {
    if (!activeEpisode) return
    setExpandedServer(activeEpisode.serverName)
    window.requestAnimationFrame(() => episodePanelRef.current?.querySelector<HTMLElement>('[data-active="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' }))
  }, [activeEpisode?.id, activeEpisode?.serverName])

  useEffect(() => () => {
    if (reactionErrorTimerRef.current) window.clearTimeout(reactionErrorTimerRef.current)
  }, [])

  useEffect(() => {
    const persistLatest = () => { if (latestProgressRef.current) void saveProgress({ ...latestProgressRef.current, updatedAt: Date.now() }) }
    const onVisibility = () => { if (document.visibilityState === 'hidden') persistLatest() }
    window.addEventListener('pagehide', persistLatest)
    document.addEventListener('visibilitychange', onVisibility)
    return () => { window.removeEventListener('pagehide', persistLatest); document.removeEventListener('visibilitychange', onVisibility) }
  }, [saveProgress])

  const join = async () => {
    const name = joinAnonymous || !user ? anonymousName : displayName.trim() || user?.displayName || ''
    if (!name) return
    setJoining(true); setPreviewError(null)
    try {
      // Khách chưa có tài khoản: cấp danh tính tạm bằng Firebase Anonymous Auth.
      // Server vẫn nhận đúng một idToken hợp lệ nên không phải nới lỏng gì ở backend.
      const account = user || await signInAsGuest()
      const firebaseIdToken = await account.getIdToken()
      const result = await joinWatchParty(normalizedRoomId, name, password || undefined, firebaseIdToken, joinAnonymous || !user)
      setSession(result.session)
    } catch (error) { setPreviewError(error instanceof Error ? error.message : 'Không thể tham gia phòng.') }
    finally { setJoining(false) }
  }

  const submitMessage = useCallback(async (event?: FormEvent) => {
    event?.preventDefault()
    if (!capabilities.canChat) { setMessageError('Cần CinePass Plus hoặc CinePass Ultra để gửi tin nhắn.'); return }
    const text = message.trim()
    if (!text || sending) return
    setSending(true); setMessageError(null)
    const ack = await party.sendMessage(text)
    if (ack.ok) setMessage('')
    else setMessageError(ack.code === 'PLAN_REQUIRED' ? 'Cần CinePass Plus hoặc CinePass Ultra để gửi tin nhắn.' : ack.code === 'RATE_LIMITED' ? 'Bạn gửi hơi nhanh. Hãy chờ một chút nhé.' : 'Chưa gửi được tin nhắn. Hãy thử lại.')
    setSending(false)
  }, [capabilities.canChat, message, party, sending])

  const copy = async () => {
    try { await navigator.clipboard.writeText(`${window.location.origin}/watch-party/${normalizedRoomId}`); setCopied(true); window.setTimeout(() => setCopied(false), 1800) }
    catch { setCopied(false) }
  }

  const toggleChat = useCallback(() => {
    setShowChat((value) => {
      const next = !value
      if (next) { setUnreadCount(0); setNearChatEnd(true) }
      return next
    })
  }, [])

  const toggleFullscreen = useCallback(async () => {
    const theater = theaterRef.current
    if (!theater) return
    if (isPseudoFullscreen) { setIsPseudoFullscreen(false); setIsFullscreen(false); return }
    if (document.fullscreenElement === theater) { await document.exitFullscreen(); return }
    setShowChat(false)
    setShowRoomControls(false)
    try {
      if (!theater.requestFullscreen) throw new Error('FULLSCREEN_UNAVAILABLE')
      await theater.requestFullscreen()
    } catch {
      setIsPseudoFullscreen(true)
      setIsFullscreen(true)
    }
  }, [isPseudoFullscreen])

  const sendReaction = useCallback(async (emoji: string) => {
    setReactionError(null)
    if (!capabilities.canReact) { setReactionError('Cần CinePass Plus'); return }
    const ack = await party.sendReaction(emoji)
    if (ack.ok) return
    setReactionError(ack.code === 'RATE_LIMITED' ? 'Chậm một nhịp nhé' : 'Chưa gửi được')
    if (reactionErrorTimerRef.current) window.clearTimeout(reactionErrorTimerRef.current)
    reactionErrorTimerRef.current = window.setTimeout(() => setReactionError(null), 1800)
  }, [capabilities.canReact, party])

  const toggleVoicePermission = useCallback(async () => {
    if (!capabilities.canUseVoice) { setVoiceControlError('Mic chỉ có trong CinePass Ultra.'); return }
    const next = !party.room?.voiceEnabled
    setVoiceControlError(null)
    const ack = await party.setVoicePermission(next)
    if (!ack.ok) setVoiceControlError(ack.code === 'HOST_ONLY' ? 'Chỉ chủ phòng bật tắt được mic của phòng.' : ack.code === 'VOICE_NOT_CONFIGURED' ? 'Máy chủ chưa bật mic.' : 'Chưa đổi được mic của phòng.')
  }, [capabilities.canUseVoice, party])

  if (authLoading) return <div className="flex min-h-[70vh] items-center justify-center text-fg"><div className="h-10 w-10 animate-spin rounded-full border-4 border-accent border-t-transparent motion-reduce:animate-none" /></div>

  if (!roomId) return (
    <div className="page-shell py-8 lg:py-12">
      <PageHeader title="Xem chung" description="Cả phòng xem cùng một giây, nhắn tin cho nhau và ngồi cạnh nhau trong rạp 3D." />

      <section className="relative grid min-h-[26rem] overflow-hidden rounded-xl bg-black">
        <Image src="/cinema/from-seat.webp" alt="Rạp 3D của CineMind nhìn từ ghế VIP" fill priority sizes="(max-width: 1600px) 100vw, 1536px" className="object-cover" />
        <div className="absolute inset-0 bg-black/70 lg:bg-transparent lg:bg-gradient-to-r lg:from-black/90 lg:via-black/55 lg:to-transparent" />
        <div className="relative flex max-w-xl flex-col justify-end gap-5 p-5 sm:p-8 lg:justify-center lg:p-12">
          <form onSubmit={(event) => { event.preventDefault(); if (joinInput.trim()) router.push(`/watch-party/${normalizeRoom(joinInput)}`) }}>
            <label htmlFor="room-code" className="text-title-2 block text-white">Có mã phòng hoặc link mời?</label>
            <div className="mt-3 flex flex-col gap-3 sm:flex-row">
              <Input id="room-code" value={joinInput} onChange={(event) => setJoinInput(event.target.value)} placeholder="Ví dụ: ABC123" autoComplete="off" spellCheck={false} className="h-12 bg-black/50 text-base" />
              <Button type="submit" variant="play" disabled={!joinInput.trim()} className="h-12 shrink-0 rounded-full px-7">Vào phòng</Button>
            </div>
          </form>
          <p className="text-sm leading-6 text-white/80">Muốn mở phòng riêng thì chọn một phim rồi bấm “Xem chung”. Cần CinePass Plus hoặc Ultra.</p>
          <div className="flex flex-wrap gap-3">
            <Button asChild variant="glass" className="h-11 rounded-full px-5"><Link href="/search"><Film aria-hidden />Chọn phim</Link></Button>
            <Button asChild variant="glass" className="h-11 rounded-full px-5"><Link href="/watch-party/demo-3d"><Armchair aria-hidden />Vào thử rạp 3D</Link></Button>
          </div>
        </div>
      </section>

      {user && activeOwnedRoom && (
        <section className="mt-10">
          <h2 className="text-title-2 mb-4 text-fg">Phòng của bạn</h2>
          <div className="flex flex-wrap items-center gap-4 rounded-lg border border-accent/40 bg-surface-1 p-4 sm:p-5">
            <div className="min-w-48 flex-1"><p className="font-semibold text-fg">{activeOwnedRoom.roomName}</p><p className="mt-1 truncate text-sm text-fg-secondary">{activeOwnedRoom.movie.title}. {activeOwnedRoom.userCount} người đang xem, mã phòng <span className="font-mono text-fg">{activeOwnedRoom.id}</span></p></div>
            <div className="flex gap-2"><Button asChild className="h-11"><Link href={`/watch-party/${activeOwnedRoom.id}`}>Vào lại phòng</Link></Button><Button variant="outline" className="h-11" onClick={async () => { const token = await user.getIdToken(); await closeOwnedWatchParty(activeOwnedRoom.id, token); setActiveOwnedRoom(null) }}>Đóng phòng</Button></div>
          </div>
        </section>
      )}

      <section className="mt-12">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-title-2 text-fg">Phòng đang mở cho mọi người{publicRooms.length > 0 && <span className="ml-3 text-base font-medium text-fg-muted" aria-live="polite">{publicRooms.length} phòng</span>}</h2>
          <Button type="button" variant="ghost" className="h-11 text-fg-secondary" disabled={roomsLoading} onClick={() => void refreshPublicRooms(true)}><RefreshCw className={cn('h-4 w-4', roomsLoading && 'animate-spin')} aria-hidden />Tải lại</Button>
        </div>
        {roomsError && <p role="status" className="mb-4 rounded-lg border border-warn/30 bg-warn/10 px-4 py-3 text-sm text-fg-secondary">{roomsError}</p>}
        {roomsLoading && !roomsUpdatedAt ? <p className="text-sm text-fg-secondary">Đang tìm phòng…</p> : publicRooms.length === 0 ? (
          <div className="rounded-lg border border-border bg-surface-1 px-6 py-12 text-center"><h3 className="font-semibold text-fg">Chưa có phòng nào đang mở</h3><p className="mt-1 text-sm text-fg-secondary">Bạn có thể là người mở phòng đầu tiên tối nay.</p></div>
        ) : (
          <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {publicRooms.map((item) => (
              <li key={item.id}>
                <Link href={`/watch-party/${item.id}`} className="flex h-full gap-4 rounded-lg border border-border bg-surface-1 p-4 transition-colors hover:border-accent/50">
                  <span className="relative h-24 w-16 shrink-0 overflow-hidden rounded-md bg-surface-2">{item.movie.poster && <img src={item.movie.poster} alt="" className="h-full w-full object-cover" />}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-fg">{item.roomName}</span>
                    <span className="mt-1 block truncate text-sm text-fg-secondary">{item.movie.title}{item.episode && !/^full$/i.test(item.episode.name) ? `, ${item.episode.name}` : ''}</span>
                    <span className="mt-2 block text-sm text-fg-muted">{item.playback.isPlaying ? 'Đang chiếu' : 'Đang chờ'}, {item.userCount}/{item.maxMembers || '?'} người</span>
                    <span className="block truncate text-sm text-fg-muted">Chủ phòng: {item.hostName}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <p className="mt-10 text-sm text-fg-muted">Xem trên TV hoặc máy tính? <Link href="/remote" className="font-semibold text-accent-soft underline underline-offset-4">Dùng điện thoại làm điều khiển</Link>.</p>
    </div>
  )

  if (!session) return <div className="container mx-auto flex min-h-[70vh] items-center justify-center px-4 py-10">
    <Card className="w-full max-w-xl border-white/10 bg-surface-1"><CardContent className="space-y-5 p-5 sm:p-6">
      {preview ? <>
        <div className="flex gap-4">{preview.movie.poster && <img src={preview.movie.poster} alt="" className="h-32 w-20 rounded-lg object-cover" />}<div className="min-w-0"><div className="flex flex-wrap gap-2"><Badge>Phòng xem chung</Badge>{preview.requiresPassword && <Badge variant="outline"><LockKeyhole className="mr-1 h-3 w-3" />Có mật khẩu</Badge>}</div><h1 className="mt-3 truncate text-xl font-bold text-fg">{preview.roomName}</h1><p className="truncate text-sm text-fg-secondary">{preview.movie.title} · {preview.episode?.name}</p><p className="mt-1 text-xs text-fg-muted">Chủ phòng: {preview.hostName} · {preview.userCount} người đang xem</p></div></div>
        <div>
          <p className="mb-2 text-sm font-medium text-fg-secondary">Bạn muốn xuất hiện thế nào?</p>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" disabled={!user} onClick={() => setJoinAnonymous(false)} title={user ? undefined : 'Đăng nhập để dùng tên tài khoản'} className={cn('rounded-xl border p-3 text-left transition disabled:cursor-not-allowed disabled:opacity-45', !joinAnonymous && user ? 'border-accent bg-accent/15' : 'border-border bg-surface-2 hover:bg-surface-3')}><UserRound className="mb-2 h-5 w-5 text-accent-soft" /><span className="block text-sm font-medium text-fg">Tài khoản của tôi</span><span className="mt-1 block truncate text-xs text-fg-muted">{user ? (user.displayName || user.email) : 'Cần đăng nhập'}</span></button>
            <button type="button" onClick={() => setJoinAnonymous(true)} className={cn('rounded-xl border p-3 text-left transition', joinAnonymous || !user ? 'border-accent bg-accent/15' : 'border-border bg-surface-2 hover:bg-surface-3')}><LockKeyhole className="mb-2 h-5 w-5 text-accent-soft" /><span className="block text-sm font-medium text-fg">Ẩn danh</span><span className="mt-1 block truncate text-xs text-fg-secondary">Không hiện ảnh và tên thật</span></button>
          </div>
        </div>
        {joinAnonymous || !user ? <div className="flex items-center gap-3 rounded-xl border border-border bg-surface-2 p-3"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent/20 text-xs font-bold text-accent-soft">{initials(anonymousName)}</span><div className="min-w-0 flex-1"><p className="text-xs text-fg-muted">Tên ẩn danh của bạn</p><p className="truncate text-sm font-medium text-fg">{anonymousName}</p></div><Button type="button" size="icon" variant="ghost" aria-label="Tạo tên ẩn danh khác" title="Tạo tên khác" onClick={() => setAnonymousName(createAnonymousName())} className="h-10 w-10 rounded-full"><Dices className="h-5 w-5" /></Button></div> : <Input value={displayName} onChange={(event) => setDisplayName(event.target.value)} maxLength={30} placeholder={user?.displayName || 'Tên hiển thị'} />}
        {preview.requiresPassword && <Input value={password} onChange={(event) => setPassword(event.target.value)} type="password" placeholder="Mật khẩu phòng" />}
        <Button className="h-12 w-full rounded-full text-base" disabled={(user && !joinAnonymous && !(displayName.trim() || user?.displayName)) || joining || (preview.requiresPassword && !password)} onClick={() => void join()}>{joining ? 'Đang vào phòng…' : `Vào phòng với tên ${joinAnonymous || !user ? anonymousName : displayName.trim() || user?.displayName || ''}`}</Button>
        {!user && <p className="text-center text-xs text-fg-muted">Bạn đang vào với tư cách khách. <Link href={`/login?returnUrl=${encodeURIComponent(`/watch-party/${normalizedRoomId}`)}`} className="font-medium text-accent-soft hover:underline">Đăng nhập</Link> để lưu tiến độ xem và mời bạn bè.</p>}
        {previewError && <p className="text-sm text-bad">{previewError}</p>}
      </> : !previewError ? <p className="text-center text-fg">Đang tải thông tin phòng…</p> : <><h1 className="text-xl font-bold text-fg">Không thể mở phòng</h1><p className="text-bad">{previewError}</p><Button asChild><Link href="/watch-party">Quay lại</Link></Button></>}
    </CardContent></Card>
  </div>
  if (!party.room) return <div className="container mx-auto py-20 text-center text-fg"><div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-4 border-accent border-t-transparent" /><p>{party.error || 'Đang kết nối phòng…'}</p>{party.error && <Button className="mt-4" onClick={() => { clearWatchPartySession(normalizedRoomId); setSession(null) }}>Tham gia lại</Button>}</div>

  const room = party.room
  const cinemaSnapshot = party.cinema
  const hasCinemaSeat = Object.values(cinemaSnapshot?.seats || {}).includes(session.member.memberId)
  const remotePairing = <RemotePairingPanel roomId={room.id} connected={party.isConnected} available={capabilities.remote.level !== 'none'} pairing={party.pairing} requestCode={party.requestPairCode} />
  const cinemaTools = <CinemaPartyTools
    chatOpen={cinemaChatOpen} unread={unreadCount} userCount={party.userCount}
    onChat={() => { setCinemaChatOpen(value => !value); setUnreadCount(0); setNearChatEnd(true) }}
    isHost={party.isHost} connected={party.isConnected} canVoice={capabilities.canUseVoice} micAllowed={micAllowed} voiceEnabled={room.voiceEnabled}
    micEnabled={voice.micEnabled} speakerEnabled={voice.speakerEnabled}
    onMic={() => void voice.toggleMic()} onSpeaker={voice.toggleSpeaker} onVoicePermission={() => void toggleVoicePermission()}
    onCopy={() => void copy()} copied={copied}
    members={<div className="max-h-80 space-y-1 overflow-y-auto p-2">{members.map((member) => { const voiceMember = voice.participantsById.get(member.memberId); return <div key={member.memberId} className="flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-white/[0.04]"><MemberAvatar member={member} /><div className="min-w-0 flex-1"><div className="flex min-w-0 flex-wrap items-center gap-1.5"><p className="truncate text-sm font-medium">{member.displayName}{member.isAnonymous ? ' · Ẩn danh' : ''}</p>{!member.isAnonymous && <MembershipBadge plan={member.accountPlan || 'normal'} compact />}</div><p className="text-xs text-fg-muted">{!member.connected ? 'Đã rời phòng' : room.voiceEnabled && !voiceMember ? 'Đang kết nối mic…' : 'Đang online'}</p></div>{voice.speakingMemberIds.has(member.memberId) && <span className="flex items-center gap-1 rounded-full bg-ok/15 px-2 py-1 text-xs font-medium text-ok"><AudioLines className="h-3.5 w-3.5" aria-hidden />Đang nói</span>}{voiceMember?.micEnabled ? <Mic className="h-4 w-4 text-ok" aria-label="Mic đang bật" /> : <MicOff className="h-4 w-4 text-fg-muted" aria-label="Mic đang tắt" />}{member.memberId === room.hostMemberId && <span className="rounded-full bg-accent/15 px-2 py-1 text-xs font-semibold text-accent-soft">Chủ phòng</span>}</div> })}</div>}
    episodes={<div className="space-y-4">
      <p className="text-xs text-fg-secondary">{party.canControlPlayback ? 'Chọn tập để đổi phim cho cả phòng.' : 'Chủ phòng điều khiển tập đang xem.'}</p>
      {episodeGroups.map(([server, episodes]) => <div key={server}><h3 className="mb-2 text-sm font-medium text-fg-secondary">{server}</h3><div className="grid grid-cols-3 gap-2">{episodes.map(episode => <Button key={episode.id} size="sm" variant={episode.id === activeEpisode?.id ? 'secondary' : 'outline'} disabled={!party.canControlPlayback || !party.isConnected || !episode.linkM3u8 || episode.capability === 'unavailable'} aria-pressed={episode.id === activeEpisode?.id} onClick={() => void party.changeEpisode(episode, { reason: 'episode_list', shouldPlay: room.playback.isPlaying })}>{episode.name}</Button>)}</div></div>)}
    </div>}
    more={<div className="space-y-4">
      {remotePairing}
      <CinemaThemePicker snapshot={party.theme} error={party.themeError} owner={user?.uid === room.ownerUid} connected={party.isConnected} onChange={party.changeTheme} onRetry={party.retryTheme} />
      <RoomManagementPanel snapshot={party.governance} error={party.governanceError} members={members} memberId={session.member.memberId} connected={party.isConnected} onChange={party.changeGovernance} onRetry={party.retryGovernance} />
      <Button variant="outline" size="sm" className="w-full justify-start" disabled={session.member.isAnonymous} onClick={() => setShowFriendInvite(true)}><Users className="h-4 w-4" />{session.member.isAnonymous ? 'Cần tài khoản để mời bạn bè' : 'Mời bạn bè'}</Button>
      <div><p className="mb-2 text-xs text-fg-secondary">Cảm xúc{!capabilities.canReact && ' · Cần CinePass Plus'}</p><div className="flex flex-wrap gap-1">{reactions.map(emoji => <button key={emoji} type="button" className="h-11 w-11 shrink-0 rounded-lg text-xl hover:bg-white/10 disabled:opacity-40" disabled={!capabilities.canReact || !party.isConnected} aria-label={`Thả cảm xúc ${emoji}`} onClick={() => void sendReaction(emoji)}>{emoji}</button>)}</div></div>
    </div>}
  />
  const cinemaNotices = <>
    {(voice.error || voiceControlError || reactionError || party.commandError) && <p role="status">{voice.error || voiceControlError || reactionError || party.commandError}</p>}
    {voice.audioPlaybackBlocked && room.voiceEnabled && <p role="status">Trình duyệt đang chặn tiếng trò chuyện. <button type="button" onClick={() => void voice.startAudio()}>Nghe mọi người nói</button></p>}
  </>
if (showCinema || !hasCinemaSeat) return <><CinemaRoom remoteBinding={party.registerRemotePlayer} themeId={party.theme?.themeId || 'default'} onCharacterChange={party.changeCharacter} onNextEpisode={party.canControlPlayback && adjacentEpisodes.next ? () => void party.changeEpisode(adjacentEpisodes.next!, { reason: 'next', shouldPlay: room.playback.isPlaying }) : undefined} onPreviousEpisode={party.canControlPlayback && adjacentEpisodes.previous ? () => void party.changeEpisode(adjacentEpisodes.previous!, { reason: 'previous', shouldPlay: room.playback.isPlaying }) : undefined} onShowSeats={() => setCinemaChatOpen(false)} overlays={<WatchPartyFriendInviteDialog open={showFriendInvite} roomId={room.id} movieSlug={room.movie.slug} onClose={() => setShowFriendInvite(false)} />} canUseVip={canUseVip} liveOverlay={<CinemaLiveOverlay messages={room.messages} speakers={speakingMembers} members={room.members} />} headerTools={cinemaTools} sidePanel={cinemaChatOpen ? <ChatPanel onSeekTo={party.canControlPlayback && activeEpisode ? (time) => party.sendPlaybackUpdate({ episodeId: activeEpisode.id, currentTime: time, isPlaying: room.playback.isPlaying, action: 'seek' }) : undefined} messages={room.messages} currentMemberId={session.member.memberId} userCount={party.userCount} isConnected={party.isConnected} canChat={capabilities.canChat} sending={sending} message={message} messageError={messageError} nearChatEnd={nearChatEnd} chatListRef={chatListRef} endRef={endRef} onClose={() => setCinemaChatOpen(false)} onMessageChange={setMessage} onSubmit={(event) => void submitMessage(event)} onNearEndChange={(value) => { setNearChatEnd(value); if (value) setUnreadCount(0) }} /> : undefined} notices={cinemaNotices} sceneOverlay={<div className="pointer-events-none absolute inset-0 overflow-hidden" aria-live="polite">{party.reactions.map((reaction, index) => <div key={reaction.id} data-premium={reaction.premium === true} className="watch-party-reaction absolute bottom-24 text-3xl" style={{ left: `${18 + index * 13 % 64}%` }} title={reaction.displayName}>{reaction.emoji}</div>)}</div>} key={room.id} roomName={room.roomName} movieTitle={room.movie.title} poster={room.movie.poster} media={{ episode: activeEpisode, playback: room.playback, clockOffset: party.clockOffset, isHost: party.canControlPlayback, connected: party.isConnected, onPlaybackUpdate: party.sendPlaybackUpdate }} memberId={session.member.memberId} members={Object.values(room.members)} snapshot={cinemaSnapshot} connected={party.isConnected} seatSyncError={party.cinemaError} onRetrySeats={party.retryCinema} canReturn={hasCinemaSeat} onConfirm={party.claimSeat} onEnter={() => setShowCinema(false)} onLeave={async () => { await party.leaveRoom(); setSession(null); setShowCinema(true); router.replace('/watch-party') }} /></>
  const privacyLabel = room.accessMode === 'public' ? 'Công khai' : room.accessMode === 'password' ? 'Có mật khẩu' : 'Chỉ người có link'
  const focusedMode = isFullscreen || isPseudoFullscreen || isTheater
  const chatPanelClass = focusedMode
    ? 'absolute inset-y-0 right-0 z-50 w-full border-l border-white/10 sm:w-[380px]'
    : 'fixed inset-x-0 bottom-0 z-50 h-[min(72dvh,42rem)] overflow-hidden rounded-t-3xl border-t border-white/10 shadow-2xl md:absolute md:inset-y-0 md:left-auto md:right-0 md:top-0 md:h-auto md:w-[380px] md:rounded-none md:border-l md:border-t-0 xl:static xl:z-auto xl:w-auto'

  return <div className="viewport-height bg-bg text-fg">
    {!focusedMode && <header className="safe-x sticky top-0 z-40 flex min-h-16 items-center justify-between gap-3 border-b border-white/10 bg-bg/95 px-3 py-2 backdrop-blur-md sm:px-4">
      <div className="flex min-w-0 items-center gap-2 sm:gap-3">
        <Button variant="ghost" size="icon" aria-label="Thoát phòng" title="Thoát phòng" onClick={() => setShowLeaveDialog(true)} className="h-11 w-11 shrink-0 rounded-full text-fg-secondary hover:bg-white/10 hover:text-fg"><LogOut className="h-5 w-5" /></Button>
        <div className="min-w-0">
          <div className="flex min-w-0 items-center gap-2"><h1 className="truncate text-sm font-semibold sm:text-base">{room.movie.title}</h1>{party.isHost && <span className="hidden rounded bg-accent/20 px-1.5 py-0.5 text-xs font-semibold text-accent-soft sm:inline">Chủ phòng</span>}</div>
          <p className="truncate text-xs text-fg-secondary">{activeEpisode?.name} <span className="hidden sm:inline">· {room.roomName}</span></p>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">

        <div role="status" aria-live="polite" className={cn('flex items-center gap-2 rounded-full px-2.5 py-2 text-xs lg:px-3', party.isConnected ? 'bg-fg/[0.06] text-fg-secondary' : 'bg-bad/15 text-bad')}><span className={cn('h-2 w-2 shrink-0 rounded-full', party.isConnected ? 'bg-ok' : 'bg-bad')} /><span className="hidden lg:inline">{party.isConnected ? 'Đã kết nối' : 'Mất kết nối'}</span></div>
        {party.isHost && <Button variant="ghost" size="sm" disabled={!capabilities.canUseVoice} aria-label={room.voiceEnabled ? 'Tắt mic tất cả' : 'Cho phép Ultra ở ghế VIP mở mic'} title={capabilities.canUseVoice ? (room.voiceEnabled ? 'Tắt mic tất cả và khóa quyền mở mic' : 'Cho phép Ultra đã ngồi ghế VIP mở mic') : 'Mic chỉ có trong CinePass Ultra'} onClick={() => void toggleVoicePermission()} className={cn('hidden h-11 rounded-full px-3 text-fg-secondary hover:bg-white/10 md:inline-flex', room.voiceEnabled && 'bg-ok/10 text-ok')}><Radio className="h-4 w-4" /><span className="hidden xl:inline">{room.voiceEnabled ? 'Tắt mic tất cả' : 'Cho phép mic'}</span></Button>}
        <Button variant="ghost" size="icon" aria-label={micUnavailableReason || (voice.micEnabled ? 'Tắt microphone' : 'Bật microphone')} title={micUnavailableReason || (voice.micEnabled ? 'Tắt microphone' : 'Bật microphone')} disabled={!room.voiceEnabled || !micAllowed} onClick={() => void voice.toggleMic()} className={cn('hidden h-11 w-11 rounded-full text-fg-secondary hover:bg-white/10 md:inline-flex', voice.micEnabled && 'bg-ok/15 text-ok')}>{voice.micEnabled ? <Mic className="h-5 w-5" /> : <MicOff className="h-5 w-5" />}</Button>
        <Button variant="ghost" size="icon" aria-label={voice.speakerEnabled ? 'Tắt âm thanh phòng' : 'Bật âm thanh phòng'} title={!room.voiceEnabled ? 'Chủ phòng chưa mở mic' : voice.speakerEnabled ? 'Không nghe giọng nói trong phòng' : 'Nghe lại giọng nói trong phòng'} disabled={!room.voiceEnabled} onClick={voice.toggleSpeaker} className={cn('hidden h-11 w-11 rounded-full text-fg-secondary hover:bg-white/10 md:inline-flex', voice.speakerEnabled && room.voiceEnabled && 'bg-info/15 text-info-soft')}>{voice.speakerEnabled ? <Headphones className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}</Button>
        <div className="relative">
          <Button variant="ghost" size="sm" aria-label="Người tham gia" aria-expanded={showMembers} onClick={() => setShowMembers((value) => !value)} className="h-11 rounded-full px-3 text-fg-secondary hover:bg-white/10"><Users className="h-4 w-4" /><span>{party.userCount}</span></Button>
          {showMembers && <div className="absolute right-0 top-[calc(100%+0.5rem)] z-50 w-72 overflow-hidden rounded-2xl border border-white/10 bg-surface-1 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-3"><div><h2 className="text-sm font-semibold">Người trong phòng</h2><p className="text-xs text-fg-secondary">{party.userCount} đang online</p></div><Button size="icon" variant="ghost" aria-label="Đóng danh sách" onClick={() => setShowMembers(false)} className="h-10 w-10 rounded-full"><X className="h-4 w-4" /></Button></div>
            <div className="max-h-80 space-y-1 overflow-y-auto p-2">{members.map((member) => { const voiceMember = voice.participantsById.get(member.memberId); return <div key={member.memberId} className="flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-white/[0.04]"><MemberAvatar member={member} /><div className="min-w-0 flex-1"><div className="flex min-w-0 flex-wrap items-center gap-1.5"><p className="truncate text-sm font-medium">{member.displayName}{member.isAnonymous ? ' · Ẩn danh' : ''}</p>{!member.isAnonymous && <MembershipBadge plan={member.accountPlan || 'normal'} compact />}</div><p className="text-xs text-fg-muted">{!member.connected ? 'Đã rời phòng' : room.voiceEnabled && !voiceMember ? 'Đang kết nối mic…' : 'Đang online'}</p></div>{voice.speakingMemberIds.has(member.memberId) && <span className="flex items-center gap-1 rounded-full bg-ok/15 px-2 py-1 text-xs font-medium text-ok"><AudioLines className="h-3.5 w-3.5" aria-hidden />Đang nói</span>}{voiceMember?.micEnabled ? <Mic className="h-4 w-4 text-ok" aria-label="Mic đang bật" /> : <MicOff className="h-4 w-4 text-fg-muted" aria-label="Mic đang tắt" />}{member.memberId === room.hostMemberId && <span className="rounded-full bg-accent/15 px-2 py-1 text-xs font-semibold text-accent-soft">Chủ phòng</span>}</div> })}</div>
          </div>}
        </div>
        <Button variant="ghost" size="sm" onClick={() => void copy()} className="hidden h-11 rounded-full px-3 text-fg-secondary hover:bg-white/10 sm:inline-flex"><Copy className="h-4 w-4" />{copied ? 'Đã sao chép' : 'Mời'}</Button>
        <Button variant="ghost" size="sm" aria-label={showChat ? 'Ẩn chat' : 'Hiện chat'} aria-expanded={showChat} onClick={toggleChat} className={cn('relative hidden h-11 rounded-full px-3 text-fg-secondary hover:bg-white/10 md:inline-flex', showChat && 'bg-white/[0.08]')}><MessageCircle className="h-4 w-4" /><span>Chat</span>{unreadCount > 0 && <span className="absolute -right-0.5 -top-0.5 flex min-h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1 text-xs font-bold">{Math.min(unreadCount, 99)}</span>}</Button>
        <Button variant="ghost" size="icon" aria-label="Thêm điều khiển phòng" aria-expanded={showRoomControls} onClick={() => setShowRoomControls((value) => !value)} className="relative h-11 w-11 rounded-full text-fg-secondary hover:bg-white/10 md:hidden"><MoreHorizontal className="h-5 w-5" />{unreadCount > 0 && <span className="absolute right-0 top-0 h-2.5 w-2.5 rounded-full bg-accent-strong" />}</Button>
      </div>
    </header>}

    {showLeaveDialog && <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/75 px-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="leave-room-title"><div className="w-full max-w-md rounded-2xl border border-white/10 bg-surface-1 p-5 shadow-2xl"><h2 id="leave-room-title" className="text-lg font-semibold">Rời phòng?</h2><p className="mt-2 text-sm leading-relaxed text-fg-secondary">Phòng vẫn được giữ. Nếu không còn chủ phòng, người vào lại đầu tiên sẽ làm chủ phòng. Phòng trống tự xóa sau 5 phút.</p><div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end"><Button variant="ghost" onClick={() => setShowLeaveDialog(false)}>Ở lại</Button><Button variant="outline" onClick={async () => { setShowLeaveDialog(false); await party.leaveRoom(); setSession(null); router.replace('/watch-party') }}>Rời phòng</Button></div></div></div>}
    <details className="border-b border-white/10 px-4 py-2"><summary className="min-h-11 cursor-pointer py-3 text-sm font-medium">Điện thoại điều khiển</summary><div className="max-w-xl pb-4">{remotePairing}</div></details>
    <WatchPartyFriendInviteDialog open={showFriendInvite} roomId={room.id} movieSlug={room.movie.slug} onClose={() => setShowFriendInvite(false)} />

    {showRoomControls && <div className="safe-x fixed inset-x-3 top-[4.5rem] z-50 rounded-2xl border border-white/10 bg-surface-1/95 p-3 shadow-2xl backdrop-blur md:hidden">
      <div className="grid grid-cols-4 gap-2">
        <Button variant="ghost" size="icon" aria-label={micUnavailableReason || (voice.micEnabled ? 'Tắt microphone' : 'Bật microphone')} disabled={!room.voiceEnabled || !micAllowed} onClick={() => void voice.toggleMic()} className={cn('h-12 w-full rounded-xl', voice.micEnabled && 'bg-ok/15 text-ok')}>{voice.micEnabled ? <Mic className="h-5 w-5" /> : <MicOff className="h-5 w-5" />}</Button>
        <Button variant="ghost" size="icon" aria-label={voice.speakerEnabled ? 'Tắt âm thanh phòng' : 'Bật âm thanh phòng'} disabled={!room.voiceEnabled} onClick={voice.toggleSpeaker} className={cn('h-12 w-full rounded-xl', voice.speakerEnabled && room.voiceEnabled && 'bg-info/15 text-info-soft')}>{voice.speakerEnabled ? <Headphones className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}</Button>
        <Button variant="ghost" size="icon" aria-label="Mời bạn" onClick={() => void copy()} className="h-12 w-full rounded-xl"><Copy className="h-5 w-5" /></Button>
        <Button variant="ghost" size="icon" aria-label="Mở chat" onClick={() => { setShowRoomControls(false); toggleChat() }} className="relative h-12 w-full rounded-xl"><MessageCircle className="h-5 w-5" />{unreadCount > 0 && <span className="absolute right-1 top-1 rounded-full bg-accent px-1.5 text-xs font-bold">{Math.min(unreadCount, 99)}</span>}</Button>
      </div>
      {party.isHost && <Button variant="ghost" size="sm" disabled={!capabilities.canUseVoice} onClick={() => void toggleVoicePermission()} className="mt-2 h-11 w-full justify-start rounded-xl"><Radio className="h-4 w-4" />{capabilities.canUseVoice ? (room.voiceEnabled ? 'Tắt mic của cả phòng' : 'Cho phép mic tại ghế VIP') : 'Mic cần CinePass Ultra'}</Button>}
      <div className="mt-2 flex flex-wrap items-center gap-1 border-t border-white/10 pt-2">{reactions.map((emoji) => <button key={emoji} type="button" disabled={!capabilities.canReact || !party.isConnected} onClick={() => void sendReaction(emoji)} className="h-11 w-11 shrink-0 rounded-lg text-xl transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-35" aria-label={`Thả cảm xúc ${emoji}`}>{emoji}</button>)}</div>
    </div>}

    {(voice.error || voiceControlError) && <div className="bg-rating/10 px-4 py-2 text-center text-xs text-rating" role="status">{voice.error || voiceControlError}</div>}

    {voice.audioPlaybackBlocked && room.voiceEnabled && <div className="flex items-center justify-center gap-3 bg-info/10 px-4 py-2 text-center text-xs text-info-soft" role="status"><span>Trình duyệt đang chặn âm thanh phòng.</span><Button size="sm" variant="outline" className="h-8 border-info-soft/30 bg-info/10" onClick={() => void voice.startAudio()}>Bật âm thanh phòng</Button></div>}

    {room.status === 'host_reconnecting' && <div className="flex items-center justify-center gap-2 bg-rating/15 px-4 py-2 text-center text-sm text-rating"><WifiOff className="h-4 w-4" />Đang chờ chủ phòng quay lại. Sau 30 giây phòng sẽ tự chọn chủ phòng mới.</div>}
    {party.expiryWarningAt && <div className="bg-rating/15 px-4 py-2 text-center text-sm text-rating">Phòng sẽ kết thúc lúc {new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit' }).format(party.expiryWarningAt)}. Hãy hoàn tất tập đang xem.</div>}

    <main className="mx-auto w-full max-w-[1920px]">
      <div ref={theaterRef} className={cn('relative grid min-w-0 overflow-hidden bg-black', (isPseudoFullscreen || isTheater) && 'watch-party-pseudo-fullscreen', focusedMode ? 'h-[100dvh] grid-cols-1' : showChat ? 'xl:grid-cols-[minmax(0,1fr)_380px]' : 'grid-cols-1')}>
        <section className={cn('relative min-w-0 bg-black', focusedMode && 'h-[100dvh]')}>
          <SyncedHlsPlayer remoteBinding={party.registerRemotePlayer} poster={room.movie.poster} episode={activeEpisode} previousEpisode={adjacentEpisodes.previous} nextEpisode={adjacentEpisodes.next} playback={room.playback} autoNextEnabled={room.playbackPolicy?.autoNext ?? true} commandError={party.commandError} isHost={party.canControlPlayback} isConnected={party.isConnected} clockOffset={party.clockOffset} reactions={party.reactions} roomStatus={room.status} onPlaybackUpdate={party.sendPlaybackUpdate} isFullscreen={focusedMode} chatOpen={showChat} unreadCount={unreadCount} fillContainer={focusedMode} onToggleChat={focusedMode ? undefined : toggleChat} onToggleFullscreen={() => void toggleFullscreen()} onPreviousEpisode={adjacentEpisodes.previous ? () => void party.changeEpisode(adjacentEpisodes.previous!, { reason: 'previous', shouldPlay: room.playback.isPlaying }) : undefined} onNextEpisode={adjacentEpisodes.next ? (reason = 'next') => void party.changeEpisode(adjacentEpisodes.next!, { reason, shouldPlay: reason === 'auto_next' ? true : room.playback.isPlaying }) : undefined} onToggleAutoNext={party.canControlPlayback ? () => void party.updatePlaybackPolicy(!(room.playbackPolicy?.autoNext ?? true)) : undefined} voiceEnabled={room.voiceEnabled} micEnabled={voice.micEnabled} speakerEnabled={voice.speakerEnabled} voiceJoined={voice.voiceJoined} speakingMembers={speakingMembers} reactionOptions={reactions} reactionError={reactionError} micUnavailableReason={micUnavailableReason} onToggleMic={() => void voice.toggleMic()} onToggleSpeaker={voice.toggleSpeaker} onToggleVoicePermission={party.isHost ? () => void toggleVoicePermission() : undefined} onSendReaction={(emoji) => void sendReaction(emoji)} onProgress={(time, duration, reason) => {
            if (!activeEpisode || !Number.isFinite(duration) || duration <= 0) return
            const now = Date.now()
            void trackPartyPlayback({ action: reason === 'pause' ? 'pause' : reason === 'seek' ? 'seek' : 'heartbeat', position: time, duration, isPlaying: reason !== 'pause' })
            const progress: WatchProgress = { movieSlug: room.movie.slug, movieTitle: room.movie.title, poster: room.movie.poster, episodeId: activeEpisode.id, episodeName: activeEpisode.name, serverName: activeEpisode.serverName, currentTime: time, duration, percentage: Math.min(100, time / duration * 100), completed: time / duration >= 0.9 || duration - time < 120, source: 'watch_party', roomId: room.id, updatedAt: now }
            latestProgressRef.current = progress
            if (reason === 'timeupdate' && now - lastSavedAtRef.current < 10_000) return
            lastSavedAtRef.current = now
            void saveProgress(progress)
          }} />
          {isTheater && <Button variant="secondary" size="sm" onClick={() => setIsTheater(false)} className="absolute right-3 top-3 z-[70] rounded-full bg-black/65 text-fg backdrop-blur hover:bg-black/80"><LightbulbOff className="h-4 w-4" />Bật đèn</Button>}
        </section>
        {showChat && <aside className={chatPanelClass}>
          <ChatPanel onSeekTo={party.canControlPlayback && activeEpisode ? (time) => party.sendPlaybackUpdate({ episodeId: activeEpisode.id, currentTime: time, isPlaying: room.playback.isPlaying, action: 'seek' }) : undefined} messages={room.messages} currentMemberId={session.member.memberId} userCount={party.userCount} isConnected={party.isConnected} canChat={capabilities.canChat} sending={sending} message={message} messageError={messageError} nearChatEnd={nearChatEnd} chatListRef={chatListRef} endRef={endRef} onClose={toggleChat} onMessageChange={setMessage} onSubmit={(event) => void submitMessage(event)} onNearEndChange={(value) => { setNearChatEnd(value); if (value) setUnreadCount(0) }} />
        </aside>}
      </div>

      {!focusedMode && <div className="safe-x flex flex-wrap items-center gap-2 border-t border-white/10 bg-bg px-3 py-3 sm:px-5">
        <Button variant="ghost" size="sm" disabled={!party.canControlPlayback} title={party.canControlPlayback ? 'Tự chuyển sang tập kế tiếp khi tập hiện tại kết thúc' : 'Chỉ chủ phòng đổi được'} onClick={() => void party.updatePlaybackPolicy(!(room.playbackPolicy?.autoNext ?? true))} className={cn('rounded-full', (room.playbackPolicy?.autoNext ?? true) && 'bg-accent/15 text-accent-soft')}><Play className="h-4 w-4" />Tự chuyển tập: {(room.playbackPolicy?.autoNext ?? true) ? 'Bật' : 'Tắt'}</Button>
        <Button variant="outline" size="sm" onClick={() => setShowCinema(true)} className="rounded-full"><Users className="h-4 w-4" />Room 3D</Button>
        <Button variant="ghost" size="sm" onClick={() => { setShowChat(false); setShowRoomControls(false); setIsTheater(true) }} className="rounded-full"><Lightbulb className="h-4 w-4" />Rạp phim</Button>
        <Button variant="ghost" size="sm" disabled={session.member.isAnonymous} title={session.member.isAnonymous ? 'Hãy tham gia lại bằng tài khoản để mời bạn bè' : undefined} onClick={() => setShowFriendInvite(true)} className="rounded-full"><Users className="h-4 w-4" />{session.member.isAnonymous ? 'Cần tài khoản để mời' : 'Mời bạn bè'}</Button>
        <Button variant="ghost" size="sm" onClick={() => setShowEpisodes((value) => !value)} className="rounded-full md:hidden"><Film className="h-4 w-4" />Danh sách tập</Button>
        <Button variant="ghost" size="sm" onClick={toggleChat} className="relative ml-auto rounded-full xl:hidden"><MessageCircle className="h-4 w-4" />Chat{unreadCount > 0 && <span className="rounded-full bg-accent px-1.5 text-xs">{Math.min(unreadCount, 99)}</span>}</Button>
      </div>}

      {!focusedMode && <section ref={episodePanelRef} className="border-t border-white/10 bg-bg px-3 py-5 sm:px-5 sm:py-6">
        <div className="mx-auto max-w-shell">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
            <div><h2 className="text-lg font-semibold">Tập phim</h2><p className="mt-1 text-xs text-fg-secondary">{party.isHost ? 'Bạn đang chọn tập cho cả phòng.' : 'Chủ phòng đang chọn tập cho cả phòng.'}</p></div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-fg-secondary"><span>Mã {room.id}</span><span>·</span><span>{privacyLabel}</span><span>·</span><span>{activeEpisode?.serverName}</span></div>
          </div>
          <div className={cn('space-y-2', !showEpisodes && 'hidden md:block')}>{episodeGroups.map(([serverName, episodes]) => {
            const expanded = expandedServer === serverName
            return <div key={serverName} className="overflow-hidden rounded-xl border border-white/[0.08] bg-white/[0.025]">
              <button type="button" aria-expanded={expanded} onClick={() => setExpandedServer(expanded ? '' : serverName)} className="flex min-h-12 w-full items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-white/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent-strong"><span className="text-sm font-medium text-fg-secondary">{serverName}</span><span className="flex items-center gap-2 text-xs text-fg-muted">{episodes.length} tập<ChevronDown className={cn('h-4 w-4 transition-transform duration-200', expanded && 'rotate-180')} /></span></button>
              {expanded && <div className="grid grid-cols-2 gap-2 border-t border-white/[0.06] p-3 min-[360px]:grid-cols-3 sm:grid-cols-5 md:grid-cols-7 lg:grid-cols-9 xl:grid-cols-12">{episodes.map((episode) => {
                const active = episode.id === activeEpisode?.id
                const unavailable = episode.capability === 'unavailable' || !episode.linkM3u8
                return <button key={episode.id} type="button" data-active={active} disabled={!party.canControlPlayback || !party.isConnected || unavailable} title={unavailable ? 'Nguồn tập này hiện không khả dụng' : !party.canControlPlayback ? 'Chủ phòng đang chọn tập' : episode.name} onClick={() => { void party.changeEpisode(episode, { reason: 'episode_list', shouldPlay: room.playback.isPlaying }); setShowEpisodes(false) }} className={cn('flex min-h-11 min-w-0 items-center justify-center gap-1.5 rounded-lg border px-2 text-xs font-medium transition duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-strong disabled:cursor-not-allowed disabled:opacity-40', active ? 'border-accent-strong bg-accent/25 text-accent-soft' : 'border-white/10 bg-black/20 text-fg-secondary hover:border-white/25 hover:bg-white/[0.05]')}>
                  {active && <Play className="h-3.5 w-3.5 shrink-0 fill-current" />}<span className="truncate">{episode.name}</span>
                </button>
              })}</div>}
            </div>
          })}</div>
        </div>
      </section>}
    </main>
  </div>
}
