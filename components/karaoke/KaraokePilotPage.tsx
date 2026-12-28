'use client'
import { useEffect, useRef, useState } from 'react'
import { io, Socket } from 'socket.io-client'
import { useAuth } from '@/components/auth/AuthProvider'
import { useEntitlement } from '@/hooks/useEntitlement'
import { Check, Copy, Download, Heart, ListMusic, LogIn, LogOut, Maximize, Mic2, X } from 'lucide-react'
import { useKaraokeVoice, VOICE_READY } from '@/hooks/useKaraokeVoice'
import { useKaraokeAudio, useVocalMonitor } from '@/hooks/useKaraokeAudio'
import { karaokeCapabilities } from '@/lib/karaoke-capabilities'
import { KaraokeReactions } from './KaraokeReactions'
import type { KaraokeReaction } from '@/lib/karaoke-types'
import { KaraokeAudioPanel } from './KaraokeAudioPanel'
import { useKaraokeLibrary } from '@/hooks/useKaraokeLibrary'
import { KaraokeLibraryPanel } from './KaraokeLibraryPanel'
import { useKaraokeTitles } from '@/hooks/useKaraokeTitles'
import { fetchKaraokeYoutubeTitle, karaokeYoutubeId } from '@/lib/karaoke-youtube-title'
import type { KaraokeSong } from '@/lib/karaoke-search'
import { contributeSong } from '@/lib/karaoke-catalog'
import { ConfirmButton, StageButton } from './KaraokePrimitives'
import { KaraokeLobby } from './KaraokeLobby'
import { KaraokePerformanceDesk } from './KaraokePerformanceDesk'
import { KaraokeRoomPanels, nextSong, type KaraokePanel } from './KaraokeRoomPanels'
import styles from './KaraokeStage.module.css'
import { controlsSong, karaokeTarget, KaraokeDiagnostics, KaraokeRoom, onStage } from '@/lib/karaoke-types'
import type { WatchPartyMessage } from '@/lib/watch-party-types'
import { KaraokeChat } from './KaraokeChat'

type Player = { loadVideoById(id: string): void; cueVideoById(id: string, startSeconds?: number): void; playVideo(): void; pauseVideo(): void; seekTo(n: number, ahead: boolean): void; getCurrentTime(): number; getDuration(): number; getPlayerState(): number; setVolume(n: number): void; destroy(): void }
type YTApi = { Player: new (el: HTMLElement, options: object) => Player }
let apiPromise: Promise<YTApi> | undefined
function youtubeApi() {
  const w = window as unknown as { YT?: YTApi; onYouTubeIframeAPIReady?: () => void }
  if (w.YT?.Player) return Promise.resolve(w.YT)
  return apiPromise ||= new Promise(resolve => {
    const previous = w.onYouTubeIframeAPIReady
    w.onYouTubeIframeAPIReady = () => { previous?.(); resolve(w.YT!) }
    const script = document.createElement('script'); script.src = 'https://www.youtube.com/iframe_api'; document.head.appendChild(script)
  })
}
// Only 2 is a real pause. A video that is about to start reports -1 or 5, and calling that a pause makes the server take the mic back.
// The same goes for a phone that refuses to start the video: it was never playing, so nobody paused it.
/** YouTube's code for a video that is loaded but has never been started. */
const CUED = 5
export const playerState = (code: number, played = true) => code === 0 ? 'ended' : code === 1 ? 'playing' : code === 2 && played ? 'paused' : 'buffering'
const base = () => process.env.NEXT_PUBLIC_WATCH_PARTY_SOCKET_URL || process.env.NEXT_PUBLIC_WATCH_PARTY_API_URL || (process.env.NODE_ENV === 'development' ? 'http://localhost:4001' : '')
export default function KaraokePilotPage({ roomId }: { roomId?: string }) {
  const auth = useAuth(), socket = useRef<Socket>(), player = useRef<Player>(), mount = useRef<HTMLDivElement>(null), stageRef = useRef<HTMLDivElement>(null)
  const [room, setRoom] = useState<KaraokeRoom | null>(null), [error, setError] = useState(''), [connected, setConnected] = useState(false)
  const [queueNotice, setQueueNotice] = useState('')
  const displayRoom = useKaraokeTitles(room)
  const [name, setName] = useState('Phòng hát thử'), [joinId, setJoinId] = useState('')
  const [panel, setPanel] = useState<KaraokePanel>('queue'), [copied, setCopied] = useState(false)
  const [messages, setMessages] = useState<WatchPartyMessage[]>([]), [unread, setUnread] = useState(0)
  const [videoCode, setVideoCode] = useState(-1), [clock, setClock] = useState({ at: 0, length: 0 })
  const audio = useKaraokeAudio()
  // Until the room service answers, show the plan the site already knows instead of a locked room.
  const { entitlement } = useEntitlement(), [granted, setAccess] = useState<ReturnType<typeof karaokeCapabilities> | null>(null)
  const access = granted || karaokeCapabilities(entitlement?.plan)
  const [reactions, setReactions] = useState<Array<KaraokeReaction & { at: number }>>([])
  const [tab, setTab] = useState<'room' | 'favorites' | 'playlists'>('room')
  const [participantVolumes, setParticipantVolumes] = useState<Record<string, number>>({})
  const personal = useKaraokeLibrary(auth.user?.uid, auth.getIdToken)
  const [offset, setOffset] = useState(0), [draftOffset, setDraftOffset] = useState(0)
  const [syncRating, setSyncRating] = useState(4), [voiceRating, setVoiceRating] = useState(4)
  const [busy, setBusy] = useState(false), [ready, setReady] = useState(false), [diagnostic, setDiagnostic] = useState('Chưa có mẫu')
  const current = useRef({ room, offset, uid: auth.user?.uid, panel }); current.current = { room, offset, uid: auth.user?.uid, panel }
  const clocks = useRef({ offset: 0, rtt: 0 }), seq = useRef(0), lastSeek = useRef(0), lastSong = useRef('')
  /** When the singer last pressed play, and whether the video has really played since. */
  const startedAt = useRef(0), played = useRef(false)
  const settledUntil = useRef(0), manualAdjustments = useRef(0)
  const stats = useRef<KaraokeDiagnostics>({ samples: [], buffering: 0, reconnects: 0, corrections: 0, startedAt: Date.now(), ratings: [] })
  const command = async (event: string, data: object = {}) => {
    if (!socket.current?.connected) throw Error('Chưa kết nối máy chủ.')
    return new Promise<any>((resolve, reject) => socket.current!.timeout(6000).emit(event, { ...data, clientEventId: crypto.randomUUID() }, (e: Error | null, r: any) => e || !r?.ok ? reject(Error(r?.error || 'Máy chủ chưa phản hồi. Hãy thử lại.')) : resolve(r)))
  }
  const run = async (job: () => Promise<unknown>) => { setBusy(true); setError(''); try { await job() } catch (e) { setError((e as Error).message) } finally { setBusy(false) } }
  const { mic, pending, micError, tracks, voiceState, settings, connectVoice, prepareMic, mute } = useKaraokeVoice(room, auth.user?.uid, connected, audio.prefs.friends, command, participantVolumes, audio.prefs)
  const monitorNotice = useVocalMonitor(mic ? tracks[auth.user?.uid || ''] || null : null, audio.prefs, () => audio.update({ hear: false }))
  // Device names appear only after the browser has granted the mic.
  useEffect(() => { if (mic) audio.refresh() }, [mic]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    setAccess(null); setReactions([])
    if (!auth.user || !base()) return
    const s = io(`${base().replace(/\/$/, '')}/karaoke`, { auth: async cb => cb({ firebaseIdToken: await auth.getIdToken() }) }); socket.current = s
    const calibrate = async () => {
      const samples: Array<{ rtt: number; offset: number }> = []
      for (let i = 0; i < 5 && s.connected; i++) { const sent = Date.now(); try { const r = await command('sync:ping'); const end = Date.now(); samples.push({ rtt: end - sent, offset: r.serverTime - (sent + end) / 2 }) } catch {} }
      samples.sort((a, b) => a.rtt - b.rtt); if (samples[0]) clocks.current = samples[0]
    }
    s.on('connect', () => { setConnected(true); setError(''); void command('account:access').then(r => setAccess(karaokeCapabilities(r.access?.plan))).catch(e => setError(e.message)); void calibrate(); if (roomId) void command('room:join', { roomId: roomId.toUpperCase() }).catch(e => setError(e.message)) })
    s.on('disconnect', () => { setConnected(false); mute(); player.current?.pauseVideo(); stats.current.reconnects++ })
    s.on('connect_error', e => { setConnected(false); setError(e.message) })
    s.on('account:access', a => setAccess(karaokeCapabilities(a.plan)))
    s.on('room:reaction', (event: KaraokeReaction) => { if (['heart','clap','fire'].includes(event.kind)) setReactions(old => [...old.slice(-7), { ...event, at: Date.now() }]) })
    s.on('room:snapshot', (r: KaraokeRoom) => {
      if (!r.micBlocked || !r.banned || !r.chatMuted || (r.performance && !r.performance.mics)) {
        mute(); player.current?.pauseVideo(); setRoom(null)
        setError('Socket karaoke đang dùng phiên bản cũ. Cần restart socket; thao tác này sẽ kết thúc các phòng đang chạy.')
        return
      }
      setRoom(old => !old || old.id !== r.id || r.revision >= old.revision ? r : old)
    })
    s.on('chat:history', setMessages)
    s.on('chat:new', (message: WatchPartyMessage) => {
      setMessages(old => [...old.slice(-99), message])
      if (message.type === 'user' && message.memberId !== current.current.uid && current.current.panel !== 'chat') setUnread(n => n + 1)
    })
    s.on('room:replaced', () => { mute(); setRoom(null); setError('Phiên đã chuyển sang tab khác.') })
    s.on('room:banned', () => { mute(); player.current?.pauseVideo(); setRoom(null); setError('Bạn đã bị ban khỏi phòng này.') })
    s.on('room:closed', () => { mute(); player.current?.pauseVideo(); setRoom(null); setError('Phòng đã kết thúc. Bạn có thể tạo phòng mới ngay bên dưới.') })
    const timer = setInterval(() => void calibrate(), 30000)
    const reactionTimer = setInterval(() => setReactions(old => old.length ? old.filter(r => Date.now() - r.at < 2400) : old), 500)
    return () => { clearInterval(timer); clearInterval(reactionTimer); s.disconnect(); mute() }
  // Auth API functions are recreated on context updates; reconnect only on identity change.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth.user?.uid, roomId])
  useEffect(() => {
    if (!room || !mount.current) return
    let stopped = false
    void youtubeApi().then(api => {
      if (stopped || !mount.current) return
      const el = document.createElement('div'); mount.current.appendChild(el)
      player.current = new api.Player(el, { width: '100%', height: '100%', playerVars: { playsinline: 1, controls: 0, disablekb: 1, rel: 0, origin: location.origin }, events: {
        onReady: () => { lastSong.current = ''; setReady(true) },
        onAutoplayBlocked: () => setError('Điện thoại chưa cho tự phát nhạc. Hãy bấm nút Play ngay trên video.'),
        onError: () => { setError('Video không phát được. Chủ phòng hãy chọn bài khác.'); report('error') },
        onStateChange: (e: { data: number }) => { setVideoCode(e.data); if (e.data === 1) played.current = true; if (e.data === 3) { stats.current.buffering++; settledUntil.current = Date.now() + 5000 } report(playerState(e.data, played.current)) }
      } })
    })
    return () => { stopped = true; player.current?.destroy(); player.current = undefined; setReady(false) }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room?.id])
  const report = (state?: string) => {
    const { room: r, uid } = current.current, p = r?.performance
    if (!p || p.singerMemberId !== uid || !socket.current?.connected || !player.current) return
    const code = player.current.getPlayerState()
    // A video that has not started says 0 whatever the room says, for example after a page reload mid-song.
    const currentTime = code === CUED || code === -1 ? karaokeTarget(p, Date.now() + clocks.current.offset, 0) : player.current.getCurrentTime()
    void command('player:report', { performanceId: p.performanceId, control: p.control, seq: ++seq.current, currentTime, state: state || playerState(code, played.current) }).catch(() => {})
  }
  // Play, pause and seek can come from the host, so every player follows the room, the singer's own included.
  useEffect(() => {
    const p = room?.performance, yt = player.current
    if (!p || !yt || !ready || lastSong.current !== p.performanceId) return
    const mine = p.singerMemberId === current.current.uid, target = karaokeTarget(p, Date.now() + clocks.current.offset, mine ? 0 : current.current.offset)
    if (Math.abs(yt.getCurrentTime() - target) > 1.5) {
      lastSeek.current = Date.now(); settledUntil.current = Date.now() + 5000
      // Seeking a video that has not started would start it.
      if (yt.getPlayerState() === CUED) yt.cueVideoById(p.song.videoId, target); else yt.seekTo(target, true)
    }
    if (!mine) return
    if (p.state === 'playing') { played.current = yt.getPlayerState() === 1; yt.playVideo() }
    else if (p.state === 'paused') { startedAt.current = 0; yt.pauseVideo() }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room?.performance?.performanceId, room?.performance?.control])
  useEffect(() => { setOffset(0); setDraftOffset(0); lastSeek.current = 0 }, [room?.performance?.performanceId, room?.performance?.singerMemberId])
  useEffect(() => {
    const timer = setInterval(() => {
      const { room: r, uid, offset: delay } = current.current, p = r?.performance, yt = player.current
      if (!p || !yt || !ready) return
      if (lastSong.current !== p.performanceId) { lastSong.current = p.performanceId; settledUntil.current = Date.now() + 5000; yt.cueVideoById(p.song.videoId, karaokeTarget(p, Date.now() + clocks.current.offset, 0)); return }
      setClock({ at: karaokeTarget(p, Date.now() + clocks.current.offset, 0), length: yt.getDuration() || 0 })
      const isSinger = p.singerMemberId === uid, target = karaokeTarget(p, Date.now() + clocks.current.offset, isSinger ? 0 : delay)
      if (!isSinger) {
        if (p.playback.isPlaying && yt.getPlayerState() !== 1 && yt.getPlayerState() !== 3) yt.playVideo()
        if (!p.playback.isPlaying && yt.getPlayerState() === 1) yt.pauseVideo()
        const drift = yt.getCurrentTime() - target
        const stable = p.playback.isPlaying && yt.getPlayerState() === 1 && Date.now() > settledUntil.current
        if (yt.getPlayerState() !== CUED && Math.abs(drift) >= .75 && Date.now() - lastSeek.current >= 5000) { yt.seekTo(target, true); lastSeek.current = Date.now(); settledUntil.current = Date.now() + 5000; stats.current.corrections++ }
        stats.current.samples.push({ at: Date.now(), driftMs: drift * 1000, offsetMs: delay, rttMs: clocks.current.rtt, reportAgeMs: Date.now() + clocks.current.offset - p.lastReportAt, stable, performanceId: p.performanceId }); if (stats.current.samples.length > 1800) stats.current.samples.shift()
        setDiagnostic(`Lệch video: ${Math.round(drift * 1000)} ms · RTT: ${clocks.current.rtt} ms`)
      } else {
        if (p.state !== 'playing') { if (Date.now() - startedAt.current > 5000) yt.pauseVideo() }
        else if (!played.current && ![1, 3].includes(yt.getPlayerState())) yt.playVideo()
        report()
      }
    }, 1000); return () => clearInterval(timer)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready])
  useEffect(() => { player.current?.setVolume(audio.prefs.music) }, [audio.prefs.music, ready])
  const p = displayRoom?.performance, host = !!room?.members[auth.user?.uid || '']?.host, own = p?.singerMemberId === auth.user?.uid
  const canControl = !!room && controlsSong(room, auth.user?.uid)
  // Nobody steers YouTube itself: the buttons below follow the room's rules. It opens up only while the room plays and this
  // video does not, because a phone may ask for a tap on the video and adverts have their own skip button.
  const locked = !(p?.state === 'playing' && videoCode !== 1)
  useEffect(() => { if (mount.current) mount.current.inert = locked }, [locked, room?.id])
  const exportStats = () => {
    const stable = stats.current.samples.filter(s => s.stable).map(s => Math.abs(s.driftMs)).sort((a,b) => a-b)
    const blob = new Blob([JSON.stringify({ ...stats.current, p95StableDriftMs: stable.length ? stable[Math.ceil(stable.length * .95) - 1] : null, manualAdjustments: manualAdjustments.current, connectionDurationMs: Date.now() - stats.current.startedAt, voiceState, captureSettings: settings, exportedAt: Date.now(), note: 'Offset là giá trị thử; RTT không phải độ trễ giọng một chiều.' }, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob), a = document.createElement('a'); a.href = url; a.download = 'karaoke-pilot.json'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  const applyOffset = () => {
    setOffset(draftOffset)
    if (p && !own && player.current) {
      player.current.seekTo(karaokeTarget(p, Date.now() + clocks.current.offset, draftOffset), true)
      lastSeek.current = Date.now(); settledUntil.current = Date.now() + 5000; manualAdjustments.current++
    }
  }
  const findSongs = async (query: string): Promise<KaraokeSong[]> => {
    const response = await fetch(`/api/karaoke/search?q=${encodeURIComponent(query)}`, { headers: { Authorization: `Bearer ${await auth.getIdToken()}` } })
    const data = await response.json().catch(() => ({}))
    if (!response.ok) throw Error(data.error || 'Chưa tìm được bài. Bạn thử lại nhé.')
    return data.songs
  }
  const pageRef = useRef<HTMLDivElement>(null), mySong = displayRoom ? nextSong(displayRoom) : undefined
  const leave = (event: 'room:leave' | 'room:close') => void run(async () => { mute(); await command(event); location.href = '/karaoke' })
  const openPanel = (next: KaraokePanel) => { setPanel(next); if (next === 'chat') setUnread(0) }
  const takeTurn = (songId: string) => void run(() => command('performance:prepare', { songId }))
  const sing = async () => {
    // Phones only allow sound straight from the tap, so play before asking the server.
    startedAt.current = Date.now(); played.current = false; player.current?.playVideo()
    try { await command('performance:start', { performanceId: p?.performanceId }) } catch (e) { startedAt.current = 0; player.current?.pauseVideo(); throw e }
    player.current?.playVideo()
  }
  const disabled = busy || !connected
  return <div ref={pageRef} className={styles.page} data-room={!!room && tab==='room'}>
    <nav className={`${styles.panelTabs} ${styles.tabs}`} aria-label="Karaoke"><button type="button" aria-pressed={tab==='room'} onClick={()=>setTab('room')}><Mic2 size={16} aria-hidden="true" />Phòng hát</button><button type="button" aria-pressed={tab==='favorites'} onClick={()=>setTab('favorites')}><Heart size={16} aria-hidden="true" />Yêu thích</button><button type="button" aria-pressed={tab==='playlists'} onClick={()=>setTab('playlists')}><ListMusic size={16} aria-hidden="true" />Playlist</button></nav>
    {tab==='room' && !room && <header className={styles.header}><div><h1>Karaoke cùng bạn bè</h1><p>Chọn bài. Bật mic. Cùng nhau lên sân khấu.</p></div><span className={styles.pilotBadge}>Mọi tài khoản · tối đa 4 người</span></header>}
    {error && <div role="alert" className={styles.error}><p>{error}</p><StageButton quiet className={styles.iconAction} aria-label="Đóng thông báo" onClick={() => setError('')}><X size={16} aria-hidden="true" /></StageButton></div>}
    {personal.loadError && <p role="alert" className={styles.error}>{personal.loadError} Hãy bấm nút tải lại trong thư viện.</p>}
    {tab!=='room' && (auth.user ? <KaraokeLibraryPanel library={personal.library} loading={personal.loading} playlistMode={tab==='playlists'} remaining={20-(room?.queue.length || 0)} canQueue={!!room && connected && access.canSing} busy={busy} mutate={personal.mutate} reload={personal.reload} exportSongs={personal.exportSongs} enqueue={songs=>command('queue:add-many',{songs})} run={run}/> : <div className={styles.emptyList}><Heart size={28} strokeWidth={1.5} aria-hidden="true" /><p>Đăng nhập để lưu bài yêu thích và tạo playlist của riêng bạn.</p><StageButton primary disabled={auth.loading || busy} onClick={() => void run(() => auth.signInWithGoogle())}><LogIn size={18} aria-hidden="true" />Đăng nhập bằng Google</StageButton></div>)}
    <div className={styles.roomView} hidden={tab!=='room'}>
    {!room ? <KaraokeLobby access={access} signedIn={!!auth.user} loading={auth.loading} connected={connected} busy={busy} name={name} setName={setName} joinId={joinId} setJoinId={setJoinId}
      signIn={() => void run(() => auth.signInWithGoogle())}
      create={() => void run(async () => { const r = await command('room:create', { name }); location.href = `/karaoke/${r.room.id}` })}
      join={() => { const id = joinId.trim().split('/').filter(Boolean).pop(); if (id && /^[A-Fa-f0-9]{10}$/.test(id)) location.href = `/karaoke/${id.toUpperCase()}`; else setError('Mã phòng gồm 10 ký tự.') }} /> : <>
      <div className={styles.roomHeader}><div className={styles.roomInfo}><h2>{room.name}</h2><p className={styles.connection} data-connected={connected}>{connected ? 'Đã kết nối' : 'Mất kết nối · mic đã tắt'} · Phòng {room.id}</p></div><div className={styles.row}>
        <StageButton onClick={()=>void run(async()=>{if(document.fullscreenElement)await document.exitFullscreen();else await pageRef.current?.requestFullscreen()})}><Maximize size={16} aria-hidden="true" />Toàn màn hình</StageButton>
        <StageButton onClick={() => void run(async () => { await navigator.clipboard.writeText(location.href); setCopied(true); setTimeout(() => setCopied(false), 2000) })} disabled={busy}>{copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}<span aria-live="polite">{copied ? 'Đã chép link' : 'Mời bạn bè'}</span></StageButton>
        <StageButton quiet disabled={disabled} onClick={() => leave('room:leave')}><LogOut size={16} aria-hidden="true" />Rời phòng</StageButton>
        {host && <ConfirmButton quiet disabled={disabled} confirm="Bấm lần nữa để đóng phòng" onConfirm={() => leave('room:close')}><X size={16} aria-hidden="true" />Đóng phòng</ConfirmButton>}
      </div></div>
      <div className={styles.layout}>
        <KaraokePerformanceDesk canSing={access.canSing} cheers={<KaraokeReactions events={reactions} disabled={disabled} send={kind => void run(() => command('reaction:send', { kind }))} />} room={displayRoom!} uid={auth.user?.uid} tracks={tracks} own={own} canControl={canControl} clock={clock} seek={position => void run(async () => { setClock(old => ({ ...old, at: position })); await command('performance:seek', { performanceId: p?.performanceId, position }) })} disabled={disabled} notice={mic || !audio.prefs.hear ? monitorNotice : ''} mic={mic} pending={pending} micError={micError} voiceReady={voiceState === VOICE_READY} mount={mount} stageRef={stageRef}
          myTurn={mySong?.addedBy === auth.user?.uid ? mySong : undefined} takeTurn={takeTurn}
          addSong={() => { openPanel('queue'); setTimeout(() => document.getElementById('song-url')?.focus()) }}
          openAudio={() => { openPanel('audio'); setTimeout(() => pageRef.current?.querySelector('aside')?.scrollIntoView({ block: 'start' })) }}
          listen={() => void run(async () => { await connectVoice(); if (p?.state === 'playing') player.current?.playVideo() })}
          prepare={() => { openPanel('audio'); void run(prepareMic) }}
          start={() => void run(own ? sing : () => command('performance:start', { performanceId: p?.performanceId }))}
          resume={() => void run(async () => { await prepareMic(); await sing() })}
          pause={() => void run(async () => { startedAt.current = 0; await command('performance:pause', { performanceId: p?.performanceId }) })}
          end={() => void run(() => command('performance:end', { performanceId: p?.performanceId }))}
          mute={() => void run(async () => { mute(); await command('voice:release', { performanceId: p?.performanceId }) })} />
        <KaraokeRoomPanels canSing={access.canSing} panel={panel} setPanel={openPanel} unread={unread} chat={<KaraokeChat messages={messages} uid={auth.user?.uid || ''} online={Object.values(room.members).filter(m => m.connected).length} connected={connected} muted={!!room.chatMuted[auth.user?.uid || '']} send={text => command('chat:send', { text })} />} audio={<KaraokeAudioPanel audio={audio} notice={monitorNotice} unlock={() => void run(audio.unlock)}
          friends={p && p.state !== 'ended' ? onStage(p).filter(id => id !== auth.user?.uid).map(id => ({ id, name: displayRoom!.members[id]?.displayName || 'Thành viên' })) : []} friendVolumes={participantVolumes} setFriendVolume={(id, value) => setParticipantVolumes(old => ({ ...old, [id]: value }))}
          delay={p && !own ? { value: draftOffset, onChange: setDraftOffset, apply: applyOffset } : undefined} />}
          room={displayRoom!} host={host} uid={auth.user?.uid} library={personal.library} favorite={song=>void run(async()=>{await personal.favorite(song)})} command={(event,data)=>void run(()=>command(event,data))} disabled={disabled} queueNotice={queueNotice}
          search={findSongs} add={async (url, title) => {
            let added = false
            await run(async () => { const id = karaokeYoutubeId(url); await command('queue:add', { url, label: title || (id ? await fetchKaraokeYoutubeTitle(id) : null) || '' }); added = true; if (id) void contributeSong(id, auth.getIdToken) })
            return added
          }}
          select={takeTurn}
          move={(id, direction) => void run(() => command('queue:move', { id, direction }))}
          shuffle={() => void run(async () => { setQueueNotice('Đang trộn bài…'); try { await command('queue:shuffle'); setQueueNotice('Đã trộn lại thứ tự hàng chờ.') } catch (e) { setQueueNotice('Chưa trộn được hàng chờ.'); throw e } })}
          remove={id => void run(() => command('queue:remove', { id }))} />
      </div>
    </>}
    </div>
    {(room || stats.current.samples.length > 0) && <details className={styles.diagnostics}><summary>Chẩn đoán và đánh giá buổi thử</summary><div>
      {p?.state === 'ended' && <section className={styles.ratings}><h2>Đánh giá lượt vừa hát</h2><label>Khớp nhạc–giọng<select value={syncRating} onChange={e => setSyncRating(+e.target.value)}>{[1,2,3,4,5].map(n => <option key={n}>{n}</option>)}</select></label><label>Chất lượng giọng<select value={voiceRating} onChange={e => setVoiceRating(+e.target.value)}>{[1,2,3,4,5].map(n => <option key={n}>{n}</option>)}</select></label><StageButton onClick={() => { stats.current.ratings = stats.current.ratings.filter(r => r.performanceId !== p.performanceId); stats.current.ratings.push({ performanceId: p.performanceId, sync: syncRating, voice: voiceRating }); setDiagnostic('Đã lưu đánh giá tại máy này.') }}>Lưu đánh giá</StageButton></section>}
      <p role="status">{diagnostic}</p><p>Buffering: {stats.current.buffering} · Kết nối lại: {stats.current.reconnects} · Seek sửa: {stats.current.corrections}</p>
      <p>RTT không phải độ trễ giọng hát một chiều. Không ghi âm.</p><StageButton onClick={exportStats}><Download size={16} aria-hidden="true" />Xuất kết quả JSON</StageButton>
    </div></details>}
  </div>
}
