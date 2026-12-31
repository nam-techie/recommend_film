export interface DirectMessage {
  id: string
  from: string
  text: string
  at: number
  /** Only the invite service can attach these. */
  movie?: { slug: string; title: string; poster?: string }
  roomId?: string
  expiresAt?: number
}
export interface InboxEntry { from: string; text: string; at: number }

/** Both friends reach the same place: the smaller uid goes first. Same order as the database rules. */
export const conversationPath = (a: string, b: string) => a < b ? `${a}/${b}` : `${b}/${a}`
