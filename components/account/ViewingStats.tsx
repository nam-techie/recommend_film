'use client'

import { useEffect, useState } from 'react'
import type { User } from 'firebase/auth'
import { Loader2 } from 'lucide-react'
import Link from '@/components/AppLink'
import { ActivityHeatmap } from '@/components/account/ActivityHeatmap'
import { useAuth } from '@/components/auth/AuthProvider'
import { MonetizationLink } from '@/components/monetization/MonetizationLink'
import { Button } from '@/components/ui/button'
import { useEntitlement } from '@/hooks/useEntitlement'
import type { AccountPlan } from '@/lib/monetization'
import type { MovieDnaResponse } from '@/lib/movie-dna'
import type { ViewingAnalytics } from '@/lib/viewing-analytics'

const hours = (minutes: number) => minutes < 60 ? `${minutes} phút` : `${(minutes / 60).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} giờ`

export function ViewingStats() {
  const { user } = useAuth()
  const { entitlement } = useEntitlement()
  if (!user) return null
  const plan = entitlement?.uid === user.uid ? entitlement.plan : 'normal'
  // Remount on identity or plan change: never paint the previous account's details.
  return <Stats key={`${user.uid}:${plan}`} user={user} plan={plan} />
}

function Stats({ user, plan }: { user: Pick<User, 'uid' | 'getIdToken'>; plan: AccountPlan }) {
  const [data, setData] = useState<{ viewing: ViewingAnalytics; taste?: MovieDnaResponse } | null>(null)
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  const reload = () => { setData(null); setError(''); setRevision((value) => value + 1) }
  useEffect(() => {
    window.addEventListener('cinemind:personalization-changed', reload)
    return () => window.removeEventListener('cinemind:personalization-changed', reload)
  }, [])
  useEffect(() => {
    const controller = new AbortController()
    void (async () => {
      try {
        const token = await user.getIdToken()
        const read = async (path: string) => {
          const response = await fetch(`/api/me/${path}`, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store', signal: controller.signal })
          const payload = await response.json()
          if (!response.ok) throw new Error(payload.error || 'Chưa tải được thống kê. Hãy thử lại.')
          return payload
        }
        // The full statistics already hold the genres; only the free plan needs its two-genre preview.
        const [viewing, taste] = await Promise.all([read('viewing-analytics'), plan === 'normal' ? read('movie-dna') : undefined])
        if (!controller.signal.aborted) setData({ viewing, taste })
      } catch (failure) {
        if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : 'Chưa tải được thống kê. Hãy thử lại.')
      }
    })()
    return () => controller.abort()
  }, [user, plan, revision])

  if (error) return <Notice title="Chưa tải được thống kê" text={error} action={<Button variant="outline" className="h-11" onClick={reload}>Thử lại</Button>} role="alert" />
  if (!data) return <p role="status" className="flex items-center gap-3 py-10 text-sm text-fg-secondary"><Loader2 className="h-5 w-5 animate-spin" aria-hidden />Đang tính…</p>
  const { viewing, taste } = data
  if (viewing.state === 'disabled') return <Notice title="Thống kê đang tắt" text="Bạn đã tắt cá nhân hóa, nên CineMind không đọc lịch sử xem của bạn." action={<Button asChild variant="outline" className="h-11"><Link href="/account?tab=privacy">Bật lại</Link></Button>} />
  if (viewing.state === 'empty') return <Notice title="Chưa có gì để thống kê" text="Xem vài phim rồi quay lại đây, bạn sẽ thấy mình hay xem gì và xem lúc nào." action={<Button asChild variant="play" className="h-11 rounded-full px-6"><Link href="/top-rated">Chọn phim để xem</Link></Button>} />

  const { basic, full, advanced } = viewing
  const shifts = advanced?.state === 'ready' ? advanced.shifts.filter((shift) => Math.abs(shift.change) >= 3) : []
  const [monthBefore, lastMonth] = full?.months.slice(-2) || []

  return (
    <div className="space-y-6">
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[['Thời gian xem', hours(basic.minutes)], ['Phim', basic.titles.toLocaleString('vi-VN')], ['Tập', basic.episodes.toLocaleString('vi-VN')], full?.completionPercent != null ? ['Xem hết tập', `${full.completionPercent}%`] : ['Lượt xem', basic.sessions.toLocaleString('vi-VN')]].map(([label, value]) => (
          <div key={label} className="rounded-lg border border-border bg-surface-1 p-4"><dt className="text-sm text-fg-muted">{label}</dt><dd className="mt-1 font-display text-2xl font-bold text-fg">{value}</dd></div>
        ))}
      </dl>

      <ActivityHeatmap title="Lịch xem phim" summary="Mỗi ô là một ngày, càng đậm là xem càng lâu" values={viewing.days} steps={[1, 30, 60, 120]} describe={(minutes) => minutes ? hours(Math.round(minutes)) : 'không xem'} weeks={25} />

      {full && <Card title="Mỗi tuần bạn xem bao nhiêu"><WeekColumns weeks={full.weeks} /></Card>}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {full
          ? <Card title="Thể loại hay xem"><Bars rows={full.genres.slice(0, 6)} /></Card>
          : taste && taste.genres.length > 0 && <Card title="Thể loại hay xem"><ol className="space-y-2 text-base font-semibold text-fg">{taste.genres.map((genre, index) => <li key={genre.name}><span className="mr-3 text-fg-muted">{index + 1}</span>{genre.name}</li>)}</ol></Card>}
        {full && <Card title="Giờ hay xem"><Bars rows={full.timeBands} /></Card>}
      </div>

      {lastMonth && lastMonth.minutes > 0 && (
        <Card title={`Tháng ${Number(lastMonth.label.slice(5))}`}>
          <p className="text-base leading-7 text-fg-secondary">Bạn xem <strong className="text-fg">{hours(lastMonth.minutes)}</strong>{monthBefore?.minutes > 0 && lastMonth.minutes !== monthBefore.minutes && <>, {lastMonth.minutes > monthBefore.minutes ? 'nhiều' : 'ít'} hơn tháng trước đó {hours(Math.abs(lastMonth.minutes - monthBefore.minutes))}</>}.</p>
        </Card>
      )}

      {advanced && (shifts.length > 0 || advanced.newGenres.length > 0) && (
        <Card title="Gu phim gần đây">
          <ul className="space-y-2 text-base leading-7 text-fg-secondary">
            {shifts.slice(0, 4).map((shift) => <li key={shift.name}>{shift.change > 0 ? 'Xem nhiều hơn' : 'Xem ít hơn'} <strong className="text-fg">{shift.name}</strong>: từ {shift.previousPercent}% thành {shift.recentPercent}%</li>)}
            {advanced.newGenres.length > 0 && <li>Mới xem gần đây: <strong className="text-fg">{advanced.newGenres.slice(0, 4).join(', ')}</strong></li>}
          </ul>
        </Card>
      )}

      {!full && <p className="text-sm leading-6 text-fg-secondary">Plus và Ultra có thêm biểu đồ từng tuần, giờ hay xem và mức xem hết tập. <MonetizationLink context="movie_dna" locked href="/pricing" className="font-semibold text-accent-soft underline underline-offset-4">So sánh các gói</MonetizationLink></p>}
      <p className="text-sm text-fg-muted">Tính trong 180 ngày qua. <Link href="/account?tab=privacy" className="underline underline-offset-4 hover:text-fg">Quản lý cá nhân hóa</Link></p>
    </div>
  )
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="rounded-lg border border-border bg-surface-1 p-5 sm:p-6"><h2 className="mb-5 font-semibold text-fg">{title}</h2>{children}</section>
}

function Notice({ title, text, action, role }: { title: string; text: string; action: React.ReactNode; role?: 'alert' }) {
  return <div role={role} className="rounded-lg border border-border bg-surface-1 px-6 py-14 text-center"><h2 className="text-title-2 text-fg">{title}</h2><p className="mx-auto mt-2 max-w-md text-sm leading-6 text-fg-secondary">{text}</p><div className="mt-6">{action}</div></div>
}

/** One colour, value at the end of each bar. */
function Bars({ rows }: { rows: Array<{ name: string; percent: number }> }) {
  const most = Math.max(1, ...rows.map((row) => row.percent))
  return (
    <dl className="space-y-3">
      {rows.map((row) => (
        <div key={row.name} className="grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)] items-center gap-4 text-sm">
          <dt className="truncate text-fg-secondary" title={row.name}>{row.name}</dt>
          <dd className="flex items-center gap-3">
            <span className="flex-1"><span className="block h-3 rounded-r bg-accent" style={{ width: `${row.percent / most * 100}%` }} aria-hidden /></span>
            <span className="w-10 shrink-0 text-right font-semibold tabular-nums text-fg">{row.percent}%</span>
          </dd>
        </div>
      ))}
    </dl>
  )
}

/** Eight weeks, oldest first. The biggest and the newest carry their value; the others show it on hover or focus. */
function WeekColumns({ weeks }: { weeks: Array<{ label: string; minutes: number; sessions: number }> }) {
  const most = Math.max(1, ...weeks.map((week) => week.minutes))
  const top = weeks.findIndex((week) => week.minutes === most)
  return (
    <ol className="flex items-end gap-1 sm:gap-3">
      {weeks.map((week, index) => {
        const text = `Tuần từ ${week.label}: ${hours(week.minutes)}, ${week.sessions} lượt xem`
        return (
          <li key={week.label} className="group/week min-w-0 flex-1">
            <button type="button" aria-label={text} title={text} className="flex w-full cursor-default flex-col items-center gap-2 rounded-md py-1">
              <span className="flex h-40 w-full flex-col items-center justify-end border-b border-border">
                <span className={`mb-1 whitespace-nowrap text-xs font-semibold tabular-nums text-fg ${index === top || index === weeks.length - 1 ? '' : 'opacity-0 group-hover/week:opacity-100 group-focus-within/week:opacity-100'}`} aria-hidden>{hours(week.minutes)}</span>
                <span className="w-full max-w-6 rounded-t bg-accent transition-colors group-hover/week:bg-accent-soft group-focus-within/week:bg-accent-soft" style={{ height: `${week.minutes / most * 78}%` }} aria-hidden />
              </span>
              <span className="text-xs text-fg-muted" aria-hidden>{week.label}</span>
            </button>
          </li>
        )
      })}
    </ol>
  )
}
