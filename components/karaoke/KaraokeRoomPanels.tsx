'use client'
import type { ReactNode } from 'react'
import { Heart, ArrowDown, ArrowUp, ListMusic, Mic2, Plus, Shuffle, SlidersHorizontal, Trash2, Users } from 'lucide-react'
import type { KaraokeRoom, KaraokeQueueItem } from '@/lib/karaoke-types'
import { karaokeCapabilities } from '@/lib/karaoke-capabilities'
import type { KaraokeLibrary } from '@/lib/karaoke-library'
import { ConfirmButton, StageButton } from './KaraokePrimitives'
import styles from './KaraokeStage.module.css'

export type KaraokePanel = 'queue' | 'audio' | 'people'
/** The song that may go on stage next; only its owner can take the turn. */
export const nextSong = (room: KaraokeRoom) => room.queue.find(song=>room.members[song.addedBy]?.connected && !room.micBlocked[song.addedBy] && !room.banned[song.addedBy])
type Props = {
 panel:KaraokePanel; setPanel:(panel:KaraokePanel)=>void; audio:ReactNode
 canSing: boolean; room: KaraokeRoom; host: boolean; uid?: string; link: string; setLink:(s:string)=>void; label:string; setLabel:(s:string)=>void
 disabled:boolean; add:()=>void; select:(id:string)=>void; remove:(id:string)=>void
 move:(id:string,direction:'up'|'down'|'first')=>void; shuffle:()=>void; queueNotice:string
 library:KaraokeLibrary; favorite:(song:KaraokeQueueItem)=>void; command:(event:string,data:object)=>void
}
export function DuetControls({room,uid,turnId,owner,requests,selected,disabled,command}:{room:KaraokeRoom;uid?:string;turnId:string;owner:string;requests:string[];selected:string|null;disabled:boolean;command:Props['command']}) {
 if (!karaokeCapabilities(room.members[uid || '']?.accountPlan).canDuet) return null
 const own=owner===uid
 return <div className={styles.duetControls}>
  {selected && <p>Song ca: {room.members[selected]?.displayName || 'Thành viên'}</p>}
  {!own && <StageButton quiet disabled={disabled || !!room.micBlocked[uid || '']} onClick={()=>command(selected===uid ? 'duet:leave' : requests.includes(uid || '') ? 'duet:withdraw' : 'duet:request',{turnId})}>{selected===uid ? 'Rời song ca' : requests.includes(uid || '') ? 'Rút yêu cầu' : 'Xin hát cùng'}</StageButton>}
  {own && <>{selected && <StageButton quiet disabled={disabled} onClick={()=>command('duet:remove',{turnId})}>Kết thúc song ca</StageButton>}{requests.map(id=><div className={styles.row} key={id}><span>{room.members[id]?.displayName || 'Thành viên'}</span><StageButton disabled={disabled || !room.members[id]?.connected || !!room.micBlocked[id] || selected===id} onClick={()=>command('duet:select',{turnId,memberId:id})}>{selected ? 'Đổi người' : 'Chọn song ca'}</StageButton><StageButton quiet disabled={disabled} onClick={()=>command('duet:reject',{turnId,memberId:id})}>Từ chối</StageButton></div>)}</>}
 </div>
}
export function KaraokeRoomPanels({canSing,panel,setPanel,audio,room,host,uid,link,setLink,label,setLabel,disabled,add,select,remove,move,shuffle,queueNotice,library,favorite,command}:Props) {
 const members=Object.values(room.members),p=room.performance
 const first=nextSong(room)
 const tab=(id:KaraokePanel,icon:ReactNode,text:string,count?:string)=><button type="button" aria-pressed={panel===id} onClick={()=>setPanel(id)}>{icon}{text}{count && <small>{count}</small>}</button>
 const heart=(song:KaraokeQueueItem)=><StageButton quiet className={styles.iconAction} disabled={disabled} title="Yêu thích" aria-label={'Yêu thích '+song.label} aria-pressed={!!library.songs[song.videoId]?.favorite} onClick={()=>favorite(song)}><Heart size={16} fill={library.songs[song.videoId]?.favorite ? 'currentColor' : 'none'}/></StageButton>
 return <aside className={styles.sidebar}>
  <nav className={styles.panelTabs} aria-label="Bảng bên cạnh">{tab('queue',<ListMusic size={16} aria-hidden="true"/>,'Hàng chờ',`${room.queue.length}`)}{tab('audio',<SlidersHorizontal size={16} aria-hidden="true"/>,'Âm thanh')}{tab('people',<Users size={16} aria-hidden="true"/>,'Bạn bè',`${members.filter(m=>m.connected).length}/4`)}</nav>
  {panel==='audio' && audio}
  {panel==='queue' && <section className={styles.queue} aria-label="Hàng chờ">
  {queueNotice && <p role="status">{queueNotice}</p>}
  {canSing ? <form onSubmit={e=>{e.preventDefault();add()}} className={styles.addSong}><div><input id="song-url" aria-label="Link YouTube" type="url" value={link} onChange={e=>setLink(e.target.value)} required disabled={disabled || room.queue.length>=20} placeholder="Dán link YouTube…"/><StageButton type="submit" disabled={disabled || room.queue.length>=20}><Plus size={16}/>Thêm</StageButton></div>
   {link && <input aria-label="Tên bài (tùy chọn)" value={label} onChange={e=>setLabel(e.target.value)} maxLength={120} disabled={disabled} placeholder="Tên bài (bỏ trống sẽ tự lấy)"/>}
   {room.queue.length>=20 && <p className={styles.fine}>Hàng chờ đã đủ 20 bài.</p>}
  </form> : <p className={styles.accessNote}>Bạn đang nghe và cổ vũ. CinePass Plus mở quyền thêm bài và hát solo.</p>}
  {p && p.state!=='ended' && <div className={styles.currentSong}><div><span>Đang trên sân khấu</span><strong>{p.song.label}</strong><small>{room.members[p.singerMemberId]?.displayName}</small></div>{heart(p.song)}{(p.duetRemovalPending || Object.values(p.mics).some(m=>m.revocationPending)) && <p role="status">Đang thu hồi mic, vui lòng chờ…</p>}<DuetControls room={room} uid={uid} turnId={p.performanceId} owner={p.singerMemberId} requests={p.requests} selected={p.duetMemberId} disabled={disabled || !!p.duetRemovalPending || !!p.finishPending || Object.values(p.mics).some(m=>m.revocationPending)} command={command}/></div>}
  {host && room.queue.length>1 && <StageButton quiet disabled={disabled} onClick={shuffle}><Shuffle size={16}/>Trộn bài</StageButton>}
  {!room.queue.length ? <p className={styles.empty}>Chưa có bài trong hàng chờ.</p> : <ol className={styles.queueList}>{room.queue.map((q,index)=><li key={q.id}><span className={styles.queueNumber}>{index+1}</span><div className={styles.queueSong}><strong>{q.label}</strong><small>{room.members[q.addedBy]?.displayName || 'Thành viên'}{room.micBlocked[q.addedBy] ? ' · Đang chặn mic, chưa thể bắt đầu' : !room.members[q.addedBy]?.connected ? ' · Ngoại tuyến' : ''}</small><div className={styles.queueActions}>{q.addedBy===uid && q.id===first?.id && (!p || p.state==='ended') && <StageButton primary disabled={disabled} onClick={()=>select(q.id)}><Mic2 size={16}/>Lên hát</StageButton>}<DuetControls room={room} uid={uid} turnId={q.id} owner={q.addedBy} requests={q.requests} selected={q.duetMemberId} disabled={disabled} command={command}/><div className={styles.queueIcons}>{heart(q)}{host && <><StageButton quiet disabled={disabled || !index} onClick={()=>move(q.id,'up')} className={styles.iconAction} aria-label="Đưa bài lên"><ArrowUp size={16}/></StageButton><StageButton quiet disabled={disabled || index===room.queue.length-1} onClick={()=>move(q.id,'down')} className={styles.iconAction} aria-label="Đưa bài xuống"><ArrowDown size={16}/></StageButton></>}{(host || q.addedBy===uid) && <StageButton quiet disabled={disabled} onClick={()=>remove(q.id)} className={styles.iconAction} aria-label={'Xóa '+q.label}><Trash2 size={16}/></StageButton>}</div></div></div></li>)}</ol>}
 </section>}
 {panel==='people' && <section className={styles.members} aria-label="Bạn bè"><ul>{members.map(m=><li key={m.memberId}><span className={styles.avatar} data-online={m.connected} aria-hidden="true">{m.displayName.trim().slice(0,1).toUpperCase()}</span><div><strong>{m.displayName}{m.memberId===uid ? ' (bạn)' : ''}</strong><small>{m.host ? 'Chủ phòng · ' : ''}{room.banned[m.memberId] ? 'Đã bị chặn' : m.connected ? 'Trực tuyến' : 'Ngoại tuyến'}{room.micBlocked[m.memberId] ? ' · Mic bị chặn' : ''}</small>{host && m.memberId!==uid && <div className={styles.row}><StageButton disabled={disabled} onClick={()=>command('member:mic',{memberId:m.memberId,blocked:!room.micBlocked[m.memberId]})}>{room.micBlocked[m.memberId] ? 'Cho phép mic lại' : 'Chặn mic'}</StageButton>{room.banned[m.memberId] ? <StageButton disabled={disabled} onClick={()=>command('member:ban',{memberId:m.memberId,blocked:false})}>Cho vào lại</StageButton> : <ConfirmButton disabled={disabled} confirm="Bấm lần nữa để chặn" onConfirm={()=>command('member:ban',{memberId:m.memberId,blocked:true})}>Chặn khỏi phòng</ConfirmButton>}</div>}</div></li>)}</ul></section>}</aside>
}
