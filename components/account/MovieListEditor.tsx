'use client'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { LIST_MOVIE_LIMIT, SMART_RULE_LABELS, type ListInput, type ListSummary, type ListPage, type SmartRule } from '@/lib/movie-lists'
import type { WatchlistMovie } from '@/lib/account-types'
export type ListApi = <T>(path: string, body?: unknown, method?: string) => Promise<T>
const inputClass = 'mt-2 min-h-11 w-full rounded-lg border border-white/15 bg-surface-2 px-3 py-2 text-sm text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent'

export function ListEditor({ api, list, canUseSmart, onCancel, onSaved }: { api: ListApi; list?: ListSummary; canUseSmart: boolean; onCancel: () => void; onSaved: (id: string) => void }) {
  const [name, setName] = useState(list?.name || '')
  const [kind, setKind] = useState<ListInput['kind']>(list?.kind || 'manual')
  const [rules, setRules] = useState<SmartRule[]>(list?.rules || [])
  const [movies, setMovies] = useState<string[]>(list?.movies || [])
  const [library, setLibrary] = useState<WatchlistMovie[]>([])
  const [next, setNext] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [libraryError, setLibraryError] = useState('')
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    if (kind !== 'manual') return
    let active = true; setLoading(true); setLibraryError('')
    void api<ListPage>('/library').then(page => { if (active) { setLibrary(page.items); setNext(page.next); setLoaded(true) } })
      .catch(reason => { if (active) setLibraryError(reason.message) }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [api, kind, retry])
  async function more() {
    if (!next || loading) return
    setLoading(true); setLibraryError('')
    try { const page = await api<ListPage>('/library?after=' + encodeURIComponent(next)); setLibrary(items => [...items, ...page.items.filter(item => !items.some(old => old.movieSlug === item.movieSlug))]); setNext(page.next) }
    catch (reason) { setLibraryError(reason instanceof Error ? reason.message : 'Chưa tải được thư viện.') }
    finally { setLoading(false) }
  }
  async function save(event: React.FormEvent) {
    event.preventDefault(); if (busy) return
    setBusy(true); setError('')
    try {
      const result = await api<{ list: ListSummary }>(list ? '/' + list.id : '', { name, kind, rules: kind === 'smart' ? rules : [], movies: kind === 'manual' ? movies : [], ...(list ? { revision: list.revision } : {}) }, list ? 'PATCH' : 'POST')
      onSaved(result.list.id)
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Chưa lưu được danh sách.') }
    finally { setBusy(false) }
  }
  return <form onSubmit={save} className="mt-6 space-y-5 border-y border-white/10 py-6" aria-label={list ? 'Chỉnh danh sách' : 'Tạo danh sách riêng'}>
    <h3 className="text-lg font-semibold">{list ? 'Chỉnh danh sách' : 'Danh sách mới'}</h3>
    <label className="block text-sm font-medium">Tên danh sách<input autoFocus value={name} onChange={event => setName(event.target.value)} required maxLength={80} className={inputClass} disabled={busy} /></label>
    {!list && <label className="block text-sm font-medium">Cách chọn phim<select value={kind} onChange={event => setKind(event.target.value as ListInput['kind'])} className={inputClass} disabled={busy}>
      <option value="manual">Tự chọn phim đã lưu</option><option value="smart" disabled={!canUseSmart}>Smart List · Plus / Ultra</option>
    </select></label>}
    {kind === 'smart' ? <fieldset disabled={busy || !canUseSmart}><legend className="text-sm font-semibold">Phim phải khớp tất cả bộ lọc đã chọn</legend>
      <div className="mt-3 space-y-1">{(Object.entries(SMART_RULE_LABELS) as [SmartRule, string][]).map(([rule, label]) => <label key={rule} className="flex min-h-11 cursor-pointer items-center gap-3 text-sm text-fg-secondary">
        <input type="checkbox" className="h-4 w-4 accent-accent" checked={rules.includes(rule)} onChange={event => setRules(values => event.target.checked ? [...values, rule] : values.filter(value => value !== rule))} />{label}</label>)}</div>
      <p className="mt-3 text-xs leading-5 text-fg-muted">Cần ít nhất một bộ lọc. “Chưa xem” dựa trên trạng thái bạn đánh dấu, không suy từ lịch sử phát. Thời lượng chỉ nhận phim lẻ có số phút rõ ràng. Thiếu metadata thì không khớp bộ lọc tương ứng; dữ liệu nguồn có thể trễ tối đa 10 phút.</p>
    </fieldset> : <div>
      <h4 className="text-sm font-semibold">Phim đã chọn · {movies.length}/{LIST_MOVIE_LIMIT}</h4>
      {movies.length > 0 && <ul className="mt-2 max-h-48 overflow-y-auto divide-y divide-white/10">{movies.map(slug => <li key={slug} className="flex items-center justify-between gap-3 py-1 text-sm">
        <span className="min-w-0 break-words">{library.find(item => item.movieSlug === slug)?.title || slug}</span><Button type="button" variant="ghost" className="min-h-11 shrink-0" disabled={busy} aria-label={'Bỏ ' + slug} onClick={() => setMovies(values => values.filter(value => value !== slug))}>Bỏ</Button></li>)}</ul>}
      <p className="mt-3 text-xs leading-5 text-fg-muted">Chọn từ thư viện đã lưu. Bỏ khỏi danh sách riêng không xóa phim khỏi thư viện.</p>
      {libraryError && <p role="alert" className="mt-3 text-sm text-warn">{libraryError} <button type="button" className="min-h-11 underline" onClick={() => next ? void more() : setRetry(value => value + 1)}>Thử tải thư viện lại</button></p>}
      <div className="mt-3 max-h-64 overflow-y-auto">{library.map(item => <label key={item.movieSlug} className="flex min-h-11 cursor-pointer items-center gap-3 py-2 text-sm text-fg-secondary">
        <input type="checkbox" className="h-4 w-4 shrink-0 accent-accent" checked={movies.includes(item.movieSlug)} disabled={busy || (!movies.includes(item.movieSlug) && movies.length >= LIST_MOVIE_LIMIT)}
          onChange={event => setMovies(values => event.target.checked ? [...values, item.movieSlug] : values.filter(value => value !== item.movieSlug))} /><span className="break-words">{item.title}</span></label>)}</div>
      {loading && <p role="status" className="mt-3 text-sm text-fg-secondary">Đang tải phim đã lưu…</p>}
      {loaded && !loading && !library.length && <p className="mt-3 text-sm text-fg-secondary">Thư viện đang trống. Bạn có thể tạo danh sách trước rồi lưu phim từ trang chi tiết.</p>}
      {next && <Button type="button" variant="outline" className="mt-3 min-h-11" disabled={loading || busy} onClick={() => void more()}>Tải thêm phim để chọn</Button>}
    </div>}
    {error && <p role="alert" className="text-sm text-warn">{error}</p>}
    <div className="flex flex-wrap gap-2"><Button type="submit" className="min-h-11" disabled={busy || !name.trim() || (kind === 'smart' && (!rules.length || !canUseSmart))}>{busy ? 'Đang lưu…' : 'Lưu danh sách'}</Button><Button type="button" variant="outline" className="min-h-11" disabled={busy} onClick={onCancel}>Hủy chỉnh sửa</Button></div>
  </form>
}
