'use client'
import Link from '@/components/AppLink'
import { MonetizationLink } from '@/components/monetization/MonetizationLink'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { User } from 'firebase/auth'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/components/auth/AuthProvider'
import { useEntitlement } from '@/hooks/useEntitlement'
import { Button } from '@/components/ui/button'
import { NIGHT_PHASE_LABELS, type NightIndexItem, type NightView } from '@/lib/movie-night'
import { useNightApi } from './useNightApi'
export const nightInputClass = 'mt-2 min-h-11 w-full rounded-lg border border-white/15 bg-surface-2 px-3 py-2 text-sm text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent'
export function MovieNightHub() {
  const { user, loading } = useAuth(), { entitlement } = useEntitlement()
  return <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
    <h1 className="text-3xl font-semibold">Chọn phim cùng nhau</h1><p className="mt-4 max-w-2xl text-base leading-7 text-fg-secondary">Tạo Movie Night hoặc danh sách chung, mời bạn bè chọn phim rồi vào Watch Party. Chỉ thành viên đã chấp nhận lời mời xem được danh sách và kết quả.</p>
    {loading ? <p role="status" className="mt-6">Đang tải tài khoản…</p> : user ? <HubRequest key={user.uid + ':' + (entitlement?.uid === user.uid ? entitlement.plan : 'normal')} user={user} />
      : <Link href="/login?returnUrl=/movie-nights" className="mt-6 inline-flex min-h-11 items-center text-accent-soft underline underline-offset-4">Đăng nhập để tham gia nhóm phim</Link>}
  </main>
}
type Index = { items: NightIndexItem[]; canHost: boolean; memberLimit: number; recentOnly: boolean; unavailable: number }
function HubRequest({ user }: { user: Pick<User, 'uid' | 'getIdToken'> }) {
  const api = useNightApi(user), router = useRouter()
  const [data, setData] = useState<Index | null>(null), [error, setError] = useState('')
  const [name, setName] = useState(''), [kind, setKind] = useState<'night' | 'shared'>('night'), [busy, setBusy] = useState(false)
  const requestId = useRef<string | null>(null)
  const refresh = useCallback(async () => { setError(''); try { setData(await api<Index>('')) } catch (error) { setError(error instanceof Error ? error.message : 'Chưa tải được nhóm.') } }, [api])
  useEffect(() => { void refresh(); const focus = () => void refresh(); window.addEventListener('focus', focus); return () => window.removeEventListener('focus', focus) }, [refresh])
  async function create(event: React.FormEvent) {
    event.preventDefault(); if (busy) return
    setBusy(true); setError(''); requestId.current ||= crypto.randomUUID()
    try { const result = await api<{ night: NightView }>('', { id: requestId.current, name, kind }); router.push('/movie-nights/' + encodeURIComponent(result.night.ownerUid) + '/' + result.night.id) }
    catch (error) { setError(error instanceof Error ? error.message : 'Chưa tạo được nhóm.'); setBusy(false) }
  }
  return <div className="mt-8">
    {error && <p role="alert" className="mb-4 text-sm text-warn">{error}</p>}
    {!data && !error && <p role="status" className="text-sm text-fg-secondary">Đang tải các nhóm của bạn…</p>}
    <Button variant="outline" className="min-h-11" onClick={() => void refresh()} disabled={busy}>Tải lại nhóm</Button>
    {data?.canHost ? <form onSubmit={create} className="my-6 space-y-4 border-y border-white/10 py-6">
      <h2 className="text-xl font-semibold">Tạo nhóm riêng</h2>
      <label className="block text-sm font-medium">Tên nhóm<input className={nightInputClass} value={name} onChange={event => { setName(event.target.value); requestId.current = null }} required maxLength={80} disabled={busy} /></label>
      <label className="block text-sm font-medium">Mục đích<select className={nightInputClass} value={kind} disabled={busy} onChange={event => { setKind(event.target.value as 'night' | 'shared'); requestId.current = null }}><option value="night">Movie Night · chọn phim cho buổi xem</option><option value="shared">Danh sách chung · cùng đề xuất và bình chọn</option></select></label>
      <p className="text-xs leading-5 text-fg-muted">Tối đa {data.memberLimit} thành viên theo gói hiện tại; 20 nhóm/chủ nhóm và 20 phim/vòng. Không gửi email tự động.</p>
      <Button className="min-h-11" disabled={busy || !name.trim()}>{busy ? 'Đang tạo…' : 'Tạo nhóm và chọn phim'}</Button>
    </form> : data && <p className="my-6 text-sm leading-6 text-fg-secondary">CinePass vẫn nhận lời mời và bình chọn miễn phí. <MonetizationLink context="movie_night" locked href="/pricing" className="text-accent-soft underline underline-offset-4">Plus/Ultra</MonetizationLink> có thể tạo Movie Night và danh sách chung.</p>}
    {data && <><h2 className="mt-8 text-xl font-semibold">Nhóm và lời mời của bạn</h2>
      {data.recentOnly && <p className="mt-2 text-xs text-fg-muted">Đang hiển thị 50 liên kết tham gia gần nhất; lời mời cũ còn có thể mở từ hộp thông báo.</p>}
      {data.unavailable > 0 && <p className="mt-3 text-sm text-warn">Một số nhóm chưa tải được. Tải lại để thử lại.</p>}
      {!data.items.length && <p className="mt-4 text-sm text-fg-secondary">Chưa có nhóm hoặc lời mời đang hiệu lực.</p>}
      <ul className="mt-4 divide-y divide-white/10">{data.items.map(item => <li key={item.ownerUid + ':' + item.id}><Link href={'/movie-nights/' + encodeURIComponent(item.ownerUid) + '/' + item.id} className="block py-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"><span className="block break-words font-semibold text-fg">{item.name}</span><span className="mt-2 block text-sm text-fg-secondary">{item.ownerName} · {item.status === 'invited' ? 'Đang chờ bạn chấp nhận' : NIGHT_PHASE_LABELS[item.phase]}</span></Link></li>)}</ul>
    </>}
  </div>
}
