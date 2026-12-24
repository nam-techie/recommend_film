import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import type { Socket } from 'socket.io-client'
import type { WatchPartyRoom } from '@/lib/watch-party-types'
import type { RemotePlayer, RemoteEnvelope } from '@/lib/remote-control'
import { useRemoteScreen } from '@/hooks/useRemoteScreen'
import { useRemotePlayer } from '@/hooks/useRemotePlayer'
afterEach(cleanup)
function bridge() {
  const handlers = new Map<string, (...args: any[]) => any>()
  const emit = vi.fn((_event: string, _payload: unknown, ack?: (error: null, result: {ok:boolean}) => void) => ack?.(null,{ok:true}))
  const socket = {connected:true,on:(e:string,f:any)=>handlers.set(e,f),off:(e:string)=>handlers.delete(e),volatile:{emit,timeout:()=>({emit})}}
  const room = {playback:{episodeId:'e1',isPlaying:false},movie:{episodes:[{id:'e2',linkM3u8:'https://example.test/2.m3u8'}]}} as WatchPartyRoom
  const view = renderHook(()=>useRemoteScreen({current:socket as unknown as Socket},true,room))
  const player = {state:()=>({episodeId:'e1',currentTime:20,duration:100,isPlaying:false,volume:1,muted:false,volumeWritable:true,playerState:'ready'}),local:vi.fn(async()=>({ok:true}))}
  act(()=>{view.result.current.registerRemotePlayer(player)})
  const execute = async (command: Partial<RemoteEnvelope>) => {const ack=vi.fn();await act(async()=>{await handlers.get('remote:execute')?.({issuedAt:Date.now(),expectedEpisodeId:'e1',...command},ack)});return ack}
  return {emit,player,execute}
}
it('screen rejects stale episodes before calling the player or room handler',async()=>{
  const {execute,emit,player}=bridge();const ack=await execute({type:'episode_next',episodeId:'e2',expectedEpisodeId:'old'})
  expect(ack).toHaveBeenCalledWith({ok:false,code:'EPISODE_CHANGED'});expect(player.local).not.toHaveBeenCalled();expect(emit.mock.calls.some(([event])=>event==='episode:change')).toBe(false)
})
it('screen uses existing episode handler with expected episode and server-selected target',async()=>{
  const {execute,emit}=bridge();await execute({type:'episode_next',episodeId:'e2'})
  expect(emit).toHaveBeenCalledWith('episode:change',expect.objectContaining({episodeId:'e2',expectedEpisodeId:'e1',reason:'next'}),expect.any(Function))
})
it('screen clamps relative seek to actual duration through playback handler',async()=>{
  const {execute,emit}=bridge();await execute({type:'seek_relative',value:200})
  expect(emit).toHaveBeenCalledWith('playback:update',expect.objectContaining({episodeId:'e1',currentTime:100,action:'seek'}),expect.any(Function))
})
it('actual video adapter applies volume/mute, resyncs, rejects fullscreen and unregisters',async()=>{
  const video=document.createElement('video'),setMuted=vi.fn(),resync=vi.fn(),unregister=vi.fn()
  let player!:RemotePlayer
  const binding=(value:RemotePlayer)=>{player=value;return unregister}
  const view=renderHook(()=>useRemotePlayer(binding,{video:()=>video,episodeId:'e1',status:'ready',setMuted,resync}))
  expect(await player.local({type:'volume',value:.4})).toEqual({ok:true});expect(video.volume).toBe(.4)
  expect(await player.local({type:'mute',value:true})).toEqual({ok:true});expect(video.muted).toBe(true)
  await player.local({type:'resync'});expect(resync).toHaveBeenCalledOnce()
  expect(await player.local({type:'fullscreen',value:true})).toEqual({ok:false,code:'FULLSCREEN_REQUIRES_SCREEN'})
  view.unmount();expect(unregister).toHaveBeenCalledOnce()
})
it('read-only volume reports a platform limitation',async()=>{
  let player!:RemotePlayer
  const video=document.createElement('video')
  renderHook(()=>useRemotePlayer(value=>{player=value;return()=>{}},{video:()=>video,episodeId:'e1',status:'ready',volumeWritable:false,setMuted:vi.fn(),resync:vi.fn()}))
  expect(await player.local({type:'volume',value:.4})).toEqual({ok:false,code:'VOLUME_UNAVAILABLE'});expect(video.volume).toBe(1)
})
