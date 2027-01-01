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
/** pending: messages sent to a stranger who has not answered yet. */
export interface InboxEntry { from: string; text: string; at: number; pending?: number }
export interface ChatPeer { uid: string; username: string; displayName: string; avatar?: string; open?: boolean }
export interface MessageRequest extends ChatPeer { text: string; at: number; count: number; hidden?: boolean }

export const MESSAGE_LIMIT = 500
/** What a stranger may write before getting an answer. */
export const STRANGER_MESSAGES = 3

/** Both friends reach the same place: the smaller uid goes first. Same order as the database rules. */
export const conversationPath = (a: string, b: string) => a < b ? `${a}/${b}` : `${b}/${a}`
