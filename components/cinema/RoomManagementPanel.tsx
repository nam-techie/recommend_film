'use client'
import { useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import type { WatchPartyMember } from '@/lib/watch-party-types'
import type { ChangeGovernance, GovernanceAction, GovernanceInput, GovernanceSnapshot } from '@/lib/room-governance'

const labels: Record<GovernanceAction, string> = { cohost: 'Lưu quyền phó phòng', kick: 'Mời ra khỏi phòng', ban: 'Chặn khỏi phòng', unban: 'Bỏ chặn', mute: 'Khóa chat', unmute: 'Mở lại chat', revoke_mic: 'Thu hồi mic', restore_mic: 'Cho phép xin mic lại', guest: 'Cấp vé khách', revoke_guest: 'Thu hồi vé khách' }
const errors: Record<string, string> = {
  GOVERNANCE_CONFLICT: 'Phòng vừa thay đổi. Đã yêu cầu tải lại; kiểm tra trước khi lưu.',
  GUEST_LIMIT: 'Phòng đã dùng hết 2 lượt Guest Pass.',
  GUEST_ALREADY_ISSUED: 'Tài khoản này đã được cấp một lượt trong phòng; không thể cấp lại.',
  ULTRA_REQUIRED: 'Gói hiện tại của chủ phòng chưa cho phép thao tác này.',
  OWNER_ONLY: 'Thao tác này cần chủ sở hữu phòng.',
  TIMEOUT: 'Chưa có xác nhận. Hãy tải lại trước khi thử tiếp; thao tác có thể đã được lưu.',
  INVALID_TARGET: 'Thành viên này không còn phù hợp với thao tác. Hãy tải lại.',
}
export default function RoomManagementPanel({ snapshot, error, members, memberId, connected, onChange, onRetry }: {
  snapshot: GovernanceSnapshot | null; error: string; members: WatchPartyMember[]; memberId: string; connected: boolean; onChange: ChangeGovernance; onRetry: () => void
}) {
  const [target, setTarget] = useState(''), [playback, setPlayback] = useState(false), [moderation, setModeration] = useState(false)
  const [confirmation, setConfirmation] = useState<GovernanceInput | null>(null), [busy, setBusy] = useState(false), [message, setMessage] = useState('')
  const pending = useRef(false)
  const select = (id: string) => { setTarget(id); setConfirmation(null); setMessage(''); setPlayback(Boolean(snapshot?.members[id]?.coHostScopes.includes('playback'))); setModeration(Boolean(snapshot?.members[id]?.coHostScopes.includes('moderation'))) }
  const submit = async (input: GovernanceInput) => {
    if (pending.current) return
    pending.current = true; setBusy(true); setMessage('')
    try {
      const result = await onChange(input)
      setMessage(result.ok ? result.enforcementPending ? 'Đã lưu quyền; máy chủ đang thử lại việc ngắt kết nối/thu hồi mic.' : 'Đã lưu thay đổi.' : errors[result.code || ''] || 'Chưa lưu được. Hãy tải lại quyền phòng rồi thử lại.')
      if (result.ok) setConfirmation(null)
    } catch { setMessage('Chưa nhận được kết quả. Hãy tải lại quyền phòng.') }
    finally { pending.current = false; setBusy(false) }
  }
  const advanced = snapshot?.ownerPlan === 'ultra', info = snapshot?.members[target]
  const act = (action: GovernanceAction) => setConfirmation({ action, memberId: target, ...(action === 'cohost' ? { scopes: [...(playback ? ['playback' as const] : []), ...(moderation ? ['moderation' as const] : [])] } : {}) })
  return <section aria-label="Quản lý phòng" className="space-y-3 border-t border-white/10 pt-4">
    <h3 className="text-sm font-semibold">Quyền và khách mời</h3>
    {error && <p role="status" className="text-sm text-warn">{error}</p>}
    {!snapshot && !error && <p role="status" className="text-sm text-fg-secondary">Đang xác minh quyền phòng…</p>}
    {snapshot?.ownGuestExpiresAt && snapshot.ownGuestExpiresAt > Date.now() ? <p className="text-sm leading-6 text-accent-soft">Guest Pass đến {new Date(snapshot.ownGuestExpiresAt).toLocaleTimeString('vi-VN')}: ghế và nhân vật VIP, không mic; hạn mức xem vẫn giữ nguyên.</p> : null}
    {snapshot?.ownMuted && <p role="status" className="text-sm text-warn">Chat của bạn đang bị khóa trong phòng này.</p>}
    {snapshot?.ownMicRevoked && <p role="status" className="text-sm text-warn">Chủ phòng đã thu hồi quyền mở mic của bạn.</p>}
    {snapshot?.canModerate && <>
      <p className="text-sm leading-6 text-fg-secondary">{snapshot.owner ? 'Plus có thể mời thành viên ra. Ultra có thêm phó phòng, chặn, khóa chat và thu hồi mic.' : 'Bạn là phó phòng: quản lý được thành viên nhưng không đóng được phòng.'}</p>
      <label className="block text-sm">Thành viên<select className="mt-2 min-h-11 w-full rounded-lg border border-white/15 bg-surface-2 px-3 text-fg focus-visible:ring-2 focus-visible:ring-accent" value={target} disabled={busy || !connected} onChange={event => select(event.target.value)}>
        <option value="">Chọn thành viên</option>{members.filter(person => person.memberId !== memberId).map(person => <option key={person.memberId} value={person.memberId}>{person.displayName}{person.connected ? '' : ' · Đã rời'}</option>)}
      </select></label>
      {target && <div className="space-y-3">
        {snapshot.owner && advanced && <fieldset disabled={busy || !connected} className="space-y-1"><legend className="mb-1 text-sm font-medium">Phó phòng được làm gì</legend>
          <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={playback} onChange={event => setPlayback(event.target.checked)} />Điều khiển phim và chuyển tập</label>
          <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={moderation} onChange={event => setModeration(event.target.checked)} />Mời ra, khóa chat và thu hồi mic</label>
          <Button variant="outline" className="min-h-11" onClick={() => act('cohost')}>Lưu quyền phó phòng</Button>
          <p className="text-xs leading-5 text-fg-secondary">Bỏ chọn cả hai để thu hồi. Phó phòng không đóng phòng, đổi màu rạp, chặn người hay cấp vé khách được.</p>
        </fieldset>}
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" className="min-h-11" disabled={busy || !connected} onClick={() => act('kick')}>Mời ra</Button>
          {advanced && <>
            {snapshot.owner && <Button variant="outline" className="min-h-11" disabled={busy || !connected} onClick={() => act('ban')}>Chặn</Button>}
            <Button variant="outline" className="min-h-11" disabled={busy || !connected} onClick={() => act(info?.muted ? 'unmute' : 'mute')}>{info?.muted ? 'Mở chat' : 'Khóa chat'}</Button>
            <Button variant="outline" className="min-h-11" disabled={busy || !connected} onClick={() => act(info?.micRevoked ? 'restore_mic' : 'revoke_mic')}>{info?.micRevoked ? 'Cho phép xin mic' : 'Thu hồi mic'}</Button>
          </>}
        </div>
        {snapshot.owner && advanced && <div className="space-y-2">
          <p className="text-sm leading-6 text-fg-secondary">Còn {snapshot.remainingPasses ?? 0}/2 Guest Pass. Mỗi tài khoản một lượt, tối đa 2 giờ hoặc đến khi phòng đóng. Thu hồi không hoàn lượt. Ghế VIP vẫn cần còn trống.</p>
          <Button variant="outline" className="min-h-11" disabled={busy || !connected || (!(info?.guestExpiresAt && info.guestExpiresAt > Date.now()) && !snapshot.remainingPasses)} onClick={() => act(info?.guestExpiresAt && info.guestExpiresAt > Date.now() ? 'revoke_guest' : 'guest')}>{info?.guestExpiresAt && info.guestExpiresAt > Date.now() ? 'Thu hồi Guest Pass' : 'Cấp Guest Pass'}</Button>
        </div>}
      </div>}
      {confirmation && <div className="space-y-2 rounded-lg bg-surface-2 p-3">
        <p className="text-sm leading-6">Xác nhận {labels[confirmation.action].toLocaleLowerCase('vi-VN')} cho {members.find(person => person.memberId === confirmation.memberId)?.displayName || 'thành viên'}?</p>
        <div className="flex gap-2"><Button className="min-h-11" disabled={busy || !connected} onClick={() => void submit(confirmation)}>{busy ? 'Đang lưu…' : 'Xác nhận'}</Button><Button variant="ghost" className="min-h-11" disabled={busy} onClick={() => setConfirmation(null)}>Hủy</Button></div>
      </div>}
    </>}
    {snapshot?.owner && advanced && <>
      {!!snapshot.bans?.length && <div className="space-y-2"><h4 className="text-sm font-medium">Đã chặn</h4>{snapshot.bans.map(person => <div key={person.memberId} className="flex items-center justify-between gap-2 text-sm"><span className="truncate">{person.displayName}</span><Button variant="ghost" className="min-h-11 shrink-0" disabled={busy || !connected} onClick={() => void submit({ action: 'unban', memberId: person.memberId })}>Bỏ chặn</Button></div>)}</div>}
      <details><summary className="min-h-11 cursor-pointer py-3 text-sm">Nhật ký quản lý gần đây</summary><ol className="max-h-56 space-y-2 overflow-y-auto text-xs leading-5 text-fg-secondary">{[...(snapshot.audit || [])].reverse().map((entry, index) => <li key={index}>{new Date(entry.at).toLocaleString('vi-VN')} · {labels[entry.action]} · {members.find(person => person.memberId === entry.targetMemberId)?.displayName || 'Thành viên đã rời'}</li>)}</ol>{!snapshot.audit?.length && <p className="text-sm text-fg-secondary">Chưa có thao tác quản lý.</p>}</details>
    </>}
    {message && <p role="status" className="text-sm leading-6 text-fg-secondary">{message}</p>}
    <Button variant="ghost" className="min-h-11" disabled={busy || !connected} onClick={onRetry}>Tải lại quyền phòng</Button>
  </section>
}
