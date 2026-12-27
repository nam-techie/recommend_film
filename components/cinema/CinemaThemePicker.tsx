'use client'
import Link from '@/components/AppLink'
import { useRef, useState } from 'react'
import { ThemeSwatches } from '@/components/appearance/ThemeSwatches'
import { Button } from '@/components/ui/button'
import { CINEMA_THEME_IDS, getCinemaTheme, type CinemaThemeId, type CinemaThemeSnapshot, type ChangeCinemaTheme } from '@/lib/cinema-themes'

const errors: Record<string, string> = {
  DISCONNECTED: 'Chờ phòng kết nối lại rồi đổi màu nhé.',
  OWNER_ONLY: 'Chỉ người tạo phòng đổi được màu rạp.',
  THEME_LOCKED: 'Gói của chủ phòng chưa mở màu này.',
  THEME_CONFLICT: 'Màu rạp vừa được đổi từ máy khác. Bạn chọn lại nhé.',
  TIMEOUT: 'Chưa rõ rạp đã đổi màu chưa. Bấm “Tải lại màu rạp” để xem.',
  RATE_LIMITED: 'Bạn đổi màu hơi nhanh. Chờ một chút nhé.',
}
export default function CinemaThemePicker({ snapshot, error, owner, connected, onChange, onRetry }: {
  snapshot: CinemaThemeSnapshot | null; error: string | null; owner: boolean; connected: boolean; onChange: ChangeCinemaTheme; onRetry: () => void
}) {
  const [busy, setBusy] = useState(false), [message, setMessage] = useState('')
  const pending = useRef(false)
  const allowed = snapshot?.availableThemes || [], shown = getCinemaTheme(snapshot?.themeId)
  const apply = async (theme: CinemaThemeId) => {
    if (pending.current || !snapshot || !connected || theme === snapshot.selectedThemeId) return
    pending.current = true; setBusy(true); setMessage('')
    try {
      const result = await onChange(theme, snapshot.revision)
      setMessage(result.ok ? `Cả phòng đã chuyển sang màu ${getCinemaTheme(theme).name}.` : errors[result.code || ''] || 'Chưa đổi được màu rạp. Bạn thử lại nhé.')
    } catch { setMessage('Chưa đổi được màu rạp. Bạn thử lại nhé.') }
    finally { pending.current = false; setBusy(false) }
  }
  return <section className="space-y-3 border-t border-white/10 pt-4" aria-label="Màu rạp">
    <h3 className="text-sm font-semibold">Màu rạp: {shown.name}</h3>
    {error && <p role="status" className="text-sm leading-6 text-warn">{error}</p>}
    {!snapshot && !error && <p role="status" className="text-sm text-fg-secondary">Đang tải màu rạp…</p>}
    {snapshot && snapshot.themeId !== snapshot.selectedThemeId && <p className="text-sm leading-6 text-fg-secondary">Màu {getCinemaTheme(snapshot.selectedThemeId).name} vẫn được giữ, nhưng gói hiện tại của chủ phòng chưa mở màu này.</p>}
    {owner ? <>
      <ThemeSwatches label="Màu rạp" allowed={allowed} value={snapshot?.selectedThemeId || 'default'} disabled={busy || !connected || !snapshot} onPick={(theme) => void apply(theme)} />
      <p className="text-sm leading-6 text-fg-secondary">Bấm một màu là cả phòng đổi theo. Chỗ ngồi và phim đang phát giữ nguyên.</p>
      {snapshot && allowed.length < CINEMA_THEME_IDS.length && <Link href="/pricing" className="block py-3 text-sm text-accent-soft underline underline-offset-4">Xem gói mở thêm màu</Link>}
    </> : <p className="text-sm leading-6 text-fg-secondary">Chủ phòng chọn màu rạp cho cả nhóm.</p>}
    {message && <p role="status" className="text-sm leading-6 text-fg-secondary">{message}</p>}
    {(error || message) && <Button type="button" variant="ghost" className="min-h-11" disabled={busy || !connected} onClick={onRetry}>Tải lại màu rạp</Button>}
  </section>
}
