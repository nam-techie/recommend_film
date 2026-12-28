import { Laptop, Smartphone } from 'lucide-react'
import type { AccountSession } from '@/lib/account-types'

const formatMoment = (time: number) => new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(time)
const deviceNames = { mobile: 'Điện thoại', tablet: 'Máy tính bảng', desktop: 'Máy tính' }

/** One row per device and browser, newest visit first, so a strange one stands out. */
export function SessionsPanel({ sessions }: { sessions: AccountSession[] }) {
  const devices = new Map<string, AccountSession>()
  for (const session of [...sessions].sort((a, b) => b.startedAt - a.startedAt)) {
    const key = `${session.device}:${session.browser}`, known = devices.get(key)
    if (!known || (known.endedAt && !session.endedAt)) devices.set(key, session)
  }
  return <section aria-label="Thiết bị gần đây" className="rounded-lg border border-border bg-surface-1">
    <div className="p-4"><h2 className="font-semibold text-fg">Thiết bị gần đây</h2><p className="mt-1 text-sm text-fg-muted">Thấy thiết bị lạ thì đặt lại mật khẩu ngay.</p></div>
    {devices.size === 0 && <p className="border-t border-border p-4 text-sm text-fg-secondary">Chưa ghi nhận thiết bị nào.</p>}
    <ul>{[...devices].map(([key, session]) => {
      const Icon = session.device === 'desktop' ? Laptop : Smartphone
      return <li key={key} className="flex items-center gap-4 border-t border-border p-4"><Icon className="h-5 w-5 shrink-0 text-accent-soft" aria-hidden /><div className="min-w-0"><p className="font-medium text-fg">{deviceNames[session.device]}, {session.browser}</p><p className={session.endedAt ? 'text-sm text-fg-muted' : 'text-sm text-ok'}>{session.endedAt ? `Lần cuối ${formatMoment(session.endedAt)}` : 'Đang mở'}</p></div></li>
    })}</ul>
  </section>
}
