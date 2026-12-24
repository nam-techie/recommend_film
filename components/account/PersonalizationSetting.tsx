'use client'

import { useEffect, useRef, useState } from 'react'
import { Loader2, Sparkles } from 'lucide-react'
import { useAuth } from '@/components/auth/AuthProvider'
import { Button } from '@/components/ui/button'

export function PersonalizationSetting({ enabled }: { enabled: boolean }) {
  const { user } = useAuth()
  const [active, setActive] = useState(enabled)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const generation = useRef(0)
  useEffect(() => {
    generation.current++
    setActive(enabled); setBusy(false); setMessage(null)
    return () => { generation.current++ }
  }, [enabled, user?.uid])
  const toggle = async () => {
    if (!user || busy) return
    const owner = generation.current
    setBusy(true); setMessage(null)
    try {
      const token = await user.getIdToken()
      if (owner !== generation.current) return
      const response = await fetch('/api/me/recommendations', { method: active ? 'DELETE' : 'POST', headers: { Authorization: `Bearer ${token}` } })
      const payload = await response.json().catch(() => ({})) as { error?: string }
      if (!response.ok) throw new Error(payload.error || 'Không thể cập nhật cá nhân hóa.')
      if (owner !== generation.current) return
      setActive(!active); setMessage(active ? 'Đã tắt và xóa hồ sơ gợi ý cùng các lựa chọn ẩn phim. Lịch sử xem và thư viện vẫn được giữ.' : 'Đã bật cá nhân hóa. Gợi ý sẽ dùng các tín hiệu phù hợp với gói của bạn.')
      window.dispatchEvent(new Event('cinemind:personalization-changed'))
    } catch (error) { if (owner === generation.current) setMessage(error instanceof Error ? error.message : 'Không thể cập nhật cá nhân hóa.') }
    finally { if (owner === generation.current) setBusy(false) }
  }
  return <section className="mb-5 rounded-2xl border border-white/10 bg-white/[0.035] p-5"><div className="flex flex-col gap-4 sm:flex-row sm:items-center"><span className="flex h-11 w-11 items-center justify-center rounded-xl bg-accent/10 text-accent-soft"><Sparkles className="h-5 w-5" /></span><div className="min-w-0 flex-1"><h2 className="font-semibold">Cá nhân hóa gợi ý phim</h2><p className="mt-1 text-sm leading-6 text-fg-muted">Dùng lượt xem hợp lệ và thể loại trong 180 ngày. Plus thêm thể loại yêu thích và thư viện; Ultra thêm gu xem 30 ngày gần đây. Phim bạn ẩn được loại khỏi gợi ý trong 180 ngày. Khi tắt, gợi ý không đọc những tín hiệu này. Không dùng IP, GPS hay tiến độ xem do trình duyệt tự ghi.</p></div><Button variant={active ? 'outline' : 'default'} onClick={() => void toggle()} disabled={busy}>{busy && <Loader2 className="h-4 w-4 animate-spin" />}{active ? 'Tắt & đặt lại' : 'Bật cá nhân hóa'}</Button></div>{message && <p role="status" className="mt-4 text-sm text-fg-secondary">{message}</p>}</section>
}
