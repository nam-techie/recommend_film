import 'server-only'
import { type MovieNight, type NightSchedule } from '@/lib/movie-night'
import { hostPolicy, nightDb, nightError, nightRef, readNight, requireNightFriend } from './movie-night-access'

export const NIGHT_REMINDER_LEAD = 10 * 60_000
export function scheduledNight(current: MovieNight, startsAt: unknown, now: number): NightSchedule {
  if (!Number.isSafeInteger(startsAt) || Number(startsAt) < now + 15 * 60_000 || Number(startsAt) > now + 90 * 86400000) nightError('Chọn giờ từ 15 phút đến 90 ngày tới.')
  if (current.kind !== 'night' || current.phase !== 'selected' || !current.winner) nightError('Cần chốt phim cho Movie Night trước khi đặt lịch.', 409)
  return { token: current.revision + 1, startsAt: Number(startsAt), status: 'scheduled', winner: current.winner!, activatedAt: null }
}
export function activateScheduledNight(current: MovieNight, token: number, now: number): MovieNight {
  const schedule = current.schedule
  if (!schedule || schedule.token !== token || schedule.status === 'cancelled' || current.phase !== 'selected' || current.winner !== schedule.winner) return nightError('Lịch đã đổi hoặc bị hủy. Hãy tải lại nhóm.', 409)
  if (schedule.startsAt > now) nightError('Chưa đến giờ Movie Night.', 409)
  if (schedule.status === 'active') return current
  return { ...current, revision: current.revision + 1, updatedAt: now, schedule: { ...schedule, status: 'active', activatedAt: now } }
}
export const scheduleJobKey = (owner: string, id: string, token: number) => owner + ':' + id + ':' + token
// Write an immutable job BEFORE the board CAS. A failed CAS leaves an inert job;
// the worker validates its token against the authoritative board before delivery.
export async function prepareScheduleJob(owner: string, id: string, schedule: NightSchedule) {
  const key = scheduleJobKey(owner, id, schedule.token)
  await nightDb().ref('movieNightScheduleJobs/' + key).transaction(current => current || {
    owner, id, token: schedule.token, dueAt: schedule.startsAt - NIGHT_REMINDER_LEAD,
  })
}
export async function activateNightSchedule(uid: string, owner: string, id: string, token: number, now = Date.now()) {
  await readNight(uid, owner, id)
  if (uid !== owner) nightError('Chỉ chủ nhóm được kích hoạt lịch.', 403)
  if (!(await hostPolicy(owner)).hosting.schedule) nightError('Cần CinePass Ultra hiện hành để kích hoạt lịch.', 403)
  const result = await nightRef(owner, id).transaction((current: MovieNight | null) => current ? activateScheduledNight(current, token, now) : current)
  if (!result.committed || !result.snapshot.exists()) nightError('Nhóm không còn tồn tại.', 404)
  return result.snapshot.val() as MovieNight
}
async function notifySchedule(night: MovieNight, kind: 'reminder' | 'active', now: number) {
  const schedule = night.schedule!
  const notificationId = 'night-schedule-' + scheduleJobKey(night.ownerUid, night.id, schedule.token) + '-' + kind
  for (const uid of Object.keys(night.members || {})) {
    try { await requireNightFriend(night.ownerUid, uid) } catch (error) {
      if (error && typeof error === 'object' && 'status' in error && error.status === 403) continue
      throw error
    }
    const latest = (await nightRef(night.ownerUid, night.id).get()).val() as MovieNight | null
    if (!latest?.members?.[uid] || latest.phase !== 'selected' || latest.schedule?.token !== schedule.token || latest.schedule.status === 'cancelled' || (kind === 'reminder' && latest.schedule.status === 'active')) continue
    // Preserve read state and createdAt when retrying after partial delivery.
    await nightDb().ref('notifications/' + uid + '/' + notificationId).transaction(current => current || {
      id: notificationId, type: 'movie_night_schedule', eventId: night.id, actorUid: night.ownerUid, actorName: night.ownerName,
      title: kind === 'active' ? 'Đã đến giờ Movie Night' : 'Movie Night sắp bắt đầu',
      body: night.name + ' · ' + new Date(schedule.startsAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }) + ' (giờ Việt Nam). Mở nhóm để xem lịch hiện tại.',
      href: '/movie-nights/' + encodeURIComponent(night.ownerUid) + '/' + night.id, severity: 'info', read: false, createdAt: now,
    })
  }
}
export async function runNightSchedules(now = Date.now()) {
  const db = nightDb(), jobs = await db.ref('movieNightScheduleJobs').orderByChild('dueAt').endAt(now).limitToFirst(50).get()
  let processed = 0, failed = 0
  for (const [key, raw] of Object.entries(jobs.val() || {})) {
    const job = raw as { owner: string; id: string; token: number; dueAt: number }
    try {
      const ref = db.ref('movieNightScheduleJobs/' + key)
      // Another worker may already have removed this job after activation.
      // Never recreate a partial job with update({dueAt}) after that removal.
      const postpone = (dueAt: number) => ref.transaction(current => current ? { ...current, dueAt } : undefined)
      let night = (await nightRef(job.owner, job.id).get()).val() as MovieNight | null
      if (!night || night.phase !== 'selected' || night.schedule?.token !== job.token || night.schedule.status === 'cancelled') { await ref.remove(); continue }
      if (night.schedule.startsAt - NIGHT_REMINDER_LEAD > now) { await postpone(night.schedule.startsAt - NIGHT_REMINDER_LEAD); continue }
      if (!(await hostPolicy(job.owner)).hosting.schedule) {
        // Keep preference on downgrade, retry with backoff, never activate paid work.
        await postpone(now + 3600000); continue
      }
      if (night.schedule.startsAt <= now) {
        night = await activateNightSchedule(job.owner, job.owner, job.id, job.token, now)
        await notifySchedule(night, 'active', now)
        await ref.remove()
      } else {
        await notifySchedule(night, 'reminder', now)
        await postpone(night.schedule.startsAt)
      }
      processed++
    } catch { failed++ } // Leave durable jobs for retry; no false success on delivery failure.
  }
  return { processed, failed }
}
