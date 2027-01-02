import 'server-only'

import { getDatabase } from 'firebase-admin/database'
import { buildMembershipBreakdown, type AdminDashboardSnapshot, type AttentionItem } from '@/lib/admin-dashboard'
import type { PlaybackSessionRecord } from '@/lib/analytics'
import type { PaymentOrder } from '@/lib/payment'
import { vietnamDayKey } from '@/lib/server/analytics'
import { getFirebaseAdminApp } from '@/lib/server/firebase-admin'

const DAY = 86_400_000
const DAYS = 14
const read = async <T>(path: string) => ((await getDatabase(getFirebaseAdminApp()).ref(path).get()).val() || {}) as Record<string, T>
const count = <T>(rows: Record<string, T>, keep: (row: T) => boolean) => Object.values(rows).filter(keep).length

export async function getAttention(): Promise<AttentionItem[]> {
  const late = Date.now() - 10 * 60_000
  const [feedback, orders, cases, claims, emails] = await Promise.all([
    read<{ status: string }>('support/feedback'), read<PaymentOrder>('monetization/paymentOrders'), read<{ status: string }>('community/moderationCases'),
    read<{ status: string }>('githubStar/claims'), read<{ status: string; createdAt: number }>('monetization/transactionalEmailOutbox'),
  ])
  const items: AttentionItem[] = [
    { key: 'orders', label: 'đơn hàng cần đối soát', count: count(orders, (row) => row.status === 'requires_review' || row.status === 'refund_pending'), href: '/admin/orders' },
    { key: 'cases', label: 'báo cáo cộng đồng chưa xử lý', count: count(cases, (row) => row.status === 'open' || row.status === 'in_review'), href: '/admin/community' },
    { key: 'feedback', label: 'góp ý chờ duyệt', count: count(feedback, (row) => row.status === 'new'), href: '/admin/feedback' },
    { key: 'claims', label: 'yêu cầu GitHub Star chờ duyệt', count: count(claims, (row) => row.status === 'pending' || row.status === 'needs_proof'), href: '/admin/github-stars' },
    { key: 'emails', label: 'email chưa gửi được', count: count(emails, (row) => row.status === 'failed' || (row.status === 'pending' && row.createdAt < late)), href: '/admin/audit' },
  ]
  return items.filter((item) => item.count > 0)
}

async function readRooms() {
  const base = (process.env.WATCH_PARTY_INTERNAL_URL || process.env.NEXT_PUBLIC_WATCH_PARTY_API_URL || (process.env.NODE_ENV === 'development' ? 'http://localhost:4001' : '')).replace(/\/$/, '')
  if (!base) return null
  try {
    const response = await fetch(`${base}/api/rooms?limit=24`, { cache: 'no-store', signal: AbortSignal.timeout(2500) })
    if (!response.ok) return null
    const rooms = ((await response.json()) as { rooms?: Array<{ userCount?: number }> }).rooms || []
    return { active: rooms.length, participants: rooms.reduce((total, room) => total + (room.userCount || 0), 0) }
  } catch { return null }
}

/** Counted from the film sessions themselves, so it is right whether or not the nightly roll-up runs. */
export async function getDashboard(): Promise<AdminDashboardSnapshot> {
  const now = Date.now()
  const keys = Array.from({ length: DAYS }, (_, index) => vietnamDayKey(now - (DAYS - 1 - index) * DAY))
  const firstDay: string = keys[0]!, month = keys[DAYS - 1]!.slice(0, 7)
  const [attention, rooms, profiles, entitlements, orders, discounts, health, sessionRows] = await Promise.all([
    getAttention(), readRooms(), read<{ createdAt?: number }>('publicProfiles'), read<{ plan?: string; expiresAt?: number }>('monetization/entitlements'), read<PaymentOrder>('monetization/paymentOrders'),
    read<{ status?: string; startsAt?: number; endsAt?: number }>('monetization/discountCodes'), read<number>('analytics/health'),
    getDatabase(getFirebaseAdminApp()).ref('analytics/playbackSessions').orderByChild('dayKey').startAt(firstDay).get(),
  ])
  const days = new Map(keys.map((key, index) => [key, { key, label: new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit' }).format(now - (DAYS - 1 - index) * DAY), views: 0, hours: 0, revenue: 0, newUsers: 0 }]))
  const week = new Set(keys.slice(-7)), films = new Map<string, { slug: string; title: string; views: number; seconds: number; people: Set<string> }>()
  for (const item of Object.values((sessionRows.val() || {}) as Record<string, PlaybackSessionRecord>)) {
    const day = item.dayKey && days.get(item.dayKey)
    if (!day || !item.dayKey || item.reliability !== 'verified') continue
    day.hours += item.activeSeconds / 3600
    if (item.qualified) day.views += 1
    if (!week.has(item.dayKey)) continue
    const film = films.get(item.movieSlug) || { slug: item.movieSlug, title: item.movieTitle, views: 0, seconds: 0, people: new Set<string>() }
    film.seconds += item.activeSeconds; film.people.add(item.uid); if (item.qualified) film.views += 1
    films.set(item.movieSlug, film)
  }
  for (const profile of Object.values(profiles)) { const day = profile.createdAt && days.get(vietnamDayKey(profile.createdAt)); if (day) day.newUsers += 1 }
  let revenueMonth = 0
  for (const order of Object.values(orders)) {
    if (order.environment !== 'production' || order.status !== 'paid' || order.fulfillmentStatus !== 'fulfilled') continue
    const key = vietnamDayKey(order.paidAt || order.updatedAt), day = days.get(key)
    if (key.startsWith(month)) revenueMonth += order.snapshot.finalAmount
    if (day) day.revenue += order.snapshot.finalAmount
  }
  const plans = Object.fromEntries(Object.entries(entitlements).filter(([, value]) => !value.expiresAt || value.expiresAt > now).map(([uid, value]) => [uid, value.plan || 'normal']))
  const recentError = Number(health.lastErrorAt) > Math.max(Number(health.lastSuccessfulStartAt) || 0, now - DAY)
  return {
    generatedAt: now, attention, days: [...days.values()].map((day) => ({ ...day, hours: Math.round(day.hours * 10) / 10 })),
    viewsSince: Number(health.firstSessionAt) || null,
    films: [...films.values()].map(({ people, ...film }) => ({ ...film, viewers: people.size })).sort((a, b) => b.seconds - a.seconds).slice(0, 8),
    memberships: buildMembershipBreakdown(Object.keys(profiles), plans), revenueMonth, rooms,
    discountsActive: count(discounts, (item) => item.status === 'active' && (item.startsAt || 0) <= now && (item.endsAt || 0) > now),
    problems: [...(rooms ? [] : ['Máy chủ xem chung chưa phản hồi.']), ...(recentError ? [`Ghi nhận lượt xem đang lỗi (${String(health.lastErrorCode)}).`] : [])],
  }
}
