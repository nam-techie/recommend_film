'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { startVocalMonitor, VOCAL_PRESETS, type VocalMix } from '@/lib/karaoke-vocal-monitor'

/** Empty device ids mean "whatever the computer uses by default". */
export type KaraokeAudioPrefs = VocalMix & { micId: string; speakerId: string; filtered: boolean; hear: boolean; music: number; friends: number }
const KEY = 'cinemind:karaoke-audio'
const DEFAULTS: KaraokeAudioPrefs = { micId: '', speakerId: '', filtered: false, hear: true, music: 60, friends: 80, volume: 70, ...VOCAL_PRESETS[2].tone }
const load = (): KaraokeAudioPrefs => {
  try { return { ...DEFAULTS, ...JSON.parse(window.localStorage.getItem(KEY) || '{}'), hear: true } } catch { return DEFAULTS }
}

/** Chrome repeats the default device under two aliases; people should see each real device once. */
export function pickDevices(devices: Array<Pick<MediaDeviceInfo, 'kind' | 'deviceId' | 'label'>>, kind: MediaDeviceKind) {
  const named = devices.filter(device => device.kind === kind && device.deviceId && device.label)
  const system = named.find(device => device.deviceId === 'default')?.label.replace(/^[^-]*- /, '')
  return { system: system ? `Theo máy: ${system}` : 'Theo máy', options: named.filter(device => device.deviceId !== 'default' && device.deviceId !== 'communications') }
}

export function useKaraokeAudio() {
  const [prefs, setPrefs] = useState(load), [devices, setDevices] = useState<MediaDeviceInfo[]>([])
  const update = useCallback((change: Partial<KaraokeAudioPrefs>) => setPrefs(old => ({ ...old, ...change })), [])
  useEffect(() => { try { window.localStorage.setItem(KEY, JSON.stringify(prefs)) } catch { /* not remembered */ } }, [prefs])

  const refresh = useCallback(() => { void navigator.mediaDevices?.enumerateDevices().then(setDevices).catch(() => {}) }, [])
  useEffect(() => {
    refresh()
    navigator.mediaDevices?.addEventListener?.('devicechange', refresh)
    return () => navigator.mediaDevices?.removeEventListener?.('devicechange', refresh)
  }, [refresh])
  /** Browsers hide device names until the mic has been allowed once. */
  const unlock = async () => { (await navigator.mediaDevices.getUserMedia({ audio: true })).getTracks().forEach(track => track.stop()); refresh() }

  const mics = pickDevices(devices, 'audioinput')
  const speakers = pickDevices(typeof AudioContext !== 'undefined' && 'setSinkId' in AudioContext.prototype ? devices : [], 'audiooutput')
  // An unplugged device falls back to the default and comes back when it is plugged in again.
  const present = (id: string, list: typeof mics) => list.options.some(device => device.deviceId === id) ? id : ''
  return { prefs: { ...prefs, micId: present(prefs.micId, mics), speakerId: present(prefs.speakerId, speakers) }, update, mics, speakers, refresh, unlock }
}

/** Lets the singer hear themselves, with their own mix, for as long as their mic is on. */
export function useVocalMonitor(track: MediaStreamTrack | null, prefs: KaraokeAudioPrefs, turnOff: () => void) {
  const [notice, setNotice] = useState('')
  const monitor = useRef<ReturnType<typeof startVocalMonitor>>()
  const { hear, speakerId } = prefs

  useEffect(() => {
    if (!track || !hear) return
    setNotice('')
    try {
      monitor.current = startVocalMonitor(track, prefs, () => { turnOff(); setNotice('Loa đang dội vào mic nên đã tắt nghe giọng mình. Hãy đeo tai nghe rồi bật lại.') }, silent => setNotice(silent ? 'Điện thoại đang chặn tiếng của bạn. Chạm vào màn hình một lần để nghe giọng mình.' : ''))
    } catch { setNotice('Trình duyệt này chưa phát lại được giọng của bạn. Bạn bè vẫn nghe bình thường.') }
    return () => { monitor.current?.stop(); monitor.current = undefined }
  // The mix and the speaker are applied live below.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [track, hear])
  useEffect(() => { monitor.current?.set(prefs) }, [prefs])
  useEffect(() => { void monitor.current?.output(speakerId).catch(() => setNotice('Chưa phát được ra loa vừa chọn. Hãy chọn loa khác.')) }, [track, hear, speakerId])
  return notice
}
