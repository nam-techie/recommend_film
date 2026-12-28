import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { KaraokeRoom } from '@/lib/karaoke-types'
const fixture = vi.hoisted(() => ({ rooms: [] as any[], enable: vi.fn() }))
vi.mock('livekit-client', () => ({
  Track: { Source: { Microphone: 'microphone' }, Kind: { Audio: 'audio' } },
  RoomEvent: { TrackSubscribed: 'sub', TrackUnsubscribed: 'unsub', TrackMuted: 'muted', TrackUnmuted: 'unmuted', LocalTrackUnpublished: 'unpub', ConnectionStateChanged: 'state', Reconnecting: 'reconnecting' },
  Room: class {
    state = 'disconnected'
    handlers: Record<string, (...args: any[]) => void> = {}
    remoteParticipants = new Map()
    published = false
    switchActiveDevice = vi.fn(async () => true)
    publication = { isMuted: true, track: { restartTrack: vi.fn(async (options: object) => { this.publication.track.mediaStreamTrack = { label: 'Mic ' + (options as any).deviceId, getSettings: () => ({ sampleRate: 48000 }) } }), mediaStreamTrack: { label: 'USB microphone', getSettings: () => ({ sampleRate: 48000 }) } } }
    localParticipant = { permissions: { canPublish: true }, getTrackPublication: () => this.published ? this.publication : undefined, setMicrophoneEnabled: vi.fn(async (on: boolean) => { await fixture.enable(on); this.published ||= on; this.publication.isMuted = !on }) }
    constructor() { fixture.rooms.push(this) }
    on(event: string, handler: (...args: any[]) => void) { this.handlers[event] = handler; return this }
    async connect() { this.state = 'connecting'; this.handlers.state?.('connecting'); this.state = 'connected'; this.handlers.state?.('connected') }
    startAudio = vi.fn(async () => {})
    disconnect = vi.fn(async () => { this.state = 'disconnected'; this.handlers.state?.('disconnected') })
  },
}))
import { useKaraokeVoice } from '@/hooks/useKaraokeVoice'
function room(): KaraokeRoom { return { id: '123456ABCD', name: 'Test', revision: 1, expiresAt: 9999, members: {}, queue: [], micBlocked: {}, chatMuted: {}, banned: {}, performance: { performanceId: 'p1', control: 0, singerMemberId: 'me', partners: [], requests: [], mics: { me: { authorized: true, revocationPending: false } }, state: 'preparing', lastReportAt: 0, song: { id: 'song', label: 'Test', videoId: 'abcdefghijk', addedBy: 'me', requests: [], partners: [] }, playback: { currentTime: 0, isPlaying: false, serverUpdatedAt: 0 } } } }
describe('karaoke microphone and received-track lifecycle', () => {
  const command = vi.fn(async () => ({ serverUrl: 'wss://example.invalid', participantToken: 'test' }))
  beforeEach(() => { fixture.rooms = []; fixture.enable.mockReset(); command.mockClear() })
  const mount = (initialRoom = room(), uid = 'me') => renderHook(({ r, online }) => useKaraokeVoice(r, uid, online, 70, command), { initialProps: { r: initialRoom as KaraokeRoom | null, online: true } })
  it('keeps prepared mic through the authorization snapshot and start, keeps it while paused, then mutes once it is taken back', async () => {
    const r = room(), { result, rerender } = mount(r)
    await act(() => result.current.prepareMic())
    expect(result.current.mic).toBe(true); expect(result.current.track?.label).toBe('USB microphone')
    const authorized = { ...r, performance: { ...r.performance!, mics: { me: { authorized: true, revocationPending: false } } } }
    rerender({ r: authorized, online: true }); expect(result.current.mic).toBe(true)
    rerender({ r: { ...authorized, performance: { ...authorized.performance!, state: 'playing' } }, online: true }); expect(result.current.mic).toBe(true)
    rerender({ r: { ...authorized, performance: { ...authorized.performance!, state: 'paused' } }, online: true }); expect(result.current.mic).toBe(true)
    rerender({ r: { ...r, revision: 9, performance: { ...r.performance!, mics: {} } }, online: true })
    expect(result.current.mic).toBe(false); expect(result.current.track).toBeNull()
    expect(fixture.enable).toHaveBeenCalledWith(false)
  })
  it('ignores a late permission result after singer change and never automatically reopens the mic', async () => {
    let resolve!: () => void
    fixture.enable.mockImplementation((on: boolean) => on ? new Promise<void>(r => { resolve = r }) : Promise.resolve())
    const r = room(), { result, rerender } = mount(r)
    let preparing!: Promise<unknown>
    await act(async () => { preparing = result.current.prepareMic().catch(e => e); await Promise.resolve(); await Promise.resolve(); await Promise.resolve() })
    expect(resolve).toBeTypeOf('function')
    rerender({ r: { ...r, performance: { ...r.performance!, performanceId: 'p2', singerMemberId: 'friend' } }, online: true })
    await act(async () => { resolve(); await preparing })
    expect(result.current.mic).toBe(false); expect(result.current.track).toBeNull()
    expect(fixture.enable.mock.calls.filter(([on]) => on)).toHaveLength(1)
    expect(fixture.enable).toHaveBeenLastCalledWith(false)
  })
  it('shows permission recovery and permits an explicit retry', async () => {
    fixture.enable.mockImplementation(async (on: boolean) => { if (on) throw new DOMException('Denied', 'NotAllowedError') })
    const { result } = mount()
    await act(async () => { await expect(result.current.prepareMic()).rejects.toThrow('cài đặt trang') })
    expect(result.current.micError).toContain('Bật mic'); expect(result.current.track).toBeNull()
    fixture.enable.mockResolvedValue(undefined)
    await act(() => result.current.prepareMic()); expect(result.current.mic).toBe(true); expect(result.current.micError).toBe('')
  })
  it('clears the meter on disconnect and does not auto-enable capture after reconnect', async () => {
    const r = room(), { result, rerender } = mount(r)
    await act(() => result.current.prepareMic())
    rerender({ r, online: false }); expect(result.current.track).toBeNull(); expect(result.current.mic).toBe(false)
    rerender({ r, online: true }); expect(fixture.enable.mock.calls.filter(([on]) => on)).toHaveLength(1)
  })
  it('selects only the current singer received track and tears it down on singer change or leave', async () => {
    const r = room(); r.performance = { ...r.performance!, singerMemberId: 'friend', mics: { friend: { authorized: true, revocationPending: false } }, state: 'playing' }
    const { result, rerender } = mount(r)
    await act(() => result.current.connectVoice())
    const v = fixture.rooms[0], el = document.createElement('audio'), media = { label: 'remote' }
    const audio = { kind: 'audio', mediaStreamTrack: media, attach: vi.fn(() => el), detach: vi.fn(() => [el]) }
    const pub = { track: audio, isMuted: false }
    v.remoteParticipants.set('friend', { getTrackPublication: () => pub })
    act(() => v.handlers.sub())
    expect(result.current.track).toBe(media); expect(el.volume).toBe(.7); expect(el.isConnected).toBe(true)
    pub.isMuted = true; act(() => v.handlers.muted()); expect(result.current.track).toBeNull(); expect(el.isConnected).toBe(false)
    pub.isMuted = false; act(() => v.handlers.unmuted()); expect(result.current.track).toBe(media)
    rerender({ r: { ...r, performance: { ...r.performance!, singerMemberId: 'other' } }, online: true })
    expect(result.current.track).toBeNull(); expect(el.isConnected).toBe(false)
    rerender({ r: null, online: true }); expect(v.disconnect).toHaveBeenCalled()
  })
  it('switches mic and speaker mid-song and applies a mic picked while muted', async () => {
    const r = room(), capture = { micId: '', speakerId: '', filtered: false }
    const { result, rerender } = renderHook(({ capture }) => useKaraokeVoice(r, 'me', true, 70, command, undefined, capture), { initialProps: { capture } })
    await act(() => result.current.prepareMic())
    const v = fixture.rooms[0]
    await act(async () => { rerender({ capture: { micId: 'usb', speakerId: 'headset', filtered: false } }) })
    expect(result.current.mic).toBe(true); expect(result.current.tracks.me.label).toBe('Mic usb')
    expect(v.switchActiveDevice).toHaveBeenCalledWith('audiooutput', 'headset')
    act(() => result.current.mute())
    await act(async () => { rerender({ capture: { micId: '', speakerId: 'headset', filtered: true } }) })
    expect(v.publication.track.restartTrack).toHaveBeenCalledTimes(1)
    await act(() => result.current.prepareMic())
    expect(v.publication.track.restartTrack).toHaveBeenLastCalledWith(expect.objectContaining({ deviceId: 'default', noiseSuppression: true }))
  })
  it('gives the mic back when the newly chosen one cannot be opened', async () => {
    const r = room(), { result, rerender } = renderHook(({ micId }) => useKaraokeVoice(r, 'me', true, 70, command, undefined, { micId, speakerId: '', filtered: false }), { initialProps: { micId: '' } })
    await act(() => result.current.prepareMic())
    fixture.rooms[0].publication.track.restartTrack.mockRejectedValueOnce(new DOMException('busy', 'NotReadableError'))
    await act(async () => { rerender({ micId: 'broken' }) })
    expect(result.current.mic).toBe(false); expect(result.current.micError).toContain('microphone'); expect(command).toHaveBeenCalledWith('voice:release', { performanceId: 'p1' })
  })
  it('does not publish after an unmount while microphone permission is pending', async () => {
    let resolve!: () => void
    fixture.enable.mockImplementation((on: boolean) => on ? new Promise<void>(r => { resolve = r }) : Promise.resolve())
    const { result, unmount } = mount()
    let preparing!: Promise<unknown>
    await act(async () => { preparing = result.current.prepareMic().catch(e => e); await Promise.resolve(); await Promise.resolve(); await Promise.resolve() })
    unmount(); await act(async () => { resolve(); await preparing })
    expect(fixture.enable).toHaveBeenLastCalledWith(false)
  })
  it('receives every chosen singer, ignores anyone else, and keeps audio attached across reports',async()=>{
    const r=room();r.performance={...r.performance!,singerMemberId:'lead',partners:['duet'],state:'playing',mics:{lead:{authorized:true,revocationPending:false},duet:{authorized:true,revocationPending:false}}}
    const volumes={lead:25,duet:90}
    const {result,rerender}=renderHook(({room})=>useKaraokeVoice(room,'listener',true,70,command,volumes),{initialProps:{room:r}})
    await act(()=>result.current.connectVoice())
    const v=fixture.rooms[0],audio:Record<string,any>={}
    for(const id of ['lead','duet','third']){
      const element=document.createElement('audio')
      audio[id]={kind:'audio',mediaStreamTrack:{label:id},attach:vi.fn(()=>element),detach:vi.fn(()=>[element])}
      v.remoteParticipants.set(id,{getTrackPublication:()=>({track:audio[id],isMuted:false})})
    }
    act(()=>v.handlers.sub())
    expect(Object.keys(result.current.tracks)).toEqual(['lead','duet'])
    expect(audio.lead.attach.mock.results[0].value.volume).toBe(.25);expect(audio.duet.attach.mock.results[0].value.volume).toBe(.9)
    expect(audio.third.attach).not.toHaveBeenCalled()
    rerender({room:{...r,revision:2}})
    expect(audio.lead.attach).toHaveBeenCalledTimes(1);expect(audio.duet.detach).not.toHaveBeenCalled()
    rerender({room:{...r,revision:3,performance:{...r.performance!,partners:[],mics:{lead:{authorized:true,revocationPending:false},duet:{authorized:false,revocationPending:false}}}}})
    expect(audio.duet.detach).toHaveBeenCalled();expect(result.current.tracks.duet).toBeUndefined()
  })
})
