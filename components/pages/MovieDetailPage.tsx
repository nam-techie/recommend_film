'use client'

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import dynamic from 'next/dynamic'
import { useSearchParams } from 'next/navigation'
import { Film, Info, Lightbulb, LightbulbOff, Loader2, LockKeyhole, MessageCircle, MonitorSmartphone, Play, SkipForward, Star, Users } from 'lucide-react'
import Link from '@/components/AppLink'
import { MovieLibraryActions } from '@/components/account/MovieLibraryActions'
import { AuthDialog } from '@/components/auth/AuthDialog'
import { useAuth } from '@/components/auth/AuthProvider'
import { TitleText } from '@/components/effects/TitleText'
import { enterFullscreen, enterNativeVideoFullscreen } from '@/lib/fullscreen'
import { openFriendChat, setChatMovie } from '@/lib/friend-chat'
import type { DirectoryProfile } from '@/lib/account-types'
import { EpisodeList, VersionPicker } from '@/components/movie/EpisodeList'
import { CastRow, StillsRow } from '@/components/movie/MovieExtras'
import { MovieSection } from '@/components/sections/MovieSection'
import { Button } from '@/components/ui/button'
import { MovieImage } from '@/components/ui/MovieImage'
import { usePlaybackAnalytics } from '@/hooks/usePlaybackAnalytics'
import { useNearViewport } from '@/hooks/useShowcase'
import { buildWatchPartyEpisodes } from '@/hooks/useWatchParty'
import { useSingleScreen } from '@/hooks/useSingleScreen'
import { useWatchProgress } from '@/hooks/useWatchProgress'
import type { AffiliateCreative } from '@/lib/affiliate'
import type { PlaybackGrantDescriptor } from '@/lib/analytics'
import { episodeLabel, getImageUrl, movieScore, tidyTitle, type CastMember, type Movie, type MovieDetail } from '@/lib/api'
import imageLoader from '@/lib/image-loader'
import type { AccountPlan, DailyUsage, WatchAccessResponse } from '@/lib/monetization'
import { cn } from '@/lib/utils'
import type { WatchPartyEpisode, WatchPartyPlayback, WatchProgress } from '@/lib/watch-party-types'
import { episodeSlugOf, findEpisode, resumeAt } from '@/lib/watch-sync'

const SyncedHlsPlayer = dynamic(
  () => import('@/components/ui/SyncedHlsPlayer').then((module) => module.SyncedHlsPlayer),
  { ssr: false, loading: () => <div className="aspect-video w-full bg-black" /> },
)
// Opened by few visitors, so they are fetched when they are needed.
const AffiliateInterstitial = dynamic(() => import('@/components/ui/AffiliateInterstitial').then((module) => module.AffiliateInterstitial), { ssr: false })
const CreateWatchPartyDialog = dynamic(() => import('@/components/ui/CreateWatchPartyDialog').then((module) => module.CreateWatchPartyDialog), { ssr: false })
const MovieSocialPanel = dynamic(() => import('@/components/account/MovieSocialPanel').then((module) => module.MovieSocialPanel), { ssr: false })

type WatchAccessResult = { allowed: boolean; affiliate: AffiliateCreative | null }
interface PlayRequest { server: number; episode: number; at?: number }

const TYPES = { single: 'Phim lẻ', series: 'Phim bộ', hoathinh: 'Hoạt hình' }
/** The provider writes "Đang cập nhật" for what it does not know, and sends some numbers as numbers. */
const known = (value?: string | number | null) => { const text = String(value ?? '').trim(); return /^(đang cập nhật|updating|n\/a|\?*)$/i.test(text) ? '' : text }

/** What fills the player's place while nothing can play. */
function StageMessage({ icon, title, children, actions }: { icon: ReactNode; title: string; children?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex h-full min-h-60 w-full flex-col items-center justify-center gap-3 px-6 py-10 text-center sm:aspect-video">
      <span className="text-fg-secondary">{icon}</span>
      <h2 className="text-title-2 text-fg">{title}</h2>
      {children && <div className="max-w-md text-sm leading-6 text-fg-secondary">{children}</div>}
      {actions && <div className="mt-2 flex flex-wrap justify-center gap-3">{actions}</div>}
    </div>
  )
}

export function MovieDetailPage({ initialDetail, related = [], stills = [], cast = [] }: { initialDetail: MovieDetail; related?: Movie[]; stills?: string[]; cast?: CastMember[] }) {
  const { movie, episodes } = initialDetail
  const servers = episodes || []
  const [selectedServer, setSelectedServer] = useState(0)
  const [selectedEpisode, setSelectedEpisode] = useState(0)
  const [startAt, setStartAt] = useState(0)
  const [showPlayer, setShowPlayer] = useState(false)
  const [wanted, setWanted] = useState<PlayRequest | null>(null)
  const [autoNext, setAutoNext] = useState(true)
  const [playerFullscreen, setPlayerFullscreen] = useState(false)
  const [pseudoFullscreen, setPseudoFullscreen] = useState(false)
  const [lightsOff, setLightsOff] = useState(false)
  const [partyOpen, setPartyOpen] = useState(false)
  const [partyFriend, setPartyFriend] = useState<DirectoryProfile | undefined>()
  const playerContainerRef = useRef<HTMLDivElement>(null)
  const lastSavedAtRef = useRef(0)
  const positionRef = useRef(0)
  const analyticsDurationRef = useRef(0)
  const searchParams = useSearchParams()
  const { user, loading: authLoading } = useAuth()
  const [watchAccessState, setWatchAccessState] = useState<'idle' | 'checking' | 'allowed' | 'denied' | 'error'>('idle')
  const [watchAccessError, setWatchAccessError] = useState<string | null>(null)
  const [affiliateGate, setAffiliateGate] = useState<AffiliateCreative | null>(null)
  const [watchUsage, setWatchUsage] = useState<DailyUsage | null>(null)
  const [resolvedPlan, setResolvedPlan] = useState<AccountPlan | null>(null)
  const [analyticsGrant, setAnalyticsGrant] = useState<PlaybackGrantDescriptor | null>(null)
  const [embedActive, setEmbedActive] = useState(false)
  const openedLinkRef = useRef('')
  const latestOpenRequestRef = useRef<string | null>(null)
  const activeViewSessionRef = useRef<{ episodeKey: string; requestId: string; gateCompleted: boolean } | null>(null)
  const { ready: progressReady, episodeRecords, saveProgress, latestProgress } = useWatchProgress()
  const { elsewhere, claim } = useSingleScreen(showPlayer)
  const [reviewsRef, reviewsNear] = useNearViewport()
  const [reviewsOpen, setReviewsOpen] = useState(false)
  useEffect(() => { if (reviewsNear) setReviewsOpen(true) }, [reviewsNear])

  const watchPartyEpisodes = useMemo(() => buildWatchPartyEpisodes(episodes || []), [episodes])
  const at = useCallback((server: number, episode: number) => watchPartyEpisodes.find((item) => item.serverIndex === server && item.episodeIndex === episode), [watchPartyEpisodes])
  const currentEpisode = at(selectedServer, selectedEpisode)
  // A film's only episode is called "Full"; the player shows the film's name instead.
  const shownEpisode = useMemo(() => currentEpisode && /^full$/i.test(currentEpisode.name) ? { ...currentEpisode, name: tidyTitle(movie.name) } : currentEpisode, [currentEpisode, movie.name])
  const previousEpisode = at(selectedServer, selectedEpisode - 1)
  const nextEpisode = at(selectedServer, selectedEpisode + 1)
  const [soloPlayback, setSoloPlayback] = useState<WatchPartyPlayback>({ episodeId: '', currentTime: 0, isPlaying: false, revision: 0, serverUpdatedAt: Date.now(), updatedBy: 'solo', action: 'pause' })

  // Newest record per episode, whichever server it was watched on.
  const seen = useMemo(() => {
    const bySlug = new Map<string, WatchProgress>()
    for (const record of episodeRecords) {
      if (record.movieSlug !== movie.slug) continue
      const slug = episodeSlugOf(record.episodeId), other = bySlug.get(slug)
      if (!other || other.updatedAt < record.updatedAt) bySlug.set(slug, record)
    }
    return bySlug
  }, [episodeRecords, movie.slug])
  const resume = useMemo(() => {
    const last = [...seen.values()].sort((a, b) => b.updatedAt - a.updatedAt)[0]
    const episode = last && findEpisode(watchPartyEpisodes, last.episodeId)
    if (!episode) return null
    if (!last.completed) return { episode, started: resumeAt(last) > 0 }
    const following = at(episode.serverIndex, episode.episodeIndex + 1)
    return following ? { episode: following, started: false } : null
  }, [at, seen, watchPartyEpisodes])

  // The friends' chat offers whatever film is open.
  const canParty = servers.length > 0
  useEffect(() => {
    setChatMovie({ slug: movie.slug, title: movie.name, poster: movie.poster_url ? getImageUrl(movie.poster_url) : undefined, watchTogether: canParty ? (friend) => { setPartyFriend(friend); setPartyOpen(true) } : undefined })
    return () => setChatMovie(null)
  }, [canParty, movie.name, movie.poster_url, movie.slug])

  const immersive = playerFullscreen || pseudoFullscreen
  const isSeries = servers.some((server) => server.server_data.length > 1)
  const stageOpen = watchAccessState !== 'idle' || showPlayer || Boolean(affiliateGate)

  // Before anything plays, stand on the episode the viewer stopped at.
  useEffect(() => {
    if (stageOpen || !resume) return
    setSelectedServer(resume.episode.serverIndex); setSelectedEpisode(resume.episode.episodeIndex)
  }, [resume, stageOpen])

  const analyticsMetadata = useMemo(() => ({
    movieSlug: movie.slug,
    movieTitle: movie.name,
    episodeKey: currentEpisode?.episodeKey || currentEpisode?.id || `${selectedServer}:${selectedEpisode}`,
    episodeName: currentEpisode?.name,
    genres: movie.category?.map((item) => item.name) || [],
    mode: embedActive ? 'estimated_embed' as const : 'verified' as const,
  }), [currentEpisode, movie.category, movie.name, movie.slug, selectedEpisode, selectedServer, embedActive])
  const { signal: trackPlayback, finalize: finalizePlayback } = usePlaybackAnalytics(analyticsMetadata, analyticsGrant)

  const requestWatchAccess = async (target: WatchPartyEpisode, requestId: string): Promise<WatchAccessResult> => {
    const refused = { allowed: false, affiliate: null }
    if (!user) return refused
    latestOpenRequestRef.current = requestId
    setWatchAccessState('checking'); setWatchAccessError(null); setWatchUsage(null)
    let failureState: 'denied' | 'error' = 'error'
    try {
      const token = await user.getIdToken()
      const response = await fetch('/api/me/watch-access', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ movieSlug: movie.slug, episodeKey: target.slug || target.id, requestId, context: 'solo' }),
      })
      const payload = await response.json().catch(() => ({})) as Partial<WatchAccessResponse> & { error?: string; code?: string; usage?: DailyUsage }
      if (!response.ok) {
        failureState = response.status === 403 && (payload.code === 'MOVIE_DAILY_LIMIT' || payload.code === 'EPISODE_DAILY_LIMIT') ? 'denied' : 'error'
        if (latestOpenRequestRef.current === requestId && payload.usage) setWatchUsage(payload.usage)
        throw new Error(payload.error || 'Chưa mở được tập phim này.')
      }
      if (latestOpenRequestRef.current !== requestId) return refused
      setWatchAccessState('allowed')
      setResolvedPlan(payload.plan || null)
      setWatchUsage(payload.usage || null)
      setAnalyticsGrant(payload.playbackGrant || null)
      return { allowed: true, affiliate: payload.viewSession?.affiliate || null }
    } catch (error) {
      if (latestOpenRequestRef.current !== requestId) return refused
      setWatchAccessState(failureState)
      setWatchAccessError(error instanceof TypeError ? 'Mạng đang chập chờn.' : error instanceof Error ? error.message : 'Chưa mở được phim.')
      return refused
    }
  }

  const openEpisode = async ({ server, episode, at: from }: PlayRequest) => {
    const target = at(server, episode)
    if (!target) return
    const episodeKey = target.slug || target.id
    const session = activeViewSessionRef.current?.episodeKey === episodeKey ? activeViewSessionRef.current : null
    const requestId = session?.requestId || crypto.randomUUID()
    setSelectedServer(server); setSelectedEpisode(episode)
    setStartAt(from ?? resumeAt(seen.get(episodeSlugOf(target.id))))
    setShowPlayer(false); setAffiliateGate(null)
    const result = await requestWatchAccess(target, requestId)
    if (!result.allowed) return
    const affiliate = session?.gateCompleted ? null : result.affiliate
    activeViewSessionRef.current = { episodeKey, requestId, gateCompleted: !affiliate }
    setAffiliateGate(affiliate)
    setShowPlayer(!affiliate)
  }

  const play = useCallback((server: number, episode: number, from?: number) => setWanted({ server, episode, at: from }), [])
  // A request waits here until the account is known. For a guest the dialog below asks to sign in, and playing starts right after.
  useEffect(() => {
    if (!wanted || authLoading || !user || !progressReady) return
    setWanted(null)
    void openEpisode(wanted)
  }, [wanted, authLoading, user, progressReady])

  // ?watch=1 opens the film at once; "Xem tiếp" links also name the episode and the second.
  useEffect(() => {
    if (searchParams.get('watch') !== '1' || !progressReady) return
    const link = `${movie.slug}?${searchParams}`
    if (openedLinkRef.current === link) return
    openedLinkRef.current = link
    const asked = searchParams.get('episode'), found = asked ? findEpisode(watchPartyEpisodes, asked) : resume?.episode
    const seconds = Number(searchParams.get('t'))
    play(found?.serverIndex || 0, found?.episodeIndex || 0, found && seconds > 0 ? resumeAt({ currentTime: seconds, completed: false }) : undefined)
  }, [movie.slug, play, progressReady, resume, searchParams, watchPartyEpisodes])

  useEffect(() => {
    if (!currentEpisode) return
    void finalizePlayback()
    analyticsDurationRef.current = 0
    positionRef.current = 0
    setAnalyticsGrant(null)
    setEmbedActive(false)
    setSoloPlayback((current) => ({ ...current, episodeId: currentEpisode.id, currentTime: 0, isPlaying: false, revision: current.revision + 1, serverUpdatedAt: Date.now(), action: 'episode_change' }))
  }, [currentEpisode, finalizePlayback])

  useEffect(() => {
    const onFullscreenChange = () => setPlayerFullscreen(document.fullscreenElement === playerContainerRef.current || pseudoFullscreen)
    document.addEventListener('fullscreenchange', onFullscreenChange)
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange)
  }, [pseudoFullscreen])

  useEffect(() => {
    if (!embedActive || !analyticsGrant) return undefined
    let position = 0
    const send = () => { if (document.visibilityState !== 'visible') return; position += 15; void trackPlayback({ action: position === 15 ? 'playing' : 'heartbeat', position, duration: 0, isPlaying: true }) }
    send()
    const timer = window.setInterval(send, 15_000)
    return () => window.clearInterval(timer)
  }, [analyticsGrant, embedActive, trackPlayback])

  // Floating decorations step aside while something is playing.
  useEffect(() => {
    document.documentElement.dataset.cinemindWatching = String(stageOpen)
    window.dispatchEvent(new Event('cinemind:watching-change'))
    return () => { delete document.documentElement.dataset.cinemindWatching; window.dispatchEvent(new Event('cinemind:watching-change')) }
  }, [stageOpen])

  // The player takes the banner's place at the top. On a phone it is pinned, so only the first opening has to scroll.
  const wasOpenRef = useRef(false)
  useEffect(() => {
    if (stageOpen && (!wasOpenRef.current || window.innerWidth >= 1024)) window.scrollTo({ top: 0, behavior: 'smooth' })
    wasOpenRef.current = stageOpen
  }, [selectedEpisode, selectedServer, stageOpen])

  // On its side a phone shows the player as wide as the screen, not pinned: bring it back into view.
  useEffect(() => {
    if (!stageOpen || immersive) return
    const orientation = window.screen.orientation
    const onTurn = () => { if (orientation.type.startsWith('landscape')) window.scrollTo({ top: 0 }) }
    orientation?.addEventListener('change', onTurn)
    return () => orientation?.removeEventListener('change', onTurn)
  }, [immersive, stageOpen])

  useEffect(() => {
    if (!lightsOff) return
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape' && !document.fullscreenElement) setLightsOff(false) }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [lightsOff])

  useEffect(() => {
    document.documentElement.dataset.cinemindImmersive = immersive ? 'true' : 'false'
    window.dispatchEvent(new CustomEvent('cinemind:immersive-change', { detail: immersive }))
    return () => {
      delete document.documentElement.dataset.cinemindImmersive
      window.dispatchEvent(new CustomEvent('cinemind:immersive-change', { detail: false }))
    }
  }, [immersive])

  const toggleFullscreen = async () => {
    const container = playerContainerRef.current
    if (!container) return
    if (pseudoFullscreen) { setPseudoFullscreen(false); setPlayerFullscreen(false); return }
    if (document.fullscreenElement === container) { await document.exitFullscreen(); return }
    try { await enterFullscreen(container) } catch {
      if (!enterNativeVideoFullscreen(container)) { setPseudoFullscreen(true); setPlayerFullscreen(true) }
    }
  }

  /** Another version of the same episode, from the same second when it is already playing. */
  const switchServer = (server: number) => {
    const same = watchPartyEpisodes.find((item) => item.serverIndex === server && item.slug === currentEpisode?.slug)
    const episode = same?.episodeIndex ?? 0
    if (stageOpen) play(server, episode, same ? positionRef.current : 0)
    else { setSelectedServer(server); setSelectedEpisode(episode) }
  }

  // Switching while watching must not land on another episode.
  const missingHere = (server: number) => stageOpen && isSeries && !watchPartyEpisodes.some((item) => item.serverIndex === server && item.slug === currentEpisode?.slug)
  const otherServer = servers.map((_, step) => (selectedServer + step) % servers.length).slice(1).find((server) => !missingHere(server))

  const remember = (time: number, duration: number, reason: string) => {
    if (!currentEpisode || !Number.isFinite(duration) || duration <= 0) return
    analyticsDurationRef.current = duration
    positionRef.current = time
    const now = Date.now()
    if (reason === 'timeupdate' && now - lastSavedAtRef.current < 10_000) return
    lastSavedAtRef.current = now
    void saveProgress({ movieSlug: movie.slug, movieTitle: movie.name, poster: getImageUrl(movie.poster_url), episodeId: currentEpisode.id, episodeName: currentEpisode.name, serverName: currentEpisode.serverName, currentTime: time, duration, percentage: Math.min(100, time / duration * 100), completed: time / duration >= 0.9 || duration - time < 120, source: 'solo', updatedAt: now, episodeKey: currentEpisode.episodeKey, sourceId: currentEpisode.sourceId })
  }

  // Phones close a hidden page without warning, so the exact second is kept the moment it is hidden.
  const keepPosition = useRef(() => {})
  keepPosition.current = () => { if (showPlayer && !elsewhere && positionRef.current > 0) remember(positionRef.current, analyticsDurationRef.current, 'hidden') }
  useEffect(() => {
    const onHide = () => { if (document.visibilityState === 'hidden') keepPosition.current() }
    document.addEventListener('visibilitychange', onHide)
    return () => document.removeEventListener('visibilitychange', onHide)
  }, [])

  /** Takes the film back from the other device, from where that one got to. */
  const continueHere = async () => {
    const last = await latestProgress(movie.slug)
    const episode = last && findEpisode(watchPartyEpisodes, last.episodeId)
    claim()
    if (episode) play(episode.serverIndex, episode.episodeIndex, resumeAt(last))
  }

  const title = tidyTitle(movie.name)
  const originalTitle = movie.origin_name && movie.origin_name !== movie.name ? movie.origin_name : ''
  const score = movieScore(movie)
  const content = decodeMovieContent(movie.content || '').trim()
  const backdrop = stills[0] || getImageUrl(movie.thumb_url || movie.poster_url)
  const libraryMovie = { slug: movie.slug, title: movie.name, poster: getImageUrl(movie.poster_url), year: movie.year }
  const playLabel = resume?.started ? `Xem tiếp${isSeries ? ` ${resume.episode.name}` : ''}` : resume && isSeries ? `Xem ${resume.episode.name}` : 'Xem ngay'
  // Without a number it is only the unit: "phút/tập".
  const runtime = /\d/.test(known(movie.time)) ? known(movie.time) : ''
  const facts = [movie.year || '', runtime, TYPES[movie.type], episodeLabel(movie), known(movie.lang)].filter(Boolean)
  const details = ([
    ['Đạo diễn', movie.director?.filter(known).join(', ')],
    ['Quốc gia', movie.country?.map((item) => item.name).join(', ')],
    ['Năm', movie.year > 0 ? String(movie.year) : ''],
    ['Thời lượng', runtime],
    ['Số tập', isSeries ? known(movie.episode_total) : ''],
    ['Tiếng', known(movie.lang)],
    ['Hình ảnh', movie.quality === 'CAM' ? 'Bản quay lén, hình và tiếng kém' : movie.quality],
  ] as Array<[string, string | undefined]>).filter(([, value]) => value)
  const partyButton = <>{servers.length > 0 && <Button size="lg" variant="glass" className="h-12 rounded-full px-6" onClick={() => setPartyOpen(true)}><Users className="h-5 w-5" aria-hidden />Xem chung</Button>}{user && <Button size="lg" variant="glass" className="h-12 rounded-full px-6" onClick={() => openFriendChat()}><MessageCircle className="h-5 w-5" aria-hidden />Mời bạn bè</Button>}</>
  const factLine = <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm font-medium text-fg-secondary">{score && <span className="inline-flex items-center gap-1.5 font-bold text-fg"><Star className="h-4 w-4 fill-rating text-rating" aria-hidden />{score.value.toFixed(1)} <span className="font-medium text-fg-secondary">{score.source}</span></span>}{facts.map((fact) => <span key={fact}>{fact}</span>)}</p>

  return (
    <div className="min-w-0 max-w-full overflow-x-clip">
      {lightsOff && <button type="button" aria-label="Bật đèn trở lại" onClick={() => setLightsOff(false)} className="fixed inset-0 z-[60] cursor-default bg-black/90" />}

      {stageOpen ? (
        <>
          {/* Pinned under the header on phones. Not while full screen: a pinned box would trap the picture below the header. */}
          <div className={cn('bg-black', !immersive && (lightsOff ? 'relative z-[70]' : 'sticky top-16 z-30 lg:static short:static'))}>
            {/* This box stays while episodes change, so full screen survives "next episode". */}
            <div ref={playerContainerRef} className={cn('player-stage bg-black', immersive && 'watch-party-pseudo-fullscreen h-[100dvh]')}>
              {showPlayer && elsewhere ? (
                <StageMessage icon={<MonitorSmartphone className="h-8 w-8" aria-hidden />} title="Đang xem trên thiết bị khác" actions={<Button variant="play" className="h-11 rounded-full px-6" onClick={() => void continueHere()}>Xem tiếp ở đây</Button>}>
                  <p>Mỗi tài khoản xem trên một thiết bị. Xem ở đây thì thiết bị kia sẽ dừng.</p>
                  <p className="mt-1">Không phải bạn? <Link href="/account?tab=security" className="font-semibold text-accent-soft hover:underline">Đổi mật khẩu</Link></p>
                </StageMessage>
              ) : showPlayer && shownEpisode ? (
                <SyncedHlsPlayer
                  poster={imageLoader({ src: backdrop, width: 1280 })}
                  episode={shownEpisode}
                  initialTime={startAt}
                  previousEpisode={previousEpisode?.linkM3u8 ? previousEpisode : undefined}
                  nextEpisode={nextEpisode?.linkM3u8 ? nextEpisode : undefined}
                  playback={soloPlayback}
                  isHost
                  isConnected
                  clockOffset={0}
                  reactions={[]}
                  roomStatus="active"
                  standalone
                  allowIframeFallback
                  autoNextEnabled={autoNext}
                  isFullscreen={playerFullscreen}
                  fillContainer={immersive}
                  onRequestServerChange={otherServer !== undefined ? () => switchServer(otherServer) : undefined}
                  onToggleFullscreen={() => void toggleFullscreen()}
                  onToggleAutoNext={() => setAutoNext((value) => !value)}
                  onPreviousEpisode={previousEpisode?.linkM3u8 ? () => play(selectedServer, previousEpisode.episodeIndex) : undefined}
                  onNextEpisode={nextEpisode?.linkM3u8 ? () => play(selectedServer, nextEpisode.episodeIndex) : undefined}
                  onPlaybackUpdate={(payload) => {
                    setSoloPlayback((current) => ({ ...current, ...payload, revision: current.revision + 1, serverUpdatedAt: Date.now(), updatedBy: 'solo' }))
                    if (payload.action !== 'play') void trackPlayback({ action: payload.action, position: payload.currentTime, duration: analyticsDurationRef.current, isPlaying: payload.isPlaying })
                  }}
                  onActualPlaying={(position, duration) => { analyticsDurationRef.current = duration; void trackPlayback({ action: 'playing', position, duration, isPlaying: true }) }}
                  onPlaybackEnded={() => void finalizePlayback()}
                  onFallbackEmbedActiveChange={setEmbedActive}
                  onProgress={remember}
                />
              ) : affiliateGate ? (
                <AffiliateInterstitial creative={affiliateGate} onContinue={() => { if (activeViewSessionRef.current) activeViewSessionRef.current.gateCompleted = true; setAffiliateGate(null); setShowPlayer(true) }} />
              ) : watchAccessState === 'denied' ? (
                <StageMessage icon={<LockKeyhole className="h-8 w-8" aria-hidden />} title="Hôm nay bạn đã xem hết lượt" actions={<><Button asChild variant="play" className="h-11 rounded-full px-6"><Link href="/pricing">Xem gói nâng cấp</Link></Button><Button asChild variant="glass" className="h-11 rounded-full px-6"><Link href="/redeem">Nhập mã vé</Link></Button></>}>
                  <p>{watchAccessError}</p>
                  {watchUsage && <p className="mt-1">Đã xem {watchUsage.moviesUsed}/{watchUsage.moviesLimit} phim. Lượt mới có lúc {new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'numeric' }).format(watchUsage.resetsAt)}.</p>}
                </StageMessage>
              ) : watchAccessState === 'error' ? (
                <div role="alert" className="h-full"><StageMessage icon={<Info className="h-8 w-8" aria-hidden />} title="Chưa mở được phim" actions={<Button variant="play" className="h-11 rounded-full px-6" onClick={() => play(selectedServer, selectedEpisode, startAt)}>Thử lại</Button>}>{watchAccessError}</StageMessage></div>
              ) : (
                <StageMessage icon={<Loader2 className="h-8 w-8 animate-spin" aria-hidden />} title="Đang mở phim…" />
              )}
            </div>
          </div>

          <div className="page-shell flex flex-wrap items-start justify-between gap-x-8 gap-y-4 pt-5">
            <div className="min-w-0 space-y-1.5">
              <h1 className="text-title-1 text-fg">{title}</h1>
              {isSeries && currentEpisode && <p className="font-semibold text-accent-soft">{currentEpisode.name}</p>}
              {factLine}
              {resolvedPlan === 'normal' && watchUsage && <p className="text-sm text-fg-muted">Hôm nay đã xem {watchUsage.moviesUsed}/{watchUsage.moviesLimit} phim. <Link href="/pricing" className="font-semibold text-accent-soft hover:underline">Xem không giới hạn</Link></p>}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {nextEpisode && <Button variant="play" className="h-12 rounded-full px-6" onClick={() => play(selectedServer, nextEpisode.episodeIndex)}><SkipForward className="h-5 w-5" aria-hidden />{nextEpisode.name}</Button>}
              {partyButton}
              <Button size="lg" variant="glass" aria-pressed={lightsOff} className="hidden h-12 rounded-full px-6 lg:inline-flex" onClick={() => setLightsOff((value) => !value)}>{lightsOff ? <Lightbulb className="h-5 w-5" aria-hidden /> : <LightbulbOff className="h-5 w-5" aria-hidden />}{lightsOff ? 'Bật đèn' : 'Tắt đèn'}</Button>
              <MovieLibraryActions movie={libraryMovie} />
            </div>
          </div>
        </>
      ) : (
        <section className="relative grid min-h-[600px] overflow-hidden lg:min-h-[640px] short:min-h-0">
          <MovieImage src={backdrop} alt="" fill priority quality={72} sizes="100vw" className="object-cover object-top" />
          <div className="absolute inset-0 hidden bg-gradient-to-r from-bg via-bg/70 to-bg/10 lg:block" />
          <div className="absolute inset-0 bg-gradient-to-t from-bg from-25% via-bg/80 via-55% to-black/10 lg:from-0% lg:via-transparent lg:via-60%" />

          <div className="page-shell relative flex items-end gap-10 pb-10 pt-24 lg:items-center short:gap-6 short:py-6">
            <div className="relative hidden aspect-[2/3] w-56 shrink-0 short:w-40 overflow-hidden rounded-lg bg-surface-2 shadow-raised ring-1 ring-white/15 md:block xl:w-64">
              <MovieImage src={getImageUrl(movie.poster_url)} alt={title} fallbackLabel={title} fill sizes="260px" className="object-cover" />
            </div>

            <div className="w-full min-w-0 max-w-3xl">
              <h1 className="text-display text-fg"><TitleText text={title} otherText={movie.origin_name} image={imageLoader({ src: backdrop, width: 1080 })} /></h1>
              {originalTitle && <p className="mt-2 text-base font-medium text-fg-secondary sm:text-xl">{originalTitle}</p>}
              <div className="mt-4">{factLine}</div>
              {content && <p className="mt-4 line-clamp-3 max-w-2xl text-sm leading-6 text-fg-secondary sm:text-base sm:leading-7">{content}</p>}

              <div className="mt-7 flex flex-wrap items-center gap-3">
                {servers.length > 0 ? <Button size="lg" variant="play" className="h-12 rounded-full px-8" onClick={() => play(selectedServer, selectedEpisode)}>{wanted && (authLoading || user && !progressReady) ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <Play className="h-5 w-5 fill-current" aria-hidden />}{playLabel}</Button> : <p className="text-sm font-semibold text-fg-secondary">Phim chưa có bản xem.</p>}
                {partyButton}
                {movie.trailer_url && <Button asChild size="lg" variant="glass" className="h-12 rounded-full px-6"><a href={movie.trailer_url} target="_blank" rel="noopener noreferrer"><Film className="h-5 w-5" aria-hidden />Trailer</a></Button>}
                <MovieLibraryActions movie={libraryMovie} />
              </div>
            </div>
          </div>
        </section>
      )}

      <div className="page-shell mt-10 space-y-12">
        {isSeries
          ? <EpisodeList servers={servers} server={selectedServer} episode={selectedEpisode} seen={seen} onServer={switchServer} missing={missingHere} onPick={(episode) => play(selectedServer, episode)} />
          : servers.length > 1 && <section className="flex flex-wrap items-center gap-4"><h2 className="text-title-2 text-fg">Phiên bản</h2><VersionPicker servers={servers} selected={selectedServer} onSelect={switchServer} /></section>}

        <section className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-16">
          <div>
            <h2 className="text-title-2 text-fg">Nội dung phim</h2>
            <p className="mt-3 max-w-3xl text-base leading-7 text-fg-secondary">{content || 'Phim này chưa có phần giới thiệu.'}</p>
            {movie.category?.length > 0 && <ul className="mt-5 flex flex-wrap gap-2">{movie.category.map((item) => <li key={item.slug}><Link href={`/genre/${item.slug}`} className="inline-flex min-h-9 items-center rounded-full border border-border px-4 text-sm font-medium text-fg-secondary transition-colors hover:border-accent/50 hover:text-fg">{item.name}</Link></li>)}</ul>}
          </div>
          <dl className="divide-y divide-border text-sm">
            {details.map(([label, value]) => <div key={label} className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-4 py-3 first:pt-0"><dt className="text-fg-muted">{label}</dt><dd className="font-medium text-fg-secondary">{value}</dd></div>)}
          </dl>
        </section>

        <CastRow cast={cast} />
        <StillsRow stills={stills} title={title} />
        <div ref={reviewsRef} className="min-h-40">{reviewsOpen && <MovieSocialPanel movie={libraryMovie} />}</div>
        <MovieSection title="Có thể bạn cũng thích" movies={related} />
      </div>

      {wanted && !authLoading && !user && <AuthDialog defaultOpen reason={`Đăng nhập miễn phí để xem ${title}.`} onDismiss={() => setWanted(null)} />}
      {partyOpen && <CreateWatchPartyDialog inviteFriend={partyFriend} onClose={() => { setPartyOpen(false); setPartyFriend(undefined) }} movieSlug={movie.slug} movieTitle={movie.name} movieOriginalTitle={movie.origin_name} moviePoster={movie.poster_url ? getImageUrl(movie.poster_url) : undefined} movieYear={movie.year >= 1888 ? movie.year : undefined} movieDuration={movie.time} movieType={movie.type} movieGenres={movie.category?.slice(0, 5).map((item) => item.name)} movieQuality={movie.quality} movieLanguage={movie.lang} movieRating={score?.value} movieVideoUrl={currentEpisode?.linkM3u8 || currentEpisode?.linkEmbed} episodes={watchPartyEpisodes} initialEpisodeId={currentEpisode?.id} />}
    </div>
  )
}

function decodeMovieContent(value: string) {
  return value
    .replace(/<[^>]*>/g, '')
    .replace(/&quot;|&#34;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
}
