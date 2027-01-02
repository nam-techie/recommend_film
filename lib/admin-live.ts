export interface LivePerson {
  uid: string
  name: string
  username?: string
  avatar?: string
  online: boolean
  interacting: boolean
  onlineSince: number | null
  lastSeen: number | null
  /** Length of the latest visit, up to its last contact. */
  visitSeconds: number
  watching: { slug: string; title: string; episode?: string; position: number; duration: number; since: number; together: boolean } | null
  lastFilm: { slug: string; title: string; episode?: string; at: number; percentage: number } | null
}
export interface LiveSnapshot { generatedAt: number; online: number; watching: number; people: LivePerson[] }

/** "vừa xong", "12 phút", "3 giờ", "5 ngày". */
export function duration(seconds: number) {
  const minutes = Math.floor(Math.max(0, seconds) / 60)
  if (minutes < 1) return 'dưới 1 phút'
  if (minutes < 60) return `${minutes} phút`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return minutes % 60 ? `${hours} giờ ${minutes % 60} phút` : `${hours} giờ`
  return `${Math.floor(hours / 24)} ngày`
}
/** Watching first, then online, then whoever left last. */
export const byPresence = (a: LivePerson, b: LivePerson) =>
  Number(Boolean(b.watching)) - Number(Boolean(a.watching)) || Number(b.online) - Number(a.online) || (b.lastSeen || b.lastFilm?.at || 0) - (a.lastSeen || a.lastFilm?.at || 0)
