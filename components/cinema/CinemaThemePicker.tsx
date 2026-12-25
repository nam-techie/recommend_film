'use client'
import Link from '@/components/AppLink'
import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { CINEMA_THEME_IDS, getCinemaTheme, type CinemaThemeId, type CinemaThemeSnapshot, type ChangeCinemaTheme } from '@/lib/cinema-themes'

const errors: Record<string, string> = {
  DISCONNECTED: 'Chờ phòng kết nối lại để đổi theme.',
  OWNER_ONLY: 'Chỉ người tạo phòng được đổi theme; quyền điều khiển phim không thay thế quyền sở hữu.',
  THEME_LOCKED: 'Gói hiện tại của chủ phòng chưa cho phép theme này.',
  THEME_CONFLICT: 'Theme vừa được đổi từ thiết bị khác. Xem lựa chọn mới rồi áp dụng lại nếu cần.',
  TIMEOUT: 'Chưa nhận được xác nhận; theme có thể đã đổi. Hãy tải lại trước khi gửi lại.',
  RATE_LIMITED: 'Bạn đổi theme hơi nhanh. Hãy đợi một chút.',
}
export default function CinemaThemePicker({ snapshot, error, owner, connected, onChange, onRetry }: {
  snapshot: CinemaThemeSnapshot | null; error: string | null; owner: boolean; connected: boolean; onChange: ChangeCinemaTheme; onRetry: () => void
}) {
  const [selected, setSelected] = useState<CinemaThemeId>('default'), [busy, setBusy] = useState(false), [message, setMessage] = useState('')
  const pending = useRef(false)
  useEffect(() => { if (snapshot) setSelected(snapshot.selectedThemeId) }, [snapshot?.selectedThemeId, snapshot?.revision])
  const allowed = snapshot?.availableThemes || []
  const apply = async () => {
    if (pending.current || !snapshot || !connected) return
    pending.current = true; setBusy(true); setMessage('')
    try {
      const result = await onChange(selected, snapshot.revision)
      setMessage(result.ok ? 'Đã áp dụng theme cho phòng.' : errors[result.code || ''] || 'Chưa đổi được theme. Hãy tải lại rồi thử lại.')
    } catch { setMessage('Chưa đổi được theme. Hãy tải lại rồi thử lại.') }
    finally { pending.current = false; setBusy(false) }
  }
  return <section className="space-y-3 border-t border-white/10 pt-4" aria-label="Theme rạp phim">
    <h3 className="text-sm font-semibold">Theme rạp · {getCinemaTheme(snapshot?.themeId).name}</h3>
    {error && <p role="status" className="text-sm leading-6 text-warn">{error}</p>}
    {!snapshot && !error && <p role="status" className="text-sm text-fg-secondary">Đang tải theme từ máy chủ…</p>}
    {snapshot && snapshot.themeId !== snapshot.selectedThemeId && <p className="text-sm leading-6 text-fg-secondary">Lựa chọn {getCinemaTheme(snapshot.selectedThemeId).name} đang được giữ, nhưng gói hiện tại của chủ phòng chỉ cho phép hiển thị Default.</p>}
    {owner ? <>
      <label className="block text-sm font-medium">Không gian rạp<select value={selected} disabled={busy || !connected || !snapshot} onChange={event => { setSelected(event.target.value as CinemaThemeId); setMessage('') }}
        className="mt-2 min-h-11 w-full rounded-lg border border-white/15 bg-surface-2 px-3 py-2 text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
        {CINEMA_THEME_IDS.map(id => <option key={id} value={id} disabled={!allowed.includes(id)}>{getCinemaTheme(id).name}{!allowed.includes(id) ? ' · ' + (['classic', 'midnight'].includes(id) ? 'Plus/Ultra' : id === 'default' ? 'Đang tải' : 'Ultra') : ''}</option>)}
      </select></label>
      <p className="text-sm leading-6 text-fg-secondary">{getCinemaTheme(selected).description} Theme đổi màu/vật liệu và ánh sáng; giữ nguyên ghế, quyền VIP và phim đang phát.</p>
      <Button type="button" className="min-h-11" disabled={busy || !connected || !snapshot || !allowed.includes(selected) || selected === snapshot.selectedThemeId} onClick={() => void apply()}>{busy ? 'Đang áp dụng…' : 'Áp dụng cho phòng'}</Button>
      {snapshot && allowed.length < CINEMA_THEME_IDS.length && <Link href="/pricing" className="block py-3 text-sm text-accent-soft underline underline-offset-4">Xem quyền chọn theme của các gói</Link>}
    </> : <p className="text-sm leading-6 text-fg-secondary">Chủ sở hữu phòng chọn không gian cho cả nhóm. Theme không cấp thêm quyền VIP, mic hay ghế.</p>}
    {message && <p role="status" className="text-sm leading-6 text-fg-secondary">{message}</p>}
    <Button type="button" variant="ghost" className="min-h-11" disabled={busy || !connected} onClick={onRetry}>Tải lại theme</Button>
  </section>
}
