import 'server-only'
import { type MovieNight, validNightId, validNightUid } from '@/lib/movie-night'
import { nightDb, requireNightFriend } from './movie-night-access'
const key = (owner: string, id: string) => owner + ':' + id
export async function deliverNightMutation(uid: string, owner: string, id: string, action: string, target: string | undefined, before: MovieNight, after: MovieNight | null) {
  const updates: Record<string, unknown> = {}, now = Date.now(), indexKey = key(owner, id)
  const clear = (member: string) => {
    updates['movieNightIndex/' + member + '/' + indexKey] = null
    updates['notifications/' + member + '/night-invite-' + indexKey] = null
    updates['notifications/' + member + '/night-selected-' + indexKey] = null
    if (before.schedule) for (const phase of ['reminder', 'active']) updates['notifications/' + member + '/night-schedule-' + indexKey + ':' + before.schedule.token + '-' + phase] = null
  }
  if (action === 'delete' && before.schedule) updates['movieNightScheduleJobs/' + indexKey + ':' + before.schedule.token] = null
  if (action === 'delete') for (const member of new Set([...Object.keys(before.members || {}), ...Object.keys(before.invited || {})])) clear(member)
  if (action === 'leave' || action === 'decline') clear(uid)
  if (action === 'kick' && target) clear(target)
  // Pruned expired invites must not leave inbox/index entries behind.
  if (action === 'invite' && after) for (const member of Object.keys(before.invited || {})) {
    if (!after.invited?.[member] && !after.members?.[member]) clear(member)
  }
  if (action === 'join') {
    updates['movieNightIndex/' + uid + '/' + indexKey] = { ownerUid: owner, id, updatedAt: now }
    updates['notifications/' + uid + '/night-invite-' + indexKey] = null
  }
  const notify = (recipient: string, selected: boolean) => {
    const notificationId = (selected ? 'night-selected-' : 'night-invite-') + indexKey
    updates['notifications/' + recipient + '/' + notificationId] = {
      id: notificationId, type: selected ? 'movie_night_selected' : 'movie_night_invite', eventId: id,
      actorUid: owner, actorName: before.ownerName, title: selected ? 'Nhóm đã chọn phim' : 'Lời mời chọn phim cùng nhau',
      body: selected ? before.name + ': chủ nhóm đã chốt phim. Mở nhóm để xem kết quả.' : before.ownerName + ' mời bạn vào “' + before.name + '”. Bạn chỉ tham gia sau khi chấp nhận.',
      href: '/movie-nights/' + encodeURIComponent(owner) + '/' + id, severity: 'info', read: false, createdAt: now,
    }
  }
  let skipped = 0
  if (action === 'invite' && target && after?.invited?.[target]) {
    updates['movieNightIndex/' + target + '/' + indexKey] = { ownerUid: owner, id, updatedAt: now }
    notify(target, false)
  }
  if (action === 'select' && after) for (const member of Object.keys(after.members || {})) {
    if (member === owner) continue
    try { await requireNightFriend(owner, member); notify(member, true) } catch { skipped++ }
  }
  try {
    if (Object.keys(updates).length) await nightDb().ref().update(updates)
    return skipped ? 'Đã lưu kết quả; một số thành viên không nhận thông báo do quyền riêng tư hoặc kết nối.' : null
  } catch {
    // The board transaction is already durable. Do not disguise delivery failure
    // as a failed vote/selection or encourage an unsafe duplicate mutation.
    return 'Thao tác đã lưu, nhưng cập nhật hộp thư/chỉ mục chưa hoàn tất. Chủ nhóm có thể mời lại sau khi tải lại; không cần gửi lại phiếu.'
  }
}

export async function movieNightAccountDeletionUpdates(uid: string): Promise<Record<string, null>> {
  const db = nightDb(), updates: Record<string, null> = {
    ['movieNightsByOwner/' + uid]: null, ['movieNightIndex/' + uid]: null, ['movieNightRate/' + uid]: null,
  }
  const [owned, links] = await Promise.all([db.ref('movieNightsByOwner/' + uid).get(), db.ref('movieNightIndex/' + uid).get()])
  for (const night of Object.values(owned.val() || {}) as MovieNight[]) {
    if (night.schedule) updates['movieNightScheduleJobs/' + key(uid, night.id) + ':' + night.schedule.token] = null
    for (const member of new Set([...Object.keys(night.members || {}), ...Object.keys(night.invited || {})])) {
      if (member === uid) continue
      updates['movieNightIndex/' + member + '/' + key(uid, night.id)] = null
      updates['notifications/' + member + '/night-invite-' + key(uid, night.id)] = null
      updates['notifications/' + member + '/night-selected-' + key(uid, night.id)] = null
      if (night.schedule) for (const phase of ['reminder', 'active']) updates['notifications/' + member + '/night-schedule-' + key(uid, night.id) + ':' + night.schedule.token + '-' + phase] = null
    }
  }
  for (const link of Object.values(links.val() || {}) as { ownerUid: string; id: string }[]) {
    if (link.ownerUid === uid || !validNightUid(link.ownerUid) || !validNightId(link.id)) continue
    const base = 'movieNightsByOwner/' + link.ownerUid + '/' + link.id
    updates[base + '/members/' + uid] = null; updates[base + '/invited/' + uid] = null; updates[base + '/votes/' + uid] = null
  }
  return updates
}
