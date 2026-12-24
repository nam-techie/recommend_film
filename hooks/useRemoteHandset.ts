'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { User } from 'firebase/auth'
import { io, type Socket } from 'socket.io-client'
import { pairWatchPartyRemote, watchPartySocketUrl, WatchPartyApiError } from '@/hooks/useWatchParty'
import { remoteMessage, type RemoteInput, type RemoteResult, type RemoteScreenState, type RemoteSession, type RemoteSnapshot } from '@/lib/remote-control'
export type RemotePhase = 'unpaired' | 'pairing' | 'connecting' | 'connected' | 'disconnected' | 'expired' | 'locked' | 'error'
const terminalCodes = ['PAIRING_EXPIRED','UNAUTHORIZED','ROOM_NOT_FOUND','ROOM_RESTRICTED']
const key = (uid: string) => 'cinemind:remote-session:' + uid
export function useRemoteHandset(user: Pick<User, 'uid' | 'getIdToken'>) {
  const [session, setSession] = useState<RemoteSession | null>(null), [phase, setPhase] = useState<RemotePhase>('unpaired')
  const [snapshot, setSnapshot] = useState<RemoteSnapshot | null>(null), [screen, setScreen] = useState<RemoteScreenState | null>(null)
  const [error, setError] = useState(''), [pending, setPending] = useState(false)
  const failRef = useRef<(code: string) => void>(() => {})
  const socketRef = useRef<Socket | null>(null), syncRef = useRef(() => {}), busy = useRef(false), alive = useRef(true), generation = useRef(0)
  useEffect(() => {
    alive.current = true
    try {
      const saved = JSON.parse(sessionStorage.getItem(key(user.uid)) || 'null') as RemoteSession | null
      if (saved && saved.uid === user.uid && /^[A-Z0-9]{6}$/.test(saved.roomId) && typeof saved.roomToken === 'string' && saved.roomToken.length > 0 && Number.isFinite(saved.expiresAt) && saved.expiresAt > Date.now()) setSession(saved)
      else if (saved) { sessionStorage.removeItem(key(user.uid)); setPhase('expired') }
    } catch { /* Private storage can be unavailable; pairing still works in memory. */ }
    return () => { alive.current = false; generation.current++ }
  }, [user.uid])
  useEffect(() => {
    if (!session) return
    const service = watchPartySocketUrl()
    if (!service) { setPhase('error'); setError('Dịch vụ Watch Party chưa được cấu hình.'); return }
    generation.current++
    let active = true, syncing = false, lastSync = 0
    let currentEpisode = ''
    setPhase('connecting'); setSnapshot(null); setScreen(null); setPending(false); busy.current = false
    const socket = io(service, { autoConnect: false, transports: ['websocket','polling'], auth: done => {
      void user.getIdToken().then(firebaseIdToken => { if (active) done({ roomToken: session.roomToken, firebaseIdToken }) }).catch(() => { if (active) done({ roomToken: session.roomToken, firebaseIdToken: '' }) })
    } }); socketRef.current = socket
    const fail = (code: string) => {
      if (!active) return
      generation.current++; syncing = false; busy.current = false; setPending(false)
      setSnapshot(null); setScreen(null); setError(remoteMessage(code))
      if (terminalCodes.includes(code)) {
        active = false; socket.disconnect()
        try { sessionStorage.removeItem(key(user.uid)) } catch {}
        setSession(null); setPhase('expired')
      } else setPhase(code === 'REMOTE_PLAN_REQUIRED' ? 'locked' : 'disconnected')
    }
    failRef.current = fail
    const sync = () => {
      if (!active || !socket.connected || syncing || Date.now() - lastSync < 2000) return
      if (session.expiresAt <= Date.now()) { fail('PAIRING_EXPIRED'); return }
      const ticket = generation.current
      syncing = true; lastSync = Date.now()
      socket.timeout(5000).emit('remote:sync', {}, (timeout: Error | null, result?: RemoteResult & { snapshot?: RemoteSnapshot }) => {
        if (!active || ticket !== generation.current) return
        syncing = false
        if (timeout || !result?.ok || !result.snapshot) { fail(timeout ? 'TIMEOUT' : result?.code || 'PLAN_CHECK_FAILED'); return }
        currentEpisode = result.snapshot.episodeId; setSnapshot(result.snapshot); setPhase('connected'); setError('')
      })
    }
    syncRef.current = sync
    socket.on('connect', () => { if (active) { lastSync = 0; setPhase('connecting'); sync() } })
    socket.on('disconnect', () => { if (active) { generation.current++; syncing = false; lastSync = 0; busy.current = false; setPending(false); setPhase('disconnected'); setSnapshot(null); setScreen(null) } })
    socket.on('connect_error', reason => fail(reason.message))
    socket.on('room:closed', () => fail('ROOM_NOT_FOUND')); socket.on('room:removed', () => fail('ROOM_RESTRICTED'))
    socket.on('account:disabled', () => fail('UNAUTHORIZED'))
    socket.on('remote:screen_state', (value: RemoteScreenState) => { if (active) { setScreen(value); if (value.episodeId !== currentEpisode) sync() } })
    const visibility = () => {
      if (!active) return
      if (session.expiresAt <= Date.now()) { fail('PAIRING_EXPIRED'); return }
      if (!document.hidden) { if (socket.connected) sync(); else socket.connect() }
    }
    let expiryTimer: number | undefined
    const expire = () => {
      if (!active) return
      const remaining = session.expiresAt - Date.now()
      if (remaining <= 0) { fail('PAIRING_EXPIRED'); return }
      expiryTimer = window.setTimeout(expire, Math.min(remaining, 2147483647))
    }
    expire()
    const timer = window.setInterval(visibility, 15000)
    window.addEventListener('focus', visibility); document.addEventListener('visibilitychange', visibility); if (active) socket.connect()
    return () => { active = false; generation.current++; syncRef.current = () => {}; failRef.current = () => {}; window.clearTimeout(expiryTimer); window.clearInterval(timer); window.removeEventListener('focus', visibility); document.removeEventListener('visibilitychange', visibility); socket.removeAllListeners(); socket.disconnect(); if (socketRef.current === socket) socketRef.current = null }
  }, [session, user])
  const pair = useCallback(async (roomId: string, pairingCode: string) => {
    if (busy.current) return
    const ticket = generation.current
    busy.current = true; setPhase('pairing'); setError('')
    try {
      const result = await pairWatchPartyRemote(roomId.trim().toUpperCase(), pairingCode.trim().toUpperCase(), await user.getIdToken())
      if (!alive.current || ticket !== generation.current) return
      const value = { roomId: roomId.trim().toUpperCase(), roomToken: result.roomToken, expiresAt: result.expiresAt, uid: user.uid }
      try { sessionStorage.setItem(key(user.uid), JSON.stringify(value)) } catch {}
      setSession(value)
    } catch (reason) {
      if (alive.current && ticket === generation.current) { setPhase('unpaired'); setError(reason instanceof WatchPartyApiError ? remoteMessage(reason.code) : 'Chưa ghép nối được. Kiểm tra kết nối rồi thử lại.') }
    } finally { if (ticket === generation.current) busy.current = false }
  }, [user])
  const command = useCallback(async (input: RemoteInput): Promise<void> => {
    const socket = socketRef.current, ticket = generation.current
    if (session && session.expiresAt <= Date.now()) { failRef.current('PAIRING_EXPIRED'); return }
    if (!socket?.connected || phase !== 'connected' || busy.current) return
    busy.current = true; setPending(true); setError('')
    const result = await new Promise<RemoteResult>(resolve => socket.volatile.timeout(8000).emit('remote:command', { ...input, expectedEpisodeId: snapshot?.episodeId }, (timeout: Error | null, value?: RemoteResult) => resolve(timeout ? { ok: false, code: 'TIMEOUT' } : value || { ok: false })))
    if (!alive.current || ticket !== generation.current) return
    busy.current = false; setPending(false)
    if (!result.ok) {
      setError(remoteMessage(result.code))
      if (result.code && (terminalCodes.includes(result.code) || result.code === 'REMOTE_PLAN_REQUIRED')) failRef.current(result.code)
      if (result.code === 'EPISODE_CHANGED') syncRef.current()
    }
  }, [phase, session, snapshot?.episodeId])
  const reconnect = useCallback(() => { if (socketRef.current?.connected) syncRef.current(); else socketRef.current?.connect() }, [])
  const forget = useCallback(() => { generation.current++; busy.current = false; try { sessionStorage.removeItem(key(user.uid)) } catch {}; setSession(null); setSnapshot(null); setScreen(null); setPending(false); setPhase('unpaired'); setError('') }, [user.uid])
  return { session, phase, snapshot, screen, error, pending, pair, command, reconnect, forget }
}
