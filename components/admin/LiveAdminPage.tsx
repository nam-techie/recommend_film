'use client'

import { useState } from 'react'
import { AccessDenied, AdminLogin, AdminShell } from '@/components/admin/AdminShell'
import { AdminPage, AdminPageHeader, AdminState } from '@/components/admin/AdminPrimitives'
import { LivePersonRow } from '@/components/admin/LivePersonRow'
import { useAuth } from '@/components/auth/AuthProvider'
import { Input } from '@/components/ui/input'
import { useLivePeople } from '@/hooks/useLivePeople'
import { cn } from '@/lib/utils'

const filters = [['all', 'Tất cả'], ['watching', 'Đang xem'], ['online', 'Đang online'], ['away', 'Đã rời đi']] as const

export function LiveAdminPage() {
  const { user, loading, logout } = useAuth()
  const { data, error, reload } = useLivePeople(15_000)
  const [filter, setFilter] = useState<typeof filters[number][0]>('all')
  const [query, setQuery] = useState('')
  const signOut = () => void logout().catch(() => undefined)
  if (loading) return <AdminState kind="loading" title="Đang tải" />
  if (!user) return <AdminLogin />
  if (error && !data) return <AccessDenied message={error} onLogout={signOut} />
  const wanted = query.trim().toLocaleLowerCase('vi')
  const people = (data?.people || []).filter((person) => (filter === 'all' || (filter === 'watching' ? person.watching : filter === 'online' ? person.online : !person.online)) && (!wanted || `${person.name} ${person.username || ''}`.toLocaleLowerCase('vi').includes(wanted)))

  return <AdminShell viewer={{ uid: user.uid, email: user.email }} refreshedAt={data?.generatedAt || Date.now()} refreshing={!data} onRefresh={() => void reload()} onLogout={signOut}>
    <AdminPage><div className="mx-auto max-w-4xl">
      <AdminPageHeader title="Ai đang xem" description={data ? `${data.watching} người đang xem phim, ${data.online} người online. Tự cập nhật mỗi 15 giây.` : 'Đang tải…'} />
      <div className="mt-5 flex flex-wrap items-center gap-2">
        {filters.map(([id, label]) => <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)} className={cn('min-h-10 rounded-full border px-4 text-sm font-semibold', filter === id ? 'border-accent bg-accent/15 text-fg' : 'border-white/10 text-fg-secondary hover:text-fg')}>{label}</button>)}
        <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Tìm theo tên" aria-label="Tìm theo tên" className="h-10 w-full sm:ml-auto sm:w-56" />
      </div>
      {error && <p role="status" className="mt-3 text-sm text-warn">{error}</p>}
      <section className="mt-4 divide-y divide-white/[0.07] overflow-hidden rounded-xl border border-white/[0.08] bg-surface-1">
        {people.map((person) => <LivePersonRow key={person.uid} person={person} now={data!.generatedAt} />)}
        {!people.length && <AdminState kind={data ? 'empty' : 'loading'} title={data ? 'Không có ai khớp' : 'Đang tải'} />}
      </section>
    </div></AdminPage>
  </AdminShell>
}
