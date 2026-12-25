'use client'
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import type { Socket } from 'socket.io-client'
import type { WatchPartyRoom } from '@/lib/watch-party-types'
import type { RemoteEnvelope, RemotePlayer, RemotePlayerBinding, RemoteResult } from '@/lib/remote-control'

export function useRemoteScreen(socketRef: RefObject<Socket | null>, connected: boolean, room: WatchPartyRoom | null) {
  const latest = useRef(room); latest.current = room
  const player = useRef<RemotePlayer | null>(null)
  const [pairing, setPairing] = useState<{ pairingCode: string; expiresAt: number } | null>(null)
  const registerRemotePlayer: RemotePlayerBinding = useCallback(value => {
    player.current = value
    return () => { if (player.current === value) player.current = null }
  }, [])
  const requestPairCode = useCallback((): Promise<RemoteResult> => new Promise(resolve => {
    const socket = socketRef.current
    if (!socket?.connected) return resolve({ ok: false, code: 'DISCONNECTED' })
    socket.timeout(5000).emit('remote:pair_code', {}, (error: Error | null, result?: RemoteResult & { pairingCode: string; expiresAt: number }) => {
      if (socketRef.current !== socket || !socket.connected) return resolve({ ok: false, code: 'DISCONNECTED' })
      if (!error && result?.ok) setPairing({ pairingCode: result.pairingCode, expiresAt: result.expiresAt })
      resolve(error ? { ok: false, code: 'TIMEOUT' } : result || { ok: false })
    })
  }), [socketRef])
  useEffect(() => {
    const socket = socketRef.current
    setPairing(null)
    if (!connected || !socket) return
    let active = true, busy = false
    const publish = () => { const state = player.current?.state(); if (active && socket.connected && state) socket.volatile.emit('remote:screen_state', state) }
    const request = (event: string, payload: object): Promise<RemoteResult> => new Promise(resolve => {
      if (!active || !socket.connected) return resolve({ ok: false, code: 'DISCONNECTED' })
      socket.volatile.timeout(4000).emit(event, payload, (error: Error | null, result?: RemoteResult) => resolve(error ? { ok: false, code: 'TIMEOUT' } : result || { ok: false }))
    })
    const execute = async (command: RemoteEnvelope, ack?: (result: RemoteResult) => void) => {
      if (busy) { ack?.({ ok: false, code: 'BUSY' }); return }
      busy = true
      try {
        const current = latest.current, adapter = player.current, state = adapter?.state()
        if (!active || !current || !adapter || !state || state.episodeId !== current.playback.episodeId || ['idle','loading','loading_manifest','loading_media','fatal_error','error','fallback_embed'].includes(state.playerState)) { ack?.({ ok: false, code: 'PLAYER_NOT_READY' }); return }
        if (!command || command.expectedEpisodeId !== current.playback.episodeId || !Number.isFinite(command.issuedAt)) { ack?.({ ok: false, code: 'EPISODE_CHANGED' }); return }
        if (['volume','mute','resync','fullscreen'].includes(command.type)) { ack?.(await adapter.local(command)); return }
        if (command.type === 'episode_previous' || command.type === 'episode_next') {
          const episode = current.movie.episodes.find(item => item.id === command.episodeId)
          if (!episode?.linkM3u8) { ack?.({ ok: false, code: 'EPISODE_NOT_FOUND' }); return }
          ack?.(await request('episode:change', { episodeId: episode.id, expectedEpisodeId: command.expectedEpisodeId, reason: command.type === 'episode_next' ? 'next' : 'previous', shouldPlay: current.playback.isPlaying, clientEventId: crypto.randomUUID() })); return
        }
        if (!['play','pause','toggle','seek','seek_relative'].includes(command.type)) { ack?.({ ok: false, code: 'VALIDATION_ERROR' }); return }
        const seeking = command.type === 'seek' || command.type === 'seek_relative'
        const value = seeking ? command.type === 'seek' ? Number(command.value) : state.currentTime + Number(command.value) : state.currentTime
        const time = Math.max(0, Math.min(Number.isFinite(value) ? value : 0, state.duration > 0 ? state.duration : 86400))
        const playing = command.type === 'play' ? true : command.type === 'pause' ? false : command.type === 'toggle' ? !current.playback.isPlaying : current.playback.isPlaying
        ack?.(await request('playback:update', { episodeId: current.playback.episodeId, currentTime: time, isPlaying: playing, action: seeking ? 'seek' : playing ? 'play' : 'pause', clientEventId: crypto.randomUUID() }))
      } catch { ack?.({ ok: false, code: 'PLAYER_NOT_READY' }) }
      finally { busy = false; publish() }
    }
    socket.on('remote:execute', execute); socket.on('remote:state_request', publish)
    const timer = window.setInterval(publish, 3000)
    return () => { active = false; window.clearInterval(timer); socket.off('remote:execute', execute); socket.off('remote:state_request', publish) }
  }, [connected, socketRef])
  return { registerRemotePlayer, requestPairCode, pairing }
}
