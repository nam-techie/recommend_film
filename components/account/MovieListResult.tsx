'use client'
import Link from '@/components/AppLink'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { SMART_RULE_LABELS, type ListSummary, type ListPage } from '@/lib/movie-lists'
import type { ListApi } from './MovieListEditor'

export function ListResult({ api, list, onEdit, onDeleted }: { api: ListApi; list: ListSummary; onEdit: () => void; onDeleted: () => void }) {
  const [page, setPage] = useState<ListPage | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(!list.locked)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    if (list.locked) return
    let active = true; setLoading(true); setError(''); setPage(null)
    void api<ListPage>('/' + list.id).then(value => { if (active) setPage(value) })
      .catch(reason => { if (active) setError(reason.message) }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [api, list.id, list.locked, retry])
  async function more() {
    if (!page?.next || loading) return
    setLoading(true); setError('')
    try {
      const next = await api<ListPage>('/' + list.id + '?after=' + encodeURIComponent(page.next))
      setPage(current => current ? { ...next, items: [...current.items, ...next.items.filter(item => !current.items.some(old => old.movieSlug === item.movieSlug))], scanned: current.scanned + next.scanned, unavailable: current.unavailable + next.unavailable } : next)
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Chưa quét tiếp được. Hãy thử lại.') }
    finally { setLoading(false) }
  }
  async function remove() {
    setDeleting(true); setError('')
    try { await api('/' + list.id, { revision: list.revision }, 'DELETE'); onDeleted() }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Chưa xóa được danh sách.'); setDeleting(false) }
  }
  return <div className="mt-6 border-t border-white/10 pt-5">
    <div className="flex flex-wrap items-start justify-between gap-3"><h3 className="min-w-0 break-words text-lg font-semibold">{list.name}</h3><div className="flex flex-wrap gap-2">
      <Button variant="outline" className="min-h-11" disabled={list.locked || deleting} onClick={onEdit}>Chỉnh danh sách</Button>
      <Button variant="ghost" className="min-h-11" disabled={deleting} onClick={() => setConfirmDelete(true)}>Xóa danh sách</Button>
    </div></div>
    {list.kind === 'smart' && <p className="mt-3 break-words text-sm leading-6 text-fg-secondary">Khớp tất cả: {list.rules.map(rule => SMART_RULE_LABELS[rule]).join(' · ')}.</p>}
    {confirmDelete && <div className="mt-4 space-y-3" role="group" aria-label="Xác nhận xóa danh sách"><p className="text-sm text-fg-secondary">Xóa danh sách “{list.name}”? Phim trong thư viện không bị xóa. Không thể khôi phục danh sách sau thao tác này.</p><div className="flex gap-2"><Button className="min-h-11" disabled={deleting} onClick={() => void remove()}>{deleting ? 'Đang xóa…' : 'Xác nhận xóa'}</Button><Button variant="outline" className="min-h-11" disabled={deleting} onClick={() => setConfirmDelete(false)}>Giữ danh sách</Button></div></div>}
    {list.locked ? <p className="mt-4 text-sm leading-6 text-fg-secondary">Bộ lọc được giữ lại nhưng tạm ngưng sau khi hạ gói. <Link href="/pricing" className="text-accent-soft underline underline-offset-4">Xem Plus và Ultra</Link>. Bạn vẫn có thể xóa danh sách này.</p>
      : <>
        {page && <>
          <p className="mt-4 text-sm tabular-nums text-fg-secondary">{page.items.length} phim khớp · đã quét {page.scanned} phim{page.next ? ' · còn trang chưa quét' : ' · đã hết danh sách nguồn'}.</p>
          {page.unavailable > 0 && <p className="mt-2 text-sm text-warn">{page.unavailable} phim không còn trong thư viện hoặc chưa tải được dữ liệu nguồn. Kết quả có thể thiếu; dùng Tải lại danh sách để thử lại.</p>}
          {!page.items.length && <p className="mt-4 text-sm text-fg-secondary">{page.next ? 'Trang đã quét chưa có phim phù hợp. Quét tiếp để kiểm tra phần còn lại.' : 'Chưa có phim phù hợp. Thêm phim vào thư viện hoặc chỉnh bộ lọc.'}</p>}
          <ul className="mt-3 divide-y divide-white/10">{page.items.map(item => <li key={item.movieSlug}><Link href={'/movie/' + item.movieSlug} className="flex min-h-11 items-center justify-between gap-4 py-3 text-sm hover:text-accent-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"><span className="min-w-0 break-words">{item.title}</span>{item.year && <span className="shrink-0 tabular-nums text-fg-muted">{item.year}</span>}</Link></li>)}</ul>
          {page.next && <Button variant="outline" className="mt-4 min-h-11" disabled={loading} onClick={() => void more()}>Quét trang tiếp theo</Button>}
        </>}
        {loading && <p role="status" className="mt-4 text-sm text-fg-secondary">Đang đối chiếu phim…</p>}
      </>}
    {error && <div role="alert" className="mt-4 text-sm text-warn"><p>{error}</p>{!list.locked && <Button variant="outline" className="mt-2 min-h-11" disabled={loading} onClick={() => page?.next ? void more() : setRetry(value => value + 1)}>Thử tải kết quả lại</Button>}</div>}
  </div>
}
