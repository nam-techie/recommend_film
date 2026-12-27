'use client'

import type { ReactNode, RefObject } from 'react'
import { Headphones, Mic2, MicOff, Pause, Play, Plus, SkipForward, SlidersHorizontal } from 'lucide-react'
import type { KaraokeQueueItem, KaraokeRoom } from '@/lib/karaoke-types'
import { StageButton } from './KaraokePrimitives'
import { MicSignalPanel } from './MicSignalPanel'
import styles from './KaraokeStage.module.css'

type Props = {
  canSing: boolean; cheers: ReactNode
  room: KaraokeRoom; uid?: string; tracks: Record<string, MediaStreamTrack>; own: boolean; host: boolean; disabled: boolean
  /** Why the singer cannot hear themselves. On a phone the audio panel is far below the video. */
  notice: string
  mic: boolean; pending: boolean; micError: string; voiceReady: boolean; myTurn?: KaraokeQueueItem
  mount: RefObject<HTMLDivElement>; stageRef: RefObject<HTMLDivElement>
  addSong: () => void; takeTurn: (id: string) => void; openAudio: () => void
  listen: () => void; prepare: () => void; start: () => void; resume: () => void; pause: () => void; end: () => void; mute: () => void
}
export function KaraokePerformanceDesk({ canSing, cheers, room, uid, tracks, own, host, disabled, notice, mic, pending, micError, voiceReady, myTurn, mount, stageRef, addSong, takeTurn, openAudio, listen, prepare, start, resume, pause, end, mute }: Props) {
  const p = room.performance?.state === 'ended' ? null : room.performance
  const participating = !!p && (own || p.duetMemberId === uid), playing = p?.state === 'playing'
  const singer = own ? 'Bạn' : p ? room.members[p.singerMemberId]?.displayName || 'Thành viên' : ''
  const status = !p ? 'Sân khấu đang trống' : playing ? `${singer} đang hát` : p.state === 'paused' ? 'Đang tạm dừng' : `Đến lượt ${own ? 'bạn' : singer}`
  const hint = !p ? myTurn ? 'Bài của bạn đang đứng đầu hàng chờ.' : ''
    : !participating ? voiceReady ? '' : 'Bật âm thanh để nghe giọng bạn bè.'
    : playing ? mic ? '' : 'Mic đang tắt, bạn bè chưa nghe được bạn.'
    : p.state === 'paused' ? own ? 'Mic đã tắt khi tạm dừng. Hát tiếp sẽ mở lại.' : `Chờ ${singer} hát tiếp.`
    : !mic ? 'Đeo tai nghe, bật mic rồi nói thử.' : own ? 'Nghe ổn thì bắt đầu.' : `Chờ ${singer} bắt đầu.`

  return <section className={styles.desk} ref={stageRef} data-playing={playing}>
    <div className={styles.videoFrame}>
      <div ref={mount} className={styles.player} aria-label="Video karaoke YouTube" />
      {!room.performance && <div className={styles.playerEmpty}><Play size={40} strokeWidth={1.3} aria-hidden="true" /><strong>Sân khấu đang chờ bạn</strong><span>Dán link YouTube ở Hàng chờ để đăng ký lượt hát.</span></div>}
    </div>
    <div className={styles.deck}>
      <div className={styles.deckTop}>
        <div className={styles.songHeading}><p data-live={playing} role="status">{status}</p><h2 title={p?.song.label}>{p?.song.label || myTurn?.label || 'Chọn bài tiếp theo'}</h2></div>
        {p && <div className={styles.signals}>{[p.singerMemberId, p.duetMemberId].filter((id): id is string => !!id).map(id =>
          <MicSignalPanel key={id} name={room.members[id]?.displayName || 'Thành viên'} track={tracks[id] || null} own={id === uid} pending={id === uid && pending} micError={id === uid ? micError : ''} stageRef={stageRef} />)}</div>}
      </div>
      <div className={styles.transport}>
        {!p && (myTurn
          ? <StageButton primary disabled={disabled} onClick={() => takeTurn(myTurn.id)}><Mic2 size={18} aria-hidden="true" />Lên hát</StageButton>
          : canSing && <StageButton primary disabled={disabled} onClick={addSong}><Plus size={18} aria-hidden="true" />Thêm bài</StageButton>)}
        {participating && !mic && !(own && p?.state === 'paused') && <StageButton primary disabled={disabled} working={pending} onClick={prepare}>{!pending && <Mic2 size={18} aria-hidden="true" />}Bật mic</StageButton>}
        {own && p?.state === 'preparing' && mic && <StageButton primary className={styles.micButton} disabled={disabled} onClick={start}><Play size={18} fill="currentColor" aria-hidden="true" />Bắt đầu hát</StageButton>}
        {own && p?.state === 'paused' && <StageButton primary disabled={disabled} working={pending} onClick={mic ? start : resume}>{!pending && <Play size={18} fill="currentColor" aria-hidden="true" />}Hát tiếp</StageButton>}
        {own && playing && <StageButton disabled={disabled} onClick={pause}><Pause size={18} fill="currentColor" aria-hidden="true" />Tạm dừng</StageButton>}
        {p && !participating && <StageButton primary={!voiceReady} quiet={voiceReady} disabled={disabled} onClick={listen}><Headphones size={18} aria-hidden="true" />{voiceReady ? 'Bật lại âm thanh' : 'Bật âm thanh'}</StageButton>}
        {participating && mic && <StageButton quiet onClick={mute}><MicOff size={18} aria-hidden="true" />Tắt mic</StageButton>}
        {p && (host || own) && <StageButton quiet disabled={disabled} onClick={end}><SkipForward size={18} aria-hidden="true" />Bài tiếp</StageButton>}
        {participating && notice && <p className={styles.fine} role="alert">{notice}</p>}
        {hint && <p className={styles.fine}>{hint}</p>}
        <StageButton quiet className={styles.audioShortcut} onClick={openAudio}><SlidersHorizontal size={18} aria-hidden="true" />Âm thanh</StageButton>
      </div>
      {cheers}
    </div>
  </section>
}
