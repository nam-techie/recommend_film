export interface ClockSample { offset: number; roundTrip: number }

export function estimateClockOffset(samples: ClockSample[]) {
  const valid = samples.filter((sample) => Number.isFinite(sample.offset) && Number.isFinite(sample.roundTrip))
  if (!valid.length) return 0
  const best = [...valid].sort((a, b) => a.roundTrip - b.roundTrip).slice(0, Math.min(3, valid.length))
  return best.sort((a, b) => a.offset - b.offset)[Math.floor(best.length / 2)].offset
}

export function projectedPlaybackTime(currentTime: number, isPlaying: boolean, serverUpdatedAt: number, clockOffset: number, now = Date.now()) {
  return Math.max(0, currentTime + (isPlaying ? Math.max(0, now + clockOffset - serverUpdatedAt) / 1000 : 0))
}

export function makeEpisodeKey(serverName: string, episodeSlug: string) {
  return `${encodeURIComponent(serverName.trim().toLowerCase())}__${encodeURIComponent(episodeSlug.trim().toLowerCase())}`
}

/** The part of a saved episode id that is the same on every server: ids look like "0-4-tap-05". */
export const episodeSlugOf = (id: string) => id.replace(/^\d+-\d+-/, '')

/** Finds an episode from a saved id or a bare slug, on another server when that one is gone. */
export function findEpisode<T extends { id: string; slug: string }>(episodes: T[], wanted: string): T | undefined {
  return episodes.find((episode) => episode.id === wanted || episode.slug === wanted) || episodes.find((episode) => episodeSlugOf(episode.id) === episodeSlugOf(wanted))
}

/** "Tập 05 · Vietsub", or just "Vietsub" for a film whose only episode is called "Full". */
export const episodeText = ({ episodeName, serverName }: { episodeName: string; serverName: string }) => [/^full$/i.test(episodeName) ? '' : episodeName, serverName].filter(Boolean).join(' · ')

/** Second to start from. A few seconds back so the scene makes sense; barely started and finished episodes begin again. */
export const resumeAt = (record?: { currentTime: number; completed: boolean }) => record && !record.completed && record.currentTime > 30 ? record.currentTime - 5 : 0
