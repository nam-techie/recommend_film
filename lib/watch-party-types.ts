export type WatchPartySyncCapability = 'full' | 'limited'
export type WatchPartyRoomStatus = 'active' | 'host_reconnecting' | 'empty_grace' | 'closing' | 'closed'
export type WatchPartyAccessMode = 'public' | 'link_only' | 'password'

export interface WatchPartyEpisode {
  id: string; name: string; slug: string; serverName: string
  serverIndex: number; episodeIndex: number; linkM3u8?: string; linkEmbed?: string
  capability: 'full' | 'limited' | 'unavailable'
  episodeKey?: string; sourceId?: string
}
export interface WatchPartyMember {
  memberId: string; displayName: string; role: 'host' | 'viewer'
  avatar?: string; isAnonymous?: boolean; guestPassExpiresAt?: number
  accountPlan?: 'normal' | 'premium' | 'ultra'; characterGender?: 'male' | 'female'; characterRevision?: number
  joinedAt: number; lastSeenAt: number; connected: boolean; socketIds?: string[]
}

export type VoiceConnectionState = 'idle' | 'joining' | 'ready' | 'reconnecting' | 'degraded' | 'failed'
export type VoiceConnectionQuality = 'excellent' | 'good' | 'poor' | 'unknown'

export interface VoiceParticipant {
  memberId: string
  connected: boolean
  micEnabled: boolean
  audioSubscribed: boolean
  isSpeaking: boolean
  connectionQuality: VoiceConnectionQuality
}
export interface WatchPartyPlayback {
  episodeId: string; currentTime: number; isPlaying: boolean; revision: number
  serverUpdatedAt: number; updatedBy: string
  action: 'play' | 'pause' | 'seek' | 'heartbeat' | 'episode_change'
}
export interface WatchPartyPlaybackPolicy {
  autoNext: boolean
}
export interface WatchPartyLifecycle {
  emptySince?: number | null
  deleteAt?: number | null
  hardExpiresAt: number
  closedAt?: number
  expiryWarningSentAt?: number
  closeReason?: 'host_closed' | 'empty_timeout' | 'hard_expired' | 'replaced'
}
export type WatchPartyEpisodeChangeReason = 'episode_list' | 'previous' | 'next' | 'auto_next'
export interface WatchPartyEpisodeChangeIntent {
  episodeId: string
  reason: WatchPartyEpisodeChangeReason
  shouldPlay: boolean
  clientEventId: string
}
export interface WatchPartyMessage {
  id: string; type: 'user' | 'system'; memberId?: string; displayName?: string
  text: string; timestamp: number; videoTime?: number
}
export interface WatchPartyReaction {
  premium?: boolean
  id: string; memberId: string; displayName: string; emoji: string; timestamp: number
}
export interface WatchPartyRoom {
  id: string; roomName: string; accessMode: WatchPartyAccessMode; syncCapability: WatchPartySyncCapability
  ownerUid: string; ownerDisplayName: string; ownerAvatar?: string
  ownerPlan?: 'premium' | 'ultra'; maxMembers?: number
  movie: {
    slug: string; title: string; originalTitle?: string; poster?: string
    year?: number; duration?: string; type?: 'single' | 'series' | 'hoathinh'
    genres?: string[]; quality?: string; language?: string; rating?: number
    episodes: WatchPartyEpisode[]
  }
  playback: WatchPartyPlayback; members: Record<string, WatchPartyMember>; messages: WatchPartyMessage[]
  playbackPolicy: WatchPartyPlaybackPolicy
  hostMemberId: string; controlMode: 'host_only'; createdAt: number; expiresAt: number
  status: WatchPartyRoomStatus; emptySince?: number | null; lifecycle: WatchPartyLifecycle; voiceEnabled: boolean
}
export interface WatchPartyRoomPreview {
  id: string; roomName: string; accessMode: WatchPartyAccessMode; requiresPassword: boolean; syncCapability: WatchPartySyncCapability
  movie: { slug: string; title: string; poster?: string }; episode?: WatchPartyEpisode
  playback: { currentTime: number; isPlaying: boolean }; hostName: string; userCount: number
  playbackPolicy?: WatchPartyPlaybackPolicy
  maxMembers?: number
  createdAt: number; expiresAt: number; status: WatchPartyRoomStatus; deleteAt?: number | null
}
export interface WatchPartySession {
  roomToken: string; member: WatchPartyMember; roomId: string; expiresAt: number
}
export interface CreateRoomPayload {
  roomName?: string; accessMode: WatchPartyAccessMode; password?: string
  movie: WatchPartyRoom['movie']; initialEpisodeId?: string; playbackPolicy?: WatchPartyPlaybackPolicy
  replaceActiveRoom?: boolean; expectedActiveRoomId?: string
}
export interface PlaybackIntent {
  episodeId: string; currentTime: number; isPlaying: boolean
  action: 'play' | 'pause' | 'seek' | 'heartbeat'; clientEventId: string
}
export const WATCH_PARTY_DRIFT_SOFT_SECONDS = 0.3
export const WATCH_PARTY_DRIFT_HARD_SECONDS = 1.5

export interface WatchProgress {
  movieSlug: string; movieTitle: string; poster?: string; episodeId: string; episodeName: string
  serverName: string; currentTime: number; duration: number; percentage: number; completed: boolean
  source: 'solo' | 'watch_party'; roomId?: string; updatedAt: number
  episodeKey?: string; sourceId?: string; secondsWatched?: number; version?: 2
}

export interface WatchProgressMovieV2 {
  resume: WatchProgress
  episodes: Record<string, WatchProgress>
}
