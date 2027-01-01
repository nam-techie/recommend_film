'use client'

import { useCallback, useEffect, useState } from 'react'
import { Inbox, Loader2, RefreshCw } from 'lucide-react'
import { useAdminApi } from '@/hooks/useAdminApi'
import { useAdminStepUp } from '@/components/admin/AdminStepUpDialog'
import { AccessDenied, AdminLogin, AdminShell } from '@/components/admin/AdminShell'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { FEEDBACK_CATEGORY_LABELS, FEEDBACK_STATUS_LABELS, type FeedbackPriority, type FeedbackStatus, type UserFeedback } from '@/lib/feedback'
import { cn } from '@/lib/utils'

const PRIORITY_LABELS: Record<FeedbackPriority, string> = { low: 'Ưu tiên thấp', normal: 'Bình thường', high: 'Ưu tiên cao', urgent: 'Gấp' }
const STATUS_TONES: Record<FeedbackStatus, string> = { new: 'bg-rating/15 text-rating', triaged: 'bg-info/15 text-info-soft', planned: 'bg-accent/15 text-accent-soft', resolved: 'bg-ok/15 text-ok', dismissed: 'bg-fg/10 text-fg-muted' }

export function FeedbackAdminPage() {
  const { user, loading: authLoading, logout, request, denied } = useAdminApi()
  const { approve, dialog } = useAdminStepUp()
  const [items, setItems] = useState<UserFeedback[]>([])
  const [loading, setLoading] = useState(false)
  const [selected, setSelected] = useState<UserFeedback | null>(null)
  const [reply, setReply] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [screenshotUrl, setScreenshotUrl] = useState<string | null>(null)
  const [statusFilter, setStatusFilter] = useState('all')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const load = useCallback(async () => { if (!user) return; setLoading(true); try { setItems((await request<{ items: UserFeedback[] }>('/api/admin/feedback')).items) } catch (next) { setError(next instanceof Error ? next.message : 'Không thể tải góp ý.') } finally { setLoading(false) } }, [request, user])
  useEffect(() => { if (user) void load() }, [load, user])
  useEffect(() => {
    if (!selected?.screenshot || !user) { setScreenshotUrl(null); return }
    let nextUrl: string | null = null
    void user.getIdToken().then((token) => fetch(`/api/admin/feedback/${selected.id}/screenshot`, { headers: { Authorization: `Bearer ${token}` } })).then((response) => { if (!response.ok) throw new Error(); return response.blob() }).then((blob) => { nextUrl = URL.createObjectURL(blob); setScreenshotUrl(nextUrl) }).catch(() => setScreenshotUrl(null))
    return () => { if (nextUrl) URL.revokeObjectURL(nextUrl) }
  }, [selected?.id, selected?.screenshot, user])
  const filteredItems = items.filter((item) => (statusFilter === 'all' || item.status === statusFilter) && (categoryFilter === 'all' || item.category === categoryFilter))
  const mutate = async (status: FeedbackStatus, priority: FeedbackPriority) => {
    if (!selected) return
    const body = { status, priority, adminNote: note, publicReply: reply, reason: `Xử lý góp ý ${selected.id}`, expectedRevision: selected.revision, confirmed: true }
    const approval = await approve({ action: 'feedback_update', targetId: selected.id, payload: body, title: `${FEEDBACK_STATUS_LABELS[status]}: góp ý của ${selected.displayName}`, summary: reply || 'Người gửi sẽ nhận thông báo.' })
    if (!approval) return
    setError(null)
    try { const payload = await request<{ item: UserFeedback }>(`/api/admin/feedback/${selected.id}`, { method: 'PATCH', headers: { 'X-Admin-Approval': approval.token }, body: approval.payloadJson }); setSelected((current) => current?.id === payload.item.id ? payload.item : current); setItems((rows) => rows.map((row) => row.id === payload.item.id ? payload.item : row)) } catch (next) { setError(next instanceof Error ? next.message : 'Không thể cập nhật.') }
  }
  if (authLoading) return <div className="flex min-h-screen items-center justify-center bg-bg"><Loader2 className="h-7 w-7 animate-spin" /></div>
  if (!user) return <AdminLogin />
  if (denied) return <AccessDenied message="Bạn không có quyền support.manage." onLogout={() => void logout()} />
  return <AdminShell viewer={{ uid: user.uid, email: user.email }} refreshedAt={Date.now()} refreshing={loading} onRefresh={() => void load()} onLogout={() => void logout()}><main className="px-4 py-7 sm:px-6 xl:px-8"><div className="mx-auto max-w-shell"><div className="flex items-end justify-between gap-4"><div><p className="text-eyebrow text-accent-soft">Chăm sóc khán giả</p><h1 className="mt-3 text-title-1">Hòm thư góp ý</h1></div><Button variant="outline" onClick={() => void load()}><RefreshCw className="h-4 w-4" />Làm mới</Button></div>{error && <p role="alert" className="mt-4 text-sm text-bad">{error}</p>}<div className="mt-4 flex flex-wrap gap-2"><Select value={statusFilter} onValueChange={setStatusFilter}><SelectTrigger className="w-44"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">Mọi trạng thái</SelectItem>{Object.entries(FEEDBACK_STATUS_LABELS).map(([value, label]) => <SelectItem key={value} value={value}>{label} ({items.filter((item) => item.status === value).length})</SelectItem>)}</SelectContent></Select><Select value={categoryFilter} onValueChange={setCategoryFilter}><SelectTrigger className="w-48"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">Mọi phân loại</SelectItem>{Object.entries(FEEDBACK_CATEGORY_LABELS).map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}</SelectContent></Select></div><div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(360px,.75fr)]"><section className="overflow-hidden rounded-xl border border-white/10 bg-surface-1"><div className="divide-y divide-white/[0.07]">{filteredItems.map((item) => <button key={item.id} onClick={() => { setSelected(item); setReply(item.publicReply || ''); setNote(item.adminNote || '') }} className="block w-full p-4 text-left hover:bg-white/[0.035]"><div className="flex items-center gap-2"><p className="font-semibold">{FEEDBACK_CATEGORY_LABELS[item.category]}</p><span className={cn('mr-auto rounded-full px-2 py-0.5 text-xs font-semibold', STATUS_TONES[item.status])}>{FEEDBACK_STATUS_LABELS[item.status]}</span><span className="text-xs text-fg-muted">{new Date(item.createdAt).toLocaleDateString('vi-VN')}</span></div><p className="mt-2 line-clamp-2 text-sm text-fg-secondary">{item.message}</p><p className="mt-2 text-xs text-fg-muted">{item.email} · {item.pagePath}</p></button>)}{!filteredItems.length && !loading && <div className="py-16 text-center"><Inbox className="mx-auto h-8 w-8 text-fg-muted" /><p className="mt-3 text-sm text-fg-muted">Chưa có góp ý.</p></div>}</div></section>{selected && <aside className="h-fit rounded-xl border border-white/10 bg-surface-1 p-5"><h2 className="font-semibold">Chi tiết góp ý</h2><p className="mt-3 whitespace-pre-wrap text-sm text-fg-secondary">{selected.message}</p><p className="mt-3 break-words text-xs text-fg-muted">{selected.displayName} · {selected.email}<br /><a href={selected.pagePath} target="_blank" rel="noopener noreferrer" className="text-accent-soft underline underline-offset-4">{selected.pagePath}</a> · màn hình {selected.viewport.width}×{selected.viewport.height} · {new Date(selected.createdAt).toLocaleString('vi-VN')}</p>{selected.screenshot ? screenshotUrl && <a href={screenshotUrl} target="_blank" rel="noopener noreferrer" title="Mở ảnh đầy đủ"><img src={screenshotUrl} alt="Ảnh chụp màn hình của người gửi" className="mt-4 max-h-[50dvh] w-full rounded-lg bg-black object-contain" /></a> : <p className="mt-4 rounded-lg border border-dashed border-white/10 p-4 text-center text-xs text-fg-muted">Góp ý này không kèm ảnh.</p>}<div className="mt-4"><Select value={selected.priority} onValueChange={(priority) => setSelected({ ...selected, priority: priority as FeedbackPriority })}><SelectTrigger aria-label="Độ ưu tiên"><SelectValue /></SelectTrigger><SelectContent>{Object.entries(PRIORITY_LABELS).map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}</SelectContent></Select></div><textarea value={note} onChange={(event) => setNote(event.target.value)} placeholder="Ghi chú nội bộ" className="mt-3 min-h-24 w-full rounded-md border border-white/10 bg-bg p-3 text-sm" /><Input value={reply} onChange={(event) => setReply(event.target.value)} maxLength={1000} placeholder="Phản hồi cho người gửi (không bắt buộc)" className="mt-3" /><div className="mt-4 grid grid-cols-2 gap-2"><Button onClick={() => void mutate('planned', selected.priority)} disabled={selected.status === 'planned'}>Chấp nhận</Button><Button variant="destructive" onClick={() => void mutate('dismissed', selected.priority)} disabled={selected.status === 'dismissed'}>Từ chối</Button><Button variant="outline" className="col-span-2" onClick={() => void mutate('resolved', selected.priority)} disabled={selected.status === 'resolved'}>Đã làm xong</Button></div><p className="mt-2 text-xs text-fg-muted">Mỗi lần duyệt, người gửi nhận một thông báo.</p></aside>}</div></div></main>{dialog}</AdminShell>
}
