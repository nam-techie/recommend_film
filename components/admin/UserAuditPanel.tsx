'use client'

import { useEffect, useState } from 'react'
import type { AuditEvent, AuditPresentation } from '@/lib/audit'
import { Button } from '@/components/ui/button'

type Page = { items: Array<AuditEvent & AuditPresentation>; nextCursor: string | null }
type Request = <T>(path: string, init?: RequestInit) => Promise<T>
const date = (value?: number) => value ? new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium', timeStyle: 'short' }).format(value) : '—'

export function UserAuditPanel({ uid, request }: { uid: string; request: Request }) {
  const [page, setPage] = useState<Page | null>(null)
  const [cursor, setCursor] = useState<string | null>(null)
  const [history, setHistory] = useState<Array<string | null>>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reload, setReload] = useState(0)
  useEffect(() => {
    let cancelled = false
    setLoading(true); setError(null); setPage(null)
    void request<Page>(`/api/admin/users/${encodeURIComponent(uid)}/audit?limit=20${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`)
      .then(value => { if (!cancelled) setPage(value) })
      .catch(value => { if (!cancelled) setError(value instanceof Error ? value.message : 'Không thể tải audit.') })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [uid, request, cursor, reload])
  return <section className="mt-6 space-y-4">
    <div className="flex items-center justify-between gap-3"><h3 className="font-semibold">Nhật ký của người này</h3><Button variant="outline" disabled={loading} onClick={() => setReload(value => value + 1)}>Làm mới</Button></div>
    <p className="text-xs text-fg-muted">Theo khóa bản ghi giảm dần (khóa tự sinh theo thứ tự tạo). Thời gian sự kiện được hiển thị riêng.</p>
    {loading && <p role="status" className="text-sm text-fg-muted">Đang tải audit…</p>}
    {error && <p role="alert" className="text-sm text-bad">{error}</p>}
    {page?.items.map(item => <details key={item.id} className="rounded-lg border border-white/10 p-4">
      <summary className="cursor-pointer text-sm"><span className="font-semibold">{item.title}</span><span className="mt-1 block text-xs text-fg-muted">{date(item.createdAt)} · {item.category} · {item.severity} · {item.status}</span></summary>
      <dl className="mt-4 grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">{[
        ['Action', item.action], ['Actor', `${item.actorUid} (${item.actorType})`], ['Target UID', item.targetUid || '—'], ['Target ID', item.targetId || '—'], ['Lý do', item.reason], ['Tạo lúc', date(item.createdAt)], ['Hoàn tất', date(item.completedAt)], ['Mã lỗi', item.errorCode || '—'],
      ].map(([label, value]) => <div key={label}><dt className="text-fg-muted">{label}</dt><dd className="mt-1 break-all">{value}</dd></div>)}</dl>
      {(['before', 'after'] as const).map(field => item[field] !== undefined && <div key={field} className="mt-3"><h4 className="text-xs font-semibold">{field === 'before' ? 'Before' : 'After'}</h4><pre className="mt-1 max-h-80 overflow-auto rounded bg-black/20 p-3 text-xs">{JSON.stringify(item[field], null, 2)}</pre></div>)}
    </details>)}
    {page && !page.items.length && <p className="text-sm text-fg-muted">Chưa có audit.</p>}
    <div className="flex justify-end gap-2"><Button variant="outline" disabled={loading || !history.length} onClick={() => { const next = [...history]; setCursor(next.pop() ?? null); setHistory(next) }}>Trước</Button><Button variant="outline" disabled={loading || !page?.nextCursor} onClick={() => { setHistory(value => [...value, cursor]); setCursor(page?.nextCursor || null) }}>Sau</Button></div>
  </section>
}
