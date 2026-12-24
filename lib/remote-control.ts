import type { RemoteCommand } from './plan-capability-types'
export type RemoteResult = { ok: boolean; code?: string }
export type RemoteInput = { type: RemoteCommand; value?: number | boolean }
export type RemoteEnvelope = RemoteInput & { expectedEpisodeId: string; episodeId?: string; issuedAt: number }
export type RemoteScreenState = { episodeId: string; currentTime: number; duration: number; isPlaying: boolean; volume: number; muted: boolean; volumeWritable: boolean; playerState: string; serverTime?: number }
export type RemoteSnapshot = { roomId: string; roomName: string; title: string; episodeId: string; episodeName: string; isPlaying: boolean; currentTime: number; plan: 'premium' | 'ultra'; commands: RemoteCommand[]; previousEpisode: string | null; nextEpisode: string | null; expiresAt: number }
export type RemotePlayer = { state: () => RemoteScreenState | null; local: (command: RemoteInput) => Promise<RemoteResult> }
export type RemotePlayerBinding = (player: RemotePlayer) => () => void
export type RemoteSession = { roomId: string; roomToken: string; expiresAt: number; uid: string }
export const remoteMessage = (code?: string) => ({
  PAIRING_INVALID: 'Mã ghép nối không đúng, đã dùng hoặc đã hết hạn. Tạo mã mới trên màn hình.',
  PAIRING_EXPIRED: 'Phiên Remote đã hết hạn. Hãy ghép nối lại.', UNAUTHORIZED: 'Phiên đăng nhập hoặc ghép nối đã hết hạn. Hãy đăng nhập và ghép lại.',
  REMOTE_PLAN_REQUIRED: 'Gói hiện tại không cho phép lệnh này. CinePass Plus có điều khiển cơ bản; Ultra thêm âm lượng.',
  SCREEN_OFFLINE: 'Màn hình đang mất kết nối. Mở lại màn hình rồi kết nối lại Remote.', SCREEN_RECONNECT_REQUIRED: 'Tải lại phòng trên màn hình trước khi tạo mã.',
  ROOM_NOT_FOUND: 'Phòng đã đóng hoặc hết hạn.', ROOM_RESTRICTED: 'Quyền tham gia phòng đã bị thu hồi.',
  HOST_ONLY: 'Tài khoản trên màn hình chưa có quyền điều khiển phim của phòng.', EPISODE_NOT_FOUND: 'Không có tập liền kề với nguồn phát phù hợp.',
  EPISODE_CHANGED: 'Tập phim vừa thay đổi. Đã yêu cầu cập nhật; hãy thử lại.',
  SCREEN_TIMEOUT: 'Màn hình chưa xác nhận. Lệnh có thể đã được nhận; hãy xem trạng thái trước khi thử lại.',
  TIMEOUT: 'Chưa nhận được xác nhận. Không tự gửi lại lệnh; hãy xem trạng thái màn hình.',
  DISCONNECTED: 'Remote chưa kết nối.', PLAYER_NOT_READY: 'Mở trình phát hoặc Cinema trên màn hình và chờ phim tải.',
  FULLSCREEN_REQUIRES_SCREEN: 'Trình duyệt yêu cầu bật toàn màn hình trực tiếp trên màn hình xem.',
  VOLUME_UNAVAILABLE: 'Thiết bị xem không hỗ trợ đổi âm lượng từ trình duyệt. Dùng nút âm lượng trên thiết bị.',
  RATE_LIMITED: 'Bạn thao tác quá nhanh. Chờ một chút rồi thử lại.', BUSY: 'Màn hình đang xử lý lệnh trước.',
  PLAN_CHECK_FAILED: 'Chưa xác minh được quyền. Chờ kết nối ổn định rồi thử lại.',
} as Record<string,string>)[code || ''] || 'Chưa thực hiện được lệnh. Hãy cập nhật trạng thái rồi thử lại.'
