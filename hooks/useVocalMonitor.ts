'use client'

import { useEffect, useRef, useState } from 'react'
import { startVocalMonitor } from '@/lib/karaoke-vocal-monitor'

/** Lets the singer hear themselves, with reverb, for as long as their mic is on. */
export function useVocalMonitor(track: MediaStreamTrack | null) {
  const [enabled, setEnabled] = useState(true), [volume, setVolume] = useState(80), [reverb, setReverb] = useState(50), [notice, setNotice] = useState('')
  const monitor = useRef<ReturnType<typeof startVocalMonitor>>()
  const settings = useRef({ volume, reverb }); settings.current = { volume, reverb }

  useEffect(() => {
    if (!track || !enabled) return
    setNotice('')
    try {
      monitor.current = startVocalMonitor(track, settings.current, () => {
        setEnabled(false); setNotice('Loa đang dội vào mic nên đã tắt nghe giọng mình. Hãy đeo tai nghe rồi bật lại.')
      })
    } catch { setNotice('Trình duyệt này chưa phát lại được giọng của bạn. Bạn bè vẫn nghe bình thường.') }
    return () => { monitor.current?.stop(); monitor.current = undefined }
  }, [track, enabled])
  useEffect(() => { monitor.current?.set({ volume, reverb }) }, [volume, reverb])

  return { enabled, setEnabled, volume, setVolume, reverb, setReverb, notice }
}
