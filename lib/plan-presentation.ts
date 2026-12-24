import { getPlanCapabilities } from './plan-capabilities.mjs'
import type { AccountPlan } from './plan-capability-types'

export const PLAN_POSITIONING: Record<AccountPlan, { headline: string; roadmap: string }> = {
  normal: { headline: 'Khám phá CineMind', roadmap: 'Hồ sơ, lịch sử, watchlist và cộng đồng luôn có trong gói miễn phí.' },
  premium: { headline: 'CineMind hiểu gu của bạn', roadmap: 'Matching gu nhóm nâng cao đang trong roadmap. Chưa bao gồm trong quyền lợi đang mở.' },
  ultra: { headline: 'Rạp phim riêng của bạn', roadmap: 'Lịch Movie Night, co-host và Guest Pass đang được thử nghiệm.' },
}

export function getPersonalizationBenefit(plan: AccountPlan): string {
  const policy = getPlanCapabilities(plan).personalization
  return policy.recentBehavior ? 'Gợi ý theo gu, thư viện và lịch sử gần đây; đa dạng thể loại'
    : policy.profilePreferences ? 'Gợi ý theo lịch sử, thể loại yêu thích và thư viện'
    : 'Gợi ý cơ bản từ lịch sử xem hợp lệ'
}

// Only verified UI benefits belong here. Remote handset source exists, but its
// current iteration has not run verification; keep it out of sales highlights.
export function getPlanHighlights(plan: AccountPlan): string[] {
  const c = getPlanCapabilities(plan)
  const benefits = [
    c.moviesPerDay === null ? 'Xem phim không giới hạn' : `${c.moviesPerDay} phim/ngày · ${c.episodesPerMoviePerDay} tập/phim/ngày`,
    'Watchlist, lịch sử, hồ sơ và cộng đồng',
    getPersonalizationBenefit(plan),
    c.personalization.movieDna === 'preview' ? 'Movie DNA: xem trước 2 thể loại' : c.personalization.movieDna === 'advanced' ? 'Movie DNA: gu phim, khung giờ và xu hướng gần đây' : 'Movie DNA: gu phim, khung giờ và mức hoàn tất',
    c.canCreateRoom ? `Tạo phòng ${c.roomAccessModes.length > 1 ? 'công khai, link hoặc mật khẩu' : 'bằng link'} · ${c.roomMaxMembers} người` : 'Tham gia Watch Party, chat và reaction cơ bản',
    c.cinema.vipCharacter ? 'Nhân vật VIP và ghế VIP trong Cinema 3D' : 'Tham gia Cinema 3D với nhân vật cơ bản',
    `Share Card · ${c.identity.shareCardThemes.length} phong cách`,
  ]
  benefits.push(c.personalization.smartLists ? 'Smart Lists: bộ lọc tự cập nhật trong thư viện' : 'Danh sách phim tự tạo, riêng tư')
  if (c.canUseVoice) benefits.push('Bật mic tại ghế VIP khi chủ phòng cho phép')
  if (c.appearance.showcases.length) benefits.push(c.appearance.liquidGlass ? 'Giao diện VIP: mọi hiệu ứng trình diễn, kính lỏng, thẻ Premiere' : 'Giao diện Plus: trình diễn phim 3D, kiểu chữ, thẻ thành viên')
  const cadence = c.affiliate.everyEligibleSessions
  benefits.push(cadence === null ? 'Không có nội dung tài trợ CineMind' : cadence === 1 ? 'Nội dung tài trợ theo chính sách hiện tại' : `Giảm tài trợ: mỗi ${cadence} phiên đủ điều kiện`)
  return benefits
}

export interface CapabilityOverviewRow {
  name: string
  values: readonly [string, string, string]
  status: 'EXISTING' | 'PARTIAL' | 'TODO'
  enforcement: string
  readiness: string
}
const yes = (value: boolean) => value ? 'Có' : 'Không'
const all = (value: string): [string, string, string] => [value, value, value]
const plans: AccountPlan[] = ['normal', 'premium', 'ultra']
const runtime = (read: (c: ReturnType<typeof getPlanCapabilities>) => string) =>
  plans.map(plan => read(getPlanCapabilities(plan))) as [string, string, string]
const existing = (name: string, values: CapabilityOverviewRow['values'], enforcement: string, readiness = 'Có implementation; cần UAT triển khai'): CapabilityOverviewRow =>
  ({ name, values, status: 'EXISTING', enforcement, readiness })
const partial = (name: string, values: CapabilityOverviewRow['values'], enforcement: string, readiness: string): CapabilityOverviewRow =>
  ({ name, values, status: 'PARTIAL', enforcement, readiness })

// Read-only operational view. Target tiers and verification evidence live in
// TASK_MONETIZATION_TIER_MATRIX.md; these values describe current runtime only.
export const CAPABILITY_OVERVIEW: CapabilityOverviewRow[] = [
  existing('Hiệu ứng giao diện', runtime(c => c.appearance.showcases.length ? `${c.appearance.showcases.length} trình diễn · ${c.appearance.textEffects.length} kiểu chữ` : 'Tiêu chuẩn'), 'Trình duyệt; chỉ là trang trí'),
  ...['Catalog / Search', 'Movie Detail'].map(name => existing(name, all('Đầy đủ'), 'Public; không paywall')),
  ...['Watchlist / Favorite', 'Continue Watching', 'History', 'Profile', 'Community Feed', 'Follow / Friends', 'Reviews / Likes / Replies'].map(name => existing(name, all('Đầy đủ'), 'UID / Firebase rules / API social; không paywall')),
  existing('Join Watch Party', runtime(c => yes(c.canJoinRoom)), 'Socket HTTP: token, room access, quota'),
  existing('Create Watch Party', runtime(c => yes(c.canCreateRoom)), 'Socket HTTP: entitlement thật'),
  existing('Watch Party access mode', runtime(c => c.roomAccessModes.join(', ') || 'Chỉ tham gia'), 'Socket HTTP: allowed access modes'),
  existing('Watch Party max members', runtime(c => c.roomMaxMembers ? String(c.roomMaxMembers) : '—'), 'Socket room member limit'),
  existing('Chat', runtime(c => yes(c.canChat)), 'Socket: entitlement + rate limit'),
  partial('Reactions', runtime(c => `${c.reactions.length} cảm xúc`), 'Socket: tier allowlist + fresh entitlement + rate limit; premium marker server-only', 'Source 6/8/10 cảm xúc; Ultra styling dùng animation hiện có; verification deferred by user'),
  existing('Voice Chat', runtime(c => yes(c.canUseVoice)), 'Socket + LiveKit: entitlement, ghế VIP, host bật mic', 'Cần LiveKit và UAT audio'),
  existing('Cinema 3D', runtime(c => c.cinema.access), 'Room auth + seat store', 'Cần UAT GPU/mobile, đồng bộ video'),
  existing('Cinema character', runtime(c => c.cinema.vipCharacter ? 'VIP' : 'Basic'), 'Server member entitlement → character mapping'),
  existing('VIP seats', runtime(c => yes(c.cinema.vipSeats)), 'Socket + atomic seat store + entitlement refresh'),
  partial('Room themes', runtime(c => c.cinema.themes.join(', ')), 'Socket: original owner UID + fresh entitlement; separate Redis CAS/TTL; sync rechecks plan', 'Có 6 palette data-driven và UI Cinema; đổi material/light in-place; local socket/UI checks đã PASS; GPU/Redis/live UAT còn chờ'),
  existing('Personalized Home', runtime(c => c.personalization.level), 'Own-UID API + server entitlement + consent; reason/hide UI', 'Ranking theo tier đã có; cần UAT với catalog thực'),
  partial('Recommendation', runtime(c => c.personalization.level), 'Server policy: history / profile / library / recency / diversity', 'Deterministic ranking; chưa đánh giá chất lượng hoặc có mô hình deep learning'),
  partial('Natural-language movie search', runtime(c => c.personalization.naturalLanguageDiscovery), 'Own-UID POST; parser/ranking theo quy tắc, server tier và consent', 'Có intent/runtime/genres/synopsis/taste; không model AI; local parser tests đã PASS; đánh giá relevance/live UAT còn chờ'),
  partial('Movie DNA', runtime(c => c.personalization.movieDna), 'Own-UID API; server DTO theo entitlement + consent', 'Có genres/time/completion/recent; chưa themes/runtime metadata; cần live UAT'),
  partial('Viewing Analytics', ['Thống kê cơ bản', 'DNA + 4 tuần', 'DNA + 4 tuần + đối chiếu gần đây'], 'Own-UID API; qualified sessions; paid DTO + consent', 'Weekly source implemented; type split và metadata runtime còn thiếu; verification deferred by user'),
  existing('Smart Lists', runtime(c => yes(c.personalization.smartLists)), 'Own-UID API; server entitlement, private definitions, bounded library scan', 'Rule-based trong thư viện; catalog metadata cache 10 phút; cần live UAT'),
  partial('Taste Match', runtime(c => c.social.tasteMatch), 'Server tier; discoverable profiles + visible public reviews only', 'Genre overlap và rating agreement có source; không dùng private history; verification deferred by user'),
  partial('Movie Night Match', runtime(c => c.social.movieNightHost ? 'Tạo nhóm · ' + c.roomMaxMembers + ' người' : 'Tham gia miễn phí'), 'Server host entitlement, friendship/block, invite opt-in, membership', 'Có đề xuất/bình chọn/chốt phim và CTA Watch Party; chưa matching gu nhóm nâng cao; local lifecycle tests đã PASS; live UAT còn chờ'),
  partial('Shared Watchlist', runtime(c => c.social.sharedWatchlist ? 'Tạo danh sách chung' : 'Tham gia theo lời mời'), 'Private server-only board; bounded canonical candidates; CAS revision', 'Có danh sách đề xuất chung tối đa 20 phim/vòng; không tự nhập thư viện cá nhân; cần UAT'),
  partial('Group movie voting', runtime(c => c.social.groupVoting ? 'Chủ trì và bình chọn' : 'Bình chọn trong nhóm'), 'Server membership, phase/round, per-user votes, aggregate-only DTO', 'Phiếu muốn xem/bỏ qua; chủ nhóm xác nhận phim dẫn đầu; kết quả không tự tạo phòng'),
  existing('Share Card', runtime(c => c.identity.shareCardThemes.join(', ')), 'Own-UID API + server theme entitlement', 'Cần UAT ảnh/thiết bị; dữ liệu tùy chọn opt-in'),
  partial('Remote Control', runtime(c => c.remote.level), 'Pairing + mỗi command kiểm tra entitlement hiện tại', 'Handset /remote + HLS/Cinema + tập trước/sau đã có source; chưa chạy verification. Fullscreen cần thao tác trên màn hình; không có moderation shortcuts'),
  partial('Schedule Movie Night', runtime(c => yes(c.hosting.schedule)), 'Ultra owner, board CAS, internal notification job, idempotent activation', 'Schedule/reschedule/cancel and existing Watch Party handoff; cron deployment and live UAT pending'),
  partial('Co-host', runtime(c => yes(c.hosting.coHost)), 'Scope playback/moderation; fresh owner entitlement', 'Local policy/UI tests PASS; Redis/LiveKit/live integration UAT not run'),
  partial('Host moderation', runtime(c => c.hosting.moderation), 'Plus kick; Ultra ban/mute/revoke mic/audit; Redis CAS', 'Local policy/UI tests PASS; Redis/LiveKit/live integration UAT not run'),
  partial('Guest Pass', runtime(c => String(c.hosting.guestPasses)), 'Room-scoped VIP seat/character; expiry/revoke; no microphone or account upgrade', 'Local policy/UI tests PASS; Redis/LiveKit/live integration UAT not run'),
  partial('Simultaneous devices', all('Chưa bật'), 'Internal RTDB lease service; fresh entitlement; no product quota configured', 'Foundation only; browser identity, web/socket enforcement và session UI chưa nối; verification deferred by user'),
  existing('Ads', runtime(c => c.affiliate.everyEligibleSessions === null ? 'Không tài trợ CineMind' : `Mỗi ${c.affiliate.everyEligibleSessions} phiên hợp lệ`), 'Server affiliate assignment + explicit CTA', 'Không kiểm soát quảng cáo của nguồn video bên ngoài'),
  existing('Membership badge', runtime(c => c.identity.badge), 'Public API chỉ công khai plan từ entitlement'),
  partial('Upgrade identity inside Cinema', runtime(c => c.cinema.vipCharacter ? 'VIP character + badge' : c.identity.badge), 'Trusted room member; không suy plan từ seat', 'Plus identity riêng / premium entry chưa hoàn thiện'),
]
