'use client'
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import type { Socket } from 'socket.io-client'
import type { GovernanceInput, GovernanceResult, GovernanceSnapshot } from '@/lib/room-governance'

export function useRoomGovernance(socketRef: RefObject<Socket | null>, roomId: string, connected: boolean) {
  const [governance, setGovernance] = useState<GovernanceSnapshot | null>(null)
  const [governanceError, setError] = useState('')
  const current = useRef<GovernanceSnapshot | null>(null), retry = useRef(() => {})
  const version = useRef(0)
  const apply = useCallback((value?: GovernanceSnapshot) => {
    if (!value || value.roomId !== roomId || !Number.isSafeInteger(value.revision)) return
    const old = current.current
    if (old && (old.revision > value.revision || old.revision === value.revision && old.checkedAt > value.checkedAt)) return
    current.current = value; setGovernance(value); setError('')
  }, [roomId])
  useEffect(() => {
    const socket = socketRef.current, generation = ++version.current
    current.current = null; setGovernance(null); setError('')
    if (!connected || !socket) return
    let active = true, busy = false
    const sync = () => {
      if (!active || busy || !socket.connected) return
      busy = true
      socket.timeout(6000).emit('room:governance_sync', {}, (error: Error | null, result?: GovernanceResult) => {
        busy = false; if (!active) return
        if (!error && result?.ok) apply(result.snapshot)
        else { current.current = null; setGovernance(null); setError('Chưa tải được quyền trong phòng. Hãy tải lại.') }
      })
    }
    const focus = () => { if (!document.hidden) sync() }
    retry.current = sync
    socket.on('room:governance_changed', sync); window.addEventListener('focus', focus)
    document.addEventListener('visibilitychange', focus)
    const timer = window.setInterval(focus, 15000); sync()
    return () => { active = false; if (version.current === generation) version.current++; retry.current = () => {}; window.clearInterval(timer); socket.off('room:governance_changed', sync); window.removeEventListener('focus', focus); document.removeEventListener('visibilitychange', focus) }
  }, [connected, roomId, socketRef, apply])
  const changeGovernance = useCallback((input: GovernanceInput): Promise<GovernanceResult> => new Promise(resolve => {
    const socket = socketRef.current, state = current.current, generation = version.current
    if (!socket?.connected || !state) return resolve({ ok: false, code: 'DISCONNECTED' })
    socket.timeout(7000).emit('room:governance_change', { ...input, revision: state.revision }, (error: Error | null, result?: GovernanceResult) => {
      if (generation !== version.current) return resolve({ ok: false, code: 'DISCONNECTED' })
      if (!error && result?.snapshot) apply(result.snapshot)
      retry.current()
      resolve(error ? { ok: false, code: 'TIMEOUT' } : result || { ok: false, code: 'GOVERNANCE_UNAVAILABLE' })
    })
  }), [socketRef, apply])
  return { governance, governanceError, changeGovernance, retryGovernance: useCallback(() => retry.current(), []) }
}
