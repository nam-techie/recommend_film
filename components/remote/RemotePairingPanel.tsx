'use client'
import Link from '@/components/AppLink'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { remoteMessage, type RemoteResult } from '@/lib/remote-control'
export function RemotePairingPanel({ roomId, connected, available, pairing, requestCode }: { roomId: string; connected: boolean; available: boolean; pairing: { pairingCode: string; expiresAt: number } | null; requestCode: () => Promise<RemoteResult> }) {
  const [now, setNow] = useState(Date.now()), [busy, setBusy] = useState(false), [error, setError] = useState('')
  useEffect(() => { const timer = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(timer) }, [])
  const active = pairing && pairing.expiresAt > now && connected
  return <section className="space-y-3 border-t border-white/10 pt-4" aria-label="Ghép điện thoại điều khiển">
    <h3 className="text-base font-semibold">Điện thoại điều khiển</h3>
    <p className="text-sm leading-6 text-fg-secondary">Mở <span className="font-medium text-fg">/remote</span> trên điện thoại và đăng nhập cùng tài khoản. Nhập mã phòng {roomId} cùng mã ghép bên dưới. Giữ màn hình xem đang mở.</p>
    {available ? <Button className="min-h-11" variant="outline" disabled={busy || !connected} onClick={async () => { setBusy(true); setError(''); try { const result = await requestCode(); if (!result.ok) setError(remoteMessage(result.code)) } catch { setError(remoteMessage()) } finally { setBusy(false) } }}>{busy ? 'Đang tạo mã…' : 'Tạo mã ghép điện thoại'}</Button> : <p className="text-sm text-fg-secondary">Remote cần CinePass Plus hoặc Ultra. <Link href="/pricing" className="underline underline-offset-4">Xem các gói</Link></p>}
    {active && <div className="space-y-1"><p className="select-all text-2xl font-semibold tracking-widest" aria-label={'Mã ghép ' + pairing.pairingCode}>{pairing.pairingCode}</p><p className="text-sm text-fg-secondary">Còn {Math.max(0, Math.ceil((pairing.expiresAt-now)/1000))} giây · dùng một lần.</p></div>}
    {pairing && !active && <p role="status" className="text-sm text-fg-secondary">Mã đã hết hạn hoặc màn hình mất kết nối. Tạo mã mới để ghép.</p>}
    {error && <p role="alert" className="text-sm text-warn">{error}</p>}
    <Link href="/remote" className="inline-flex min-h-11 items-center text-sm text-accent-soft underline underline-offset-4">Mở trang Remote trên thiết bị này</Link>
  </section>
}
