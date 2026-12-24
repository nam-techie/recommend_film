'use client'
import { useEffect, useRef } from 'react'
import type { RemotePlayerBinding, RemoteScreenState } from '@/lib/remote-control'

type Options = { video: () => HTMLVideoElement | null; episodeId?: string; status: string; volumeWritable?: boolean;
  setVolume?: (value: number) => void; setMuted: (value: boolean) => void; resync: () => void }
// Both the HLS player and Cinema register the actual element they own. No DOM
// search and no second video player; switching surfaces unregisters the old one.
export function useRemotePlayer(binding: RemotePlayerBinding | undefined, options: Options) {
  const latest = useRef(options); latest.current = options
  useEffect(() => binding?.({
    state: (): RemoteScreenState | null => {
      const current = latest.current, video = current.video()
      if (!video || !current.episodeId) return null
      return { episodeId: current.episodeId, currentTime: video.currentTime || 0, duration: Number.isFinite(video.duration) ? video.duration : 0,
        isPlaying: !video.paused, volume: video.volume, muted: video.muted, volumeWritable: current.volumeWritable !== false, playerState: current.status }
    },
    local: async command => {
      const current = latest.current, video = current.video()
      if (!video) return { ok: false, code: 'PLAYER_NOT_READY' }
      if (command.type === 'fullscreen') return { ok: false, code: 'FULLSCREEN_REQUIRES_SCREEN' }
      if (command.type === 'resync') { current.resync(); return { ok: true } }
      if (command.type === 'volume') {
        if (current.volumeWritable === false) return { ok: false, code: 'VOLUME_UNAVAILABLE' }
        const value = Math.max(0, Math.min(1, Number(command.value)))
        if (!Number.isFinite(value)) return { ok: false, code: 'VALIDATION_ERROR' }
        video.volume = value
        if (Math.abs(video.volume - value) > .01) return { ok: false, code: 'VOLUME_UNAVAILABLE' }
        current.setVolume?.(value)
        video.muted = value === 0; current.setMuted(video.muted)
      } else if (command.type === 'mute') { video.muted = Boolean(command.value); current.setMuted(video.muted) }
      else return { ok: false, code: 'VALIDATION_ERROR' }
      return { ok: true }
    },
  }), [binding])
}
