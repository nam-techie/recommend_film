'use client'

import { useCallback, useEffect, useState } from 'react'
import { AlertTriangle, CheckCircle2, ChevronRight } from 'lucide-react'
import Link from '@/components/AppLink'
import { AccessDenied, AdminLogin, AdminShell } from '@/components/admin/AdminShell'
import { AdminPage, AdminSection, AdminState } from '@/components/admin/AdminPrimitives'
import { LivePersonRow } from '@/components/admin/LivePersonRow'
import { useAdminApi } from '@/hooks/useAdminApi'
import { useLivePeople } from '@/hooks/useLivePeople'
import { duration } from '@/lib/admin-live'
import { sumDays, type AdminDashboardSnapshot, type DashboardDay } from '@/lib/admin-dashboard'
import { cn } from '@/lib/utils'

const number = new Intl.NumberFormat('vi-VN')
const measures = [
  { key: 'views', label: 'Lượt xem', format: (value: number) => number.format(value) },
  { key: 'hours', label: 'Giờ xem', format: (value: number) => `${number.format(value)} giờ` },
  { key: 'newUsers', label: 'Người mới', format: (value: number) => number.format(value) },
  { key: 'revenue', label: 'Doanh thu', format: (value: number) => `${number.format(value)}đ` },
] as const

function change(now: number, before: number) {
  if (!before) return now ? 'tuần trước chưa có' : 'tuần trước cũng vậy'
  const percent = Math.round((now - before) / before * 100)
  return percent === 0 ? 'bằng tuần trước' : `${percent > 0 ? 'tăng' : 'giảm'} ${Math.abs(percent)}% so với tuần trước`
}

/** Four numbers for the last seven days; picking one draws its fourteen days below. */
function Trend({ days }: { days: DashboardDay[] }) {
  const [picked, setPicked] = useState<typeof measures[number]['key']>('views')
  const measure = measures.find((item) => item.key === picked)!
  const max = Math.max(...days.map((day) => day[picked]), 1)
  const empty = days.every((day) => !day[picked])
  return <AdminSection className="overflow-hidden rounded-xl" title="7 ngày qua">
    <div role="group" aria-label="Chọn số liệu" className="grid grid-cols-2 gap-px bg-white/[0.08] xl:grid-cols-4">
      {measures.map((item) => { const now = sumDays(days.slice(7), item.key); return <button key={item.key} type="button" aria-pressed={item.key === picked} onClick={() => setPicked(item.key)} className={cn('flex flex-col bg-surface-1 px-4 py-4 text-left hover:bg-surface-2', item.key === picked && 'shadow-[inset_0_-2px_0_hsl(var(--accent))]')}>
        <span className="block text-sm text-fg-secondary">{item.label}</span><span className="mt-1 block text-2xl font-bold">{item.format(now)}</span><span className="mt-1 block text-xs text-fg-muted">{change(now, sumDays(days.slice(0, 7), item.key))}</span>
      </button> })}
    </div>
    <div className="px-4 pb-4 pt-5">
      {empty ? <p className="py-10 text-center text-sm text-fg-muted">Chưa có {measure.label.toLocaleLowerCase('vi')} nào trong 14 ngày.</p> : <>
        <div aria-hidden className="flex h-36 items-end gap-0.5 border-b border-white/15">{days.map((day, index) => <div key={day.key} className="group relative flex h-full flex-1 items-end justify-center">
          <span className={cn('w-full max-w-6 rounded-t', index < 7 ? 'bg-fg/25' : 'bg-accent')} style={{ height: day[picked] ? `${Math.max(2, day[picked] / max * 100)}%` : 0 }} />
          <span className={cn('pointer-events-none absolute -top-3 z-10 hidden whitespace-nowrap rounded-md border border-white/10 bg-surface-3 px-2 py-1 text-xs group-hover:block', index < 3 ? 'left-0' : index > 10 && 'right-0')}><strong>{measure.format(day[picked])}</strong> · {day.label}</span>
        </div>)}</div>
        <div aria-hidden className="mt-2 flex justify-between text-xs text-fg-muted"><span>{days[0].label}</span><span>{days[7].label}</span><span>hôm nay</span></div>
        <p aria-hidden className="mt-3 flex flex-wrap gap-4 text-xs text-fg-secondary"><span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-accent" />7 ngày qua</span><span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-fg/25" />7 ngày trước đó</span></p>
        <table className="sr-only"><caption>{measure.label} theo ngày</caption><tbody>{days.map((day) => <tr key={day.key}><th scope="row">{day.label}</th><td>{measure.format(day[picked])}</td></tr>)}</tbody></table>
      </>}
    </div>
  </AdminSection>
}

export function AdminDashboardPage() {
  const { user, loading: authLoading, logout, request, denied } = useAdminApi()
  const live = useLivePeople(30_000)
  const [data, setData] = useState<AdminDashboardSnapshot | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const load = useCallback(async () => {
    if (!user) return
    setLoading(true); setError(null)
    try { setData(await request<AdminDashboardSnapshot>('/api/admin/dashboard')) }
    catch (next) { setError(next instanceof Error ? next.message : 'Không thể tải dashboard.') }
    finally { setLoading(false) }
  }, [request, user])
  useEffect(() => { void load() }, [load])
  const signOut = () => void logout().catch(() => undefined)

  if (authLoading) return <AdminState kind="loading" title="Đang tải" />
  if (!user) return <AdminLogin />
  if (denied) return <AccessDenied message="Tài khoản này không có quyền quản trị." onLogout={signOut} />
  const here = live.data?.people.filter((person) => person.online) || []

  return <AdminShell viewer={{ uid: user.uid, email: user.email }} refreshedAt={data?.generatedAt || Date.now()} refreshing={loading} onRefresh={() => { void load(); void live.reload() }} onLogout={signOut}>
    <AdminPage><h1 className="sr-only">Tổng quan</h1><div className="mx-auto max-w-shell space-y-5">
      {error && <p role="alert" className="rounded-xl border border-bad/25 bg-bad/10 p-3 text-sm text-bad">{error}</p>}
      {data?.problems.map((problem) => <p key={problem} role="alert" className="flex items-center gap-2 rounded-xl border border-warn/25 bg-warn/10 p-3 text-sm text-warn"><AlertTriangle className="h-4 w-4 shrink-0" aria-hidden />{problem}</p>)}
      {!data ? !error && <AdminState kind="loading" title="Đang tải số liệu" /> : <>
        <section aria-labelledby="attention" className="rounded-xl border border-white/[0.08] bg-surface-1 p-4">
          <h2 id="attention" className="text-sm font-semibold">Cần bạn xử lý</h2>
          {data.attention.length
            ? <ul className="mt-3 flex flex-wrap gap-2">{data.attention.map((item) => <li key={item.key}><Link href={item.href} className="flex min-h-11 items-center gap-2 rounded-full border border-accent/30 bg-accent/10 pl-4 pr-3 text-sm hover:border-accent"><strong>{number.format(item.count)}</strong>{item.label}<ChevronRight className="h-4 w-4 text-fg-muted" aria-hidden /></Link></li>)}</ul>
            : <p className="mt-2 flex items-center gap-2 text-sm text-fg-secondary"><CheckCircle2 className="h-4 w-4 text-ok" aria-hidden />Không có việc nào đang chờ.</p>}
        </section>
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(22rem,1fr)]">
          <div className="min-w-0 space-y-5">
            <Trend days={data.days} />
            <AdminSection className="overflow-hidden rounded-xl" title="Phim được xem nhiều trong 7 ngày" actions={<Link href="/admin/analytics" className="text-sm font-semibold text-accent-soft hover:underline">Xem thêm</Link>}>
              {data.films.length ? <ol className="divide-y divide-white/[0.07]">{data.films.map((film, index) => <li key={film.slug}><Link href={`/movie/${film.slug}`} className="flex items-center gap-3 px-5 py-3 text-sm hover:bg-white/[0.035]"><span className="w-5 text-fg-muted">{index + 1}</span><span className="min-w-0 flex-1 truncate font-semibold">{film.title}</span><span className="shrink-0 text-xs text-fg-muted">{duration(film.seconds)} · {film.viewers} người</span></Link></li>)}</ol>
                : <p className="px-5 py-8 text-center text-sm text-fg-muted">{data.viewsSince ? 'Tuần này chưa có ai xem.' : 'Lượt xem bắt đầu được ghi từ bản cập nhật này.'}</p>}
            </AdminSection>
          </div>
          <div className="min-w-0 space-y-5">
            <AdminSection className="overflow-hidden rounded-xl" title={live.data ? `${live.data.watching} đang xem · ${live.data.online} online` : 'Đang online'} description={live.error || undefined} actions={<Link href="/admin/live" className="text-sm font-semibold text-accent-soft hover:underline">Xem tất cả</Link>}>
              <div className="divide-y divide-white/[0.07]">{(here.length ? here : live.data?.people || []).slice(0, 6).map((person) => <LivePersonRow key={person.uid} person={person} now={live.data!.generatedAt} />)}</div>
            </AdminSection>
            <AdminSection className="overflow-hidden rounded-xl" title="Hiện có"><dl className="divide-y divide-white/[0.07] text-sm">{([
              ['Tài khoản', `${number.format(data.memberships.total)}`, '/admin/users'],
              ['Đang có gói trả phí', `${data.memberships.premium} Plus · ${data.memberships.ultra} Ultra`, '/admin/users'],
              ['Doanh thu tháng này', `${number.format(data.revenueMonth)}đ`, '/admin/orders'],
              ['Phòng công khai đang mở', data.rooms ? `${data.rooms.active} phòng · ${data.rooms.participants} người` : 'chưa rõ', '/watch-party'],
              ['Mã giảm giá đang chạy', number.format(data.discountsActive), '/admin/discounts'],
            ] as const).map(([label, value, href]) => <div key={label} className="flex items-center justify-between gap-4 px-5 py-3"><dt className="text-fg-secondary">{label}</dt><dd><Link href={href} className="font-semibold hover:text-accent-soft">{value}</Link></dd></div>)}</dl></AdminSection>
          </div>
        </div>
      </>}
    </div></AdminPage>
  </AdminShell>
}
