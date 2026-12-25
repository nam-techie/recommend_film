import 'server-only'
import { scheduledNight, prepareScheduleJob, activateNightSchedule } from './movie-night-schedule'
import { fetchMovieDetail } from '@/lib/api'
import { validMovieSlug } from '@/lib/movie-lists'
import { leadingNightSlugs, NIGHT_CANDIDATE_LIMIT, NIGHT_OWNER_LIMIT, projectNight, validNightId, validNightUid, type MovieNight, type NightCandidate } from '@/lib/movie-night'
import { getNightView, hostPolicy, nightDb, nightError, nightRef, readNight, requireNightFriend } from './movie-night-access'
import { deliverNightMutation } from './movie-night-delivery'
function object(raw: unknown): Record<string, unknown> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return nightError('Dữ liệu nhóm phim không hợp lệ.')
  return raw as Record<string, unknown>
}
function textName(value: unknown) {
  if (typeof value !== 'string' || !value.trim() || value.length > 80 || /[\u0000-\u001f]/.test(value)) return nightError('Tên nhóm cần từ 1 đến 80 ký tự.')
  return value.trim()
}
async function displayName(uid: string) {
  const value = (await nightDb().ref('publicProfiles/' + uid + '/displayName').get()).val()
  return typeof value === 'string' && value.trim() ? value.trim().slice(0, 80) : 'Thành viên CineMind'
}
export async function createNight(uid: string, raw: unknown) {
  const value = object(raw)
  if (Object.keys(value).some(key => !['id', 'name', 'kind'].includes(key)) || !validNightId(value.id) || !['night', 'shared'].includes(String(value.kind))) return nightError('Loại nhóm hoặc mã yêu cầu không hợp lệ.')
  const name = textName(value.name), policy = await hostPolicy(uid)
  if (!policy.social.movieNightHost || (value.kind === 'shared' && !policy.social.sharedWatchlist)) return nightError('Plus hoặc Ultra mới có thể tạo Movie Night/danh sách nhóm.', 403)
  const now = Date.now(), id = value.id
  const night: MovieNight = { id, ownerUid: uid, ownerName: await displayName(uid), name, kind: value.kind as MovieNight['kind'], phase: 'planning',
    revision: 1, round: 0, createdAt: now, updatedAt: now, members: {}, invited: {}, candidates: {}, votes: {}, winner: null }
  night.members[uid] = { name: night.ownerName, joinedAt: now }
  let limit = false
  const result = await nightDb().ref('movieNightsByOwner/' + uid).transaction((current: Record<string, MovieNight> | null) => {
    const all = current || {}; limit = false
    if (all[id]) return all // Request ID makes retry safe.
    if (Object.keys(all).length >= NIGHT_OWNER_LIMIT) { limit = true; return }
    return { ...all, [id]: night }
  })
  if (!result.committed) return nightError(limit ? 'Tối đa 20 nhóm do bạn tạo. Xóa nhóm cũ để tạo thêm.' : 'Chưa tạo được nhóm.', 409)
  return projectNight(result.snapshot.child(id).val() as MovieNight, uid, false, policy.roomMaxMembers)
}

const actionFields: Record<string, string[]> = {
  schedule: ['startsAt'], cancel_schedule: [], activate_schedule: ['token'], invite: ['targetUid'], join: [], decline: [], leave: [], add: ['slug'], remove: ['slug'],
  vote: ['slug', 'choice', 'round'], open: [], select: ['slug'], reopen: [], archive: [], delete: [], rename: ['name'], kick: ['targetUid'],
}
export async function mutateNight(uid: string, owner: string, id: string, raw: unknown) {
  const input = object(raw), action = typeof input.action === 'string' ? input.action : ''
  if (!Object.hasOwn(actionFields, action) || Object.keys(input).some(key => !['action', 'revision', ...actionFields[action]].includes(key))) return nightError('Thao tác nhóm phim không hợp lệ.')
  const snapshot = await readNight(uid, owner, id, action === 'leave' || action === 'decline')
  let policy = await hostPolicy(owner)
  const ownerAction = ['schedule', 'cancel_schedule', 'activate_schedule', 'invite', 'remove', 'open', 'select', 'reopen', 'archive', 'delete', 'rename', 'kick'].includes(action)
  if (ownerAction && uid !== owner) return nightError('Chỉ chủ nhóm được thực hiện thao tác này.', 403)
  if (!['leave', 'decline', 'delete', 'archive', 'cancel_schedule'].includes(action) && !policy.social.movieNightHost) return nightError('Nhóm tạm ngưng thao tác khi chủ nhóm không còn Plus/Ultra. Dữ liệu vẫn được giữ.', 403)
  if (!['join', 'decline'].includes(action) && !snapshot.members?.[uid]) return nightError('Bạn cần chấp nhận lời mời trước.', 403)
  const needsRevision = !['vote', 'join', 'leave', 'decline'].includes(action)
  if (needsRevision && (!Number.isSafeInteger(input.revision) || Number(input.revision) < 1)) return nightError('Hãy tải lại phiên bản nhóm trước khi lưu.')
  const target = input.targetUid
  if (['invite', 'kick'].includes(action) && (!validNightUid(target) || target === owner)) return nightError('Thành viên không hợp lệ.')
  if (action === 'invite') await requireNightFriend(owner, target as string, true)
  if (action === 'join') await requireNightFriend(owner, uid, true)
  let candidate: NightCandidate | null = null
  if (['add', 'remove', 'vote', 'select'].includes(action) && !validMovieSlug(input.slug)) return nightError('Mã phim không hợp lệ.')
  if (action === 'add') {
    const detail = await fetchMovieDetail(input.slug as string, { signal: AbortSignal.timeout(5000) })
    if (!detail.status || detail.movie?.slug !== input.slug || !detail.movie.name) return nightError('Không tìm thấy phim trong catalog.', 404)
    candidate = { slug: detail.movie.slug, title: detail.movie.name.slice(0, 300), year: Number.isInteger(detail.movie.year) ? detail.movie.year : null }
  }
  if (action === 'vote' && (typeof input.choice !== 'boolean' || !Number.isSafeInteger(input.round))) return nightError('Lựa chọn bình chọn không hợp lệ.')
  const memberName = action === 'join' ? await displayName(uid) : action === 'invite' ? await displayName(target as string) : ''
  // Recheck after potentially slow catalog/profile requests, immediately before writing.
  policy = await hostPolicy(owner)
  if (!['leave', 'decline', 'delete', 'archive', 'cancel_schedule'].includes(action) && (!policy.social.movieNightHost || (snapshot.kind === 'shared' && !policy.social.sharedWatchlist) || (['open', 'vote', 'select'].includes(action) && !policy.social.groupVoting))) return nightError('Gói của chủ nhóm vừa thay đổi. Hãy tải lại nhóm.', 403)
  if (!['leave', 'decline'].includes(action)) await requireNightFriend(owner, uid, action === 'join')
  if (action === 'invite') await requireNightFriend(owner, target as string, true)
  const now = Date.now()
  if (action === 'activate_schedule') {
    if (!Number.isSafeInteger(input.token)) return nightError('Mã lịch không hợp lệ.')
    await activateNightSchedule(uid, owner, id, Number(input.token), now)
    return { night: await getNightView(uid, owner, id), warning: null }
  }
  if (action === 'schedule') {
    if (!policy.hosting.schedule) return nightError('Cần CinePass Ultra hiện hành để đặt lịch.', 403)
    if (snapshot.revision !== input.revision) return nightError('Nhóm vừa thay đổi. Hãy tải lại.', 409)
    await prepareScheduleJob(owner, id, scheduledNight(snapshot, input.startsAt, now))
    if (!(await hostPolicy(owner)).hosting.schedule) return nightError('Gói của chủ nhóm vừa thay đổi. Hãy tải lại.', 403)
  }
  // Persist the reverse link before accepting membership so account cleanup
  // can locate the user's votes even if post-commit delivery is unavailable.
  // An orphan link cannot grant access: every reader authorizes the board again.
  if (action === 'join') await nightDb().ref().update({
    ['movieNightIndex/' + uid + '/' + owner + ':' + id]: { ownerUid: owner, id, updatedAt: now },
  })
  const result = await nightRef(owner, id).transaction((current: MovieNight | null) => {
    if (!current) return null // Cold RTDB cache must be allowed to retry.
    if (needsRevision && current.revision !== input.revision) return nightError('Nhóm vừa thay đổi. Tải lại rồi thực hiện lại thao tác.', 409)
    const next: MovieNight = { ...current, members: { ...current.members }, invited: { ...current.invited }, candidates: { ...current.candidates }, votes: { ...current.votes }, revision: current.revision + 1, updatedAt: now }
    if (action === 'delete') return null
    if (action === 'leave' || action === 'decline') {
      if (uid === owner) return nightError('Chủ nhóm cần lưu trữ hoặc xóa nhóm, không thể rời nhóm.')
      delete next.members[uid]; delete next.invited[uid]; delete next.votes[uid]; return next
    }
    if (!['join', 'decline'].includes(action) && !current.members?.[uid]) return nightError('Bạn không còn là thành viên.', 403)
    if (action === 'archive') { next.phase = 'archived'; if (next.schedule) next.schedule = { ...next.schedule, status: 'cancelled' }; return next }
    if (current.phase === 'archived') return nightError('Nhóm đã lưu trữ, không thể chỉnh sửa.', 409)
    if (action === 'schedule') {
      next.schedule = scheduledNight(current, input.startsAt, now)
    } else if (action === 'cancel_schedule') {
      if (next.schedule) next.schedule = { ...next.schedule, status: 'cancelled' }
    } else if (action === 'join') {
      if (current.members?.[uid]) return current
      if (!(current.invited?.[uid]?.expiresAt > now)) return nightError('Lời mời không còn hiệu lực.', 403)
      if (current.phase !== 'planning') return nightError('Chờ chủ nhóm mở lại phần chọn phim để tham gia.', 409)
      if (Object.keys(next.members).length >= policy.roomMaxMembers) return nightError('Nhóm đã đạt số người tối đa theo gói của chủ nhóm.', 409)
      next.members[uid] = { name: memberName, joinedAt: now }; delete next.invited[uid]
    } else if (action === 'invite') {
      if (current.phase !== 'planning') return nightError('Chỉ mời thêm người khi đang chọn phim.', 409)
      const targetUid = target as string
      if (next.members[targetUid]) return current
      for (const [expiredUid, invite] of Object.entries(next.invited)) if (invite.expiresAt <= now) delete next.invited[expiredUid]
      const activeInvites = Object.values(next.invited).filter(invite => invite.expiresAt > now).length
      if (!next.invited[targetUid] && Object.keys(next.members).length + activeInvites >= policy.roomMaxMembers) return nightError('Số thành viên và lời mời đã đạt giới hạn nhóm.', 409)
      next.invited[targetUid] = { name: memberName, expiresAt: now + 7 * 86400000 }
    } else if (action === 'kick') {
      delete next.members[target as string]; delete next.invited[target as string]; delete next.votes[target as string]
    } else if (action === 'rename') next.name = textName(input.name)
    else if (action === 'add' || action === 'remove') {
      if (current.phase !== 'planning') return nightError('Danh sách phim được khóa trong khi bình chọn. Chủ nhóm cần mở lại trước.', 409)
      const slug = input.slug as string
      if (action === 'add' && candidate) {
        if (!Object.hasOwn(next.candidates, slug) && Object.keys(next.candidates).length >= NIGHT_CANDIDATE_LIMIT) return nightError('Tối đa 20 phim trong một vòng chọn.')
        next.candidates[slug] = candidate
      } else delete next.candidates[slug]
    } else if (action === 'open') {
      if (current.phase !== 'planning' || !Object.keys(next.candidates).length) return nightError('Cần ít nhất một phim và nhóm đang ở bước chọn phim.', 409)
      next.phase = 'voting'; next.votes = {}; next.winner = null; next.round = (current.round || 0) + 1
    } else if (action === 'vote') {
      if (current.phase !== 'voting' || current.round !== input.round || !Object.hasOwn(next.candidates, input.slug as string)) return nightError('Vòng bình chọn hoặc phim đã thay đổi. Hãy tải lại.', 409)
      next.votes[uid] = { ...next.votes[uid], [input.slug as string]: input.choice as boolean }
    } else if (action === 'select') {
      if (current.phase !== 'voting' || !leadingNightSlugs(current).includes(input.slug as string)) return nightError('Chọn một phim đang dẫn đầu và có ít nhất một phiếu đồng ý.', 409)
      next.phase = 'selected'; next.winner = input.slug as string
    } else if (action === 'reopen') {
      next.phase = 'planning'; next.votes = {}; next.winner = null; if (next.schedule) next.schedule = { ...next.schedule, status: 'cancelled' }
    }
    return next
  })
  if (!result.committed) return nightError('Chưa lưu được nhóm. Hãy tải lại.', 409)
  const warning = await deliverNightMutation(uid, owner, id, action, target as string | undefined, snapshot, result.snapshot.val() as MovieNight | null)
  if (action === 'delete' || action === 'leave' || action === 'decline') return { left: true, warning }
  if (!result.snapshot.exists()) return nightError('Nhóm đã bị xóa.', 404)
  return { night: await getNightView(uid, owner, id), warning }
}
