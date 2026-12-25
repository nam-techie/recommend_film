'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from '@/components/AppLink'
import { AlertTriangle, Bell, CheckCheck, CircleCheck, CircleX, Info } from 'lucide-react'
import { useAdminApi } from '@/hooks/useAdminApi'
import type { AuditEvent, AuditSeverity } from '@/lib/audit'
import { cn } from '@/lib/utils'

type NotificationItem = AuditEvent & { title: string; href: string; read: boolean }
type NotificationResponse = { items: NotificationItem[]; unreadCount: number; newestCursor: { createdAt: number; id: string } | null }

const icons: Record<AuditSeverity, typeof Info> = { info: Info, success: CircleCheck, warning: AlertTriangle, error: CircleX }

export function AdminNotifications() {
  const { user, request } = useAdminApi()
  const [data, setData] = useState<NotificationResponse>({ items: [], unreadCount: 0, newestCursor: null })
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)

  const load = useCallback(async () => {
    if (!user || document.visibilityState !== 'visible') return
    try { setData(await request<NotificationResponse>('/api/admin/notifications?limit=20')) } catch { /* AdminShell handles access errors elsewhere. */ }
  }, [request, user])

  useEffect(() => {
    void load()
    const timer = window.setInterval(() => void load(), 60_000)
    const refresh = () => void load()
    const visible = () => { if (document.visibilityState === 'visible') void load() }
    window.addEventListener('focus', refresh)
    window.addEventListener('cinemind:admin-audit-changed', refresh)
    document.addEventListener('visibilitychange', visible)
    return () => { window.clearInterval(timer); window.removeEventListener('focus', refresh); window.removeEventListener('cinemind:admin-audit-changed', refresh); document.removeEventListener('visibilitychange', visible) }
  }, [load])

  useEffect(() => {
    const close = (event: MouseEvent) => { if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false) }
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', closeOnEscape)
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', closeOnEscape) }
  }, [])

  const markAllRead = async () => {
    setBusy(true)
    try {
      await request('/api/admin/notifications/read', { method: 'POST', body: JSON.stringify({ cursor: data.newestCursor }) })
      setData((current) => ({ ...current, unreadCount: 0, items: current.items.map((item) => ({ ...item, read: true })) }))
    } finally { setBusy(false) }
  }

  return <div ref={rootRef} className="relative">
    <button type="button" onClick={() => setOpen((value) => !value)} aria-label="Thông báo vận hành" aria-expanded={open} className="relative flex h-11 w-11 items-center justify-center rounded-xl border border-white/[0.08] text-fg-secondary hover:bg-white/[0.05] hover:text-fg">
      <Bell className="h-4 w-4" />
      {data.unreadCount > 0 && <span className="absolute -right-1 -top-1 min-w-5 rounded-full bg-accent px-1 text-center text-xs font-bold leading-5 text-accent-fg">{data.unreadCount > 99 ? '99+' : data.unreadCount}</span>}
    </button>
    {open && <div role="dialog" aria-label="Thông báo vận hành" className="fixed inset-x-3 top-20 z-50 max-h-[calc(100dvh-6rem)] overflow-hidden rounded-xl border border-white/10 bg-surface-1 shadow-raised sm:absolute sm:inset-x-auto sm:right-0 sm:top-14 sm:w-[min(92vw,400px)]">
      <div className="flex items-center justify-between border-b border-white/10 p-4"><div><p className="font-semibold">Thông báo vận hành</p><p className="text-xs text-fg-muted">Sự kiện thành công và thất bại mới nhất</p></div>{data.unreadCount > 0 && <button type="button" disabled={busy} onClick={() => void markAllRead()} className="flex items-center gap-1 text-xs text-accent-soft"><CheckCheck className="h-4 w-4" />Đã đọc</button>}</div>
      <div className="max-h-[420px] overflow-y-auto">{data.items.length ? data.items.map((item) => { const Icon = icons[item.severity]; return <Link key={item.id} href={item.href} onClick={() => setOpen(false)} className={cn('flex gap-3 border-b border-white/[0.07] p-4 last:border-b-0 hover:bg-white/[0.04]', !item.read && 'bg-accent/[0.06]')}><Icon className={cn('mt-0.5 h-4 w-4 shrink-0', item.severity === 'error' ? 'text-bad' : item.severity === 'warning' ? 'text-warn' : item.severity === 'success' ? 'text-ok' : 'text-info')} /><span className="min-w-0"><span className="block text-sm font-medium">{item.title}</span><span className="mt-1 block truncate text-xs text-fg-muted">{item.targetUid || item.targetId || item.reason}</span><span className="mt-1 block text-xs text-fg-muted">{new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short' }).format(item.completedAt || item.createdAt)}</span></span></Link> }) : <p className="p-8 text-center text-sm text-fg-muted">Chưa có sự kiện vận hành.</p>}</div>
      <Link href="/admin/audit" onClick={() => setOpen(false)} className="block border-t border-white/10 p-3 text-center text-sm font-semibold text-accent-soft hover:bg-white/[0.04]">Xem toàn bộ nhật ký</Link>
    </div>}
  </div>
}
