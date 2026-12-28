'use client'

import { useState, type CSSProperties, type ReactNode, type RefObject } from 'react'
import { Headphones, Mic2, MicOff, Pause, Play, Plus, SkipForward, SlidersHorizontal } from 'lucide-react'
import { onStage, type KaraokeQueueItem, type KaraokeRoom } from '@/lib/karaoke-types'
import { formatTime } from '@/components/ui/RoomChatPanel'
import { StageButton } from './KaraokePrimitives'
import { MicSignalPanel } from './MicSignalPanel'
import styles from './KaraokeStage.module.css'

type Props = {
  canSing: boolean; cheers: ReactNode
  room: KaraokeRoom; uid?: string; tracks: Record<string, MediaStreamTrack>; own: boolean; disabled: boolean
  /** The singer and the host. Everyone else only watches the progress bar. */
  canControl: boolean; clock: { at: number; length: number }; seek: (position: number) => void
  /** Why the singer cannot hear themselves. On a phone the audio panel is far below the video. */
  notice: string
  mic: boolean; pending: boolean; micError: string; voiceReady: boolean; myTurn?: KaraokeQueueItem
  mount: RefObject<HTMLDivElement>; stageRef: RefObject<HTMLDivElement>
  addSong: () => void; takeTurn: (id: string) => void; openAudio: () => void
  listen: () => void; prepare: () => void; start: () => void; resume: () => void; pause: () => void; end: () => void; mute: () => void
}
function SongSeek({ at, length, disabled, onSeek }: { at: number; length: number; disabled: boolean; onSeek: (position: number) => void }) {
  const [draft, setDraft] = useState<number | null>(null), value = Math.min(draft ?? at, length)
  // One command when the thumb is let go, not one for every step of the drag.
  const commit = () => { if (draft !== null) { onSeek(draft); setDraft(null) } }
  return <div className={styles.seek}>
    <span>{formatTime(value)}</span>
    <input type="range" aria-label="Tua bài hát" aria-valuetext={`${formatTime(value)} trên ${formatTime(length)}`} min={0} max={length} step={5} value={value} disabled={disabled} onChange={e => setDraft(+e.target.value)} onPointerUp={commit} onKeyUp={commit} onBlur={commit} style={{ '--to': `${value / length * 100}%` } as CSSProperties} />
    <span>{formatTime(length)}</span>
  </div>
}
export function KaraokePerformanceDesk({ canSing, cheers, room, uid, tracks, own, canControl, clock, seek, disabled, notice, mic, pending, micError, voiceReady, myTurn, mount, stageRef, addSong, takeTurn, openAudio, listen, prepare, start, resume, pause, end, mute }: Props) {
  const p = room.performance?.state === 'ended' ? null : room.performance
  const participating = !!p && onStage(p).includes(uid || ''), playing = p?.state === 'playing'
  const singer = own ? 'Bạn' : p ? room.members[p.singerMemberId]?.displayName || 'Thành viên' : ''
  const status = !p ? 'Sân khấu đang trống' : playing ? `${singer} đang hát` : p.state === 'paused' ? 'Đang tạm dừng' : `Đến lượt ${own ? 'bạn' : singer}`
  const hint = !p ? myTurn ? 'Bài của bạn đang đứng đầu hàng chờ.' : ''
    : own && p.requests.length ? `${p.requests.map(id => room.members[id]?.displayName || 'Thành viên').join(', ')} xin hát cùng. Mở Hàng chờ để đồng ý.`
    : !participating ? !voiceReady ? 'Bật âm thanh để nghe giọng bạn bè.' : canControl ? '' : `Chỉ ${singer} và chủ phòng điều khiển bài này.`
    : !own && !mic ? 'Bạn được mời hát cùng. Đeo tai nghe rồi bật mic.'
    : playing ? mic ? '' : 'Mic đang tắt, bạn bè chưa nghe được bạn.'
    : p.state === 'paused' ? mic ? 'Nhạc đang dừng, mic vẫn mở để nói chuyện.' : 'Hát tiếp sẽ mở lại mic.'
    : !mic ? 'Đeo tai nghe, bật mic rồi nói thử.' : own ? 'Nghe ổn thì bắt đầu.' : `Chờ ${singer} bắt đầu.`

  return <section className={styles.desk} ref={stageRef} data-playing={playing}>
    <div className={styles.videoFrame}>
      <div ref={mount} className={styles.player} aria-label="Video karaoke YouTube" />
      {!room.performance && <div className={styles.playerEmpty}><Play size={40} strokeWidth={1.3} aria-hidden="true" /><strong>Sân khấu đang chờ bạn</strong><span>Tìm bài ở Hàng chờ rồi bấm để đăng ký lượt hát.</span></div>}
    </div>
    <div className={styles.deck}>
      <div className={styles.deckTop}>
        <div className={styles.songHeading}><p data-live={playing} role="status">{status}</p><h2 title={p?.song.label}>{p?.song.label || myTurn?.label || 'Chọn bài tiếp theo'}</h2></div>
        {p && <div className={styles.signals} data-many={p.partners.length > 0}>{onStage(p).map(id =>
          <MicSignalPanel key={id} name={room.members[id]?.displayName || 'Thành viên'} track={tracks[id] || null} own={id === uid} pending={id === uid && pending} micError={id === uid ? micError : ''} stageRef={stageRef} />)}</div>}
      </div>
      {p && p.state !== 'preparing' && clock.length > 0 && <SongSeek at={clock.at} length={clock.length} disabled={disabled || !canControl} onSeek={seek} />}
      <div className={styles.transport}>
        {!p && (myTurn
          ? <StageButton primary disabled={disabled} onClick={() => takeTurn(myTurn.id)}><Mic2 size={18} aria-hidden="true" />Lên hát</StageButton>
          : canSing && <StageButton primary disabled={disabled} onClick={addSong}><Plus size={18} aria-hidden="true" />Thêm bài</StageButton>)}
        {participating && !mic && !(own && p?.state === 'paused') && <StageButton primary disabled={disabled} working={pending} onClick={prepare}>{!pending && <Mic2 size={18} aria-hidden="true" />}Bật mic</StageButton>}
        {own && p?.state === 'preparing' && mic && <StageButton primary className={styles.micButton} disabled={disabled} onClick={start}><Play size={18} fill="currentColor" aria-hidden="true" />Bắt đầu hát</StageButton>}
        {own && p?.state === 'paused' && <StageButton primary disabled={disabled} working={pending} onClick={mic ? start : resume}>{!pending && <Play size={18} fill="currentColor" aria-hidden="true" />}Hát tiếp</StageButton>}
        {!own && canControl && (p?.state === 'paused' || (p?.state === 'preparing' && p.mics[p.singerMemberId]?.authorized)) && <StageButton primary={!participating} disabled={disabled} onClick={start}><Play size={18} fill="currentColor" aria-hidden="true" />Phát</StageButton>}
        {canControl && playing && <StageButton disabled={disabled} onClick={pause}><Pause size={18} fill="currentColor" aria-hidden="true" />Tạm dừng</StageButton>}
        {p && !participating && <StageButton primary={!voiceReady} quiet={voiceReady} disabled={disabled} onClick={listen}><Headphones size={18} aria-hidden="true" />{voiceReady ? 'Bật lại âm thanh' : 'Bật âm thanh'}</StageButton>}
        {participating && mic && <StageButton quiet onClick={mute}><MicOff size={18} aria-hidden="true" />Tắt mic</StageButton>}
        {canControl && <StageButton quiet disabled={disabled} onClick={end}><SkipForward size={18} aria-hidden="true" />Bài tiếp</StageButton>}
        {participating && notice && <p className={styles.fine} role="alert">{notice}</p>}
        {hint && <p className={styles.fine}>{hint}</p>}
        <StageButton quiet className={styles.audioShortcut} onClick={openAudio}><SlidersHorizontal size={18} aria-hidden="true" />Âm thanh</StageButton>
      </div>
      {cheers}
    </div>
  </section>
}
