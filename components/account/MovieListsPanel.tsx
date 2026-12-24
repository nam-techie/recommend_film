'use client'

import { MonetizationLink } from '@/components/monetization/MonetizationLink'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { User } from 'firebase/auth'
import { useAuth } from '@/components/auth/AuthProvider'
import { useEntitlement } from '@/hooks/useEntitlement'
import { Button } from '@/components/ui/button'
import { LIST_LIMIT, LIST_MOVIE_LIMIT, type ListsResponse, type ListSummary } from '@/lib/movie-lists'
import { ListEditor, type ListApi } from './MovieListEditor'
import { ListResult } from './MovieListResult'

type Api = ListApi
const message = (error: unknown) => error instanceof Error ? error.message : 'Chưa hoàn tất thao tác. Hãy thử lại.'


export function MovieListsPanel({ libraryVersion = '' }: { libraryVersion?: string }) {
  const { user } = useAuth()
  const { entitlement } = useEntitlement()
  if (!user) return null
  const plan = entitlement?.uid === user.uid ? entitlement.plan : 'normal'
  return <ListsRequest key={user.uid + ':' + plan} user={user} libraryVersion={libraryVersion} />
}

function ListsRequest({ user, libraryVersion }: { user: Pick<User, 'uid' | 'getIdToken'>; libraryVersion: string }) {
  const lifetime = useRef<AbortController | null>(null)
  const [data, setData] = useState<ListsResponse | null>(null)
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  const [selected, setSelected] = useState<string | null>(null)
  const [editor, setEditor] = useState<ListSummary | 'new' | null>(null)
  useEffect(() => { const controller = new AbortController(); lifetime.current = controller; return () => controller.abort() }, [])
  const api: Api = useCallback(async <T,>(path: string, body?: unknown, method = 'GET'): Promise<T> => {
    const signal = lifetime.current!.signal
    const token = await user.getIdToken()
    signal.throwIfAborted()
    const response = await fetch('/api/me/lists' + path, { method, signal, cache: 'no-store',
      headers: { Authorization: 'Bearer ' + token, ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}) })
    const payload = await response.json()
    signal.throwIfAborted()
    if (!response.ok) throw new Error(payload.error || 'Chưa tải được danh sách. Hãy thử lại.')
    return payload as T
  }, [user.uid, user.getIdToken])
  const refresh = useCallback(() => setRevision(value => value + 1), [])
  useEffect(() => { window.addEventListener('focus', refresh); return () => window.removeEventListener('focus', refresh) }, [refresh])
  useEffect(() => {
    let active = true; setError('')
    void api<ListsResponse>('').then(value => { if (active) setData(value) }).catch(reason => { if (active) setError(message(reason)) })
    return () => { active = false }
  }, [api, revision, libraryVersion])
  const list = data?.lists.find(item => item.id === selected)
  return <section aria-label="Danh sách riêng" className="my-7 border-t border-white/10 pt-7">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><h2 className="text-xl font-semibold">Danh sách riêng</h2><p className="mt-2 max-w-2xl text-sm leading-6 text-fg-secondary">Gom phim đã lưu theo cách của bạn. Chỉ bạn xem được; không thay đổi thư viện hoặc lịch sử.</p></div>
      <div className="flex flex-wrap gap-2"><Button variant="outline" className="min-h-11" onClick={refresh}>Tải lại danh sách</Button><Button className="min-h-11" disabled={!data || data.lists.length >= LIST_LIMIT || Boolean(editor)} onClick={() => setEditor('new')}>Tạo danh sách</Button></div>
    </div>
    {error && <p role="alert" className="mt-4 text-sm text-warn">{error}</p>}
    {!data && !error && <p role="status" className="mt-4 text-sm text-fg-secondary">Đang tải danh sách…</p>}
    {data && <>
      <p className="mt-3 text-xs leading-5 text-fg-muted">{data.lists.length}/{LIST_LIMIT} danh sách · tối đa {LIST_MOVIE_LIMIT} phim/danh sách thủ công. Smart Lists lọc thư viện, không tìm toàn bộ kho phim.</p>
      {!data.canUseSmartLists && <p className="mt-3 text-sm text-fg-secondary">Danh sách thủ công miễn phí. <MonetizationLink context="smart_list" locked href="/pricing" className="text-accent-soft underline underline-offset-4">Plus/Ultra mở Smart Lists</MonetizationLink>; danh sách đã tạo vẫn được giữ khi hạ gói.</p>}
      {editor && <ListEditor key={editor === 'new' ? 'new' : editor.id} api={api} list={editor === 'new' ? undefined : editor} canUseSmart={data.canUseSmartLists}
        onCancel={() => setEditor(null)} onSaved={id => { setEditor(null); setSelected(id); refresh() }} />}
      {!data.lists.length && !editor && <p className="py-7 text-sm text-fg-secondary">Chưa có danh sách riêng. Bắt đầu với phim cuối tuần hoặc một bộ lọc bạn hay dùng.</p>}
      <div className="mt-5 flex flex-wrap gap-2" aria-label="Chọn danh sách">{data.lists.map(item => <button key={item.id} type="button" aria-pressed={selected === item.id} onClick={() => setSelected(item.id)}
        className={'min-h-11 max-w-full break-words rounded-lg border px-3 py-2 text-left text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ' + (selected === item.id ? 'border-accent bg-accent/10 text-accent-soft' : 'border-white/15 text-fg-secondary hover:text-fg')}>
        {item.name}{item.kind === 'smart' ? item.locked ? ' · Smart List tạm khóa' : ' · Smart List' : ''}</button>)}</div>
      {list && <ListResult key={list.id + ':' + list.revision + ':' + list.locked + ':' + revision + ':' + libraryVersion} api={api} list={list} onEdit={() => setEditor(list)} onDeleted={() => { setSelected(null); setEditor(null); refresh() }} />}
    </>}
  </section>
}
