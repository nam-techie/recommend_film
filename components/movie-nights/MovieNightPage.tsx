'use client'
import Link from '@/components/AppLink'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import type { User } from 'firebase/auth'
import { useAuth } from '@/components/auth/AuthProvider'
import { useEntitlement } from '@/hooks/useEntitlement'
import { Button } from '@/components/ui/button'
import { NIGHT_PHASE_LABELS, type NightView } from '@/lib/movie-night'
import { useNightApi, NightRequestError } from './useNightApi'
import { NightPlanning } from './NightPlanning'
import { NightVoting } from './NightVoting'
import { NightSchedulePanel } from './NightSchedulePanel'
import { WinnerWatchParty } from './WinnerWatchParty'
export type NightAction = (action: string, values?: Record<string, unknown>) => Promise<boolean>
export function MovieNightPage({ ownerUid, id }: { ownerUid: string; id: string }) {
  const { user, loading } = useAuth(), { entitlement } = useEntitlement()
  return <div className="page-shell py-8 lg:py-12"><Link href="/movie-nights" className="inline-flex min-h-11 items-center text-sm text-fg-secondary underline underline-offset-4">Tất cả nhóm phim</Link>
    {loading ? <p role="status" className="mt-6">Đang tải tài khoản…</p> : user ? <NightRequest key={user.uid + ':' + (entitlement?.uid === user.uid ? entitlement.plan : 'normal') + ':' + ownerUid + ':' + id} user={user} owner={ownerUid} id={id} />
      : <div className="mt-6 rounded-lg border border-border bg-surface-1 px-6 py-14 text-center"><h1 className="text-title-1 text-fg">Bạn được mời vào một nhóm phim</h1><p className="mx-auto mt-2 max-w-md text-sm leading-6 text-fg-secondary">Đăng nhập để xem nhóm đang chọn phim gì và bình chọn cùng.</p><Button asChild variant="play" className="mt-5 h-11 rounded-full px-6"><Link href={'/login?returnUrl=' + encodeURIComponent('/movie-nights/' + ownerUid + '/' + id)}>Đăng nhập</Link></Button></div>}
  </div>
}
function NightRequest({ user, owner, id }: { user: Pick<User, 'uid' | 'getIdToken'>; owner: string; id: string }) {
  const api = useNightApi(user), router = useRouter(), path = '/' + encodeURIComponent(owner) + '/' + encodeURIComponent(id)
  const [night, setNight] = useState<NightView | null>(null), [error, setError] = useState(''), [warning, setWarning] = useState('')
  const [busy, setBusy] = useState(false), [confirmation, setConfirmation] = useState<{ action: string; text: string } | null>(null)
  const sequence = useRef(0), pending = useRef(false), current = useRef<NightView | null>(null)
  const load = useCallback(async () => {
    if (pending.current) return
    const ticket = ++sequence.current
    try {
      const result = await api<{ night: NightView }>(path)
      if (ticket === sequence.current) { setNight(result.night); current.current = result.night; setError('') }
    } catch (reason) {
      if (ticket !== sequence.current) return
      if (reason instanceof NightRequestError && [401, 403, 404].includes(reason.status)) { setNight(null); current.current = null }
      setError(reason instanceof Error ? reason.message : 'Chưa tải được nhóm. Dữ liệu đang hiển thị có thể đã cũ.')
    }
  }, [api, path])
  useEffect(() => {
    void load()
    const refresh = () => { if (!document.hidden) void load() }
    const timer = window.setInterval(refresh, 30000)
    window.addEventListener('focus', refresh)
    return () => { sequence.current++; window.clearInterval(timer); window.removeEventListener('focus', refresh) }
  }, [load])
  const act: NightAction = async (action, values = {}) => {
    if (pending.current || !current.current) return false
    pending.current = true; sequence.current++; setBusy(true); setError(''); setWarning('')
    try {
      const result = await api<{ night?: NightView; left?: boolean; warning?: string | null }>(path, { action, revision: current.current.revision, ...values })
      if (result.warning) setWarning(result.warning)
      if (result.left) { router.push('/movie-nights'); return true }
      if (result.night) { current.current = result.night; setNight(result.night) }
      setConfirmation(null)
      return true
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Chưa lưu được thao tác.')
      // Refresh after a revision conflict without replaying the user's mutation.
      if (reason instanceof NightRequestError && reason.status === 409) {
        try { const value = await api<{ night: NightView }>(path); current.current = value.night; setNight(value.night) } catch {}
      } else if (reason instanceof NightRequestError && [401, 403, 404].includes(reason.status)) { current.current = null; setNight(null) }
      return false
    } finally { pending.current = false; setBusy(false) }
  }
  return <div className="mt-5">
    {!night && error && <h1 className="text-title-1 mb-2 text-fg">Chưa mở được nhóm này</h1>}
    {error && <p role="alert" className="mb-4 text-sm leading-6 text-warn">{error} {night && 'Thông tin đang hiển thị có thể đã cũ.'}</p>}
    {warning && <p role="status" className="mb-4 text-sm leading-6 text-warn">{warning}</p>}
    <Button variant="outline" className="min-h-11" disabled={busy} onClick={() => void load()}>Tải lại nhóm</Button>
    {!night && !error && <p role="status" className="mt-5 text-sm text-fg-secondary">Đang tải nhóm phim…</p>}
    {night && <div className="mt-6 space-y-7">
      <header><h1 className="text-title-1 break-words text-fg">{night.name}</h1><p className="mt-3 text-sm leading-6 text-fg-secondary">{night.ownerName} · {night.kind === 'shared' ? 'Danh sách chung' : 'Buổi xem phim'} · {NIGHT_PHASE_LABELS[night.phase]}</p>
        <p className="mt-2 text-sm leading-6 text-fg-muted">{night.status === 'joined' ? night.members.length + ' thành viên · thành viên thấy tổng phiếu, không thấy lịch sử xem riêng của nhau.' : 'Lời mời có hiệu lực 7 ngày. Chấp nhận để xem phim đề xuất và tham gia bình chọn.'}</p></header>
      {night.locked && <p className="text-sm leading-6 text-warn">Chủ nhóm chưa có Plus/Ultra hiện hành nên nhóm tạm ngưng thao tác. Dữ liệu được giữ; bạn vẫn có thể rời nhóm.{night.isOwner && <> <Link href="/pricing" className="underline underline-offset-4">Xem các gói</Link></>}</p>}
      {night.status === 'invited' ? <div className="flex flex-wrap gap-3"><Button className="min-h-11" disabled={busy || night.locked || night.phase !== 'planning'} onClick={() => void act('join')}>Chấp nhận lời mời</Button><Button className="min-h-11" variant="outline" disabled={busy} onClick={() => void act('decline')}>Từ chối lời mời</Button>{night.phase !== 'planning' && <p className="w-full text-sm text-fg-secondary">Chủ nhóm cần mở lại bước chọn phim trước khi nhận thêm thành viên.</p>}</div> : <>
        {night.phase === 'planning' && <NightPlanning api={api} night={night} busy={busy} act={act} />}
        {(night.phase === 'voting' || night.phase === 'selected' || night.phase === 'archived') && <NightVoting night={night} busy={busy} act={act} />}
        {(night.phase === 'selected' || night.schedule) && <NightSchedulePanel night={night} busy={busy} act={act} />}
        {night.phase === 'selected' && night.winner && night.isOwner && (!night.schedule || night.schedule.status !== 'scheduled') && <WinnerWatchParty slug={night.winner} locked={night.locked} />}
        <section className="border-t border-white/10 pt-5"><h2 className="text-lg font-semibold">Thành viên</h2><ul className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm text-fg-secondary">{night.members.map(member => <li key={member.uid}>{member.name}{member.uid === night.ownerUid ? ' · chủ nhóm' : ''}</li>)}</ul></section>
        <div className="flex flex-wrap gap-2">
          {night.isOwner ? <>
            {night.phase === 'voting' || night.phase === 'selected' ? <Button variant="outline" className="min-h-11" disabled={busy || night.locked} onClick={() => setConfirmation({ action: 'reopen', text: 'Mở lại bước chọn phim? Toàn bộ phiếu và kết quả vòng hiện tại sẽ được đặt lại.' })}>Mở lại chọn phim</Button> : null}
            {night.phase !== 'archived' && <Button variant="outline" className="min-h-11" disabled={busy} onClick={() => setConfirmation({ action: 'archive', text: 'Lưu trữ nhóm? Thành viên vẫn đọc được, nhưng nhóm sẽ ngừng nhận chỉnh sửa và bình chọn.' })}>Lưu trữ nhóm</Button>}
            <Button variant="ghost" className="min-h-11" disabled={busy} onClick={() => setConfirmation({ action: 'delete', text: 'Xóa vĩnh viễn nhóm, danh sách đề xuất và phiếu của nhóm này? Tài khoản/thư viện riêng của các thành viên không bị xóa.' })}>Xóa nhóm</Button>
          </> : <Button variant="outline" className="min-h-11" disabled={busy} onClick={() => setConfirmation({ action: 'leave', text: 'Rời nhóm và gỡ phiếu của bạn? Bạn cần lời mời mới để tham gia lại.' })}>Rời nhóm</Button>}
        </div>
        {confirmation && <div role="group" aria-label="Xác nhận thao tác nhóm" className="space-y-3 border-t border-white/10 pt-4"><p className="text-sm leading-6 text-fg-secondary">{confirmation.text}</p><div className="flex gap-2"><Button className="min-h-11" disabled={busy} onClick={() => void act(confirmation.action)}>Xác nhận</Button><Button variant="outline" className="min-h-11" disabled={busy} onClick={() => setConfirmation(null)}>Hủy</Button></div></div>}
      </>}
    </div>}
  </div>
}
