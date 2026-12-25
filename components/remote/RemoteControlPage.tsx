'use client'
import Link from '@/components/AppLink'
import { useState } from 'react'
import { Pause, Play, RotateCcw, RotateCw, SkipBack, SkipForward, RefreshCw, VolumeX } from 'lucide-react'
import { useAuth } from '@/components/auth/AuthProvider'
import { Button } from '@/components/ui/button'
import { useRemoteHandset, type RemotePhase } from '@/hooks/useRemoteHandset'
import type { User } from 'firebase/auth'
import type { RemoteCommand } from '@/lib/plan-capability-types'
const labels: Record<RemotePhase,string> = { unpaired:'Chưa ghép nối',pairing:'Đang ghép nối…',connecting:'Đang kết nối màn hình…',connected:'Đã kết nối',disconnected:'Mất kết nối màn hình',expired:'Phiên ghép nối đã hết hạn',locked:'Quyền Remote đã thay đổi',error:'Chưa kết nối được' }
const clock = (seconds: number) => `${Math.floor(seconds/60)}:${String(Math.floor(seconds%60)).padStart(2,'0')}`
export default function RemoteControlPage() {
  const { user, loading } = useAuth()
  return <main className="mx-auto min-h-screen max-w-xl px-4 py-8 text-fg sm:px-6">
    <Link href="/watch-party" className="inline-flex min-h-11 items-center text-sm text-fg-secondary underline underline-offset-4">Về Watch Party</Link>
    <h1 className="mt-4 text-3xl font-semibold">Điện thoại điều khiển</h1>
    <p className="mt-3 text-sm leading-6 text-fg-secondary">Điều khiển màn hình Watch Party hoặc Cinema của bạn. Hai thiết bị cần đăng nhập cùng tài khoản CinePass Plus hoặc Ultra.</p>
    {loading ? <p role="status" className="mt-6">Đang tải tài khoản…</p> : user ? <RemoteConnection key={user.uid} user={user} /> : <Link href="/login?returnUrl=%2Fremote" className="mt-6 inline-flex min-h-11 items-center text-accent-soft underline underline-offset-4">Đăng nhập để ghép thiết bị</Link>}
  </main>
}
export function RemoteConnection({ user }: { user: Pick<User,'uid'|'getIdToken'> }) {
  const remote = useRemoteHandset(user)
  const [roomCode, setRoomCode] = useState(''), [pairCode, setPairCode] = useState(''), [seek, setSeek] = useState(''), [volume, setVolume] = useState(50)
  const { snapshot, screen } = remote
  const connected = remote.phase === 'connected', ready = connected && !remote.pending
  const can = (type: RemoteCommand) => ready && Boolean(snapshot?.commands.includes(type))
  const state = screen?.episodeId === snapshot?.episodeId ? screen : null
  return <div className="mt-6 space-y-6">
    <p role="status" aria-live="polite" className="text-sm font-medium">{labels[remote.phase]}{remote.pending ? ' · Đang chờ màn hình xác nhận…' : ''}</p>
    {remote.error && <p role="alert" className="text-sm leading-6 text-warn">{remote.error}</p>}
    {!remote.session && <form className="space-y-4" onSubmit={event => { event.preventDefault(); void remote.pair(roomCode,pairCode) }}>
      <p className="text-sm leading-6 text-fg-secondary">Trên màn hình xem: mở phần Điện thoại điều khiển, chọn Tạo mã ghép. Mã dùng một lần và hết hạn sau 2 phút.</p>
      <label className="block text-sm">Mã phòng<input className="mt-2 min-h-12 w-full rounded-lg border border-white/15 bg-surface-2 px-3 uppercase text-fg focus-visible:ring-2 focus-visible:ring-accent" autoComplete="off" autoCapitalize="characters" maxLength={6} pattern="[A-Za-z0-9]{6}" required value={roomCode} onChange={e=>setRoomCode(e.target.value.toUpperCase())} disabled={remote.phase==='pairing'} /></label>
      <label className="block text-sm">Mã ghép điện thoại<input className="mt-2 min-h-12 w-full rounded-lg border border-white/15 bg-surface-2 px-3 uppercase text-fg focus-visible:ring-2 focus-visible:ring-accent" autoComplete="off" autoCapitalize="characters" maxLength={6} pattern="[A-Za-z0-9]{6}" required value={pairCode} onChange={e=>setPairCode(e.target.value.toUpperCase())} disabled={remote.phase==='pairing'} /></label>
      <Button className="min-h-12 w-full" disabled={remote.phase==='pairing' || roomCode.length!==6 || pairCode.length!==6}>{remote.phase==='pairing'?'Đang ghép…':'Ghép với màn hình'}</Button>
    </form>}
    {snapshot && <>
      <header className="space-y-2 border-t border-white/10 pt-5"><h2 className="break-words text-xl font-semibold">{snapshot.title}</h2><p className="text-sm text-fg-secondary">{snapshot.roomName} · {snapshot.episodeName}</p><p className="text-sm text-fg-secondary">{state ? `${clock(state.currentTime)} / ${clock(state.duration)} · ${state.isPlaying?'Đang phát':'Đang dừng'}` : 'Đang chờ trạng thái player trên màn hình…'}</p></header>
      {state && ['autoplay_blocked','blocked'].includes(state.playerState) && <p className="text-sm leading-6 text-warn">Trình duyệt đang chặn phát tự động. Chạm nút phát trên màn hình xem trước.</p>}
      {!snapshot.commands.includes('play') && <p className="text-sm leading-6 text-fg-secondary">Bạn đang xem theo điều khiển của chủ phòng. Remote chỉ đồng bộ màn hình của bạn và dùng các tùy chỉnh cục bộ được phép.</p>}
      <section className="space-y-3" aria-label="Điều khiển phát">
        <div className="grid grid-cols-3 gap-3">
          <Button variant="outline" className="min-h-20 min-w-0 flex-col gap-1 px-1 text-xs sm:text-sm" disabled={!can('seek_relative')} onClick={()=>void remote.command({type:'seek_relative',value:-10})}><RotateCcw className="h-5 w-5"/>−10 giây</Button>
          <Button className="min-h-20 min-w-0 flex-col gap-1 px-1 text-xs sm:text-sm" disabled={!can('toggle')} onClick={()=>void remote.command({type:'toggle'})}>{(state?.isPlaying ?? snapshot.isPlaying)?<Pause className="h-6 w-6"/>:<Play className="h-6 w-6"/>}Phát/Dừng</Button>
          <Button variant="outline" className="min-h-20 min-w-0 flex-col gap-1 px-1 text-xs sm:text-sm" disabled={!can('seek_relative')} onClick={()=>void remote.command({type:'seek_relative',value:10})}><RotateCw className="h-5 w-5"/>+10 giây</Button>
        </div>
        <div className="grid grid-cols-2 gap-3"><Button variant="outline" className="min-h-12" disabled={!can('play')} onClick={()=>void remote.command({type:'play'})}>Phát</Button><Button variant="outline" className="min-h-12" disabled={!can('pause')} onClick={()=>void remote.command({type:'pause'})}>Tạm dừng</Button></div>
        <form className="flex items-end gap-3" onSubmit={event=>{event.preventDefault();void remote.command({type:'seek',value:Number(seek)})}}><label className="min-w-0 flex-1 text-sm">Tua đến giây<input type="number" min={0} max={state?.duration || 86400} step={1} required value={seek} onChange={e=>setSeek(e.target.value)} disabled={!can('seek')} className="mt-2 min-h-12 w-full rounded-lg border border-white/15 bg-surface-2 px-3 text-fg focus-visible:ring-2 focus-visible:ring-accent"/></label><Button variant="outline" className="min-h-12" disabled={!can('seek') || seek===''}>Tua</Button></form>
        <Button variant="outline" className="min-h-12 w-full" disabled={!can('resync')} onClick={()=>void remote.command({type:'resync'})}><RefreshCw className="h-4 w-4"/>Đồng bộ lại màn hình</Button>
      </section>
      <section className="grid grid-cols-2 gap-3" aria-label="Chuyển tập"><Button variant="outline" className="min-h-12" disabled={!can('episode_previous') || !snapshot.previousEpisode} onClick={()=>void remote.command({type:'episode_previous'})}><SkipBack className="h-4 w-4"/>Tập trước</Button><Button variant="outline" className="min-h-12" disabled={!can('episode_next') || !snapshot.nextEpisode} onClick={()=>void remote.command({type:'episode_next'})}>Tập sau<SkipForward className="h-4 w-4"/></Button></section>
      {snapshot.plan==='ultra' && <section className="space-y-3 border-t border-white/10 pt-5" aria-label="Âm thanh màn hình"><h2 className="text-lg font-semibold">Âm thanh màn hình</h2><label className="block text-sm">Âm lượng {volume}%<input type="range" min={0} max={100} value={volume} onChange={e=>setVolume(Number(e.target.value))} disabled={!can('volume') || state?.volumeWritable===false} className="mt-2 min-h-11 w-full accent-accent"/></label><div className="flex flex-wrap gap-3"><Button variant="outline" className="min-h-12" disabled={!can('volume') || state?.volumeWritable===false} onClick={()=>void remote.command({type:'volume',value:volume/100})}>Áp dụng âm lượng</Button><Button variant="outline" className="min-h-12" disabled={!can('mute') || !state} onClick={()=>void remote.command({type:'mute',value:!state?.muted})}><VolumeX className="h-4 w-4"/>{state?.muted?'Bật tiếng':'Tắt tiếng'}</Button></div><p className="text-sm leading-6 text-fg-secondary">Âm lượng áp dụng cho màn hình đã ghép, không đổi âm thanh voice. Toàn màn hình cần bật trực tiếp trên thiết bị xem.</p></section>}
    </>}
    {remote.session && <div className="flex flex-wrap gap-3 border-t border-white/10 pt-5"><Button variant="outline" className="min-h-12" disabled={remote.pending} onClick={remote.reconnect}>{connected?'Cập nhật trạng thái':'Kết nối lại'}</Button><Button variant="ghost" className="min-h-12" disabled={remote.pending} onClick={remote.forget}>Ngắt Remote / ghép lại</Button></div>}
  </div>
}
