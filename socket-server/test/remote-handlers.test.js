import test from 'node:test'
import assert from 'node:assert/strict'
import { RoomGovernanceStore } from '../room-governance.js'
import { REMOTE_EVENTS, adjacentRemoteEpisode, registerRemoteHandlers, remoteContext, remoteScreenChannel } from '../remote-handlers.js'
import { normalizeRemoteCommand, createPairingRecord, isPairingUsable } from '../watch-party-core.js'
const makeRoom = () => ({ id:'ABCDEF',ownerUid:'owner',roomName:'Room',hostMemberId:'m',status:'active',expiresAt:Date.now()+3600000,
  members:{m:{memberId:'m',uid:'owner',connected:true,accountPlan:'ultra'},v:{memberId:'v',uid:'viewer',connected:true,accountPlan:'ultra'}},
  movie:{expectedEpisodeId:'e1',type:'series',title:'Film',episodes:[0,1,2].map(n=>({id:'e'+n,name:'Tap '+n,serverIndex:0,episodeIndex:n,linkM3u8:'https://example.test/'+n+'.m3u8'}))},
  playback:{episodeId:'e1',isPlaying:true,currentTime:10} })
const identity = () => ({roomId:'ABCDEF',memberId:'m',screenId:'11111111-1111-4111-8111-111111111111',expiresAt:Date.now()+3600000,deviceRole:'remote'})
test('Remote event boundary excludes direct host/cohost, voice, presence and moderation events',()=>{
  for(const event of ['voice:permission','voice:microphone','playback:update','episode:change','room:close','room:governance_change','heartbeat:user','cinema:claim']) assert.equal(REMOTE_EVENTS.has(event),false)
  assert.equal(REMOTE_EVENTS.has('remote:command'),true)
  assert.equal(normalizeRemoteCommand({expectedEpisodeId:'e1',type:'play',plan:'ultra'}),null)
  assert.equal(normalizeRemoteCommand({expectedEpisodeId:'e1',type:'episode_next',url:'https://arbitrary.test/video'}),null)
})
test('adjacent episode is resolved only from the current series source and available HLS',()=>{
  const room=makeRoom();assert.equal(adjacentRemoteEpisode(room,-1).id,'e0');assert.equal(adjacentRemoteEpisode(room,1).id,'e2')
  room.movie.episodes[2].serverIndex=1;assert.equal(adjacentRemoteEpisode(room,1),null)
  room.movie.type='single';assert.equal(adjacentRemoteEpisode(room,-1),null)
})
test('fresh member entitlement overrides cached Ultra/Guest Pass; free is denied and Plus has no volume',async()=>{
  const room=makeRoom(), governance=new RoomGovernanceStore(); room.members.m.guestPassExpiresAt=Date.now()+3600000
  await assert.rejects(remoteContext(room,identity(),governance,async()=> 'normal',{expectedEpisodeId:'e1',type:'play'}),{code:'REMOTE_PLAN_REQUIRED'})
  await assert.rejects(remoteContext(room,identity(),governance,async()=> 'premium',{expectedEpisodeId:'e1',type:'volume'}),{code:'REMOTE_PLAN_REQUIRED'})
  assert.equal((await remoteContext(room,identity(),governance,async()=> 'premium',{expectedEpisodeId:'e1',type:'episode_next'})).next.id,'e2')
  assert.equal((await remoteContext(room,identity(),governance,async()=> 'ultra',{expectedEpisodeId:'e1',type:'volume'})).plan,'ultra')
})
test('viewer handset does not acquire room playback authority; outage and closed/expired sessions fail closed',async()=>{
  const room=makeRoom(),governance=new RoomGovernanceStore(), id=identity()
  await assert.rejects(remoteContext(room,{...id,memberId:'v'},governance,async()=> 'premium',{expectedEpisodeId:'e1',type:'play'}),{code:'HOST_ONLY'})
  assert.equal((await remoteContext(room,{...id,memberId:'v'},governance,async()=> 'premium',{expectedEpisodeId:'e1',type:'resync'})).controls,false)
  await assert.rejects(remoteContext(room,id,governance,async()=>{throw Error('offline')},{expectedEpisodeId:'e1',type:'play'}),/offline/)
  await assert.rejects(remoteContext(room,{...id,expiresAt:1},governance,async()=> 'ultra'),{code:'PAIRING_EXPIRED'})
  room.status='closed';await assert.rejects(remoteContext(room,id,governance,async()=> 'ultra'),{code:'ROOM_NOT_FOUND'})
})
test('pair record expires and cannot be reused for another room',()=>{
  const record=createPairingRecord('ABCDEF','m',100,200)
  assert.equal(isPairingUsable(record,'OTHER1',101),false)
  assert.equal(isPairingUsable(record,'ABCDEF',300),false)
  assert.equal(isPairingUsable(record,'ABCDEF',299),true)
})
test('relay chooses one screen, reconnect finds new socket, and downgrade prevents delivery',async()=>{
  const room=makeRoom(),id=identity(),handlers={},emitted=[];let plan='ultra', screens=[{id:'screen1'},{id:'duplicate'}]
  const io={in:channel=>{assert.equal(channel,remoteScreenChannel(room.id,'m',id.screenId));return{fetchSockets:async()=>screens}},to:target=>({emit(){},timeout:()=>({emit:(_event,payload,callback)=>{emitted.push({target,payload});callback(null,[{ok:true}])}})})}
  registerRemoteHandlers({id:'phone',data:{identity:id},on:(event,fn)=>handlers[event]=fn},{io,store:{getRoom:async()=>room,allow:async()=>true},governance:new RoomGovernanceStore(),getAccountPlan:async()=>plan})
  const send=async payload=>{let reply;await handlers['remote:command'](payload,value=>reply=value);return reply}
  assert.equal((await send({expectedEpisodeId:'e1',type:'episode_next'})).ok,true);assert.equal(emitted.length,1);assert.equal(emitted[0].target,'screen1');assert.equal(emitted[0].payload.episodeId,'e2')
  screens=[];assert.equal((await send({expectedEpisodeId:'e1',type:'play'})).code,'SCREEN_OFFLINE')
  screens=[{id:'reconnected'}];assert.equal((await send({expectedEpisodeId:'e1',type:'pause'})).ok,true);assert.equal(emitted.at(-1).target,'reconnected')
  plan='normal';assert.equal((await send({expectedEpisodeId:'e1',type:'play'})).code,'REMOTE_PLAN_REQUIRED');assert.equal(emitted.length,2)
  plan='ultra';assert.equal((await send({expectedEpisodeId:'e1',type:'fullscreen',value:true})).code,'FULLSCREEN_REQUIRES_SCREEN')
})

test('stale or missing episode expectation never resolves the next episode against a new film',async()=>{
  const room=makeRoom(), governance=new RoomGovernanceStore()
  for (const expectedEpisodeId of ['e0', undefined]) {
    await assert.rejects(remoteContext(room,identity(),governance,async()=> 'premium',{type:'episode_next',expectedEpisodeId}),{code:'EPISODE_CHANGED'})
  }
})
test('strict numeric and boolean input validation rejects coercion, absent values and extra fields',()=>{
  for (const payload of [{type:'seek'}, {type:'seek',value:'20'}, {type:'volume',value:2}, {type:'seek_relative',value:Infinity}, {type:'mute',value:'false'}, {type:'play',value:1}, {type:'play',episodeId:'arbitrary'}, {type:'play',expectedEpisodeId:12}]) assert.equal(normalizeRemoteCommand(payload),null)
  assert.deepEqual(normalizeRemoteCommand({type:'mute',value:false,expectedEpisodeId:'e1'}),{type:'mute',value:false,expectedEpisodeId:'e1'})
})
