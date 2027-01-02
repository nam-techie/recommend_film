'use client'

import { FormEvent, useCallback, useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, Loader2, RefreshCw, RotateCcw } from 'lucide-react'
import { AccessDenied, AdminLogin, AdminShell } from '@/components/admin/AdminShell'
import { useAdminStepUp } from '@/components/admin/AdminStepUpDialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { useAdminApi } from '@/hooks/useAdminApi'
import type { AuditCategory, AuditEvent, AuditStatus } from '@/lib/audit'
import { cn } from '@/lib/utils'

type AuditRow = AuditEvent & { title: string; href: string; emailDelivery: null | { status: string; attempts: number; lastError: string | null } }
type AuditResponse = { items: AuditRow[]; nextCursor: string | null }

const date = (value?: number) => value ? new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'medium' }).format(value) : '—'

export function AuditAdminPage() {
  const { user, loading: authLoading, logout, request, denied } = useAdminApi()
  const [items, setItems] = useState<AuditRow[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [category, setCategory] = useState<AuditCategory | ''>('')
  const [status, setStatus] = useState<AuditStatus | ''>('')
  const [target, setTarget] = useState('')
  const [cursor, setCursor] = useState<string | null>(null)
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [history, setHistory] = useState<Array<string | null>>([])
  const [selected, setSelected] = useState<AuditRow | null>(null)
  const [retrying, setRetrying] = useState<string | null>(null)
  const [loadedAt, setLoadedAt] = useState<number | null>(null)
  const { approve, dialog: stepUpDialog } = useAdminStepUp()

  const load = useCallback(async (pageCursor: string | null = cursor) => {
    if (!user) return
    setLoading(true); setError(null)
    const params = new URLSearchParams({ limit: '50' })
    if (pageCursor) params.set('cursor', pageCursor)
    if (category) params.set('category', category)
    if (status) params.set('status', status)
    if (target.trim()) params.set('target', target.trim())
    try { const data = await request<AuditResponse>(`/api/admin/audit?${params}`); setItems(data.items); setNextCursor(data.nextCursor); setLoadedAt(Date.now()) }
    catch (nextError) { setError(nextError instanceof Error ? nextError.message : 'Không thể tải audit.') }
    finally { setLoading(false) }
  }, [category, cursor, request, status, target, user])

  useEffect(() => { if (user) void load(null) }, [user]) // eslint-disable-line react-hooks/exhaustive-deps

  const filter = (event: FormEvent) => { event.preventDefault(); setCursor(null); setHistory([]); void load(null) }
  const retry = async (eventId: string) => {
    const approval = await approve({ action: 'email_retry', targetId: eventId, payload: { eventId }, title: 'Gửi lại email', summary: 'Người nhận sẽ nhận email này lần nữa.' })
    if (!approval) return
    setRetrying(eventId); setError(null)
    try { await request(`/api/admin/email-deliveries/${encodeURIComponent(eventId)}/retry`, { method: 'POST', headers: { 'X-Admin-Approval': approval.token }, body: approval.payloadJson }); await load(cursor) }
    catch (nextError) { setError(nextError instanceof Error ? nextError.message : 'Không thể gửi lại email.') }
    finally { setRetrying(null) }
  }
  const handleLogout = () => void logout().catch(() => undefined)
  if (authLoading) return <div className="flex min-h-screen items-center justify-center bg-bg"><Loader2 className="h-7 w-7 animate-spin text-accent" /></div>
  if (!user) return <AdminLogin />
  if (denied) return <AccessDenied message="Tài khoản này không có quyền xem audit." onLogout={handleLogout} />

  return <AdminShell viewer={{ uid: user.uid, email: user.email }} refreshedAt={loadedAt || Date.now()} refreshing={loading} onRefresh={() => void load(cursor)} onLogout={handleLogout}>
    <main className="px-4 py-7 sm:px-6 xl:px-8"><div className="mx-auto max-w-shell">
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end"><div><p className="text-eyebrow text-accent-soft">Hệ thống</p><h1 className="mt-3 text-title-1">Nhật ký vận hành</h1><p className="mt-2 text-sm text-fg-secondary">Theo dõi trạng thái đang xử lý, thành công, thất bại và email giao dịch.</p></div><Button variant="outline" onClick={() => void load(cursor)} disabled={loading}><RefreshCw className={cn('h-4 w-4', loading && 'animate-spin')} />Làm mới</Button></div>
      <form onSubmit={filter} className="mt-6 grid grid-cols-1 gap-3 rounded-xl border border-white/[0.08] bg-surface-1 p-4 md:grid-cols-[180px_180px_1fr_auto]">
        <Select value={category || 'all'} onValueChange={(value) => setCategory(value === 'all' ? '' : value as AuditCategory)}><SelectTrigger aria-label="Danh mục"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">Mọi danh mục</SelectItem>{[['account', 'Tài khoản'], ['entitlement', 'Gói của người dùng'], ['payment', 'Thanh toán'], ['discount', 'Mã giảm giá'], ['plan', 'Bảng giá'], ['security', 'Bảo mật'], ['email', 'Email'], ['system', 'Hệ thống']].map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}</SelectContent></Select>
        <Select value={status || 'all'} onValueChange={(value) => setStatus(value === 'all' ? '' : value as AuditStatus)}><SelectTrigger aria-label="Trạng thái"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">Mọi trạng thái</SelectItem><SelectItem value="pending">Đang xử lý</SelectItem><SelectItem value="succeeded">Thành công</SelectItem><SelectItem value="failed">Thất bại</SelectItem></SelectContent></Select>
        <Input value={target} onChange={(event) => setTarget(event.target.value)} placeholder="UID / target ID / actor UID" className="h-11" />
        <Button type="submit">Lọc</Button>
      </form>
      {error && <p role="alert" className="mt-4 rounded-xl border border-bad/25 bg-bad/10 p-3 text-sm text-bad">{error}</p>}
      <section className="mt-5 overflow-hidden rounded-xl border border-white/[0.08] bg-surface-1"><div className="overflow-x-auto"><table className="min-w-full text-left text-sm"><thead className="border-b border-white/[0.08] text-xs uppercase text-fg-muted"><tr><th className="px-4 py-4">Thời gian</th><th className="px-4 py-4">Sự kiện</th><th className="px-4 py-4">Đối tượng</th><th className="px-4 py-4">Trạng thái</th><th className="px-4 py-4">Email</th></tr></thead><tbody className="divide-y divide-white/[0.06]">{items.map((item) => <tr key={item.id} role="button" tabIndex={0} onClick={() => setSelected(item)} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') setSelected(item) }} className="cursor-pointer hover:bg-white/[0.025] focus-visible:bg-white/[0.04]"><td className="whitespace-nowrap px-4 py-4 text-xs text-fg-muted">{date(item.completedAt || item.createdAt)}</td><td className="px-4 py-4"><p className="font-semibold">{item.title}</p><p className="mt-1 font-mono text-xs text-fg-muted">{item.action}</p></td><td className="max-w-56 truncate px-4 py-4 text-xs">{item.targetUid || item.targetId || '—'}</td><td className="px-4 py-4"><span className={cn('rounded-full px-2 py-1 text-xs font-semibold', item.status === 'failed' ? 'bg-bad/10 text-bad' : item.status === 'pending' ? 'bg-warn/10 text-warn' : 'bg-ok/10 text-ok')}>{item.status}</span></td><td className="px-4 py-4 text-xs text-fg-secondary">{item.emailDelivery?.status || '—'}</td></tr>)}</tbody></table></div>{!items.length && !loading && <p className="p-10 text-center text-sm text-fg-muted">Không có sự kiện phù hợp.</p>}<div className="flex justify-end gap-2 border-t border-white/[0.08] p-4"><Button size="sm" variant="outline" disabled={!history.length || loading} onClick={() => { const next = [...history]; const previous = next.pop() ?? null; setHistory(next); setCursor(previous); void load(previous) }}><ChevronLeft className="h-4 w-4" />Trước</Button><Button size="sm" variant="outline" disabled={!nextCursor || loading} onClick={() => { setHistory((current) => [...current, cursor]); setCursor(nextCursor); void load(nextCursor) }}>Sau<ChevronRight className="h-4 w-4" /></Button></div></section>
    </div></main>
    {stepUpDialog}
    <Dialog open={Boolean(selected)} onOpenChange={(open) => { if (!open) setSelected(null) }}>{selected && <DialogContent className="left-auto right-0 top-0 h-[100dvh] w-full max-w-2xl translate-x-0 translate-y-0 gap-0 overflow-y-auto rounded-none border-y-0 border-r-0 border-l border-white/10 bg-surface-1 p-6 sm:rounded-none"><div className="flex justify-between gap-4"><div><p className="text-eyebrow text-accent-soft">Chi tiết nhật ký</p><DialogTitle className="mt-2 text-xl font-bold">{selected.title}</DialogTitle><DialogDescription className="mt-1 break-all font-mono text-xs text-fg-muted">{selected.id}</DialogDescription></div><Button variant="ghost" onClick={() => setSelected(null)}>Đóng</Button></div><dl className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">{[['Actor', selected.actorUid], ['Target', selected.targetUid || selected.targetId || '—'], ['Trạng thái', selected.status], ['Lý do', selected.reason], ['Tạo lúc', date(selected.createdAt)], ['Hoàn tất', date(selected.completedAt)]].map(([label, value]) => <div key={label} className="rounded-xl bg-white/[0.035] p-4"><dt className="text-xs text-fg-muted">{label}</dt><dd className="mt-1 break-words text-sm">{value}</dd></div>)}</dl>{selected.before !== undefined && <JsonBlock title="Before" value={selected.before} />}{selected.after !== undefined && <JsonBlock title="After" value={selected.after} />}{selected.emailDelivery && <section className="mt-5 rounded-xl border border-white/10 p-4"><div className="flex items-center justify-between gap-3"><div><p className="font-semibold">Email: {selected.emailDelivery.status}</p><p className="mt-1 text-xs text-fg-muted">{selected.emailDelivery.attempts} lần thử{selected.emailDelivery.lastError ? ` · ${selected.emailDelivery.lastError}` : ''}</p></div>{selected.emailDelivery.status === 'failed' && <Button size="sm" disabled={retrying === selected.id} onClick={() => void retry(selected.id)}><RotateCcw className={cn('h-4 w-4', retrying === selected.id && 'animate-spin')} />Gửi lại</Button>}</div></section>}</DialogContent>}</Dialog>
  </AdminShell>
}

function JsonBlock({ title, value }: { title: string; value: unknown }) { return <section className="mt-5"><h3 className="text-sm font-semibold">{title}</h3><pre className="mt-2 overflow-x-auto rounded-xl bg-black/30 p-4 text-xs text-fg-secondary">{JSON.stringify(value, null, 2)}</pre></section> }

