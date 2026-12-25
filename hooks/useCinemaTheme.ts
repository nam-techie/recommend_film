'use client'
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import type { Socket } from 'socket.io-client'
import { CINEMA_THEME_IDS, isCinemaTheme, type CinemaThemeSnapshot, type CinemaThemeResult, type CinemaThemeId } from '@/lib/cinema-themes'

export function useCinemaTheme(socketRef: RefObject<Socket | null>, roomId: string, connected: boolean) {
  const [snapshot, setSnapshot] = useState<CinemaThemeSnapshot | null>(null)
  const [error, setError] = useState<string | null>(null)
  const current = useRef<CinemaThemeSnapshot | null>(null)
  const syncRef = useRef<() => void>(() => {})
  const generation = useRef(0)
  const apply = useCallback((value: CinemaThemeSnapshot) => {
    if (!value || value.roomId !== roomId || !isCinemaTheme(value.themeId) || !isCinemaTheme(value.selectedThemeId) ||
      !Number.isSafeInteger(value.revision) || value.revision < 0 || !Number.isFinite(value.checkedAt) ||
      !Array.isArray(value.availableThemes) || value.availableThemes.some(id => !CINEMA_THEME_IDS.includes(id))) return
    const old = current.current
    if (old && (value.revision < old.revision || (value.revision === old.revision && value.checkedAt < old.checkedAt))) return
    current.current = value; setSnapshot(value); setError(null)
  }, [roomId])
  useEffect(() => {
    const socket = socketRef.current, version = ++generation.current
    current.current = null; setSnapshot(null); setError(null)
    if (!socket || !connected) return
    let syncing = false, active = true
    const sync = () => {
      if (!active || syncing || !socket.connected) return
      syncing = true
      const previous = current.current
      socket.timeout(6000).emit('cinema:theme_sync', {}, (timeout: Error | null, result?: CinemaThemeResult) => {
        syncing = false
        if (!active) return
        if (!timeout && result?.ok && result.snapshot) apply(result.snapshot)
        else if (current.current === previous) { setSnapshot(null); setError('Chưa xác minh được theme của phòng; đang dùng Default. Hãy tải lại theme.') }
      })
    }
    const onTheme = (value: CinemaThemeSnapshot) => { if (active) apply(value) }
    const focus = () => { if (!document.hidden) sync() }
    syncRef.current = sync
    socket.on('cinema:theme', onTheme)
    sync()
    const timer = window.setInterval(focus, 30000)
    window.addEventListener('focus', focus); document.addEventListener('visibilitychange', focus)
    return () => {
      active = false; if (generation.current === version) generation.current++
      syncRef.current = () => {}; window.clearInterval(timer); window.removeEventListener('focus', focus); document.removeEventListener('visibilitychange', focus); socket.off('cinema:theme', onTheme)
    }
  }, [socketRef, roomId, connected, apply])
  const change = useCallback((themeId: CinemaThemeId, revision: number): Promise<CinemaThemeResult> => new Promise(resolve => {
    const socket = socketRef.current, version = generation.current
    if (!socket?.connected) { resolve({ ok: false, code: 'DISCONNECTED' }); return }
    socket.timeout(6000).emit('cinema:theme_change', { themeId, revision }, (timeout: Error | null, result?: CinemaThemeResult) => {
      if (generation.current !== version) { resolve({ ok: false, code: 'DISCONNECTED' }); return }
      if (!timeout && result?.snapshot) apply(result.snapshot)
      if (timeout || !result?.ok) syncRef.current()
      resolve(timeout ? { ok: false, code: 'TIMEOUT' } : result || { ok: false, code: 'THEME_UNAVAILABLE' })
    })
  }), [apply, socketRef])
  const retry = useCallback(() => syncRef.current(), [])
  return { theme: snapshot, themeError: error, changeTheme: change, retryTheme: retry }
}
