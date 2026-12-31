import { DirectoryProfile, WatchPartyInviteResult } from '@/lib/account-types'

const serviceUrl = () => (process.env.NEXT_PUBLIC_WATCH_PARTY_API_URL || (process.env.NODE_ENV === 'development' ? 'http://localhost:4001' : '')).trim().replace(/\/$/, '')

export class SocialApiError extends Error {
  constructor(message: string, public status: number, public code: string) {
    super(message)
    this.name = 'SocialApiError'
  }
}

async function request<T>(path: string, token: string, body: unknown): Promise<T> {
  const baseUrl = serviceUrl()
  if (!baseUrl) throw new SocialApiError('Dịch vụ cộng đồng chưa được cấu hình.', 0, 'SERVICE_NOT_CONFIGURED')
  let response: Response
  const controller = new AbortController()
  const timeout = window.setTimeout(() => controller.abort(), 20_000)
  try {
    response = await fetch(`${baseUrl}${path}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new SocialApiError('Dịch vụ phản hồi quá lâu. Hãy thử lại.', 0, 'TIMEOUT')
    }
    throw new SocialApiError('Chưa kết nối được máy chủ. Hãy thử lại sau ít phút.', 0, 'NETWORK_ERROR')
  } finally {
    window.clearTimeout(timeout)
  }
  const payload = await response.json().catch(() => ({}))
  if (!response.ok) {
    const code = typeof payload.code === 'string' ? payload.code : `HTTP_${response.status}`
    const message = response.status === 404 && path === '/api/friends/lookup-email'
      ? 'Chưa tìm được bằng email. Hãy tìm bằng tên người dùng.'
      : response.status === 503 && code === 'SOCIAL_DATABASE_NOT_CONFIGURED'
        ? 'Chưa tìm được bằng email. Hãy tìm bằng tên người dùng.'
        : response.status === 503 && code === 'FIREBASE_ADMIN_UNAVAILABLE'
          ? 'Chưa tìm được bằng email. Hãy tìm bằng tên người dùng.'
        : typeof payload.error === 'string' ? payload.error : 'Không thể kết nối dịch vụ cộng đồng.'
    throw new SocialApiError(message, response.status, code)
  }
  return payload as T
}

export async function lookupProfileByEmail(email: string, token: string) {
  return request<{ found: boolean; profile?: DirectoryProfile }>('/api/friends/lookup-email', token, { email })
}

export async function inviteFriendToRoom(roomId: string, friendUid: string, token: string) {
  return request<WatchPartyInviteResult>(`/api/rooms/${encodeURIComponent(roomId)}/invites`, token, { friendUid })
}

export async function inviteFriendToMovie(friendUid: string, movie: { slug: string; title: string; poster?: string }, token: string) {
  return request<WatchPartyInviteResult>('/api/friends/invite-movie', token, { friendUid, movie })
}

export function inviteNotice(friendName: string, result: WatchPartyInviteResult) {
  if (result.emailStatus === 'sent') return { tone: 'success' as const, text: `Đã gửi thông báo trên web và email cho ${friendName}.` }
  if (result.emailStatus === 'failed') {
    const detail = 'dịch vụ email chưa gửi được'
    return { tone: 'warning' as const, text: `Thông báo trên web đã gửi; email chưa gửi (${detail}).` }
  }
  const details: Record<NonNullable<WatchPartyInviteResult['emailReason']>, string> = {
    not_configured: 'trang chưa bật gửi email',
    disabled: 'người nhận đã tắt thông báo email',
    no_email: 'tài khoản người nhận không có email',
    unverified: 'email người nhận chưa được xác minh',
    firebase_admin: 'dịch vụ email chưa gửi được',
    email_api_error: 'dịch vụ email chưa gửi được',
    smtp_error: 'dịch vụ email chưa gửi được',
  }
  return { tone: 'warning' as const, text: `Thông báo trên web đã gửi; không gửi email vì ${result.emailReason ? details[result.emailReason] : 'email không khả dụng'}.` }
}
