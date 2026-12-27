'use client'
import Link from '@/components/AppLink'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import type { NightView } from '@/lib/movie-night'
import type { NightApi } from './useNightApi'
import type { NightAction } from './MovieNightPage'
import { nightInputClass } from './MovieNightHub'
export function NightPlanning({ api, night, busy, act }: { api: NightApi; night: NightView; busy: boolean; act: NightAction }) {
  const [slug, setSlug] = useState(''), [target, setTarget] = useState(''), [name, setName] = useState(night.name)
  const [friends, setFriends] = useState<{ uid: string; name: string }[]>([]), [error, setError] = useState(''), [retry, setRetry] = useState(0)
  const [kick, setKick] = useState<{ uid: string; name: string } | null>(null), [remove, setRemove] = useState<string | null>(null)
  useEffect(() => {
    if (!night.isOwner) return
    let active = true
    void api<{ friends: { uid: string; name: string }[]; truncated: boolean }>('/friends').then(result => {
      if (active) { setFriends(result.friends); setError(result.truncated ? 'Đang hiển thị 100 bạn đầu tiên.' : '') }
    }).catch(reason => { if (active) setError(reason.message) })
    return () => { active = false }
  }, [api, night.isOwner, retry])
  const disabled = busy || night.locked
  return <div className="space-y-7">
    {night.isOwner && <section className="space-y-5 border-t border-white/10 pt-6">
      <h2 className="text-xl font-semibold">Mời bạn bè</h2>
      <p className="text-sm leading-6 text-fg-secondary">Giới hạn {night.memberLimit} người tính cả chủ nhóm và lời mời còn hiệu lực. Người nhận có thể từ chối; không tự thêm vào nhóm.</p>
      {error && <p className="text-sm text-warn">{error} <button type="button" className="min-h-11 underline" onClick={() => setRetry(n => n + 1)}>Tải lại bạn bè</button></p>}
      <form onSubmit={event => { event.preventDefault(); void act('invite', { targetUid: target }).then(ok => { if (ok) setTarget('') }) }} className="flex flex-wrap items-end gap-3">
        <label className="min-w-0 flex-1 text-sm font-medium">Chọn bạn<select className={nightInputClass} value={target} onChange={event => setTarget(event.target.value)} disabled={disabled}><option value="">Chọn một người bạn</option>{friends.filter(friend => !night.members.some(member => member.uid === friend.uid)).map(friend => <option key={friend.uid} value={friend.uid}>{friend.name}</option>)}</select></label>
        <Button className="min-h-11" disabled={disabled || !target}>Gửi lời mời</Button>
      </form>
      {night.invited.length > 0 && <ul className="space-y-2 text-sm text-fg-secondary">{night.invited.map(member => <li key={member.uid} className="flex items-center justify-between gap-3"><span className="break-words">{member.name} · chưa chấp nhận</span><Button className="min-h-11 shrink-0" variant="ghost" disabled={disabled} onClick={() => setKick(member)}>Thu hồi lời mời</Button></li>)}</ul>}
      {night.members.filter(member => member.uid !== night.ownerUid).map(member => <div key={member.uid} className="flex items-center justify-between gap-3 text-sm"><span className="break-words text-fg-secondary">{member.name} · đã tham gia</span><Button variant="ghost" className="min-h-11 shrink-0" disabled={disabled} onClick={() => setKick(member)}>Gỡ khỏi nhóm</Button></div>)}
      {kick && <div role="group" aria-label="Xác nhận gỡ thành viên" className="space-y-3"><p className="text-sm text-fg-secondary">Gỡ {kick.name} cùng phiếu của họ khỏi nhóm này?</p><div className="flex gap-2"><Button disabled={disabled} className="min-h-11" onClick={() => void act('kick', { targetUid: kick.uid }).then(ok => { if (ok) setKick(null) })}>Xác nhận gỡ</Button><Button disabled={busy} variant="outline" className="min-h-11" onClick={() => setKick(null)}>Hủy</Button></div></div>}
    </section>}
    <section className="border-t border-white/10 pt-6"><h2 className="text-xl font-semibold">Phim đề xuất · {night.candidates.length}/20</h2>
      <p className="mt-3 text-sm leading-6 text-fg-secondary">Mọi thành viên có thể đề xuất. Khi bắt đầu bình chọn, danh sách phim sẽ được khóa cho vòng đó.</p>
      <form onSubmit={event => { event.preventDefault(); void act('add', { slug: slug.trim() }).then(ok => { if (ok) setSlug('') }) }} className="mt-4 flex flex-wrap items-end gap-3">
        <label className="min-w-0 flex-1 text-sm font-medium">Dán link phim hoặc phần cuối của link<input className={nightInputClass} value={slug} maxLength={200} placeholder="Ví dụ: interstellar" disabled={disabled} onChange={event => setSlug(event.target.value)} /></label><Button className="min-h-11" disabled={disabled || !slug.trim() || night.candidates.length >= 20}>Thêm phim</Button>
      </form><Link href="/search" className="mt-2 inline-flex min-h-11 items-center text-sm text-accent-soft underline underline-offset-4">Tìm phim trong catalog</Link>
      {!night.candidates.length && <p className="mt-4 text-sm text-fg-secondary">Chưa có đề xuất. Thêm một vài phim để cả nhóm chọn.</p>}
      <ul className="mt-3 divide-y divide-white/10">{night.candidates.map(movie => <li key={movie.slug} className="flex items-center justify-between gap-3 py-3"><Link href={'/movie/' + movie.slug} className="min-w-0 break-words py-2 text-sm text-accent-soft underline underline-offset-4">{movie.title}</Link>{night.isOwner && <Button variant="ghost" className="min-h-11 shrink-0" disabled={disabled} onClick={() => setRemove(movie.slug)}>Bỏ đề xuất</Button>}</li>)}</ul>
      {remove && <div className="mt-3 space-y-2" role="group" aria-label="Xác nhận bỏ phim"><p className="text-sm text-fg-secondary">Bỏ phim này khỏi đề xuất của nhóm? Thư viện riêng không thay đổi.</p><Button className="min-h-11" disabled={disabled} onClick={() => void act('remove', { slug: remove }).then(ok => { if (ok) setRemove(null) })}>Xác nhận bỏ</Button><Button variant="ghost" className="min-h-11" onClick={() => setRemove(null)}>Giữ phim</Button></div>}
      {night.isOwner && <Button className="mt-5 min-h-11" disabled={disabled || !night.candidates.length} onClick={() => void act('open')}>Khóa danh sách và bắt đầu bình chọn</Button>}
    </section>
    {night.isOwner && <form onSubmit={event => { event.preventDefault(); void act('rename', { name }) }} className="border-t border-white/10 pt-5"><label className="block text-sm font-medium">Đổi tên nhóm<input value={name} onChange={event => setName(event.target.value)} maxLength={80} required disabled={disabled} className={nightInputClass} /></label><Button className="mt-3 min-h-11" variant="outline" disabled={disabled || !name.trim()}>Lưu tên nhóm</Button></form>}
  </div>
}
