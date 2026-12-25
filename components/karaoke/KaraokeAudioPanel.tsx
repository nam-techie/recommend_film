'use client'

import type { ReactNode } from 'react'
import { AudioLines, Ear, Mic, Music, RefreshCw, Speaker, Users } from 'lucide-react'
import type { useKaraokeAudio } from '@/hooks/useKaraokeAudio'
import { VOCAL_PRESETS, type VocalTone } from '@/lib/karaoke-vocal-monitor'
import { Fader, StageButton, VolumeSlider } from './KaraokePrimitives'
import styles from './KaraokeStage.module.css'

type Devices = ReturnType<typeof useKaraokeAudio>['mics']
function DeviceSelect({ label, icon, value, devices, onChange }: { label: string; icon: ReactNode; value: string; devices: Devices; onChange: (id: string) => void }) {
  return <label className={styles.device}><span>{icon}{label}</span>
    <select aria-label={label} value={value} onChange={event => onChange(event.target.value)}>
      <option value="">{devices.system}</option>
      {devices.options.map(device => <option key={device.deviceId} value={device.deviceId}>{device.label}</option>)}
    </select>
  </label>
}

type Props = {
  audio: ReturnType<typeof useKaraokeAudio>; notice: string; unlock: () => void
  friends: Array<{ id: string; name: string }>; friendVolumes: Record<string, number>; setFriendVolume: (id: string, value: number) => void
  delay?: { value: number; onChange: (ms: number) => void; apply: () => void }
}
export function KaraokeAudioPanel({ audio, notice, unlock, friends, friendVolumes, setFriendVolume, delay }: Props) {
  const { prefs, update, mics, speakers } = audio
  const knob = (key: keyof VocalTone, label: string, min: number, max: number, unit: string, step = 1) =>
    <Fader label={label} min={min} max={max} step={step} unit={unit} value={prefs[key]} onChange={value => update({ [key]: value })} />
  return <div className={styles.mixer}>
    <section aria-label="Thiết bị">
      <h3>Thiết bị</h3>
      <DeviceSelect label="Micro" icon={<Mic size={16} aria-hidden="true" />} value={prefs.micId} devices={mics} onChange={micId => update({ micId })} />
      <DeviceSelect label="Loa / tai nghe" icon={<Speaker size={16} aria-hidden="true" />} value={prefs.speakerId} devices={speakers} onChange={speakerId => update({ speakerId })} />
      {!mics.options.length && <StageButton onClick={unlock}><RefreshCw size={16} aria-hidden="true" />Tìm mic và loa trên máy</StageButton>}
      {prefs.speakerId && <p className={styles.fine}>Loa này phát giọng hát. Nhạc YouTube luôn ra loa mặc định của máy, muốn đổi hãy đổi trong cài đặt âm thanh của máy.</p>}
    </section>

    <section aria-label="Âm lượng">
      <h3>Âm lượng</h3>
      <VolumeSlider label="Nhạc" icon={<Music size={16} aria-hidden="true" />} value={prefs.music} onChange={music => update({ music })} />
      {friends.length
        ? friends.map(friend => <VolumeSlider key={friend.id} label={`Giọng ${friend.name}`} icon={<Users size={16} aria-hidden="true" />} value={friendVolumes[friend.id] ?? prefs.friends} onChange={value => setFriendVolume(friend.id, value)} />)
        : <VolumeSlider label="Giọng bạn bè" icon={<Users size={16} aria-hidden="true" />} value={prefs.friends} onChange={value => update({ friends: value })} />}
      <label className={styles.switch}><Ear size={16} aria-hidden="true" />Nghe giọng mình<input type="checkbox" role="switch" checked={prefs.hear} onChange={event => update({ hear: event.target.checked })} /></label>
      {prefs.hear && <VolumeSlider label="Giọng mình" icon={<AudioLines size={16} aria-hidden="true" />} value={prefs.volume} onChange={volume => update({ volume })} />}
      <p className={styles.fine} role={notice ? 'alert' : undefined}>{notice || 'Nên dùng tai nghe có dây. Loa ngoài dễ hú, tai nghe Bluetooth thường nghe trễ.'}</p>
    </section>

    <section aria-label="Chất giọng">
      <h3>Chất giọng</h3>
      <div className={styles.presets}>{VOCAL_PRESETS.map(({ name, tone }) =>
        <StageButton key={name} aria-pressed={(Object.keys(tone) as Array<keyof VocalTone>).every(key => tone[key] === prefs[key])} onClick={() => update(tone)}>{name}</StageButton>)}</div>
      <details className={styles.advanced}><summary>Chỉnh nâng cao</summary>
        <div className={styles.faders}>
          {knob('bass', 'Bass', -12, 12, 'dB')}{knob('mid', 'Mid', -12, 12, 'dB')}{knob('treble', 'Treble', -12, 12, 'dB')}
          {knob('reverb', 'Vang', 0, 100, '%')}{knob('echo', 'Nhại', 0, 100, '%')}{knob('delay', 'Nhịp', 80, 500, 'ms', 10)}
        </div>
        <p className={styles.fine}>Chỉ đổi giọng bạn nghe trong tai nghe. Bạn bè nghe giọng gốc, nhạc giữ nguyên.</p>
        <label className={styles.switch}>Lọc tiếng ồn quanh mic<input type="checkbox" role="switch" checked={prefs.filtered} onChange={event => update({ filtered: event.target.checked })} /></label>
        {delay && <label className={styles.volume}><span>Nhạc trễ hơn để khớp giọng<output>{delay.value} ms</output></span><input type="range" aria-label="Nhạc trễ hơn để khớp giọng" min="0" max="1000" step="100" value={delay.value} style={{ '--to': `${delay.value / 10}%` } as React.CSSProperties} onChange={event => delay.onChange(+event.target.value)} onPointerUp={delay.apply} onKeyUp={delay.apply} /></label>}
      </details>
    </section>
  </div>
}
