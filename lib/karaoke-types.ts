export interface KaraokeQueueItem { id: string; videoId: string; label: string; addedBy: string; requests: string[]; partners: string[] }
export interface KaraokePerformance {
  performanceId: string; song: KaraokeQueueItem; singerMemberId: string
  state: 'preparing' | 'playing' | 'paused' | 'ended'
  /** Everyone chosen to sing along with the singer. */
  partners: string[]; requests: string[]
  /** Grows with every play, pause and seek, so late player reports can be told apart. */
  control: number
  mics: Record<string, { authorized: boolean; revocationPending: boolean }>
  finishPending?: boolean; ownerDeadline?: number | null
  lastReportAt: number; playback: { currentTime: number; isPlaying: boolean; serverUpdatedAt: number }
}
export interface KaraokeRoom {
  id: string; name: string; revision: number; expiresAt: number
  members: Record<string, { memberId: string; displayName: string; connected: boolean; host: boolean; owner?: boolean; accountPlan?: 'normal' | 'premium' | 'ultra' }>
  queue: KaraokeQueueItem[]; performance: KaraokePerformance | null
  micBlocked: Record<string, boolean>; chatMuted: Record<string, boolean>; banned: Record<string, boolean>
}
/** Mirrors the server, which has the final word: the host controls every song, the singer their own. */
export const controlsSong = (room: KaraokeRoom, uid = '') => !!room.performance && room.performance.state !== 'ended' && (!!room.members[uid]?.host || room.performance.singerMemberId === uid)
export const onStage = (p: KaraokePerformance) => [p.singerMemberId, ...p.partners]
export interface KaraokeDiagnostics {
  samples: Array<{ at: number; driftMs: number; reportAgeMs: number; offsetMs: number; rttMs: number; stable: boolean; performanceId: string }>
  buffering: number; reconnects: number; corrections: number; startedAt: number
  ratings: Array<{ performanceId: string; sync: number; voice: number }>
}
export function karaokeTarget(p: KaraokePerformance, now: number, offsetMs: number) {
  return Math.max(0, p.playback.currentTime + (p.playback.isPlaying ? Math.max(0, now - p.playback.serverUpdatedAt) / 1000 : 0) - offsetMs / 1000)
}

export interface KaraokeReaction { id: string; kind: 'heart' | 'clap' | 'fire'; memberId: string; displayName: string }
