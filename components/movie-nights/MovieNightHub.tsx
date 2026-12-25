'use client'
import Link from '@/components/AppLink'
import { MonetizationLink } from '@/components/monetization/MonetizationLink'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { User } from 'firebase/auth'
import { useRouter } from 'next/navigation'
import { RefreshCw } from 'lucide-react'
import { AuthDialog } from '@/components/auth/AuthDialog'
import { PageHeader } from '@/components/ui/PageHeader'
import { cn } from '@/lib/utils'
import { useAuth } from '@/components/auth/AuthProvider'
import { useEntitlement } from '@/hooks/useEntitlement'
import { Button } from '@/components/ui/button'
import { NIGHT_PHASE_LABELS, type NightIndexItem, type NightView } from '@/lib/movie-night'
import { useNightApi } from './useNightApi'
export const nightInputClass = 'mt-2 min-h-11 w-full rounded-lg border border-white/15 bg-surface-2 px-3 py-2 text-sm text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent'
export function MovieNightHub() {
  const { user, loading } = useAuth(), { entitlement } = useEntitlement()
  return (
    <div className="page-shell py-8 lg:py-12">
      <PageHeader title="Nhóm phim" description="Rủ bạn bè cùng đề xuất và bình chọn, chốt được phim thì mở phòng xem luôn. Chỉ người trong nhóm xem được." />
      {loading ? <p role="status" className="text-sm text-fg-secondary">Đang tải tài khoản…</p> : user ? <HubRequest key={user.uid + ':' + (entitlement?.uid === user.uid ? entitlement.plan : 'normal')} user={user} /> : (
        <div className="rounded-lg border border-border bg-surface-1 px-6 py-16 text-center">
          <h2 className="text-title-2 text-fg">Tối nay xem gì? Để cả nhóm chọn</h2>
          <p className="mt-2 text-sm text-fg-secondary">Đăng nhập để tạo nhóm hoặc nhận lời mời của bạn bè.</p>
          <div className="mt-6"><AuthDialog reason="Đăng nhập để vào nhóm phim."><Button variant="play" className="h-11 rounded-full px-6">Đăng nhập</Button></AuthDialog></div>
        </div>
      )}
    </div>
  )
}
type Index = { items: NightIndexItem[]; canHost: boolean; memberLimit: number; recentOnly: boolean; unavailable: number }
function HubRequest({ user }: { user: Pick<User, 'uid' | 'getIdToken'> }) {
  const api = useNightApi(user), router = useRouter()
  const [data, setData] = useState<Index | null>(null), [error, setError] = useState('')
  const [name, setName] = useState(''), [kind, setKind] = useState<'night' | 'shared'>('night'), [busy, setBusy] = useState(false)
  const requestId = useRef<string | null>(null)
  const refresh = useCallback(async () => { setError(''); try { setData(await api<Index>('')); setError('') } catch (error) { setError(error instanceof Error ? error.message : 'Chưa tải được nhóm.') } }, [api])
  useEffect(() => { void refresh() }, [refresh])
  async function create(event: React.FormEvent) {
    event.preventDefault(); if (busy) return
    setBusy(true); setError(''); requestId.current ||= crypto.randomUUID()
    try { const result = await api<{ night: NightView }>('', { id: requestId.current, name, kind }); router.push('/movie-nights/' + encodeURIComponent(result.night.ownerUid) + '/' + result.night.id) }
    catch (error) { setError(error instanceof Error ? error.message : 'Chưa tạo được nhóm.'); setBusy(false) }
  }
  return (
    <div className="grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <section>
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-title-2 text-fg">Nhóm của bạn</h2>
          <Button variant="ghost" className="h-11 text-fg-secondary" onClick={() => void refresh()} disabled={busy}><RefreshCw className="h-4 w-4" aria-hidden />Tải lại</Button>
        </div>
        {error && <p role="alert" className="mb-4 rounded-lg border border-warn/30 bg-warn/10 px-4 py-3 text-sm text-fg-secondary">{error}</p>}
        {!data && !error && <p role="status" className="text-sm text-fg-secondary">Đang tải các nhóm của bạn…</p>}
        {data && data.unavailable > 0 && <p className="mb-4 text-sm text-warn">Vài nhóm chưa tải được. Bấm Tải lại để thử lần nữa.</p>}
        {data && !data.items.length && <div className="rounded-lg border border-border bg-surface-1 px-6 py-12 text-center"><h3 className="font-semibold text-fg">Chưa có nhóm nào</h3><p className="mt-1 text-sm text-fg-secondary">{data.canHost ? 'Tạo nhóm đầu tiên ở khung bên cạnh.' : 'Khi bạn bè mời, nhóm sẽ hiện ở đây.'}</p></div>}
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {data?.items.map((item) => (
            <li key={item.ownerUid + ':' + item.id}>
              <Link href={'/movie-nights/' + encodeURIComponent(item.ownerUid) + '/' + item.id} className={cn('block h-full rounded-lg border bg-surface-1 p-4 transition-colors hover:border-accent/50', item.status === 'invited' ? 'border-accent/50' : 'border-border')}>
                <span className="block break-words font-semibold text-fg">{item.name}</span>
                <span className={cn('mt-1 block text-sm', item.status === 'invited' ? 'font-semibold text-accent-soft' : 'text-fg-secondary')}>{item.status === 'invited' ? 'Đang chờ bạn đồng ý' : NIGHT_PHASE_LABELS[item.phase]}</span>
                <span className="mt-1 block text-sm text-fg-muted">Chủ nhóm: {item.ownerName}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {data && <aside className="h-fit rounded-lg border border-border bg-surface-1 p-5">
        <h2 className="font-semibold text-fg">Tạo nhóm mới</h2>
        {data.canHost ? (
          <form onSubmit={create} className="mt-4 space-y-4">
            <label className="block text-sm font-medium">Tên nhóm<input className={nightInputClass} value={name} placeholder="Tối thứ Bảy" onChange={(event) => { setName(event.target.value); requestId.current = null }} required maxLength={80} disabled={busy} /></label>
            <label className="block text-sm font-medium">Dùng để làm gì<select className={nightInputClass} value={kind} disabled={busy} onChange={(event) => { setKind(event.target.value as 'night' | 'shared'); requestId.current = null }}><option value="night">Chốt một phim cho buổi xem</option><option value="shared">Gom danh sách phim chung</option></select></label>
            <Button className="h-11 w-full" disabled={busy || !name.trim()}>{busy ? 'Đang tạo…' : 'Tạo nhóm'}</Button>
            <p className="text-sm text-fg-muted">Tối đa {data.memberLimit} người.</p>
          </form>
        ) : <p className="mt-2 text-sm leading-6 text-fg-secondary">Bạn vẫn vào nhóm của người khác và bình chọn được. Muốn tự tạo nhóm thì cần <MonetizationLink context="movie_night" locked href="/pricing" className="text-accent-soft underline underline-offset-4">Plus hoặc Ultra</MonetizationLink>.</p>}
      </aside>}
    </div>
  )
}
