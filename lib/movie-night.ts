export type NightSchedule = { token: number; startsAt: number; status: 'scheduled' | 'active' | 'cancelled'; winner: string; activatedAt: number | null }
export type NightPhase = 'planning' | 'voting' | 'selected' | 'archived'
export type NightCandidate = { slug: string; title: string; year: number | null }
export type MovieNight = {
  schedule?: NightSchedule | null
  id: string; ownerUid: string; ownerName: string; name: string; kind: 'night' | 'shared'
  phase: NightPhase; revision: number; round: number; createdAt: number; updatedAt: number
  members: Record<string, { name: string; joinedAt: number }>
  invited: Record<string, { name: string; expiresAt: number }>
  candidates: Record<string, NightCandidate>
  votes: Record<string, Record<string, boolean>>
  winner: string | null
}
export type NightScore = { slug: string; yes: number; no: number; answered: number }
export type NightView = {
  schedule?: NightSchedule | null; canSchedule?: boolean
  id: string; ownerUid: string; ownerName: string; name: string; kind: MovieNight['kind']; phase: NightPhase
  revision: number; round: number; updatedAt: number; status: 'invited' | 'joined'; isOwner: boolean; locked: boolean; memberLimit: number
  members: { uid: string; name: string }[]; invited: { uid: string; name: string }[]
  candidates: NightCandidate[]; ownVotes: Record<string, boolean>; scores: NightScore[]
  winner: string | null; totalVoters: number
  groupInsights?: { slug: string; supportPercent: number; coveragePercent: number; explanation: string }[]
  balancedShortlist?: { slug: string; explanation: string }[]
}
// Marginal support gives members not represented by earlier picks equal opportunity.
// It is a secondary shortlist, never the authoritative winner selection policy.
export function nightBalancedShortlist(night: MovieNight): NonNullable<NightView['balancedShortlist']> {
  const members = Object.keys(night.members || {})
  if (members.length < 2) return []
  const remaining = nightScores(night).filter(score => score.yes > 0)
  const represented = new Map<string, number>()
  const selected: NonNullable<NightView['balancedShortlist']> = []
  while (remaining.length && selected.length < 3) {
    let best = 0, bestScore = -Infinity
    remaining.forEach((candidate, index) => {
      const support = members.reduce((sum, uid) => sum + (night.votes?.[uid]?.[candidate.slug] === true ? 1 / (1 + (represented.get(uid) || 0)) : 0), 0)
      const score = support - candidate.no / members.length
      if (score > bestScore) { best = index; bestScore = score }
    })
    const [candidate] = remaining.splice(best, 1)
    const supporters = members.filter(uid => night.votes?.[uid]?.[candidate.slug] === true)
    const newlyRepresented = supporters.filter(uid => !represented.has(uid)).length
    supporters.forEach(uid => represented.set(uid, (represented.get(uid) || 0) + 1))
    selected.push({ slug: candidate.slug, explanation: `${candidate.yes}/${members.length} thành viên muốn xem; ${candidate.no} bỏ qua. `
      + (selected.length ? `Bổ sung lựa chọn cho ${newlyRepresented} thành viên chưa có phiếu muốn xem ở các phim phía trên.` : 'Lựa chọn mở đầu theo phiếu đồng ý và phản đối đã ghi nhận.')
      + (candidate.answered < members.length ? ' Người chưa bỏ phiếu chưa được đại diện trong phép tính.' : '') })
  }
  return selected
}
// Only explicit votes in this board are inputs. Abstention is unknown, not dislike.
export function nightGroupInsights(night: MovieNight): NonNullable<NightView['groupInsights']> {
  const members = Object.keys(night.members || {}).length
  if (!members) return []
  return nightScores(night).map(score => ({ slug: score.slug,
    supportPercent: Math.round(score.yes / members * 100),
    coveragePercent: Math.round(score.answered / members * 100),
    explanation: `${score.yes}/${members} thành viên muốn xem; ${score.no} chọn bỏ qua; ${members - score.answered} chưa chọn.`
      + (score.yes === members ? ' Tất cả thành viên hiện tại đều đồng ý.' : score.answered < members ? ' Chưa đủ ý kiến để kết luận cả nhóm phù hợp.' : ' Đã có ý kiến của toàn bộ thành viên hiện tại.'),
  }))
}
export type NightIndexItem = Pick<NightView, 'id' | 'ownerUid' | 'ownerName' | 'name' | 'kind' | 'phase' | 'status' | 'updatedAt'>
export const NIGHT_CANDIDATE_LIMIT = 20
export const NIGHT_OWNER_LIMIT = 20
export const NIGHT_PHASE_LABELS: Record<NightPhase, string> = { planning: 'Đang chọn phim', voting: 'Đang bình chọn', selected: 'Đã chốt phim', archived: 'Đã lưu trữ' }
export const validNightUid = (uid: unknown): uid is string => typeof uid === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(uid) && !['__proto__', 'prototype', 'constructor'].includes(uid)
export const validNightId = (id: unknown): id is string => typeof id === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(id)
export function nightScores(night: MovieNight): NightScore[] {
  return Object.keys(night.candidates || {}).map(slug => {
    let yes = 0, no = 0
    for (const uid of Object.keys(night.members || {})) {
      if (night.votes?.[uid]?.[slug] === true) yes++
      if (night.votes?.[uid]?.[slug] === false) no++
    }
    return { slug, yes, no, answered: yes + no }
  }).sort((a, b) => b.yes - a.yes || a.no - b.no || a.slug.localeCompare(b.slug))
}
export function leadingNightSlugs(night: MovieNight) {
  const scores = nightScores(night), top = scores[0]
  return !top || top.yes === 0 ? [] : scores.filter(score => score.yes === top.yes && score.no === top.no).map(score => score.slug)
}
export function projectNight(night: MovieNight, uid: string, locked: boolean, memberLimit: number): NightView {
  const isOwner = night.ownerUid === uid, joined = Boolean(night.members?.[uid]) || isOwner
  return { schedule: joined ? night.schedule || null : null, id: night.id, ownerUid: night.ownerUid, ownerName: night.ownerName, name: night.name, kind: night.kind, phase: night.phase,
    revision: night.revision, round: night.round, updatedAt: night.updatedAt, status: joined ? 'joined' : 'invited', isOwner, locked, memberLimit,
    members: joined ? Object.entries(night.members || {}).map(([uid, m]) => ({ uid, name: m.name })) : [],
    invited: isOwner ? Object.entries(night.invited || {}).filter(([, m]) => m.expiresAt > Date.now()).map(([uid, m]) => ({ uid, name: m.name })) : [],
    candidates: joined ? Object.values(night.candidates || {}) : [], ownVotes: joined ? night.votes?.[uid] || {} : {},
    scores: joined ? nightScores(night) : [], winner: joined ? night.winner || null : null,
    totalVoters: joined ? Object.keys(night.votes || {}).filter(voter => night.members?.[voter] && Object.keys(night.votes[voter]).length > 0).length : 0 }
}
