import { render, screen, fireEvent, act, cleanup } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
const fixture = vi.hoisted(() => ({ user: null as null | { uid: string }, handlers: {} as Record<string, (...a: any[]) => void> }))
vi.mock('@/components/auth/AuthProvider', () => ({ useAuth: () => ({ user: fixture.user, loading:false, getIdToken:async()=> 'token', signInWithGoogle:async()=>{} }) }))
vi.mock('@/hooks/useEntitlement', () => ({ useEntitlement: () => ({ entitlement: null }) }))
vi.mock('socket.io-client', () => ({ io: () => ({ on:(event:string, fn:(...a:any[])=>void)=>{fixture.handlers[event]=fn}, disconnect:()=>{}, connected:false }) }))
vi.mock('livekit-client', () => ({ Room:vi.fn(), RoomEvent:{}, Track:{} }))
vi.mock('@/hooks/useKaraokeLibrary', () => ({ useKaraokeLibrary: () => ({library:{revision:0,songs:{},playlists:{}},loading:false,loadError:'',reload:vi.fn(),mutate:vi.fn(),favorite:vi.fn(),exportSongs:vi.fn()}) }))
import KaraokePilotPage, { playerState } from '@/components/karaoke/KaraokePilotPage'
describe('karaoke pilot access and error states', () => {
  beforeEach(()=>{fixture.user=null;fixture.handlers={};vi.stubEnv('NEXT_PUBLIC_WATCH_PARTY_SOCKET_URL','http://localhost:4001')})
  it('requires sign-in before room actions',()=>{render(<KaraokePilotPage/>);expect(screen.getByRole('button',{name:'Đăng nhập bằng Google'})).toBeInTheDocument();expect(screen.queryByRole('button',{name:'Tạo phòng'})).toBeNull()})
  it('shows service errors and disables creation before connection',()=>{
    fixture.user={uid:'tester'};render(<KaraokePilotPage/>);
    expect(screen.getByRole('button',{name:'Tạo phòng'})).toBeDisabled()
    act(()=>fixture.handlers.connect_error(new Error('Pilot chưa mở cho tài khoản này.')))
    expect(screen.getByRole('alert')).toHaveTextContent('Pilot chưa mở')
  })
  it('validates room codes before navigation',()=>{
    fixture.user={uid:'tester'};render(<KaraokePilotPage/>);
    fireEvent.change(screen.getByLabelText('Link hoặc mã phòng'),{target:{value:'bad'}});fireEvent.click(screen.getByRole('button',{name:'Vào phòng'}));expect(screen.getByRole('alert')).toHaveTextContent('10 ký tự')
  })
  it('does not call a video that is still starting paused, which would take the mic back',()=>{
    expect([-1,5,3].map(code => playerState(code))).toEqual(['buffering','buffering','buffering']);expect([0,1,2].map(code => playerState(code))).toEqual(['ended','playing','paused']);expect(playerState(2, false)).toBe('buffering')
  })
  describe('inside a room', () => {
    const calls: Array<[string, ...any[]]> = []
    let code = 1, options: any
    const room = (over = {}, performance = {}) => ({ id:'123456ABCD', name:'Phòng', revision:1, expiresAt:Date.now()+9e6, micBlocked:{}, chatMuted:{}, banned:{}, queue:[],
      members:{ singer:{memberId:'singer',displayName:'Lan',connected:true,host:false,accountPlan:'ultra'}, boss:{memberId:'boss',displayName:'Nam',connected:true,host:true,accountPlan:'ultra'}, guest:{memberId:'guest',displayName:'Vy',connected:true,host:false,accountPlan:'normal'} },
      performance:{ performanceId:'p1', control:1, song:{id:'p1',videoId:'abcdefghijk',label:'Một bài',addedBy:'singer',requests:[],partners:[]}, singerMemberId:'singer', partners:[], requests:[], state:'playing', mics:{}, lastReportAt:Date.now(), playback:{currentTime:0,isPlaying:false,serverUpdatedAt:Date.now()}, ...performance }, ...over })
    const enter = async (uid: string, snapshot = room()) => {
      vi.useFakeTimers(); fixture.user = { uid }; calls.length = 0; code = 1
      const say = (name: string) => (...args: any[]) => { calls.push([name, ...args]) }
      ;(window as any).YT = { Player: class { constructor(_: unknown, o: any) { options = o.events; expect(o.playerVars.controls).toBe(0) } cueVideoById = say('cue'); playVideo = say('play'); pauseVideo = say('pause'); seekTo = say('seek'); getCurrentTime() { return 0 } getDuration() { return 200 } getPlayerState() { return code } setVolume() {} destroy() {} } }
      render(<KaraokePilotPage roomId="123456ABCD"/>)
      await act(async()=>{fixture.handlers.connect();fixture.handlers['room:snapshot'](snapshot)})
      await act(async()=>{options.onReady();options.onStateChange({data:1})})
      await act(async()=>{vi.advanceTimersByTime(2100)})
    }
    afterEach(()=>{vi.useRealTimers();delete (window as any).YT})
    it('gives the controls to the singer and the host, and locks YouTube for everyone',async()=>{
      for (const [uid, allowed] of [['guest',false],['boss',true],['singer',true]] as const) {
        await enter(uid)
        expect(!!screen.queryByRole('button',{name:'Tạm dừng'})).toBe(allowed);expect(!!screen.queryByRole('button',{name:'Bài tiếp'})).toBe(allowed)
        const seek=screen.getByRole('slider',{name:'Tua bài hát'}), video=screen.getByLabelText('Video karaoke YouTube')
        expect(seek).toHaveProperty('disabled',!allowed);expect(video.inert).toBe(true)
        // A phone that refuses to start the video still needs a tap on it.
        act(()=>options.onStateChange({data:-1}));expect(video.inert).toBe(false)
        cleanup();vi.useRealTimers()
      }
    })
    it('makes the singer follow a pause and a seek that came from the host',async()=>{
      await enter('singer');calls.length=0
      await act(async()=>fixture.handlers['room:snapshot'](room({revision:2},{control:2,playback:{currentTime:90,isPlaying:false,serverUpdatedAt:Date.now()}})))
      expect(calls).toContainEqual(['seek',90,true])
      await act(async()=>fixture.handlers['room:snapshot'](room({revision:3},{control:3,state:'paused'})));expect(calls.at(-1)).toEqual(['pause'])
    })
    it('counts unread chat until the tab is opened',async()=>{
      await enter('guest')
      act(()=>fixture.handlers['chat:new']({id:'m1',type:'user',memberId:'boss',displayName:'Nam',text:'Hay quá',timestamp:1}))
      fireEvent.click(screen.getByRole('button',{name:/^Chat ?1$/}));expect(screen.getByText('Hay quá')).toBeInTheDocument();expect(screen.getByRole('button',{name:'Chat'})).toBeInTheDocument()
    })
  })
})
