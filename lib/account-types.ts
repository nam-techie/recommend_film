export type WatchlistStatus = 'planned' | 'watching' | 'completed' | 'favorite'
export type LibraryWatchStatus = 'watching' | 'completed' | null

export interface PublicProfile {
  uid: string
  username: string
  displayName: string
  avatar?: string
  cover?: string
  bio?: string
  favoriteGenres: string[]
  createdAt: number
  updatedAt: number
  isPublic: boolean
  showRecentMovies: boolean
  showWatchlist: boolean
  showActivity: boolean
  allowWatchPartyInvites: boolean
  allowTasteDiscovery: boolean
  allowMessageRequests: boolean
}

export type DirectoryProfile = Pick<PublicProfile, 'uid' | 'username' | 'displayName' | 'avatar'>

export interface AccountPrivacy {
  profilePublic: boolean
  showRecentMovies: boolean
  showWatchlist: boolean
  showActivity: boolean
  allowWatchPartyInvites: boolean
  allowTasteDiscovery: boolean
  allowMessageRequests: boolean
}

export interface AccountSettings {
  privacy: AccountPrivacy
  emailNotifications: boolean
  personalizationEnabled: boolean
  updatedAt: number
}

export interface WatchlistMovie {
  movieSlug: string
  title: string
  poster?: string
  year?: number
  status: WatchlistStatus
  favorite?: boolean
  watchLater?: boolean
  watchStatus?: LibraryWatchStatus
  addedAt: number
  updatedAt: number
}

export interface SocialReview {
  id: string
  movieSlug: string
  movieTitle: string
  poster?: string
  authorUid: string
  authorName: string
  authorUsername: string
  authorAvatar?: string
  rating: number
  content: string
  spoiler: boolean
  createdAt: number
  updatedAt: number
}

export interface ReviewReply {
  id: string
  authorUid: string
  authorName: string
  authorUsername: string
  authorAvatar?: string
  content: string
  createdAt: number
}

export type ActivityType = 'watchlist' | 'completed' | 'review' | 'follow'

export interface SocialActivity {
  id: string
  actorUid: string
  actorName: string
  actorUsername: string
  actorAvatar?: string
  type: ActivityType
  movieSlug?: string
  movieTitle?: string
  poster?: string
  targetUid?: string
  targetName?: string
  createdAt: number
}

/** Saving or finishing a film says what is on the list, so it needs the list to be public too. */
export const activityAllowed = (profile: Pick<PublicProfile, 'showActivity' | 'showWatchlist'>, activity: Pick<SocialActivity, 'type'>) =>
  profile.showActivity && (profile.showWatchlist || (activity.type !== 'watchlist' && activity.type !== 'completed'))

export type SocialNotificationType = 'movie_invite' | 'follow' | 'friend_request' | 'friend_accepted' | 'review_like' | 'review_reply' | 'watch_party_invite'
export type SystemNotificationType = 'plan_activated' | 'discount_redeemed' | 'entitlement_changed' | 'account_disabled' | 'account_enabled' | 'sessions_revoked' | 'payment_requires_review' | 'payment_refund_pending' | 'payment_refunded' | 'movie_night_invite' | 'movie_night_selected' | 'movie_night_schedule'

interface AccountNotificationBase {
  id: string
  inviteId?: string
  actorUid: string
  actorName: string
  actorUsername?: string
  actorAvatar?: string
  movieSlug?: string
  movieTitle?: string
  reviewId?: string
  roomId?: string
  expiresAt?: number
  read: boolean
  createdAt: number
}

export interface SocialAccountNotification extends AccountNotificationBase {
  type: SocialNotificationType
}

export interface SystemAccountNotification extends AccountNotificationBase {
  type: SystemNotificationType
  eventId: string
  title: string
  body: string
  href?: string
  severity: 'info' | 'success' | 'warning' | 'error'
  plan?: 'premium' | 'ultra'
  code?: string
}

export type AccountNotification = SocialAccountNotification | SystemAccountNotification

export interface FriendshipRecord {
  uid: string
  displayName: string
  username: string
  avatar?: string
  createdAt: number
}

export interface FriendRequest extends FriendshipRecord {
  direction?: 'incoming' | 'outgoing'
}

export type PresenceState = 'loading' | 'online' | 'offline' | 'unavailable'

export interface FriendPresence {
  state: PresenceState
  lastSeen: number | null
}

export interface AccountSession {
  id: string
  startedAt: number
  endedAt?: number
  device: 'desktop' | 'mobile' | 'tablet'
  browser: string
  timezone: string
  locale: string
}

export interface WatchPartyInviteResult {
  inviteId: string
  inAppStatus: 'sent'
  emailStatus: 'sent' | 'skipped' | 'failed'
  emailReason?: 'not_configured' | 'disabled' | 'no_email' | 'unverified' | 'firebase_admin' | 'email_api_error' | 'smtp_error'
}

export const DEFAULT_PRIVACY: AccountPrivacy = {
  profilePublic: true,
  showRecentMovies: false,
  showWatchlist: true,
  showActivity: true,
  allowWatchPartyInvites: true,
  allowTasteDiscovery: false,
  allowMessageRequests: true,
}
