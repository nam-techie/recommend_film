import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useRemoteHandset } from '@/hooks/useRemoteHandset'

const mocks = vi.hoisted(() => ({ io: vi.fn(), pair: vi.fn() }))
vi.mock('socket.io-client', () => ({ io: mocks.io }))
vi.mock('@/hooks/useWatchParty', () => ({
  watchPartySocketUrl: () => 'http://localhost:4001',
  pairWatchPartyRemote: mocks.pair,
  WatchPartyApiError: class extends Error { code = 'PAIRING_INVALID' },
}))
type Reply = (error: Error | null, value?: unknown) => void
class FakeSocket {
  connected = false
  handlers = new Map<string, (...args: any[]) => void>()
  sent: { event: string; payload: unknown; reply: Reply }[] = []
  get volatile() { return this }
  timeout() { return this }
  on(event: string, callback: (...args: any[]) => void) { this.handlers.set(event, callback); return this }
  emit(event: string, payload: unknown, reply: Reply) { this.sent.push({ event, payload, reply }); return this }
  connect() { this.connected = true; this.handlers.get('connect')?.(); return this }
  disconnect() { this.connected = false; this.handlers.get('disconnect')?.(); return this }
  removeAllListeners() { this.handlers.clear(); return this }
  last(event: string) {
    const request = this.sent.filter(item => item.event === event).at(-1)
    if (!request) throw new Error('Missing request: ' + event)
    return request
  }
}
const user = { uid: 'owner', getIdToken: vi.fn(async () => 'firebase-token') }
const storageKey = 'cinemind:remote-session:owner'
const snapshot = { roomId: 'ABCDEF', roomName: 'Room', title: 'Film', episodeId: 'e1', episodeName: '1', isPlaying: false, currentTime: 0, plan: 'ultra', commands: ['play'], previousEpisode: null, nextEpisode: null, expiresAt: 0 }
let socket: FakeSocket
beforeEach(() => {
  vi.useFakeTimers(); vi.setSystemTime(new Date('2026-09-22T12:00:00Z'))
  sessionStorage.clear(); socket = new FakeSocket(); mocks.io.mockReturnValue(socket)
  sessionStorage.setItem(storageKey, JSON.stringify({ uid: user.uid, roomId: 'ABCDEF', roomToken: 'room-token', expiresAt: Date.now() + 60000 }))
})
afterEach(() => { cleanup(); sessionStorage.clear(); vi.useRealTimers(); vi.clearAllMocks() })
const connect = () => {
  const view = renderHook(() => useRemoteHandset(user))
  act(() => socket.last('remote:sync').reply(null, { ok: true, snapshot }))
  expect(view.result.current.phase).toBe('connected')
  return view
}
it('expires an offline session and clears local credentials without waiting for reconnect', () => {
  const view = connect()
  act(() => socket.disconnect())
  act(() => vi.advanceTimersByTime(60000))
  expect(view.result.current.phase).toBe('expired')
  expect(view.result.current.session).toBeNull()
  expect(sessionStorage.getItem(storageKey)).toBeNull()
  expect(socket.connected).toBe(false)
})
it('ignores an old sync reply after a terminal room removal', () => {
  const view = renderHook(() => useRemoteHandset(user))
  const oldSync = socket.last('remote:sync')
  act(() => socket.handlers.get('room:removed')?.())
  act(() => oldSync.reply(null, { ok: true, snapshot }))
  expect(view.result.current.phase).toBe('expired')
  expect(view.result.current.snapshot).toBeNull()
})
it('a downgrade command response invalidates an older in-flight sync', async () => {
  const view = connect()
  act(() => vi.advanceTimersByTime(15000))
  const oldSync = socket.last('remote:sync')
  let command!: Promise<void>
  act(() => { command = view.result.current.command({ type: 'play' }) })
  await act(async () => { socket.last('remote:command').reply(null, { ok: false, code: 'REMOTE_PLAN_REQUIRED' }); await command })
  act(() => oldSync.reply(null, { ok: true, snapshot }))
  expect(view.result.current.phase).toBe('locked')
  expect(view.result.current.snapshot).toBeNull()
  expect(view.result.current.pending).toBe(false)
})
it('reconnect does not replay a pending command or accept its late reply', async () => {
  const view = connect()
  let command!: Promise<void>
  act(() => { command = view.result.current.command({ type: 'play' }) })
  const oldCommand = socket.last('remote:command')
  act(() => { socket.disconnect(); socket.connect() })
  act(() => socket.last('remote:sync').reply(null, { ok: true, snapshot }))
  await act(async () => { oldCommand.reply(null, { ok: false, code: 'REMOTE_PLAN_REQUIRED' }); await command })
  expect(view.result.current.phase).toBe('connected')
  expect(view.result.current.pending).toBe(false)
  expect(socket.sent.filter(item => item.event === 'remote:command')).toHaveLength(1)
})
it('rejects a restored session owned by a different account', () => {
  sessionStorage.setItem(storageKey, JSON.stringify({ uid: 'someone-else', roomId: 'ABCDEF', roomToken: 'token', expiresAt: Date.now() + 60000 }))
  const view = renderHook(() => useRemoteHandset(user))
  expect(view.result.current.session).toBeNull()
  expect(mocks.io).not.toHaveBeenCalled()
  expect(sessionStorage.getItem(storageKey)).toBeNull()
})
