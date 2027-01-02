'use client'

import { useEffect, useState } from 'react'
import { AdminState } from '@/components/admin/AdminPrimitives'
import { duration } from '@/lib/admin-live'
import type { AdminSensitiveTimelineItem, LegacyWatchHistoryItem } from '@/lib/admin-user-insights'
import type { OnlinePresence } from '@/lib/online-presence'

const date = (value: number | null | undefined) => value ? new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short' }).format(value) : '—'
const named = (title: string, episode?: string) => `${title}${episode && !/^full$/i.test(episode) ? ` · ${episode}` : ''}`
const list = 'mt-3 max-h-80 divide-y divide-white/[0.07] overflow-y-auto text-sm'

/** What one person did: visits, viewing sessions and where each film was left. */
export function UserAnalyticsActivity({ uid, presence, presenceUnavailable, request }: { uid: string; presence: OnlinePresence | null; presenceUnavailable: boolean; request: <T>(path: string) => Promise<T> }) {
  const [data, setData] = useState<{ sessions: AdminSensitiveTimelineItem[]; films: LegacyWatchHistoryItem[] } | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    let active = true
    setData(null); setError(null)
    void request<NonNullable<typeof data>>(`/api/admin/users/${encodeURIComponent(uid)}/activity`).then((next) => { if (active) setData(next) }, (next) => { if (active) setError(next instanceof Error ? next.message : 'Không tải được hoạt động.') })
    return () => { active = false }
  }, [request, uid])

  return <div className="mt-6 space-y-7">
    <section><h3 className="font-semibold">Lần truy cập <span className="text-sm font-normal text-fg-muted">30 ngày</span></h3>
      {presenceUnavailable ? <p className="mt-2 text-sm text-warn">Không cập nhật được trạng thái online.</p> : !presence ? <p className="mt-2 text-sm text-fg-muted">Đang tải…</p> : <>
        <p role="status" className="mt-1 text-sm text-fg-secondary">{presence.online ? `Đang online từ ${date(presence.onlineSince)}, ${presence.connections} tab hoặc thiết bị` : presence.lastSeen ? `Online lần cuối ${date(presence.lastSeen)}` : 'Chưa ghi nhận lần online nào'}</p>
        {presence.sessions.length > 0 && <ul className={list}>{presence.sessions.map((session) => <li key={session.id} className="flex justify-between gap-4 py-2.5"><span>{date(session.startedAt)}</span><span className="text-fg-muted">{session.online ? 'đang online · ' : ''}{duration(session.seconds)}</span></li>)}</ul>}
      </>}
    </section>
    {error ? <p role="alert" className="text-sm text-bad">{error}</p> : !data ? <AdminState kind="loading" title="Đang tải phim đã xem" /> : <>
      <section><h3 className="font-semibold">Phim đang xem dở và đã xem <span className="text-sm font-normal text-fg-muted">90 ngày</span></h3>
        {data.films.length ? <ul className={list}>{data.films.map((item) => <li key={`${item.movieSlug}:${item.episodeId}`} className="flex justify-between gap-4 py-2.5"><span className="min-w-0 truncate">{named(item.movieTitle, item.episodeName)}</span><span className="shrink-0 text-fg-muted">{Math.round(item.percentage)}% · {date(item.updatedAt)}</span></li>)}</ul> : <p className="mt-2 text-sm text-fg-muted">Chưa xem phim nào.</p>}
      </section>
      <section><h3 className="font-semibold">Từng lần xem <span className="text-sm font-normal text-fg-muted">30 ngày</span></h3>
        {data.sessions.length ? <ul className={list}>{data.sessions.map((item) => <li key={item.sessionId} className="flex justify-between gap-4 py-2.5"><span className="min-w-0 truncate">{named(item.movieTitle, item.episodeName)}</span><span className="shrink-0 text-fg-muted">{duration(item.activeSeconds)}{item.source === 'watch_party' ? ' · xem chung' : ''} · {date(item.startedAt)}</span></li>)}</ul> : <p className="mt-2 text-sm text-fg-muted">Chưa có lần xem nào được ghi.</p>}
      </section>
    </>}
  </div>
}
