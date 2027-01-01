import type { AnalyticsReliability } from '@/lib/analytics'

export interface AdminSensitiveTimelineItem {
  sessionId: string
  movieSlug: string
  movieTitle: string
  episodeName?: string
  startedAt: number
  endedAt: number | null
  activeSeconds: number
  completed: boolean
  finalized?: boolean
  source: 'solo' | 'watch_party' | 'estimated_embed'
  reliability: Exclude<AnalyticsReliability, 'legacy_resume'>
}

export interface LegacyWatchHistoryItem {
  movieSlug: string
  movieTitle: string
  poster?: string
  episodeId: string
  episodeName: string
  currentTime: number
  duration: number
  percentage: number
  clientEstimatedSeconds: number
  updatedAt: number
  source: 'solo' | 'watch_party'
}
