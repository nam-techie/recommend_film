'use client'
import type { ReactNode } from 'react'
import { Heart, ArrowDown, ArrowUp, ListMusic, MessageCircle, Mic2, Shuffle, SlidersHorizontal, Trash2, Users } from 'lucide-react'
import type { KaraokeRoom, KaraokeQueueItem } from '@/lib/karaoke-types'
import { karaokeCapabilities } from '@/lib/karaoke-capabilities'
import type { KaraokeLibrary } from '@/lib/karaoke-library'
import type { KaraokeSong } from '@/lib/karaoke-search'
import { KaraokeSongSearch } from './KaraokeSongSearch'
import { ConfirmButton, StageButton } from './KaraokePrimitives'
import styles from './KaraokeStage.module.css'

export type KaraokePanel = 'queue' | 'chat' | 'audio' | 'people'
/** The song that may go on stage next; only its owner can take the turn. */
export const nextSong = (room: KaraokeRoom) => room.queue.find(song=>room.members[song.addedBy]?.connected && !room.micBlocked[song.addedBy] && !room.banned[song.addedBy])
type Props = {
 panel:KaraokePanel; setPanel:(panel:KaraokePanel)=>void; audio:ReactNode; chat:ReactNode; unread:number
 canSing: boolean; room: KaraokeRoom; host: boolean; uid?: string; search:(query:string)=>Promise<KaraokeSong[]>
 disabled:boolean; add:(url:string,title:string)=>Promise<boolean>; select:(id:string)=>void; remove:(id:string)=>void
 move:(id:string,direction:'up'|'down'|'first')=>void; shuffle:()=>void; queueNotice:string
 library:KaraokeLibrary; favorite:(song:KaraokeQueueItem)=>void; command:(event:string,data:object)=>void
}
export function DuetControls({room,uid,turnId,owner,requests,partners,disabled,invite,command}:{room:KaraokeRoom;uid?:string;turnId:string;owner:string;requests:string[];partners:string[];disabled:boolean;invite?:boolean;command:Props['command']}) {
 const own=owner===uid, canDuet=karaokeCapabilities(room.members[uid || '']?.accountPlan).canDuet, joined=partners.includes(uid || '')
 const name=(id:string)=>room.members[id]?.displayName || 'Thành viên'
 if (!canDuet) return own && invite ? <p className={styles.fine}>CinePass Ultra mở quyền mời bạn bè hát cùng.</p> : null
 const others=own && invite ? Object.values(room.members).filter(m=>m.connected && m.memberId!==uid && !partners.includes(m.memberId) && !requests.includes(m.memberId) && !room.micBlocked[m.memberId]) : []
 const ready=others.filter(m=>karaokeCapabilities(m.accountPlan).canDuet), locked=others.filter(m=>!ready.includes(m))
 return <div className={styles.duetControls}>
  {!own && partners.length>0 && <p>Hát cùng: {partners.map(name).join(', ')}</p>}
  {!own && <StageButton quiet disabled={disabled || !!room.micBlocked[uid || '']} onClick={()=>command(joined ? 'duet:leave' : requests.includes(uid || '') ? 'duet:withdraw' : 'duet:request',{turnId})}>{joined ? 'Thôi hát cùng' : requests.includes(uid || '') ? 'Rút yêu cầu' : 'Xin hát cùng'}</StageButton>}
  {own && partners.map(id=><div className={styles.row} key={id}><span>Hát cùng {name(id)}</span><StageButton quiet disabled={disabled} aria-label={'Dừng hát cùng '+name(id)} onClick={()=>command('duet:remove',{turnId,memberId:id})}>Dừng</StageButton></div>)}
  {own && requests.map(id=><div className={styles.row} key={id}><span>{name(id)} xin hát cùng</span><StageButton disabled={disabled || !room.members[id]?.connected || !!room.micBlocked[id]} onClick={()=>command('duet:select',{turnId,memberId:id})}>Đồng ý</StageButton><StageButton quiet disabled={disabled} onClick={()=>command('duet:reject',{turnId,memberId:id})}>Từ chối</StageButton></div>)}
  {ready.length>0 && <div className={styles.row}>{ready.map(m=><StageButton key={m.memberId} disabled={disabled} onClick={()=>command('duet:select',{turnId,memberId:m.memberId})}><Mic2 size={16} aria-hidden="true"/>Mời {m.displayName}</StageButton>)}</div>}
  {locked.length>0 && <p className={styles.fine}>{locked.map(m=>m.displayName).join(', ')} cần CinePass Ultra để hát cùng.</p>}
 </div>
}
export function KaraokeRoomPanels({canSing,panel,setPanel,audio,chat,unread,room,host,uid,search,disabled,add,select,remove,move,shuffle,queueNotice,library,favorite,command}:Props) {
 const members=Object.values(room.members),p=room.performance
 const first=nextSong(room)
 const tab=(id:KaraokePanel,icon:ReactNode,text:string,count?:string)=><button type="button" aria-pressed={panel===id} onClick={()=>setPanel(id)}>{icon}{text}{count && <small data-alert={id==='chat'}>{count}</small>}</button>
 const heart=(song:KaraokeQueueItem)=><StageButton quiet className={styles.iconAction} disabled={disabled} title="Yêu thích" aria-label={'Yêu thích '+song.label} aria-pressed={!!library.songs[song.videoId]?.favorite} onClick={()=>favorite(song)}><Heart size={16} fill={library.songs[song.videoId]?.favorite ? 'currentColor' : 'none'}/></StageButton>
 return <aside className={styles.sidebar}>
  <nav className={styles.panelTabs} aria-label="Bảng bên cạnh">{tab('queue',<ListMusic size={16} aria-hidden="true"/>,'Hàng chờ',`${room.queue.length}`)}{tab('chat',<MessageCircle size={16} aria-hidden="true"/>,'Chat',unread ? `${unread}` : undefined)}{tab('audio',<SlidersHorizontal size={16} aria-hidden="true"/>,'Âm thanh')}{tab('people',<Users size={16} aria-hidden="true"/>,'Bạn bè',`${members.filter(m=>m.connected).length}/4`)}</nav>
  {panel==='audio' && audio}
  {panel==='chat' && chat}
  {panel==='queue' && <section className={styles.queue} aria-label="Hàng chờ">
  {queueNotice && <p role="status">{queueNotice}</p>}
  {canSing ? <KaraokeSongSearch disabled={disabled} full={room.queue.length>=20} queued={room.queue.filter(song=>song.addedBy===uid).map(song=>song.videoId)} search={search} add={add}/> : <p className={styles.accessNote}>Bạn đang nghe và cổ vũ. CinePass Plus mở quyền thêm bài và hát solo.</p>}
  {p && p.state!=='ended' && <div className={styles.currentSong}><div><span>Đang trên sân khấu</span><strong>{p.song.label}</strong><small>{room.members[p.singerMemberId]?.displayName}</small></div>{heart(p.song)}{Object.values(p.mics).some(m=>m.revocationPending) && <p role="status">Đang thu hồi mic, vui lòng chờ…</p>}<DuetControls room={room} uid={uid} turnId={p.performanceId} owner={p.singerMemberId} requests={p.requests} partners={p.partners} invite disabled={disabled || !!p.finishPending || Object.values(p.mics).some(m=>m.revocationPending)} command={command}/></div>}
  {host && room.queue.length>1 && <StageButton quiet disabled={disabled} onClick={shuffle}><Shuffle size={16}/>Trộn bài</StageButton>}
  {!room.queue.length ? <p className={styles.empty}>Chưa có bài trong hàng chờ.</p> : <ol className={styles.queueList}>{room.queue.map((q,index)=><li key={q.id}><span className={styles.queueNumber}>{index+1}</span><div className={styles.queueSong}><strong>{q.label}</strong><small>{room.members[q.addedBy]?.displayName || 'Thành viên'}{room.micBlocked[q.addedBy] ? ' · Đang chặn mic, chưa thể bắt đầu' : !room.members[q.addedBy]?.connected ? ' · Ngoại tuyến' : ''}</small><div className={styles.queueActions}>{q.addedBy===uid && q.id===first?.id && (!p || p.state==='ended') && <StageButton primary disabled={disabled} onClick={()=>select(q.id)}><Mic2 size={16}/>Lên hát</StageButton>}<DuetControls room={room} uid={uid} turnId={q.id} owner={q.addedBy} requests={q.requests} partners={q.partners} disabled={disabled} command={command}/><div className={styles.queueIcons}>{heart(q)}{host && <><StageButton quiet disabled={disabled || !index} onClick={()=>move(q.id,'up')} className={styles.iconAction} aria-label="Đưa bài lên"><ArrowUp size={16}/></StageButton><StageButton quiet disabled={disabled || index===room.queue.length-1} onClick={()=>move(q.id,'down')} className={styles.iconAction} aria-label="Đưa bài xuống"><ArrowDown size={16}/></StageButton></>}{(host || q.addedBy===uid) && <StageButton quiet disabled={disabled} onClick={()=>remove(q.id)} className={styles.iconAction} aria-label={'Xóa '+q.label}><Trash2 size={16}/></StageButton>}</div></div></div></li>)}</ol>}
 </section>}
 {panel==='people' && <section className={styles.members} aria-label="Bạn bè"><p className={styles.fine}>Người chọn bài điều khiển bài của mình. Chủ phòng điều khiển được mọi bài.</p><ul>{members.map(m=><li key={m.memberId}><span className={styles.avatar} data-online={m.connected} aria-hidden="true">{m.displayName.trim().slice(0,1).toUpperCase()}</span><div><strong>{m.displayName}{m.memberId===uid ? ' (bạn)' : ''}</strong><small>{m.host ? 'Chủ phòng · ' : ''}{room.banned[m.memberId] ? 'Đã bị chặn' : m.connected ? 'Trực tuyến' : 'Ngoại tuyến'}{room.micBlocked[m.memberId] ? ' · Mic bị chặn' : ''}{room.chatMuted[m.memberId] ? ' · Chat bị khóa' : ''}</small>{host && m.memberId!==uid && !m.host && !m.owner && <div className={styles.row}><StageButton disabled={disabled} onClick={()=>command('member:mic',{memberId:m.memberId,blocked:!room.micBlocked[m.memberId]})}>{room.micBlocked[m.memberId] ? 'Cho phép mic lại' : 'Chặn mic'}</StageButton><StageButton disabled={disabled} onClick={()=>command('member:chat',{memberId:m.memberId,blocked:!room.chatMuted[m.memberId]})}>{room.chatMuted[m.memberId] ? 'Mở lại chat' : 'Khóa chat'}</StageButton>{room.banned[m.memberId] ? <StageButton disabled={disabled} onClick={()=>command('member:ban',{memberId:m.memberId,blocked:false})}>Cho vào lại</StageButton> : <ConfirmButton disabled={disabled} confirm="Bấm lần nữa để chặn" onConfirm={()=>command('member:ban',{memberId:m.memberId,blocked:true})}>Chặn khỏi phòng</ConfirmButton>}</div>}</div></li>)}</ul></section>}</aside>
}
